import { useCallback, useEffect, useRef, useState } from "react";
import BiasTag from "./BiasTag";
import ComicStrip from "./ComicStrip";

interface Article {
  id: string;
  title: string;
  description: string | null;
  url: string;
  imageUrl: string | null;
  author: string | null;
  publishedAt: string;
  edition: string;
  isHeadline: boolean;
  category: string | null;
  score: number;
  personalScore: number;
  sourceName: string | null;
  sourceBias: string | null;
  voteSum: number;
  sourceId: string;
}

interface VoteState {
  [articleId: string]: 1 | -1 | 0;
}

const CATEGORY_COLORS: Record<string, string> = {
  general: "bg-gray-700",
  politics: "bg-indigo-700",
  tech: "bg-cyan-700",
  international: "bg-emerald-700",
  entertainment: "bg-pink-600",
  sports: "bg-orange-600",
  science: "bg-violet-700",
  health: "bg-teal-600",
  business: "bg-amber-700",
  music: "bg-rose-600",
};

function cleanExcerpt(text: string | null, maxSentences = 3): string {
  if (!text) return "";
  // Strip HTML tags, entities, and normalize whitespace
  let plain = text
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  // Kill common RSS junk patterns (orphan initials, "Continue reading", "Read more", etc.)
  plain = plain
    .replace(/\s*Continue reading[.\s]*$/i, "")
    .replace(/\s*Read more[.\s]*$/i, "")
    .replace(/\s*\[…\]\s*$/i, "")
    .replace(/\s*…\s*$/i, "…")
    .trim();
  if (plain.length < 20) return "";
  // Split into sentences — only keep ones that are at least 15 chars (filters orphan fragments)
  const sentences = (plain.match(/[^.!?]+[.!?]+(?:\s|$)/g) ?? []).filter(
    (s) => s.trim().length >= 15,
  );
  if (sentences.length === 0) {
    // No clean sentences — use the whole thing if it's decent length, else nothing
    return plain.length >= 40
      ? plain.slice(0, 280) + (plain.length > 280 ? "…" : "")
      : "";
  }
  return sentences.slice(0, maxSentences).join(" ").trim();
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const h = Math.floor(diff / 3_600_000);
  const m = Math.floor(diff / 60_000);
  if (h >= 24) return `${Math.floor(h / 24)}d ago`;
  if (h >= 1) return `${h}h ago`;
  if (m >= 1) return `${m}m ago`;
  return "just now";
}

