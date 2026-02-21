import { createHash } from "crypto";
import { and, eq, isNull, or } from "drizzle-orm";
import { getDb } from "../db/getDb";
import { articles, preferences, sources } from "../db/schema";
import {
  fetchFullArticle,
  fetchOgImage,
  fetchSource,
  fetchSourceHtml,
} from "./fetcher";

export interface SourceProgress {
  id: string;
  name: string;
  category: string;
  status: "pending" | "fetching" | "done" | "error";
  articlesFound: number;
  error?: string;
}

export interface FetchJobState {
  phase: "idle" | "sources" | "enriching" | "gnews" | "headline" | "done";
  phaseLabel: string;
  sourcesTotal: number;
  sourcesDone: number;
  enrichTotal: number;
  enrichDone: number;
  totalInserted: number;
  totalErrors: number;
  sources: SourceProgress[];
  startedAt: number;
  finishedAt?: number;
}

// Singleton job state
let currentJob: FetchJobState | null = null;
let jobRunning = false;
const listeners = new Set<(state: FetchJobState) => void>();

export function getJobState(): FetchJobState | null {
  return currentJob;
}

export function onJobUpdate(cb: (state: FetchJobState) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function emit() {
  if (!currentJob) return;
  for (const cb of listeners) {
    try { cb(currentJob); } catch {}
  }
}

function updatePhase(phase: FetchJobState["phase"], label: string) {
  if (!currentJob) return;
  currentJob.phase = phase;
  currentJob.phaseLabel = label;
  emit();
}

function updateSource(id: string, update: Partial<SourceProgress>) {
  if (!currentJob) return;
  const src = currentJob.sources.find((s) => s.id === id);
  if (src) Object.assign(src, update);
  emit();
}

export async function startFetchJob(): Promise<void> {
  if (jobRunning) return;
  jobRunning = true;

  const db = getDb();
  const allSources = await db
    .select()
    .from(sources)
    .where(eq(sources.enabled, true));

  // Filter out virtual sources
  const realSources = allSources.filter((s) => s.id !== "gnews-api");

  currentJob = {
    phase: "sources",
    phaseLabel: "Fetching RSS feeds…",
    sourcesTotal: realSources.length,
    sourcesDone: 0,
    enrichTotal: 0,
    enrichDone: 0,
    totalInserted: 0,
    totalErrors: 0,
    sources: realSources.map((s) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      status: "pending" as const,
      articlesFound: 0,
    })),
    startedAt: Date.now(),
  };
  emit();

  // Phase 1: Fetch RSS + HTML scrape in parallel batches of 4
  const BATCH_SIZE = 4;
  for (let i = 0; i < realSources.length; i += BATCH_SIZE) {
    const batch = realSources.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (source) => {
        updateSource(source.id, { status: "fetching" });
        let found = 0;
        try {
          // RSS
          const rssArticles = await fetchSource(source);
          for (const article of rssArticles) {
            try {
              await db.insert(articles).values(article).onConflictDoNothing();
              found++;
              currentJob!.totalInserted++;
            } catch {
              currentJob!.totalErrors++;
            }
          }
          // HTML scrape supplement
          const htmlArticles = await fetchSourceHtml(source);
          for (const article of htmlArticles) {
            try {
              await db.insert(articles).values(article).onConflictDoNothing();
              found++;
              currentJob!.totalInserted++;
            } catch {
              currentJob!.totalErrors++;
            }
          }
          updateSource(source.id, { status: "done", articlesFound: found });
        } catch (err) {
          updateSource(source.id, {
            status: "error",
            error: (err as Error).message,
            articlesFound: found,
          });
          currentJob!.totalErrors++;
        }
        currentJob!.sourcesDone++;
        emit();
      }),
    );
  }

  // Phase 2: Enrich articles (full content scrape)
  updatePhase("enriching", "Enriching articles with full content…");
  const today = new Date().toISOString().slice(0, 10);
  const needsContent = await db
    .select({ id: articles.id, url: articles.url })
    .from(articles)
    .where(
      and(
        eq(articles.edition, today),
        or(isNull(articles.content), isNull(articles.contentHtml)),
      ),
    );

  currentJob.enrichTotal = needsContent.length;
  currentJob.enrichDone = 0;
  emit();

  const ENRICH_BATCH = 6;
  for (let i = 0; i < needsContent.length; i += ENRICH_BATCH) {
    const batch = needsContent.slice(i, i + ENRICH_BATCH);
    await Promise.all(
      batch.map(async ({ id, url }) => {
        try {
          const full = await fetchFullArticle(url);
          if (full) {
            await db
              .update(articles)
              .set({
                content: full.content || undefined,
                contentHtml: full.contentHtml || undefined,
                imageUrl: full.ogImage ?? undefined,
                author: full.byline ?? undefined,
                description: full.excerpt || undefined,
                imagesJson:
                  full.images.length > 0
                    ? JSON.stringify(full.images)
                    : undefined,
              })
              .where(eq(articles.id, id));
          }
        } catch {}
        currentJob!.enrichDone++;
        emit();
      }),
    );
  }

  // Phase 3: GNews API (if key configured)
  updatePhase("gnews", "Checking GNews API…");
  try {
    const gnewsKeyPref = await db
      .select()
      .from(preferences)
      .where(eq(preferences.key, "setting_gnews_api_key"));
    const gnewsKey = gnewsKeyPref[0]?.textValue?.trim();
    if (gnewsKey) {
      currentJob.phaseLabel = "Fetching GNews articles…";
      emit();
      const GNEWS_TOPICS: Record<string, string> = {
        general: "general",
        world: "international",
        nation: "politics",
        business: "business",
        technology: "tech",
        entertainment: "entertainment",
        sports: "sports",
        science: "science",
        health: "health",
      };
      for (const [topic, category] of Object.entries(GNEWS_TOPICS)) {
        try {
          const apiUrl = `https://gnews.io/api/v4/top-headlines?topic=${topic}&lang=en&country=us&max=3&apikey=${gnewsKey}`;
          const res = await fetch(apiUrl, {
            signal: AbortSignal.timeout(10000),
          });
          if (!res.ok) continue;
          const data = (await res.json()) as {
            articles: {
              title: string;
              description: string;
              url: string;
              image: string | null;
              publishedAt: string;
              source: { name: string };
            }[];
          };
          for (const item of data.articles ?? []) {
            if (!item.title || !item.url) continue;
            const id = createHash("sha256")
              .update(item.url)
              .digest("hex")
              .slice(0, 16);
            try {
              await db
                .insert(articles)
                .values({
                  id,
                  sourceId: "gnews-api",
                  title: item.title.trim(),
                  description: item.description?.slice(0, 500) ?? null,
                  content: null,
                  url: item.url,
                  imageUrl: item.image ?? null,
                  author: item.source?.name ?? null,
                  publishedAt: new Date(item.publishedAt),
                  fetchedAt: new Date(),
                  edition: today,
                  isHeadline: false,
                  category,
                  score: 6,
                })
                .onConflictDoNothing();
              currentJob.totalInserted++;
            } catch {
              currentJob.totalErrors++;
            }
          }
        } catch {}
      }
    }
  } catch {}

  // Phase 4: Pick headline
  updatePhase("headline", "Selecting headline…");
  const { desc } = await import("drizzle-orm");
  const candidates = await db
    .select()
    .from(articles)
    .where(eq(articles.edition, today))
    .orderBy(desc(articles.score))
    .limit(50);

  const headlineCandidate = candidates[0];
  if (headlineCandidate) {
    let headlineImage = headlineCandidate.imageUrl;
    const ogImage = await fetchOgImage(headlineCandidate.url);
    if (ogImage) headlineImage = ogImage;

    await db
      .update(articles)
      .set({ isHeadline: false })
      .where(eq(articles.edition, today));
    await db
      .update(articles)
      .set({ isHeadline: true, imageUrl: headlineImage })
      .where(
        and(
          eq(articles.id, headlineCandidate.id),
          eq(articles.edition, today),
        ),
      );
  }

  // Done
  currentJob.phase = "done";
  currentJob.phaseLabel = "Complete!";
  currentJob.finishedAt = Date.now();
  emit();
  jobRunning = false;
}
