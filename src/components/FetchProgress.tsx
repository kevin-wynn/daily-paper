import { useEffect, useRef, useState } from "react";

interface SourceProgress {
  id: string;
  name: string;
  category: string;
  status: "pending" | "fetching" | "done" | "error";
  articlesFound: number;
  error?: string;
}

interface FetchJobState {
  phase: "idle" | "sources" | "enriching" | "gnews" | "headline" | "done";
  phaseLabel: string;
  sourcesTotal: number;
  sourcesDone: number;
  enrichTotal: number;
  enrichDone: number;
  totalInserted: number;
  totalErrors: number;
  sources: SourceProgress[];
  startedAt: number;
  finishedAt?: number;
}

const CATEGORY_ORDER = [
  "general",
  "politics",
  "tech",
  "international",
  "entertainment",
  "sports",
  "science",
  "health",
  "business",
  "music",
];

const CATEGORY_LABELS: Record<string, string> = {
  general: "General",
  politics: "Politics",
  tech: "Technology",
  international: "International",
  entertainment: "Entertainment",
  sports: "Sports",
  science: "Science",
  health: "Health",
  business: "Business",
  music: "Music",
};

function SourceStatus({ status }: { status: SourceProgress["status"] }) {
  if (status === "pending") return <span className="text-gray-300">○</span>;
  if (status === "fetching")
    return <span className="text-black animate-pulse">◉</span>;
  if (status === "done") return <span className="text-black">●</span>;
  return <span className="text-red-500">✕</span>;
}

