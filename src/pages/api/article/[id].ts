import type { APIRoute } from "astro";
import { eq } from "drizzle-orm";
import { getDb } from "../../../db/getDb";
import { articles, sources } from "../../../db/schema";

export const GET: APIRoute = async ({ params }) => {
  try {
    const { id } = params;
    if (!id) {
      return new Response(JSON.stringify({ ok: false, error: "Missing id" }), {
        status: 400,
      });
    }

    const db = getDb();
    const rows = await db
      .select({
        id: articles.id,
        title: articles.title,
        description: articles.description,
        content: articles.content,
        contentHtml: articles.contentHtml,
        imagesJson: articles.imagesJson,
        url: articles.url,
        imageUrl: articles.imageUrl,
        author: articles.author,
        publishedAt: articles.publishedAt,
        edition: articles.edition,
        category: articles.category,
        sourceName: sources.name,
        sourceBias: sources.bias,
        sourceUrl: sources.url,
      })
      .from(articles)
      .leftJoin(sources, eq(articles.sourceId, sources.id))
      .where(eq(articles.id, id))
      .limit(1);

    if (rows.length === 0) {
      return new Response(JSON.stringify({ ok: false, error: "Not found" }), {
        status: 404,
      });
    }

    return new Response(JSON.stringify({ ok: true, article: rows[0] }), {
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
