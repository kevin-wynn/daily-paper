import { useEffect, useState } from "react";
import type { CategoryId } from "../lib/categories";
import { ALL_CATEGORIES, DEFAULT_ENABLED_CATEGORIES } from "../lib/categories";
import FetchProgress from "./FetchProgress";

interface SourcePref {
  id: string;
  name: string;
  bias: string;
  weight: number;
}

interface CategoryPref {
  category: string;
  weight: number;
}

interface RecentVote {
  articleId: string;
  value: number;
  createdAt: string;
  title: string;
  category: string | null;
  sourceId: string;
}

interface SettingsData {
  settings: {
    totalStories: number;
    perCategory: number;
    stockSymbols: string[];
    finnhubApiKey: string;
    gnewsApiKey: string;
    enabledCategories: CategoryId[];
  };
  tasteProfile: {
    sourcePrefs: SourcePref[];
    categoryPrefs: CategoryPref[];
    totalVotes: number;
    upvotes: number;
    downvotes: number;
  };
  recentVotes: RecentVote[];
}

const BIAS_COLORS: Record<string, string> = {
  left: "bg-blue-700 text-white",
  "center-left": "bg-blue-400 text-white",
  center: "bg-gray-500 text-white",
  "center-right": "bg-red-400 text-white",
  right: "bg-red-700 text-white",
};

