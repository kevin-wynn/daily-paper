import { Readability } from "@mozilla/readability";
import { createHash } from "crypto";
import { parseHTML } from "linkedom";
import Parser from "rss-parser";
import type { NewArticle } from "../db/schema";

type CustomItem = {
  mediaContent?: { $?: { url?: string } };
  mediaThumbnail?: { $?: { url?: string } };
  enclosure?: { $?: { url?: string; type?: string } };
  creator?: string;
  author?: string;
  contentSnippet?: string;
  summary?: string;
  content?: string;
};

type RssItem = Parser.Item & CustomItem;

const parser = new Parser<Record<string, unknown>, CustomItem>({
  customFields: {
    item: [
      ["media:content", "mediaContent", { keepArray: false }],
      ["media:thumbnail", "mediaThumbnail", { keepArray: false }],
      ["enclosure", "enclosure", { keepArray: false }],
    ],
  },
  timeout: 20000,
});

export function makeEditionDate(date?: Date): string {
  const d = date ?? new Date();
  return d.toISOString().slice(0, 10); // YYYY-MM-DD
}

function extractImage(item: RssItem): string | null {
  if (item.mediaContent?.$?.url) return item.mediaContent.$.url;
  if (item.mediaThumbnail?.$?.url) return item.mediaThumbnail.$.url;
  if (item.enclosure?.$?.type?.startsWith("image/") && item.enclosure.$?.url) {
    return item.enclosure.$.url;
  }
  const content = item.content ?? item.contentSnippet ?? "";
  const imgMatch = content.match(/<img[^>]+src="([^"]+)"/);
  if (imgMatch) return imgMatch[1];
  return null;
}

function scoreArticle(item: RssItem, bias: string): number {
  let score = 0;
  const pub = item.pubDate ? new Date(item.pubDate).getTime() : 0;
  const ageHours = (Date.now() - pub) / 3_600_000;
  if (ageHours < 2) score += 10;
  else if (ageHours < 6) score += 7;
  else if (ageHours < 12) score += 4;
  else if (ageHours < 24) score += 1;
  if (bias === "center") score += 2;
  return score;
}

const ARTICLES_PER_SOURCE = 5;

export async function fetchSource(source: {
  id: string;
  rssUrl: string;
  bias: string;
  category: string;
}): Promise<NewArticle[]> {
  try {
    const feed = await parser.parseURL(source.rssUrl);
    const edition = makeEditionDate();
    const articles: NewArticle[] = [];

    for (const item of feed.items.slice(0, ARTICLES_PER_SOURCE)) {
      if (!item.title || !item.link) continue;

      const id = createHash("sha256")
        .update(item.link)
        .digest("hex")
        .slice(0, 16);

      const pubDate = item.pubDate ? new Date(item.pubDate) : new Date();

      articles.push({
        id,
        sourceId: source.id,
        title: item.title.trim(),
        description:
          item.contentSnippet?.slice(0, 500) ??
          item.summary?.slice(0, 500) ??
          null,
        content: item.content ?? null,
        url: item.link,
        imageUrl: extractImage(item),
        author: item.creator ?? item.author ?? null,
        publishedAt: pubDate,
        fetchedAt: new Date(),
        edition,
        isHeadline: false,
        category: source.category,
        score: scoreArticle(item, source.bias),
      });
    }

    return articles;
  } catch (err) {
    console.error(
      `[fetcher] Failed to fetch ${source.id}: ${(err as Error).message}`,
    );
    return [];
  }
}

export interface FullArticle {
  content: string; // plain text body
  contentHtml: string; // clean HTML for rendering in the reader
  images: string[]; // all image URLs found in the body
  ogImage: string | null;
  byline: string | null;
  excerpt: string | null; // 1-2 sentence summary for front page cards
  title: string | null; // Readability-extracted title (may be cleaner than RSS)
}

