import type { APIRoute } from "astro";
import { desc, sql } from "drizzle-orm";
import { getDb } from "../../db/getDb";
import { articles } from "../../db/schema";

export const GET: APIRoute = async () => {
  try {
    const db = getDb();

    const rows = await db
      .select({
        edition: articles.edition,
        count: sql<number>`COUNT(*)`.as("count"),
      })
      .from(articles)
      .groupBy(articles.edition)
      .orderBy(desc(articles.edition))
      .limit(30);

    return new Response(JSON.stringify({ ok: true, editions: rows }), {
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