function WeightBar({ weight, max = 10 }: { weight: number; max?: number }) {
  const pct = Math.min(Math.abs(weight) / max, 1) * 100;
  const positive = weight >= 0;
  return (
    <div className="flex items-center gap-2 flex-1">
      <div className="flex-1 h-2 bg-gray-200 rounded-none relative overflow-hidden">
        <div
          className={`h-full transition-all ${positive ? "bg-black" : "bg-red-500"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span
        className={`text-xs font-mono w-8 text-right ${positive ? "text-black" : "text-red-600"}`}
      >
        {weight > 0 ? `+${weight.toFixed(1)}` : weight.toFixed(1)}
      </span>
    </div>
  );
}

export default function SettingsPage() {
  const [data, setData] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [totalStories, setTotalStories] = useState(8);
  const [perCategory, setPerCategory] = useState(2);
  const [stockInput, setStockInput] = useState("");
  const [stockSymbols, setStockSymbols] = useState<string[]>([]);
  const [finnhubApiKey, setFinnhubApiKey] = useState("");
  const [gnewsApiKey, setGnewsApiKey] = useState("");
  const [enabledCategories, setEnabledCategories] = useState<CategoryId[]>([
    ...DEFAULT_ENABLED_CATEGORIES,
  ]);
  const [resetting, setResetting] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/settings");
      const d = (await res.json()) as { ok: boolean } & SettingsData;
      if (d.ok) {
        setData(d);
        setTotalStories(d.settings.totalStories);
        setPerCategory(d.settings.perCategory);
        setStockSymbols(d.settings.stockSymbols ?? []);
        setFinnhubApiKey(d.settings.finnhubApiKey ?? "");
        setGnewsApiKey(d.settings.gnewsApiKey ?? "");
        setEnabledCategories(
          d.settings.enabledCategories ?? [...DEFAULT_ENABLED_CATEGORIES],
        );
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleSave() {
    setSaving(true);
    try {
      await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          setting_total_stories: totalStories,
          setting_per_category: perCategory,
          setting_stock_symbols: stockSymbols,
          setting_finnhub_api_key: finnhubApiKey,
          setting_gnews_api_key: gnewsApiKey,
          setting_enabled_categories: enabledCategories,
        }),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function handleResetTaste() {
    if (!confirm("Reset your entire taste profile? This cannot be undone."))
      return;
    setResetting(true);
    try {
      await fetch("/api/settings", { method: "DELETE" });
      await load();
    } finally {
      setResetting(false);
    }
  }

  if (loading) {
    return (
      <div className="text-center py-24">
        <p className="font-serif italic text-gray-400 animate-pulse">
          Preparing the news room…
        </p>
      </div>
    );
  }

  const profile = data?.tasteProfile;
  const maxWeight = Math.max(
    ...(profile?.sourcePrefs.map((s) => Math.abs(s.weight)) ?? [1]),
    ...(profile?.categoryPrefs.map((c) => Math.abs(c.weight)) ?? [1]),
    1,
  );

  const topSources = profile?.sourcePrefs.slice(0, 8) ?? [];
  const bottomSources = [...(profile?.sourcePrefs ?? [])]
    .sort((a, b) => a.weight - b.weight)
    .slice(0, 4);
  const topCats = profile?.categoryPrefs ?? [];

  return (
    <div className="max-w-4xl mx-auto">
      {/* The Wire — fetch news */}
      <div className="mb-8">
        <FetchProgress />
      </div>

      {/* Edition Settings */}
      <section className="border-b-4 border-black pb-8 mb-8">
        <div className="text-xs font-bold uppercase tracking-widest border-b border-black pb-1 mb-3">
          Edition Settings
        </div>
        <p className="text-xs font-serif text-gray-500 italic mb-6">
          An "edition" is one day's newspaper. These settings control how your
          daily edition is assembled — how many stories to include and how much
          variety across topics.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <label className="block font-serif font-bold mb-1">
              Stories per edition
            </label>
            <p className="text-xs text-gray-500 font-serif mb-3">
              How many articles to show on the front page (excluding the
              headline).
            </p>
            <div className="flex items-center gap-4">
              <input
                type="range"
                min={4}
                max={20}
                step={1}
                value={totalStories}
                onChange={(e) => setTotalStories(Number(e.target.value))}
                className="flex-1 accent-black"
              />
              <span className="font-mono font-bold text-lg w-8 text-center">
                {totalStories}
              </span>
            </div>
            <div className="flex justify-between text-[10px] text-gray-400 font-serif mt-1">
              <span>4 (quick scan)</span>
              <span>20 (deep read)</span>
            </div>
          </div>

          <div>
            <label className="block font-serif font-bold mb-1">
              Max stories per category
            </label>
            <p className="text-xs text-gray-500 font-serif mb-3">
              Limits how many articles from the same topic appear (keeps the
              feed diverse).
            </p>
            <div className="flex items-center gap-4">
              <input
                type="range"
                min={1}
                max={5}
                step={1}
                value={perCategory}
                onChange={(e) => setPerCategory(Number(e.target.value))}
                className="flex-1 accent-black"
              />
              <span className="font-mono font-bold text-lg w-8 text-center">
                {perCategory}
              </span>
            </div>
            <div className="flex justify-between text-[10px] text-gray-400 font-serif mt-1">
              <span>1 (max variety)</span>
              <span>5 (go deep)</span>
            </div>
          </div>
        </div>

        {/* Finnhub API Key */}
        <div className="mt-8 pt-6 border-t border-gray-300">
          <label className="block font-serif font-bold mb-1">
            Finnhub API Key{" "}
            <span className="font-normal text-gray-500">
              (for stock ticker)
            </span>
          </label>
          <p className="text-xs text-gray-500 font-serif mb-3">
            Free at{" "}
            <a
              href="https://finnhub.io"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-black"
            >
              finnhub.io
            </a>{" "}
            — no credit card required. 60 requests/min on the free tier.
          </p>
          <input
            type="text"
            value={finnhubApiKey}
            onChange={(e) => setFinnhubApiKey(e.target.value.trim())}
            placeholder="your_finnhub_api_key"
            className="border border-black px-3 py-1.5 font-mono text-sm w-full max-w-sm bg-[#f5f0e8] focus:outline-none focus:ring-1 focus:ring-black"
          />
        </div>

        {/* GNews API Key */}
        <div className="mt-6 pt-6 border-t border-gray-300">
          <label className="block font-serif font-bold mb-1">
            GNews API Key{" "}
            <span className="font-normal text-gray-500">
              (extra news sources)
            </span>
          </label>
          <p className="text-xs text-gray-500 font-serif mb-3">
            Free at{" "}
            <a
              href="https://gnews.io"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-black"
            >
              gnews.io
            </a>{" "}
            — 100 requests/day, no credit card. Supplements RSS feeds with
            articles from Google News across all categories.
          </p>
          <input
            type="text"
            value={gnewsApiKey}
            onChange={(e) => setGnewsApiKey(e.target.value.trim())}
            placeholder="your_gnews_api_key"
            className="border border-black px-3 py-1.5 font-mono text-sm w-full max-w-sm bg-[#f5f0e8] focus:outline-none focus:ring-1 focus:ring-black"
          />
        </div>

        {/* Stock Symbols */}
        <div className="mt-6 pt-6 border-t border-gray-300">
          <label className="block font-serif font-bold mb-1">
            Stock Ticker Symbols
          </label>
          <p className="text-xs text-gray-500 font-serif mb-3">
            Add stock symbols to watch in the masthead (e.g. AAPL, MSFT, TSLA).
            Up to 10. Requires a Finnhub API key above.
          </p>
          <div className="flex gap-2 mb-3">
            <input
              type="text"
              value={stockInput}
              onChange={(e) => setStockInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  const sym = stockInput.trim().replace(/,/g, "");
                  if (
                    sym &&
                    !stockSymbols.includes(sym) &&
                    stockSymbols.length < 10
                  ) {
                    setStockSymbols((s) => [...s, sym]);
                    setStockInput("");
                  }
                }
              }}
              placeholder="AAPL"
              className="border border-black px-3 py-1.5 font-mono text-sm w-32 bg-[#f5f0e8] focus:outline-none focus:ring-1 focus:ring-black"
            />
            <button
              onClick={() => {
                const sym = stockInput.trim().replace(/,/g, "");
                if (
                  sym &&
                  !stockSymbols.includes(sym) &&
                  stockSymbols.length < 10
                ) {
                  setStockSymbols((s) => [...s, sym]);
                  setStockInput("");
                }
              }}
              className="border border-black px-3 py-1.5 text-xs font-bold uppercase tracking-widest hover:bg-black hover:text-white transition-colors"
            >
              Add
            </button>
          </div>
          {stockSymbols.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {stockSymbols.map((sym) => (
                <span
                  key={sym}
                  className="flex items-center gap-1 border border-black px-2 py-0.5 font-mono text-xs"
                >
                  {sym}
                  <button
                    onClick={() =>
                      setStockSymbols((s) => s.filter((x) => x !== sym))
                    }
                    className="ml-1 text-gray-400 hover:text-black"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          {stockSymbols.length === 0 && (
            <p className="text-xs font-serif text-gray-400 italic">
              No symbols added. Ticker will be hidden.
            </p>
          )}
        </div>

        {/* Enabled Categories */}
        <div className="mt-6 pt-6 border-t border-gray-300">
          <label className="block font-serif font-bold mb-1">
            Sections to Show
          </label>
          <p className="text-xs text-gray-500 font-serif mb-4">
            Choose which sections appear in the navigation and on the front
            page. Unchecked categories won't show articles on the home feed.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {ALL_CATEGORIES.map((cat) => {
              const checked = enabledCategories.includes(cat.id as CategoryId);
              return (
                <label
                  key={cat.id}
                  className={`flex items-center gap-2.5 border px-3 py-2 cursor-pointer transition-colors ${
                    checked
                      ? "border-black bg-black/5"
                      : "border-gray-300 hover:border-gray-400"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      setEnabledCategories((prev) =>
                        checked
                          ? prev.filter((c) => c !== cat.id)
                          : [...prev, cat.id as CategoryId],
                      );
                    }}
                    className="accent-black w-4 h-4"
                  />
                  <span className="text-sm font-serif">{cat.label}</span>
                </label>
              );
            })}
          </div>
          {enabledCategories.length === 0 && (
            <p className="text-xs font-serif text-red-600 mt-2">
              At least one category should be enabled.
            </p>
          )}
        </div>

        <div className="mt-6 flex items-center gap-4">
          <button
            onClick={handleSave}
            disabled={saving}
            className="border-2 border-black px-6 py-2 font-bold uppercase tracking-widest text-sm hover:bg-black hover:text-white transition-colors disabled:opacity-50"
          >
            {saving ? "Saving…" : saved ? "✓ Saved" : "Save Edition Settings"}
          </button>
          <p className="text-xs font-serif text-gray-500 italic">
            Changes apply on next page load.
          </p>
        </div>
      </section>

      {/* Taste Profile */}
      <section className="border-b-4 border-black pb-8 mb-8">
        <div className="text-xs font-bold uppercase tracking-widest border-b border-black pb-1 mb-3">
          Your Taste Profile
        </div>
        <p className="text-xs font-serif text-gray-500 italic mb-6">
          As you vote on articles (▲ More like this / ▼ Less like this), the
          paper learns what you enjoy. Think of it as training your personal
          editor.
        </p>

        {/* Vote summary */}
        <div className="grid grid-cols-3 gap-4 mb-8 text-center">
          <div className="border border-black p-4">
            <div className="text-3xl font-black font-mono">
              {profile?.totalVotes ?? 0}
            </div>
            <div className="text-xs font-serif uppercase tracking-widest text-gray-500 mt-1">
              Total Votes
            </div>
          </div>
          <div className="border border-black p-4">
            <div className="text-3xl font-black font-mono text-green-700">
              +{profile?.upvotes ?? 0}
            </div>
            <div className="text-xs font-serif uppercase tracking-widest text-gray-500 mt-1">
              Upvoted
            </div>
          </div>
          <div className="border border-black p-4">
            <div className="text-3xl font-black font-mono text-red-600">
              −{profile?.downvotes ?? 0}
            </div>
            <div className="text-xs font-serif uppercase tracking-widest text-gray-500 mt-1">
              Downvoted
            </div>
          </div>
        </div>

        {profile?.totalVotes === 0 ? (
          <div className="text-center py-8 border border-dashed border-gray-300">
            <p className="font-serif italic text-gray-500">
              No taste data yet. Start voting on articles to build your profile.
            </p>
            <p className="text-xs text-gray-400 font-serif mt-2">
              Use ▲ More like this / ▼ Less like this on any article.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Category preferences */}
            <div>
              <h3 className="font-black text-sm uppercase tracking-widest mb-4 pb-1 border-b border-gray-300">
                Topics You Prefer
              </h3>
              {topCats.length === 0 ? (
                <p className="text-xs font-serif text-gray-400 italic">
                  No category data yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {topCats.map((c) => (
                    <div key={c.category} className="flex items-center gap-3">
                      <span className="text-sm font-serif capitalize w-28 shrink-0">
                        {c.category}
                      </span>
                      <WeightBar weight={c.weight} max={maxWeight} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Source preferences */}
            <div>
              <h3 className="font-black text-sm uppercase tracking-widest mb-4 pb-1 border-b border-gray-300">
                Sources You Engage With
              </h3>
              {topSources.length === 0 ? (
                <p className="text-xs font-serif text-gray-400 italic">
                  No source data yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {topSources.map((s) => (
                    <div key={s.id} className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 w-36 shrink-0">
                        <span
                          className={`text-[9px] font-bold px-1 py-0.5 uppercase ${BIAS_COLORS[s.bias] ?? "bg-gray-400 text-white"}`}
                        >
                          {s.bias}
                        </span>
                        <span className="text-xs font-serif truncate">
                          {s.name}
                        </span>
                      </div>
                      <WeightBar weight={s.weight} max={maxWeight} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Bias distribution */}
        {(profile?.totalVotes ?? 0) > 0 &&
          (() => {
            const biasWeights: Record<string, number> = {};
            for (const s of profile?.sourcePrefs ?? []) {
              biasWeights[s.bias] = (biasWeights[s.bias] ?? 0) + s.weight;
            }
            const biasEntries = Object.entries(biasWeights).filter(
              ([, v]) => v !== 0,
            );
            if (biasEntries.length === 0) return null;
            const maxBias = Math.max(
              ...biasEntries.map(([, v]) => Math.abs(v)),
            );
            return (
              <div className="mt-8 pt-6 border-t border-gray-300">
                <h3 className="font-black text-sm uppercase tracking-widest mb-4 pb-1 border-b border-gray-300">
                  Your Political Lean (based on votes)
                </h3>
                <div className="space-y-2">
                  {biasEntries
                    .sort((a, b) => b[1] - a[1])
                    .map(([bias, weight]) => (
                      <div key={bias} className="flex items-center gap-3">
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 uppercase w-24 text-center ${BIAS_COLORS[bias] ?? "bg-gray-400 text-white"}`}
                        >
                          {bias}
                        </span>
                        <WeightBar weight={weight} max={maxBias} />
                      </div>
                    ))}
                </div>
                <p className="text-[10px] font-serif text-gray-400 italic mt-3">
                  This reflects which sources you've upvoted — not an editorial
                  judgment.
                </p>
              </div>
            );
          })()}
      </section>

      {/* Recent votes */}
      {(data?.recentVotes?.length ?? 0) > 0 && (
        <section className="border-b-4 border-black pb-8 mb-8">
          <div className="text-xs font-bold uppercase tracking-widest border-b border-black pb-1 mb-4">
            Recent Votes
          </div>
          <div className="space-y-2">
            {data!.recentVotes.map((v) => (
              <div
                key={v.articleId}
                className="flex items-start gap-3 py-2 border-b border-gray-200"
              >
                <span
                  className={`text-xs font-bold mt-0.5 shrink-0 ${v.value === 1 ? "text-green-700" : "text-red-600"}`}
                >
                  {v.value === 1 ? "▲" : "▼"}
                </span>
                <div>
                  <p className="text-sm font-serif leading-snug">{v.title}</p>
                  <span className="text-[10px] text-gray-400 font-serif capitalize">
                    {v.category ?? "general"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Reset */}
      <section className="pb-8">
        <div className="text-xs font-bold uppercase tracking-widest border-b border-black pb-1 mb-4">
          Reset
        </div>
        <p className="font-serif text-sm text-gray-600 mb-4">
          Clear your taste profile and start fresh. Your personal editor forgets
          everything — edition settings are preserved.
        </p>
        <button
          onClick={handleResetTaste}
          disabled={resetting}
          className="border-2 border-red-600 text-red-600 px-6 py-2 font-bold uppercase tracking-widest text-sm hover:bg-red-600 hover:text-white transition-colors disabled:opacity-50"
        >
          {resetting ? "Resetting…" : "Reset Taste Profile"}
        </button>
      </section>
    </div>
  );
}