export default function FetchProgress() {
  const [state, setState] = useState<FetchJobState | null>(null);
  const [running, setRunning] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);

  function startListening() {
    if (eventSourceRef.current) eventSourceRef.current.close();
    const es = new EventSource("/api/fetch-news");
    eventSourceRef.current = es;
    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as FetchJobState;
        setState(data);
        if (data.phase === "done") {
          setRunning(false);
          es.close();
        }
      } catch {}
    };
    es.onerror = () => {
      es.close();
      setRunning(false);
    };
  }

  async function handleStart() {
    setRunning(true);
    setExpanded(true);
    await fetch("/api/fetch-news", { method: "POST" });
    setTimeout(startListening, 300);
  }

  useEffect(() => {
    return () => {
      eventSourceRef.current?.close();
    };
  }, []);

  const phasePct =
    state?.phase === "sources" && state.sourcesTotal > 0
      ? (state.sourcesDone / state.sourcesTotal) * 100
      : state?.phase === "enriching" && state.enrichTotal > 0
        ? (state.enrichDone / state.enrichTotal) * 100
        : state?.phase === "done"
          ? 100
          : 0;

  const elapsed = state?.startedAt
    ? ((state.finishedAt ?? Date.now()) - state.startedAt) / 1000
    : 0;

  // Group sources by category, ordered
  const byCategory = new Map<string, SourceProgress[]>();
  for (const s of state?.sources ?? []) {
    const list = byCategory.get(s.category) ?? [];
    list.push(s);
    byCategory.set(s.category, list);
  }
  const sortedCategories = CATEGORY_ORDER.filter((c) => byCategory.has(c));
  // Add any categories not in our predefined order
  for (const c of byCategory.keys()) {
    if (!sortedCategories.includes(c)) sortedCategories.push(c);
  }

  const serif = { fontFamily: "Georgia, 'Times New Roman', serif" };

  return (
    <section className="border-b-4 border-black pb-8">
      {/* Section header — matches other settings sections */}
      <div className="flex items-center justify-between border-b border-black pb-1 mb-5">
        <span className="text-xs font-bold uppercase tracking-widest">
          The Wire
        </span>
        <div className="flex items-center gap-3">
          {state && state.phase !== "done" && state.phase !== "idle" && (
            <span className="text-[10px] italic text-gray-500" style={serif}>
              {state.phaseLabel}
            </span>
          )}
          {state?.phase === "done" && (
            <span className="text-[10px] italic text-gray-500" style={serif}>
              {state.totalInserted} articles collected in {elapsed.toFixed(0)}s
            </span>
          )}
          {state && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="text-[10px] font-serif text-gray-400 hover:text-black"
            >
              {expanded ? "▲ Collapse" : "▼ Details"}
            </button>
          )}
        </div>
      </div>

      {/* Helper text */}
      <p className="text-xs font-serif text-gray-500 italic mb-4">
        "Checking the wire" means pulling the latest stories from news services
        — just like old newsrooms checked the AP wire for breaking news. Hit the
        button below to fetch fresh articles from all your sources.
      </p>

      {/* Action row */}
      <div className="flex items-center gap-6 mb-5">
        {!running ? (
          <button
            onClick={handleStart}
            className="border-2 border-black px-6 py-2 font-bold uppercase tracking-widest text-sm hover:bg-black hover:text-white transition-colors"
          >
            {state?.phase === "done" ? "↻ Check Again" : "Check the Wire"}
          </button>
        ) : (
          <button
            disabled
            className="border-2 border-black px-6 py-2 font-bold uppercase tracking-widest text-sm opacity-50 cursor-not-allowed"
          >
            Checking the wire…
          </button>
        )}

        {/* Stats — only show when we have data */}
        {state && state.phase !== "idle" && (
          <div className="flex items-center gap-5 text-center">
            <div>
              <div className="text-xl font-black" style={serif}>
                {state.totalInserted}
              </div>
              <div className="text-[9px] uppercase tracking-widest text-gray-400 font-serif">
                Articles
              </div>
            </div>
            <div className="w-px h-8 bg-gray-300" />
            <div>
              <div className="text-xl font-black" style={serif}>
                {state.sourcesDone}
                <span className="text-gray-400 font-normal text-sm">
                  /{state.sourcesTotal}
                </span>
              </div>
              <div className="text-[9px] uppercase tracking-widest text-gray-400 font-serif">
                Sources
              </div>
            </div>
            {(state.phase === "enriching" || state.phase === "done") &&
              state.enrichTotal > 0 && (
                <>
                  <div className="w-px h-8 bg-gray-300" />
                  <div>
                    <div className="text-xl font-black" style={serif}>
                      {state.enrichDone}
                      <span className="text-gray-400 font-normal text-sm">
                        /{state.enrichTotal}
                      </span>
                    </div>
                    <div className="text-[9px] uppercase tracking-widest text-gray-400 font-serif">
                      Enriched
                    </div>
                  </div>
                </>
              )}
            {state.totalErrors > 0 && (
              <>
                <div className="w-px h-8 bg-gray-300" />
                <div>
                  <div
                    className="text-xl font-black text-red-600"
                    style={serif}
                  >
                    {state.totalErrors}
                  </div>
                  <div className="text-[9px] uppercase tracking-widest text-gray-400 font-serif">
                    Errors
                  </div>
                </div>
              </>
            )}
            {elapsed > 0 && (
              <>
                <div className="w-px h-8 bg-gray-300" />
                <div>
                  <div className="text-xl font-black" style={serif}>
                    {elapsed.toFixed(0)}
                    <span className="text-gray-400 font-normal text-sm">s</span>
                  </div>
                  <div className="text-[9px] uppercase tracking-widest text-gray-400 font-serif">
                    Elapsed
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Progress bar */}
      {state && state.phase !== "idle" && state.phase !== "done" && (
        <div className="h-0.5 bg-gray-200 mb-5">
          <div
            className="h-full bg-black transition-all duration-300"
            style={{ width: `${phasePct}%` }}
          />
        </div>
      )}

      {/* Expanded: sources by category */}
      {expanded && state && (
        <div className="space-y-4">
          {sortedCategories.map((cat) => {
            const srcs = byCategory.get(cat) ?? [];
            const done = srcs.filter(
              (s) => s.status === "done" || s.status === "error",
            ).length;
            const total = srcs.length;
            const totalArticles = srcs.reduce(
              (sum, s) => sum + s.articlesFound,
              0,
            );
            const allDone = done === total;

            return (
              <div key={cat} className="border-b border-gray-200 pb-3">
                {/* Category header */}
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-xs font-black uppercase tracking-widest"
                      style={serif}
                    >
                      {CATEGORY_LABELS[cat] ?? cat}
                    </span>
                    {!allDone && total > 0 && (
                      <span className="text-[9px] text-gray-400 font-serif">
                        {done}/{total}
                      </span>
                    )}
                  </div>
                  {totalArticles > 0 && (
                    <span className="text-[10px] font-serif text-gray-500 italic">
                      {totalArticles}{" "}
                      {totalArticles === 1 ? "article" : "articles"}
                    </span>
                  )}
                </div>
                {/* Sources list */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-4 gap-y-1">
                  {srcs.map((s) => (
                    <div key={s.id} className="flex items-center gap-1.5">
                      <span className="text-[10px] shrink-0">
                        <SourceStatus status={s.status} />
                      </span>
                      <span
                        className={`text-[11px] truncate ${
                          s.status === "error"
                            ? "text-red-500 line-through"
                            : s.status === "done"
                              ? "text-gray-800"
                              : s.status === "fetching"
                                ? "text-black font-bold"
                                : "text-gray-400"
                        }`}
                        style={serif}
                      >
                        {s.name}
                      </span>
                      {s.status === "done" && s.articlesFound > 0 && (
                        <span className="text-[9px] text-gray-400 font-serif">
                          +{s.articlesFound}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
