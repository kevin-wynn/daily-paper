import type { APIRoute } from "astro";
import { eq } from "drizzle-orm";
import { getDb } from "../../db/getDb";
import { articles, preferences, sources, votes } from "../../db/schema";
import { DEFAULT_ENABLED_CATEGORIES } from "../../lib/categories";
import { bustStockCache } from "./stocks";

export const GET: APIRoute = async () => {
  try {
    const db = getDb();
    const prefs = await db.select().from(preferences);
    const prefMap = new Map(prefs.map((p) => [p.key, p.value]));

    // Feed settings
    const stockSymbolsPref = prefs.find(
      (p) => p.key === "setting_stock_symbols",
    );
    let stockSymbols: string[] = [];
    try {
      const parsed = JSON.parse(stockSymbolsPref?.textValue ?? "[]");
      if (Array.isArray(parsed)) stockSymbols = parsed.map(String);
    } catch {
      stockSymbols = [];
    }

    const finnhubApiKey =
      prefs.find((p) => p.key === "setting_finnhub_api_key")?.textValue ?? "";

    const gnewsApiKey =
      prefs.find((p) => p.key === "setting_gnews_api_key")?.textValue ?? "";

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

    const settings = {
      totalStories: prefMap.get("setting_total_stories") ?? 8,
      perCategory: prefMap.get("setting_per_category") ?? 2,
      stockSymbols,
      finnhubApiKey,
      gnewsApiKey,
      enabledCategories,
    };

    // Taste profile: source preferences
    const sourcePrefs: {
      id: string;
      name: string;
      bias: string;
      weight: number;
    }[] = [];
    const allSources = await db.select().from(sources);
    for (const s of allSources) {
      const w = prefMap.get(`source_${s.id}`) ?? 0;
      if (w !== 0)
        sourcePrefs.push({ id: s.id, name: s.name, bias: s.bias, weight: w });
    }
    sourcePrefs.sort((a, b) => b.weight - a.weight);

    // Category preferences
    const categoryPrefs: { category: string; weight: number }[] = [];
    for (const [key, val] of prefMap) {
      if (key.startsWith("category_")) {
        categoryPrefs.push({
          category: key.replace("category_", ""),
          weight: val,
        });
      }
    }
    categoryPrefs.sort((a, b) => b.weight - a.weight);

    // Vote history summary
    const voteRows = await db.select().from(votes);
    const totalVotes = voteRows.length;
    const upvotes = voteRows.filter((v) => v.value === 1).length;
    const downvotes = voteRows.filter((v) => v.value === -1).length;

    // Recent voted articles
    const recentVotes = await db
      .select({
        articleId: votes.articleId,
        value: votes.value,
        createdAt: votes.createdAt,
        title: articles.title,
        category: articles.category,
        sourceId: articles.sourceId,
      })
      .from(votes)
      .innerJoin(articles, eq(votes.articleId, articles.id))
      .limit(20);

    return new Response(
      JSON.stringify({
        ok: true,
        settings,
        tasteProfile: {
          sourcePrefs,
          categoryPrefs,
          totalVotes,
          upvotes,
          downvotes,
        },
        recentVotes,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: (err as Error).message }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const db = getDb();
    const now = new Date();

    // Numeric settings
    const numericAllowed = ["setting_total_stories", "setting_per_category"];
    for (const key of numericAllowed) {
      if (key in body && typeof body[key] === "number") {
        const existing = await db
          .select()
          .from(preferences)
          .where(eq(preferences.key, key));
        if (existing.length > 0) {
          await db
            .update(preferences)
            .set({ value: body[key] as number, updatedAt: now })
            .where(eq(preferences.key, key));
        } else {
          await db
            .insert(preferences)
            .values({ key, value: body[key] as number, updatedAt: now });
        }
      }
    }

    // Finnhub API key (stored as textValue)
    if (
      "setting_finnhub_api_key" in body &&
      typeof body["setting_finnhub_api_key"] === "string"
    ) {
      const key = "setting_finnhub_api_key";
      const val = (body[key] as string).trim();
      const existing = await db
        .select()
        .from(preferences)
        .where(eq(preferences.key, key));
      if (existing.length > 0) {
        await db
          .update(preferences)
          .set({ textValue: val, updatedAt: now })
          .where(eq(preferences.key, key));
      } else {
        await db
          .insert(preferences)
          .values({ key, value: 0, textValue: val, updatedAt: now });
      }
    }

    // GNews API key (stored as textValue)
    if (
      "setting_gnews_api_key" in body &&
      typeof body["setting_gnews_api_key"] === "string"
    ) {
      const key = "setting_gnews_api_key";
      const val = (body[key] as string).trim();
      const existing = await db
        .select()
        .from(preferences)
        .where(eq(preferences.key, key));
      if (existing.length > 0) {
        await db
          .update(preferences)
          .set({ textValue: val, updatedAt: now })
          .where(eq(preferences.key, key));
      } else {
        await db
          .insert(preferences)
          .values({ key, value: 0, textValue: val, updatedAt: now });
      }
    }

    // Stock symbols (string array stored as JSON in textValue)
    if (
      "setting_stock_symbols" in body &&
      Array.isArray(body["setting_stock_symbols"])
    ) {
      const symbols = (body["setting_stock_symbols"] as string[])
        .map((s) => String(s).toUpperCase().trim())
        .filter(Boolean)
        .slice(0, 10);
      const key = "setting_stock_symbols";
      const existing = await db
        .select()
        .from(preferences)
        .where(eq(preferences.key, key));
      if (existing.length > 0) {
        await db
          .update(preferences)
          .set({ textValue: JSON.stringify(symbols), updatedAt: now })
          .where(eq(preferences.key, key));
      } else {
        await db.insert(preferences).values({
          key,
          value: 0,
          textValue: JSON.stringify(symbols),
          updatedAt: now,
        });
      }
    }

    // Enabled categories (string array stored as JSON in textValue)
    if (
      "setting_enabled_categories" in body &&
      Array.isArray(body["setting_enabled_categories"])
    ) {
      const cats = (body["setting_enabled_categories"] as string[])
        .map((s) => String(s).toLowerCase().trim())
        .filter(Boolean);
      const key = "setting_enabled_categories";
      const existing = await db
        .select()
        .from(preferences)
        .where(eq(preferences.key, key));
      if (existing.length > 0) {
        await db
          .update(preferences)
          .set({ textValue: JSON.stringify(cats), updatedAt: now })
          .where(eq(preferences.key, key));
      } else {
        await db.insert(preferences).values({
          key,
          value: 0,
          textValue: JSON.stringify(cats),
          updatedAt: now,
        });
      }
    }

    // Bust stock cache so new symbols/key take effect immediately
    bustStockCache();

    return new Response(JSON.stringify({ ok: true }), {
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

export const DELETE: APIRoute = async () => {
  try {
    const db = getDb();
    // Reset all taste preferences (not settings)
    const prefs = await db.select().from(preferences);
    for (const p of prefs) {
      if (!p.key.startsWith("setting_")) {
        await db.delete(preferences).where(eq(preferences.key, p.key));
      }
    }
    return new Response(JSON.stringify({ ok: true }), {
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
