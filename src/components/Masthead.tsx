import { useEffect, useState } from "react";
import {
  ALL_CATEGORIES,
  DEFAULT_ENABLED_CATEGORIES,
  type CategoryId,
} from "../lib/categories";

interface WeatherData {
  temp: number;
  unit: string;
  condition: string;
  wind: number;
  windUnit: string;
}

interface StockQuote {
  symbol: string;
  price: number | null;
  change: number | null;
  changePct: number | null;
}

function formatDate(d: Date): string {
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatEdition(edition: string): string {
  const [y, m, d] = edition.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function StockTicker({ quotes }: { quotes: StockQuote[] }) {
  if (quotes.length === 0) return null;
  return (
    <div className="border-b border-black py-0.5 overflow-hidden">
      <div className="flex items-center gap-6 text-[10px] font-mono overflow-x-auto scrollbar-none whitespace-nowrap px-2">
        {quotes.map((q) => {
          const up = (q.change ?? 0) >= 0;
          return (
            <span key={q.symbol} className="flex items-center gap-1.5 shrink-0">
              <span className="font-bold uppercase">{q.symbol}</span>
              {q.price != null && <span>${q.price.toFixed(2)}</span>}
              {q.changePct != null && (
                <span className={up ? "text-green-700" : "text-red-600"}>
                  {up ? "▲" : "▼"} {Math.abs(q.changePct).toFixed(2)}%
                </span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export default function Masthead({ edition }: { edition: string }) {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [city, setCity] = useState("New York");
  const [stocks, setStocks] = useState<StockQuote[]>([]);
  const [enabledCategories, setEnabledCategories] = useState<CategoryId[]>([
    ...DEFAULT_ENABLED_CATEGORIES,
  ]);

  useEffect(() => {
    function loadCategories() {
      fetch("/api/settings")
        .then((r) => r.json())
        .then((data: any) => {
          if (data.ok && Array.isArray(data.settings?.enabledCategories)) {
            setEnabledCategories(data.settings.enabledCategories);
          }
        })
        .catch(() => {});
    }
    loadCategories();
    function onVisible() {
      if (document.visibilityState === "visible") loadCategories();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      fetchWeather(40.7128, -74.006, "New York");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => fetchWeather(pos.coords.latitude, pos.coords.longitude),
      () => fetchWeather(40.7128, -74.006, "New York"),
    );
  }, []);

  useEffect(() => {
    function loadStocks() {
      fetch("/api/stocks")
        .then((r) => r.json())
        .then((data) => {
          const d = data as { ok: boolean; quotes: StockQuote[] };
          if (d.ok) setStocks(d.quotes.length > 0 ? d.quotes : []);
        })
        .catch(() => {});
    }

    loadStocks();

    // Re-fetch when tab regains focus (e.g. returning from /settings)
    function onVisible() {
      if (document.visibilityState === "visible") loadStocks();
    }
    document.addEventListener("visibilitychange", onVisible);

    // Also poll every 60s to keep quotes fresh
    const interval = setInterval(loadStocks, 60_000);

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(interval);
    };
  }, []);

  async function fetchWeather(lat: number, lon: number, fallbackCity?: string) {
    try {
      const res = await fetch(`/api/weather?lat=${lat}&lon=${lon}`);
      const data = (await res.json()) as WeatherData & { ok: boolean };
      if (data.ok) setWeather(data);
      if (fallbackCity) setCity(fallbackCity);
      else {
        try {
          const geo = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`,
          );
          const geoData = (await geo.json()) as {
            address?: { city?: string; town?: string; village?: string };
          };
          setCity(
            geoData.address?.city ??
              geoData.address?.town ??
              geoData.address?.village ??
              "Your City",
          );
        } catch {
          setCity("Your City");
        }
      }
    } catch {
      // silent
    }
  }

  const isToday = edition === new Date().toISOString().slice(0, 10);
  const displayDate = isToday ? formatDate(new Date()) : formatEdition(edition);
  const editionLabel = isToday ? "Today's Edition" : "Archive Edition";

  return (
    <header className="border-b-4 border-black pb-0 mb-0">
      {/* Top bar: edition label | date | weather + settings */}
      <div className="flex items-center justify-between text-xs font-serif border-b border-black pb-1 mb-3 px-1">
        <span className="italic">{editionLabel}</span>
        <span>{displayDate}</span>
        <span className="flex items-center gap-1">
          {weather ? (
            <>
              <span>{city}</span>
              <span className="mx-1">·</span>
              <span>{weather.condition}</span>
              <span className="mx-1">·</span>
              <span className="font-bold">
                {weather.temp}
                {weather.unit}
              </span>
              <span className="mx-1">·</span>
              <span>
                Wind {weather.wind} {weather.windUnit}
              </span>
            </>
          ) : (
            <span className="italic text-gray-400">Loading weather…</span>
          )}
          <span className="mx-1">·</span>
          <a
            href="/settings"
            className="hover:underline font-bold uppercase tracking-widest"
          >
            News Room
          </a>
        </span>
      </div>

      {/* Stock ticker (only shown if symbols configured) */}
      <StockTicker quotes={stocks} />

      {/* Masthead title */}
      <div className="text-center py-2">
        <a href="/" className="block hover:opacity-90 transition-opacity">
          <h1
            className="text-6xl md:text-8xl leading-none tracking-tight"
            style={{
              fontFamily: "'UnifrakturMaguntia', 'MedievalSharp', serif",
            }}
          >
            The Daily Paper
          </h1>
        </a>
        <div className="flex items-center justify-center gap-4 mt-2 text-xs font-serif uppercase tracking-widest">
          <span>Est. {new Date().getFullYear()}</span>
          <span>✦</span>
          <span>All The News That's Fit To Read</span>
          <span>✦</span>
          <span>Vol. I, No. {getDayOfYear()}</span>
        </div>
      </div>

      {/* Section nav */}
      <div className="mt-3 border-t-2 border-b border-black py-1">
        <div className="flex justify-center items-center gap-x-2 gap-y-0.5 text-xs font-serif uppercase tracking-widest flex-wrap leading-relaxed px-2">
          <a href="/" className="hover:underline font-bold">
            Front Page
          </a>
          {ALL_CATEGORIES.filter((c) =>
            enabledCategories.includes(c.id as CategoryId),
          ).map((cat) => (
            <span key={cat.id} className="flex items-center gap-2">
              <span className="text-gray-400">·</span>
              <a href={cat.path} className="hover:underline">
                {cat.label}
              </a>
            </span>
          ))}
        </div>
      </div>
    </header>
  );
}

function getDayOfYear(): number {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const diff = now.getTime() - start.getTime();
  return Math.floor(diff / 86_400_000);
}
