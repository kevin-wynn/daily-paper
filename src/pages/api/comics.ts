import type { APIRoute } from "astro";

export interface Comic {
  id: string;
  title: string;
  imageUrl: string;
  alt: string;
  sourceUrl: string;
  sourceName: string;
  date: string;
}

// Comic RSS feeds from comicsrss.com (GoComics-backed)
const COMIC_FEEDS = [
  {
    id: "calvinandhobbes",
    name: "Calvin and Hobbes",
    rssUrl: "https://www.comicsrss.com/rss/calvinandhobbes.rss",
    sourceBase: "https://www.gocomics.com/calvinandhobbes",
  },
  {
    id: "garfield",
    name: "Garfield",
    rssUrl: "https://www.comicsrss.com/rss/garfield.rss",
    sourceBase: "https://www.gocomics.com/garfield",
  },
  {
    id: "pearlsbeforeswine",
    name: "Pearls Before Swine",
    rssUrl: "https://www.comicsrss.com/rss/pearlsbeforeswine.rss",
    sourceBase: "https://www.gocomics.com/pearlsbeforeswine",
  },
  {
    id: "foxtrot",
    name: "FoxTrot",
    rssUrl: "https://www.comicsrss.com/rss/foxtrot.rss",
    sourceBase: "https://www.gocomics.com/foxtrot",
  },
  {
    id: "nonsequitur",
    name: "Non Sequitur",
    rssUrl: "https://www.comicsrss.com/rss/nonsequitur.rss",
    sourceBase: "https://www.gocomics.com/nonsequitur",
  },
  {
    id: "getfuzzy",
    name: "Get Fuzzy",
    rssUrl: "https://www.comicsrss.com/rss/getfuzzy.rss",
    sourceBase: "https://www.gocomics.com/getfuzzy",
  },
  {
    id: "bloomcounty",
    name: "Bloom County",
    rssUrl: "https://www.comicsrss.com/rss/bloomcounty.rss",
    sourceBase: "https://www.gocomics.com/bloomcounty",
  },
  {
    id: "thefarsideofficial",
    name: "The Far Side",
    rssUrl: "https://www.comicsrss.com/rss/thefarsideofficial.rss",
    sourceBase: "https://www.gocomics.com/thefarsideofficial",
  },
];

// Simple in-memory cache (5 min TTL)
let cache: { comics: Comic[]; ts: number } | null = null;
const CACHE_TTL = 5 * 60 * 1000;

async function fetchXkcd(): Promise<Comic | null> {
  try {
    const res = await fetch("https://xkcd.com/info.0.json", {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      num: number;
      title: string;
      img: string;
      alt: string;
      year: string;
      month: string;
      day: string;
    };
    return {
      id: `xkcd-${data.num}`,
      title: `xkcd: ${data.title}`,
      imageUrl: data.img,
      alt: data.alt,
      sourceUrl: `https://xkcd.com/${data.num}/`,
      sourceName: "xkcd",
      date: `${data.year}-${data.month.padStart(2, "0")}-${data.day.padStart(2, "0")}`,
    };
  } catch {
    return null;
  }
}

async function fetchComicRss(feed: (typeof COMIC_FEEDS)[0]): Promise<Comic | null> {
  try {
    const res = await fetch(feed.rssUrl, {
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "DailyPaper/1.0" },
    });
    if (!res.ok) return null;
    const xml = await res.text();

    // Parse first <item> from RSS — extract image from <description> or <media:content>
    const itemMatch = xml.match(/<item>([\s\S]*?)<\/item>/);
    if (!itemMatch) return null;
    const item = itemMatch[1];

    const titleMatch = item.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/) ??
      item.match(/<title>(.*?)<\/title>/);
    const linkMatch = item.match(/<link>(.*?)<\/link>/);
    const dateMatch = item.match(/<pubDate>(.*?)<\/pubDate>/);

    // Image: look in description for <img src="...">
    const descMatch = item.match(/<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/) ??
      item.match(/<description>([\s\S]*?)<\/description>/);
    let imageUrl: string | null = null;
    if (descMatch) {
      const imgMatch = descMatch[1].match(/<img[^>]+src=["']([^"']+)["']/i);
      if (imgMatch) imageUrl = imgMatch[1];
    }
    // Fallback: media:content
    if (!imageUrl) {
      const mediaMatch = item.match(/<media:content[^>]+url=["']([^"']+)["']/);
      if (mediaMatch) imageUrl = mediaMatch[1];
    }
    // Fallback: enclosure
    if (!imageUrl) {
      const encMatch = item.match(/<enclosure[^>]+url=["']([^"']+)["']/);
      if (encMatch) imageUrl = encMatch[1];
    }

    if (!imageUrl) return null;

    const pubDate = dateMatch ? new Date(dateMatch[1]).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);

    return {
      id: `comic-${feed.id}-${pubDate}`,
      title: titleMatch?.[1] ?? feed.name,
      imageUrl,
      alt: feed.name,
      sourceUrl: linkMatch?.[1] ?? feed.sourceBase,
      sourceName: feed.name,
      date: pubDate,
    };
  } catch {
    return null;
  }
}

export const GET: APIRoute = async () => {
  try {
    // Return cached if fresh
    if (cache && Date.now() - cache.ts < CACHE_TTL) {
      return new Response(
        JSON.stringify({ ok: true, comics: cache.comics }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    // Fetch all in parallel
    const results = await Promise.allSettled([
      fetchXkcd(),
      ...COMIC_FEEDS.map((f) => fetchComicRss(f)),
    ]);

    const comics: Comic[] = [];
    for (const r of results) {
      if (r.status === "fulfilled" && r.value) {
        comics.push(r.value);
      }
    }

    // Shuffle so it's not always the same order
    for (let i = comics.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [comics[i], comics[j]] = [comics[j], comics[i]];
    }

    cache = { comics, ts: Date.now() };

    return new Response(
      JSON.stringify({ ok: true, comics }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: (err as Error).message }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
};
