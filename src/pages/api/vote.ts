import type { APIRoute } from "astro";
import { eq, sql } from "drizzle-orm";
import { getDb } from "../../db/getDb";
import { articles, preferences, votes } from "../../db/schema";

export const POST: APIRoute = async ({ request }) => {
  try {
    const { articleId, value } = (await request.json()) as {
      articleId: string;
      value: 1 | -1;
    };

    if (!articleId || (value !== 1 && value !== -1)) {
      return new Response(
        JSON.stringify({ ok: false, error: "Invalid input" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        },
      );
    }

    const db = getDb();

    // Insert vote
    await db.insert(votes).values({ articleId, value, createdAt: new Date() });

    // Get article to update preferences
    const [article] = await db
      .select()
      .from(articles)
      .where(eq(articles.id, articleId));
    if (article) {
      const source = article.sourceId;
      const category = article.category ?? "general";

      // Update source preference
      await db
        .insert(preferences)
        .values({
          key: `source_${source}`,
          value: value,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: preferences.key,
          set: {
            value: sql`${preferences.value} + ${value}`,
            updatedAt: new Date(),
          },
        });

      // Update category preference
      await db
        .insert(preferences)
        .values({
          key: `category_${category}`,
          value: value,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: preferences.key,
          set: {
            value: sql`${preferences.value} + ${value}`,
            updatedAt: new Date(),
          },
        });
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: (err as Error).message }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
};
