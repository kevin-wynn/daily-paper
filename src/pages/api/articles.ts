import type { APIRoute } from "astro";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "../../db/getDb";
import { articles, preferences, sources, votes } from "../../db/schema";
import { DEFAULT_ENABLED_CATEGORIES } from "../../lib/categories";

export const GET: APIRoute = async ({ url }) => {
  try {
    const edition =
      url.searchParams.get("edition") ?? new Date().toISOString().slice(0, 10);
    const categoryFilter = url.searchParams.get("category"); // null = home feed
    const db = getDb();

    // Load preferences (includes feed settings)
    const prefs = await db.select().from(preferences);
    const prefMap = new Map(prefs.map((p) => [p.key, p.value]));

    const totalStories = Math.round(prefMap.get("setting_total_stories") ?? 8);
    const perCategory = Math.round(prefMap.get("setting_per_category") ?? 2);

    // Load enabled categories
    const enabledCatsPref = prefs.find(
      (p) => p.key === "setting_enabled_categories",
    );
    let enabledCategories: string[] = [...DEFAULT_ENABLED_CATEGORIES];
    try {
      const parsed = JSON.parse(enabledCatsPref?.textValue ?? "");
      if (Array.isArray(parsed) && parsed.length > 0)
        enabledCategories = parsed.map(String);
    } catch {
      // use defaults
    }

    // Fetch a generous pool to allow diversity selection
    const pool = await db
      .select()
      .from(articles)
      .where(
        categoryFilter
          ? and(
              eq(articles.edition, edition),
              eq(articles.category, categoryFilter),
            )
          : eq(articles.edition, edition),
      )
      .orderBy(desc(articles.score))
      .limit(120);

    if (pool.length === 0) {
      return new Response(JSON.stringify({ ok: true, edition, articles: [] }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      });
    }

    // Fetch sources
    const sourceIds = [...new Set(pool.map((a) => a.sourceId))];
    const sourceRows = await db
      .select()
      .from(sources)
      .where(inArray(sources.id, sourceIds));
    const sourceMap = new Map(sourceRows.map((s) => [s.id, s]));

    // Fetch vote sums
    const articleIds = pool.map((a) => a.id);
    const voteRows = (await db
      .select({
        articleId: votes.articleId,
        total: sql<number>`COALESCE(SUM(${votes.value}), 0)`,
      })
      .from(votes)
      .where(inArray(votes.articleId, articleIds))
      .groupBy(votes.articleId)) as unknown as {
      articleId: string;
      total: number;
    }[];
    const voteMap = new Map(voteRows.map((v) => [v.articleId, v.total]));

    // Enrich all pool articles
    const enriched = pool.map((article) => {
      const source = sourceMap.get(article.sourceId);
      const sourcePref = prefMap.get(`source_${article.sourceId}`) ?? 0;
      const catPref = prefMap.get(`category_${article.category}`) ?? 0;
      const personalScore = article.score + sourcePref * 2 + catPref;
      return {
        ...article,
        sourceName: source?.name ?? null,
        sourceBias: source?.bias ?? null,
        voteSum: voteMap.get(article.id) ?? 0,
        personalScore,
      };
    });

    const sorted = enriched.sort((a, b) => b.personalScore - a.personalScore);

    let result: typeof sorted;

    if (categoryFilter) {
      // Category page: top article is the headline, next 6 are the body
      const [catHeadline, ...rest] = sorted;
      const catHeadlineWithFlag = catHeadline
        ? { ...catHeadline, isHeadline: true }
        : null;
      result = catHeadlineWithFlag
        ? [catHeadlineWithFlag, ...rest.slice(0, 6)]
        : rest.slice(0, 6);
    } else {
      // Home feed: 1 top story per enabled category, then backfill
      const enabledSet = new Set(enabledCategories);
      const filtered = sorted.filter((a) =>
        enabledSet.has(a.category ?? "general"),
      );
      const headline = filtered.find((a) => a.isHeadline);
      const candidates = filtered.filter((a) => !a.isHeadline);

      // Round 1: pick the top story from each enabled category
      const usedIds = new Set<string>();
      const selected: typeof candidates = [];
      for (const cat of enabledCategories) {
        const top = candidates.find(
          (a) => (a.category ?? "general") === cat && !usedIds.has(a.id),
        );
        if (top) {
          selected.push(top);
          usedIds.add(top.id);
        }
      }

      // Round 2: backfill with remaining top-scored articles until we hit totalStories
      for (const article of candidates) {
        if (selected.length >= totalStories) break;
        if (!usedIds.has(article.id)) {
          selected.push(article);
          usedIds.add(article.id);
        }
      }

      result = headline ? [headline, ...selected] : selected;
    }

    return new Response(
      JSON.stringify({ ok: true, edition, articles: result }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: (err as Error).message }),
      {
        status: 500,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      },
    );
  }
};
