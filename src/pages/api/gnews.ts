import type { APIRoute } from "astro";
import { createHash } from "crypto";
import { eq } from "drizzle-orm";
import { getDb } from "../../db/getDb";
import { articles, preferences } from "../../db/schema";

// GNews topic → our category mapping
const TOPIC_MAP: Record<string, string> = {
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

interface GNewsArticle {
  title: string;
  description: string;
  content: string;
  url: string;
  image: string | null;
  publishedAt: string;
  source: { name: string; url: string };
}

// POST: fetch articles from GNews API and insert into articles table
export const POST: APIRoute = async () => {
  try {
    const db = getDb();

    // Get API key from preferences
    const keyPref = await db
      .select()
      .from(preferences)
      .where(eq(preferences.key, "setting_gnews_api_key"));
    const apiKey = keyPref[0]?.textValue?.trim();

    if (!apiKey) {
      return new Response(
        JSON.stringify({ ok: false, error: "No GNews API key configured" }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }

    const edition = new Date().toISOString().slice(0, 10);
    let inserted = 0;
    let errors = 0;

    // Fetch top headlines for each topic
    const topics = Object.keys(TOPIC_MAP);
    for (const topic of topics) {
      try {
        const url = `https://gnews.io/api/v4/top-headlines?topic=${topic}&lang=en&country=us&max=5&apikey=${apiKey}`;
        const res = await fetch(url, {
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) continue;

        const data = (await res.json()) as { articles: GNewsArticle[] };
        if (!data.articles) continue;

        const category = TOPIC_MAP[topic] ?? "general";

        for (const item of data.articles) {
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
                content: item.content ?? null,
                url: item.url,
                imageUrl: item.image ?? null,
                author: item.source?.name ?? null,
                publishedAt: new Date(item.publishedAt),
                fetchedAt: new Date(),
                edition,
                isHeadline: false,
                category,
                score: 6, // decent base score for API articles
              })
              .onConflictDoNothing();
            inserted++;
          } catch {
            errors++;
          }
        }
      } catch {
        errors++;
      }
    }

    return new Response(JSON.stringify({ ok: true, inserted, errors }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: (err as Error).message }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
};