function extractOgMeta(html: string): {
  ogImage: string | null;
  ogDescription: string | null;
} {
  const imgMatch =
    html.match(
      /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
    ) ??
    html.match(
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
    ) ??
    html.match(
      /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
    ) ??
    html.match(
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i,
    );
  const descMatch =
    html.match(
      /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
    ) ??
    html.match(
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i,
    ) ??
    html.match(
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
    );
  return {
    ogImage: imgMatch?.[1] ?? null,
    ogDescription: descMatch?.[1] ?? null,
  };
}

function cleanReadabilityHtml(raw: string): string {
  // Strip Readability's wrapper DIV and nested structural containers
  let html = raw
    // Remove outer <DIV class="page" id="readability-page-1">...</DIV>
    .replace(/^<DIV[^>]*id="readability-page-1"[^>]*>([\s\S]*)<\/DIV>$/i, "$1")
    // Remove <main>, <article>, <section>, <header> wrappers (keep content)
    .replace(/<\/?(main|article|section|header|div)(\s[^>]*)?>/gi, "")
    // Clean up resulting whitespace
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // Wrap bare text runs (text not already inside a block element) in <p> tags
  // Split on block-level elements and wrap orphaned text
  const blocks = html.split(
    /(<(?:p|h[1-6]|ul|ol|li|blockquote|figure|figcaption|table|pre|hr)[^>]*>[\s\S]*?<\/(?:p|h[1-6]|ul|ol|li|blockquote|figure|figcaption|table|pre)>|<(?:img|hr|br)[^>]*\/?>|<figure[\s\S]*?<\/figure>)/i,
  );
  const cleaned: string[] = [];
  for (const part of blocks) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    // If it starts with a tag, it's already a block element — keep as-is
    if (trimmed.startsWith("<")) {
      cleaned.push(trimmed);
    } else {
      // Bare text — split on double-newline and wrap each chunk in <p>
      const paragraphs = trimmed.split(/\n\n+/).filter(Boolean);
      for (const p of paragraphs) {
        const t = p.trim();
        if (t.length > 10) {
          cleaned.push(`<p>${t}</p>`);
        }
      }
    }
  }

  return cleaned.join("\n");
}

function resolveRelativeUrls(html: string, baseUrl: string): string {
  try {
    const base = new URL(baseUrl);
    return html
      .replace(
        /src=["'](\/[^"']+)["']/gi,
        (_, path) => `src="${base.origin}${path}"`,
      )
      .replace(
        /href=["'](\/[^"']+)["']/gi,
        (_, path) => `href="${base.origin}${path}"`,
      );
  } catch {
    return html;
  }
}

function htmlToPlainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/h[1-6]>/gi, "\n\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractBodyImages(html: string): string[] {
  const imgs: string[] = [];
  const re = /<img[^>]+src=["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const src = m[1];
    if (src.startsWith("data:")) continue;
    if (/1x1|pixel|tracking|spacer|blank/i.test(src)) continue;
    if (src.endsWith(".svg")) continue;
    imgs.push(src);
  }
  return [...new Set(imgs)];
}

