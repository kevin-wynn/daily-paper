import type { APIRoute } from "astro";
import { getDb } from "../../db/getDb";
import { preferences } from "../../db/schema";

export interface QuoteResult {
  symbol: string;
  price: number | null;
  change: number | null;
  changePct: number | null;
  name: string;
}

// 60-second in-memory quote cache
let quoteCache: {
  quotes: QuoteResult[];
  symbols: string[];
  ts: number;
} | null = null;
const QUOTE_TTL = 60_000;

export function bustStockCache() {
  quoteCache = null;
}

async function fetchFinnhub(
  symbol: string,
  apiKey: string,
): Promise<QuoteResult | null> {
  try {
    const res = await fetch(
      `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(6000) },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      c?: number;
      d?: number;
      dp?: number;
      pc?: number;
    };
    if (!json.c || json.c === 0) return null;
    return {
      symbol: symbol.toUpperCase(),
      name: symbol.toUpperCase(),
      price: json.c,
      change: json.d ?? null,
      changePct: json.dp ?? null,
    };
  } catch {
    return null;
  }
}

async function fetchQuotes(
  symbols: string[],
  apiKey: string,
): Promise<QuoteResult[]> {
  if (symbols.length === 0 || !apiKey) return [];
  const results = await Promise.all(
    symbols.map((s) => fetchFinnhub(s, apiKey)),
  );
  return results.filter((r): r is QuoteResult => r !== null);
}

function parseSymbols(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed))
      return parsed.map(String).filter(Boolean).slice(0, 10);
  } catch {
    /* fall through */
  }
  if (raw)
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);
  return [];
}

export const GET: APIRoute = async () => {
  try {
    const db = getDb();
    const prefs = await db.select().from(preferences);
    const symbolsPref = prefs.find((p) => p.key === "setting_stock_symbols");
    const symbols = parseSymbols(symbolsPref?.textValue ?? "");
    const apiKey =
      prefs.find((p) => p.key === "setting_finnhub_api_key")?.textValue ?? "";

    if (symbols.length === 0 || !apiKey) {
      return new Response(
        JSON.stringify({ ok: true, quotes: [], symbols: [] }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    }

    // Return cached quotes if fresh and same symbols
    const symbolKey = symbols.join(",");
    if (
      quoteCache &&
      Date.now() - quoteCache.ts < QUOTE_TTL &&
      quoteCache.symbols.join(",") === symbolKey
    ) {
      return new Response(
        JSON.stringify({ ok: true, quotes: quoteCache.quotes, symbols }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "max-age=60",
          },
        },
      );
    }

    const quotes = await fetchQuotes(symbols, apiKey);
    quoteCache = { quotes, symbols, ts: Date.now() };

    return new Response(JSON.stringify({ ok: true, quotes, symbols }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "max-age=60",
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: (err as Error).message,
        quotes: [],
        symbols: [],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }
};