function formatPublished(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function HeadlineArticle({
  article,
  onVote,
  userVote,
}: {
  article: Article;
  onVote: (id: string, value: 1 | -1) => void;
  userVote: 1 | -1 | 0;
}) {
  const [wide, setWide] = useState<boolean | null>(null);

  function handleImageLoad(e: React.SyntheticEvent<HTMLImageElement>) {
    const img = e.currentTarget;
    // Wide = aspect ratio > 1.4 (landscape-ish) → full-width hero
    // Narrow = portrait or square → side-by-side
    setWide(img.naturalWidth / img.naturalHeight > 1.4);
  }

  const catColor =
    CATEGORY_COLORS[article.category ?? "general"] ?? "bg-gray-700";
  const meta = (
    <div className="flex items-center gap-2 mb-2">
      <span
        className={`text-[9px] font-bold uppercase tracking-wider text-white px-1.5 py-0.5 ${catColor}`}
      >
        {article.category ?? "News"}
      </span>
      {article.sourceBias && <BiasTag bias={article.sourceBias} />}
      <span className="text-xs text-gray-500 font-serif">
        {article.sourceName}
      </span>
      <span className="text-xs text-gray-400 font-serif ml-auto">
        {formatPublished(article.publishedAt)} · {timeAgo(article.publishedAt)}
      </span>
    </div>
  );

  const headline = (
    <a href={`/article/${article.id}`} className="group block">
      <h2
        className="font-black leading-tight group-hover:underline"
        style={{
          fontFamily: "Georgia, 'Times New Roman', serif",
          fontSize: "clamp(1.75rem, 4vw, 3rem)",
        }}
      >
        {article.title}
      </h2>
    </a>
  );

  const excerptText = cleanExcerpt(article.description, 3);
  const description = excerptText && (
    <p className="text-base font-serif leading-relaxed text-gray-800 mt-3">
      {excerptText}
    </p>
  );

  const votes = (
    <div className="flex items-center gap-4 mt-3">
      {article.author && (
        <span className="text-xs font-serif italic text-gray-500">
          By {article.author}
        </span>
      )}
      <VoteButtons
        articleId={article.id}
        voteSum={article.voteSum}
        onVote={onVote}
        userVote={userVote}
      />
    </div>
  );

  // Hidden preload image to detect dimensions before deciding layout
  const preloadImg = article.imageUrl && wide === null && (
    <img
      src={article.imageUrl}
      alt=""
      className="absolute opacity-0 pointer-events-none w-0 h-0"
      onLoad={handleImageLoad}
      onError={() => setWide(false)}
    />
  );

  // Wide landscape image → full-width hero above text
  if (!article.imageUrl || wide === true) {
    return (
      <article className="border-b-4 border-black pb-6 mb-6">
        {preloadImg}
        {meta}
        {headline}
        {article.imageUrl && wide === true && (
          <div className="mt-4 mb-4 bg-[#e8e3db] border border-gray-300 overflow-hidden">
            <img
              src={article.imageUrl}
              alt={article.title}
              className="w-full max-h-120 object-cover block"
              onError={(e) => {
                (e.target as HTMLImageElement).parentElement!.style.display =
                  "none";
              }}
            />
          </div>
        )}
        {description}
        {votes}
      </article>
    );
  }

  // Portrait / square image → side-by-side layout
  // Alternate image side based on article id (odd/even) for visual variety
  const imgLeft = parseInt(article.id.slice(-1), 16) % 2 === 0;

  return (
    <article className="border-b-4 border-black pb-6 mb-6">
      {preloadImg}
      {meta}
      <div
        className={`flex flex-col md:flex-row gap-6 mt-2 ${imgLeft ? "" : "md:flex-row-reverse"}`}
      >
        {/* Image column */}
        <div className="md:w-2/5 shrink-0">
          <div className="bg-[#e8e3db] border border-gray-300 overflow-hidden h-full">
            <img
              src={article.imageUrl}
              alt={article.title}
              className="w-full h-full object-cover block max-h-80 md:max-h-none"
              style={{ minHeight: "200px" }}
              onError={(e) => {
                (e.target as HTMLImageElement).parentElement!.style.display =
                  "none";
              }}
            />
          </div>
        </div>
        {/* Text column */}
        <div className="flex-1 flex flex-col justify-between">
          <div>
            {headline}
            {description}
          </div>
          {votes}
        </div>
      </div>
    </article>
  );
}

function ArticleCard({
  article,
  onVote,
  userVote,
  imageSize = "none",
  dropCap = false,
}: {
  article: Article;
  onVote: (id: string, value: 1 | -1) => void;
  userVote: 1 | -1 | 0;
  imageSize?: "large" | "medium" | "thumb" | "none";
  dropCap?: boolean;
}) {
  const serif = { fontFamily: "Georgia, 'Times New Roman', serif" };
  const imgH =
    imageSize === "large"
      ? "max-h-56"
      : imageSize === "medium"
        ? "max-h-40"
        : "max-h-28";
  const hasImage = imageSize !== "none" && article.imageUrl;
  const excerpt = cleanExcerpt(
    article.description,
    imageSize === "large" ? 3 : 2,
  );

  // Thumbnail layout: small image floated left with headline beside it
  if (imageSize === "thumb" && article.imageUrl) {
    return (
      <article className="border-b border-gray-300 pb-3 mb-3">
        <div className="flex items-center gap-1 mb-1">
          <span
            className={`text-[8px] font-bold uppercase tracking-wider text-white px-1 py-px ${CATEGORY_COLORS[article.category ?? "general"] ?? "bg-gray-600"}`}
          >
            {article.category ?? "news"}
          </span>
          {article.sourceBias && <BiasTag bias={article.sourceBias} />}
          <span className="text-[9px] text-gray-500 font-serif uppercase tracking-wide">
            {article.sourceName}
          </span>
          <span className="text-[9px] text-gray-400 font-serif ml-auto">
            {formatPublished(article.publishedAt)} ·{" "}
            {timeAgo(article.publishedAt)}
          </span>
        </div>
        <div className="flex gap-3">
          <a
            href={`/article/${article.id}`}
            className="shrink-0 block w-24 h-20 bg-[#e8e3db] border border-gray-300 overflow-hidden"
          >
            <img
              src={article.imageUrl}
              alt=""
              className="w-full h-full object-cover block"
              onError={(e) => {
                (e.target as HTMLImageElement).parentElement!.style.display =
                  "none";
              }}
            />
          </a>
          <div className="flex-1 min-w-0">
            <a href={`/article/${article.id}`} className="group block">
              <h4
                className="text-sm font-bold leading-snug group-hover:underline"
                style={serif}
              >
                {article.title}
              </h4>
            </a>
            {excerpt && (
              <p
                className="text-[12px] text-gray-600 leading-snug mt-1 line-clamp-2"
                style={serif}
              >
                {excerpt}
              </p>
            )}
          </div>
        </div>
        <VoteButtons
          articleId={article.id}
          voteSum={article.voteSum}
          onVote={onVote}
          userVote={userVote}
        />
      </article>
    );
  }

  return (
    <article className="border-b border-gray-300 pb-4 mb-4">
      {/* Source row */}
      <div className="flex items-center gap-1.5 mb-1">
        <span
          className={`text-[8px] font-bold uppercase tracking-wider text-white px-1 py-px ${CATEGORY_COLORS[article.category ?? "general"] ?? "bg-gray-600"}`}
        >
          {article.category ?? "news"}
        </span>
        {article.sourceBias && <BiasTag bias={article.sourceBias} />}
        <span className="text-[10px] text-gray-500 font-serif uppercase tracking-wide">
          {article.sourceName}
        </span>
        <span className="text-[10px] text-gray-400 font-serif ml-auto">
          {formatPublished(article.publishedAt)} ·{" "}
          {timeAgo(article.publishedAt)}
        </span>
      </div>

      {/* Image */}
      {hasImage && (
        <a href={`/article/${article.id}`} className="block mb-2.5">
          <div className="bg-[#e8e3db] border border-gray-300 overflow-hidden">
            <img
              src={article.imageUrl!}
              alt={article.title}
              className={`w-full ${imgH} object-cover block`}
              onError={(e) => {
                (e.target as HTMLImageElement).parentElement!.style.display =
                  "none";
              }}
            />
          </div>
        </a>
      )}

      {/* Headline */}
      <a href={`/article/${article.id}`} className="group block mb-1.5">
        <h3
          className={`font-black leading-tight group-hover:underline ${hasImage && imageSize === "large" ? "text-lg md:text-xl" : "text-base md:text-lg"}`}
          style={serif}
        >
          {article.title}
        </h3>
      </a>

      {/* Body text */}
      {excerpt && (
        <p
          className="text-[13px] text-gray-800 leading-relaxed mb-2"
          style={serif}
        >
          {dropCap && excerpt.length > 0 && (
            <span
              className="float-left font-black mr-1 mt-0.5"
              style={{ ...serif, fontSize: "3.2em", lineHeight: "0.78" }}
            >
              {excerpt[0]}
            </span>
          )}
          {dropCap ? excerpt.slice(1) : excerpt}
        </p>
      )}

      {/* Author */}
      {article.author && (
        <p className="text-[10px] font-serif italic text-gray-500 mb-1.5">
          By {article.author}
        </p>
      )}

      <VoteButtons
        articleId={article.id}
        voteSum={article.voteSum}
        onVote={onVote}
        userVote={userVote}
      />
    </article>
  );
}

function VoteButtons({
  articleId,
  voteSum,
  onVote,
  userVote,
}: {
  articleId: string;
  voteSum: number;
  onVote: (id: string, value: 1 | -1) => void;
  userVote: 1 | -1 | 0;
}) {
  return (
    <div className="flex items-center gap-2 mt-1">
      <button
        onClick={() => onVote(articleId, 1)}
        className={`text-xs px-2 py-0.5 border rounded transition-colors ${
          userVote === 1
            ? "bg-black text-white border-black"
            : "border-gray-400 text-gray-500 hover:border-black hover:text-black"
        }`}
        title="More like this"
      >
        ▲ More like this
      </button>
      <button
        onClick={() => onVote(articleId, -1)}
        className={`text-xs px-2 py-0.5 border rounded transition-colors ${
          userVote === -1
            ? "bg-gray-700 text-white border-gray-700"
            : "border-gray-400 text-gray-500 hover:border-black hover:text-black"
        }`}
        title="Less like this"
      >
        ▼ Less like this
      </button>
      {voteSum !== 0 && (
        <span
          className={`text-[10px] font-mono ${voteSum > 0 ? "text-green-700" : "text-red-600"}`}
        >
          {voteSum > 0 ? `+${voteSum}` : voteSum}
        </span>
      )}
    </div>
  );
}

function EmptyState({ fetching }: { fetching: boolean }) {
  return (
    <div className="text-center py-24 border-y border-gray-300">
      <p className="font-serif text-2xl italic text-gray-500 mb-2">
        No news yet for this edition.
      </p>
      {fetching ? (
        <p className="font-serif text-sm italic text-gray-500">
          <span className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-pulse mr-2 align-middle" />
          The presses are running — stories arriving shortly…
        </p>
      ) : (
        <>
          <p className="font-serif text-sm text-gray-400 mb-6">
            The presses are idle. Head to the News Room to check the wire.
          </p>
          <a
            href="/settings"
            className="border-2 border-black px-6 py-2 font-bold uppercase tracking-widest text-sm hover:bg-black hover:text-white transition-colors inline-block"
          >
            Go to News Room
          </a>
        </>
      )}
    </div>
  );
}

export default function ArticleFeed({ edition }: { edition: string }) {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [votes, setVotes] = useState<VoteState>({});
  const [jobMessage, setJobMessage] = useState<string | null>(null);

  const loadArticles = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch(`/api/articles?edition=${edition}`);
        const data = (await res.json()) as { ok: boolean; articles: Article[] };
        if (data.ok) setArticles(data.articles);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [edition],
  );

  // Use refs to avoid stale closures in SSE/interval callbacks
  const fetchingRef = useRef(false);
  const lastSeenFinish = useRef<number>(0);

  // Poll for fetch job status so we detect fetches triggered from the News Room
  useEffect(() => {
    loadArticles();
    let poll: ReturnType<typeof setInterval> | null = null;
    let es: EventSource | null = null;
    let closed = false;

    function startPolling() {
      if (!poll) {
        poll = setInterval(() => loadArticles(true), 3000);
      }
    }

    function stopPolling() {
      if (poll) {
        clearInterval(poll);
        poll = null;
      }
    }

    function connectSSE() {
      if (closed) return;
      // Close any previous connection
      if (es) {
        try {
          es.close();
        } catch {}
      }
      es = new EventSource("/api/fetch-news");
      es.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data.phase && data.phase !== "done" && data.phase !== "idle") {
            // Job is actively running
            if (!fetchingRef.current) {
              fetchingRef.current = true;
              setFetching(true);
              setJobMessage(
                "The presses are running — check the News Room for progress",
              );
              startPolling();
            }
          } else if (data.phase === "done") {
            const finishedAt = data.finishedAt ?? 0;
            // Only reload if this is a NEW completion we haven't seen
            if (finishedAt > lastSeenFinish.current) {
              lastSeenFinish.current = finishedAt;
              stopPolling();
              loadArticles(true).finally(() => {
                fetchingRef.current = false;
                setFetching(false);
                setJobMessage(null);
              });
            }
            es?.close();
          } else {
            // idle — nothing happening, close
            es?.close();
          }
        } catch {
          es?.close();
        }
      };
      es.onerror = () => {
        es?.close();
      };
    }

    connectSSE();
    // Periodically re-check for new jobs started externally (every 5s)
    const recheckInterval = setInterval(() => {
      if (!fetchingRef.current) connectSSE();
    }, 5000);

    return () => {
      closed = true;
      if (es) {
        try {
          es.close();
        } catch {}
      }
      stopPolling();
      clearInterval(recheckInterval);
    };
  }, [loadArticles]);

  async function handleVote(articleId: string, value: 1 | -1) {
    const current = votes[articleId] ?? 0;
    if (current === value) return; // already voted this way

    setVotes((v) => ({ ...v, [articleId]: value }));
    setArticles((prev) =>
      prev.map((a) =>
        a.id === articleId ? { ...a, voteSum: a.voteSum - current + value } : a,
      ),
    );

    await fetch("/api/vote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ articleId, value }),
    });
  }

  const headline = articles.find((a) => a.isHeadline);
  const rest = articles.filter((a) => !a.isHeadline);

  // Round-robin distribution across 3 columns for balanced heights
  const col1: typeof rest = [];
  const col2: typeof rest = [];
  const col3: typeof rest = [];
  rest.forEach((a, i) => {
    if (i % 3 === 0) col1.push(a);
    else if (i % 3 === 1) col2.push(a);
    else col3.push(a);
  });
  const remainder: typeof rest = [];

  if (loading) {
    return (
      <div className="text-center py-24">
        <p className="font-serif italic text-gray-400 animate-pulse">
          Composing the front page…
        </p>
      </div>
    );
  }

  return (
    <div>
      {/* Toolbar */}
      <div className="flex items-center justify-between py-2 border-b-2 border-black mb-6 text-xs font-serif">
        <div className="flex items-center gap-3">
          {fetching && jobMessage ? (
            <span className="flex items-center gap-2 text-[10px] text-gray-500 italic">
              <span className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              {jobMessage}
            </span>
          ) : !fetching && articles.length > 0 ? (
            <span className="text-[10px] text-gray-400 uppercase tracking-widest">
              {articles.length} stories
            </span>
          ) : null}
        </div>
      </div>

      {articles.length === 0 ? (
        <EmptyState fetching={fetching} />
      ) : (
        <>
          {/* Headline */}
          {headline && (
            <HeadlineArticle
              article={headline}
              onVote={handleVote}
              userVote={votes[headline.id] ?? 0}
            />
          )}

          {/* 3-column newspaper layout with smart image sizing */}
          {(col1.length > 0 || col2.length > 0 || col3.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-0 border-b-2 border-black mb-6">
              {/* Column 1: lead column — large image on first, thumb on 3rd */}
              <div className="md:border-r border-black md:pr-4">
                {col1.map((a, i) => (
                  <ArticleCard
                    key={a.id}
                    article={a}
                    onVote={handleVote}
                    userVote={votes[a.id] ?? 0}
                    imageSize={
                      i === 0
                        ? "large"
                        : i === 2 && a.imageUrl
                          ? "thumb"
                          : "none"
                    }
                    dropCap={i === 0}
                  />
                ))}
              </div>
              {/* Column 2: medium image on first, thumb on 2nd */}
              <div className="md:border-r border-black md:px-4">
                {col2.map((a, i) => (
                  <ArticleCard
                    key={a.id}
                    article={a}
                    onVote={handleVote}
                    userVote={votes[a.id] ?? 0}
                    imageSize={
                      i === 0
                        ? "medium"
                        : i === 1 && a.imageUrl
                          ? "thumb"
                          : "none"
                    }
                  />
                ))}
              </div>
              {/* Column 3: medium image on first, thumb deeper */}
              <div className="md:pl-4">
                {col3.map((a, i) => (
                  <ArticleCard
                    key={a.id}
                    article={a}
                    onVote={handleVote}
                    userVote={votes[a.id] ?? 0}
                    imageSize={
                      i === 0
                        ? "medium"
                        : i === 2 && a.imageUrl
                          ? "thumb"
                          : "none"
                    }
                  />
                ))}
              </div>
            </div>
          )}

          {/* Remainder in compact grid */}
          {remainder.length > 0 && (
            <>
              <div className="border-b border-black mb-3 pb-0.5">
                <span className="text-[10px] uppercase tracking-widest font-bold">
                  More Stories
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4">
                {remainder.map((a) => (
                  <ArticleCard
                    key={a.id}
                    article={a}
                    onVote={handleVote}
                    userVote={votes[a.id] ?? 0}
                  />
                ))}
              </div>
            </>
          )}

          {/* The Funnies — comic strip break between headline and body */}
          <ComicStrip />
        </>
      )}
    </div>
  );
}