export async function fetchFullArticle(
  articleUrl: string,
): Promise<FullArticle | null> {
  try {
    const res = await fetch(articleUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Cache-Control": "no-cache",
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return null;
    const html = await res.text();

    const { ogImage, ogDescription } = extractOgMeta(html);

    // Use Mozilla Readability via linkedom for proper article extraction
    const { document } = parseHTML(html);
    const reader = new Readability(document as unknown as Document, {
      charThreshold: 100,
      keepClasses: false,
    });
    const article = reader.parse();

    if (!article || !article.content || article.content.length < 200) {
      // Readability failed (paywall, JS-only, etc.) — return what we have from meta
      return {
        content: ogDescription ?? "",
        contentHtml: ogDescription ? `<p>${ogDescription}</p>` : "",
        images: [],
        ogImage,
        byline: null,
        excerpt: ogDescription,
        title: null,
      };
    }

    // Clean Readability's wrapper structure and resolve relative URLs
    const cleanedHtml = cleanReadabilityHtml(article.content);
    const resolvedHtml = resolveRelativeUrls(cleanedHtml, articleUrl);
    const images = extractBodyImages(resolvedHtml);
    const content = htmlToPlainText(resolvedHtml);

    // Build a clean excerpt: first 2 sentences of plain text, ~200 chars
    const plainFirst = content.split(/\n\n/)[0] ?? "";
    const sentences = plainFirst.match(/[^.!?]+[.!?]+/g) ?? [];
    const excerpt =
      sentences.slice(0, 2).join(" ").trim() ||
      article.excerpt ||
      ogDescription ||
      plainFirst.slice(0, 250);

    return {
      content,
      contentHtml: resolvedHtml,
      images,
      ogImage: ogImage ?? images[0] ?? null,
      byline: article.byline ?? null,
      excerpt: excerpt || null,
      title: article.title ?? null,
    };
  } catch {
    return null;
  }
}

// Scrape article links from a news homepage and return them as NewArticle stubs
export async function fetchSourceHtml(source: {
  id: string;
  url: string;
  bias: string;
  category: string;
}): Promise<NewArticle[]> {
  try {
    const res = await fetch(source.url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const base = new URL(source.url);

    // Extract og:image and description from the page
    const { document } = parseHTML(html);

    // Find all article links on the page — look for <a> inside <article>, <h2>, <h3> tags
    const seen = new Set<string>();
    const results: NewArticle[] = [];
    const edition = makeEditionDate();

    // Collect candidate links: anchors inside article/h2/h3/li elements with substantial text
    const anchors = document.querySelectorAll(
      "article a[href], h2 a[href], h3 a[href], h4 a[href], .headline a[href], .story a[href]",
    );

    for (const el of Array.from(anchors)) {
      const href = el.getAttribute("href") ?? "";
      const text = (el.textContent ?? "").trim();

      // Skip short text (nav links, etc.), non-article paths, external domains
      if (text.length < 20) continue;
      if (/^(#|\/tag\/|\/author\/|\/category\/|\/search|\/page\/)/i.test(href))
        continue;

      let fullUrl: string;
      try {
        fullUrl = new URL(href, base).href;
      } catch {
        continue;
      }

      // Only same-domain articles
      if (!fullUrl.startsWith(base.origin)) continue;
      if (seen.has(fullUrl)) continue;
      seen.add(fullUrl);

      const id = createHash("sha256")
        .update(fullUrl)
        .digest("hex")
        .slice(0, 16);

      results.push({
        id,
        sourceId: source.id,
        title: text.replace(/\s+/g, " ").trim(),
        description: null,
        content: null,
        contentHtml: null,
        imagesJson: null,
        url: fullUrl,
        imageUrl: null,
        author: null,
        publishedAt: new Date(),
        fetchedAt: new Date(),
        edition,
        isHeadline: false,
        category: source.category,
        score: 3, // lower base score than RSS (no freshness signal)
      });

      if (results.length >= 8) break;
    }

    return results;
  } catch (err) {
    console.error(
      `[fetcher] HTML scrape failed ${source.id}: ${(err as Error).message}`,
    );
    return [];
  }
}

// Fetch the og:image from an article URL for high-res headline image
export async function fetchOgImage(articleUrl: string): Promise<string | null> {
  try {
    const res = await fetch(articleUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; DailyPaper/1.0)" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const html = await res.text();

    // og:image
    const ogMatch =
      html.match(
        /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
      ) ??
      html.match(
        /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
      );
    if (ogMatch?.[1]) return ogMatch[1];

    // twitter:image
    const twMatch =
      html.match(
        /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
      ) ??
      html.match(
        /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i,
      );
    if (twMatch?.[1]) return twMatch[1];

    return null;
  } catch {
    return null;
  }
}
