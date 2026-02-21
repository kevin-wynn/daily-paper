import { useCallback, useEffect, useRef, useState } from "react";
import BiasTag from "./BiasTag";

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

function cleanExcerpt(text: string | null, maxSentences = 3): string {
  if (!text) return "";
  const plain = text
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z]+;/gi, " ")
    .trim();
  const sentences = plain.match(/[^.!?]+[.!?]+(?:\s|$)/g) ?? [];
  if (sentences.length === 0) return plain.slice(0, 280);
  return sentences.slice(0, maxSentences).join("").trim();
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
        className={`text-xs px-2 py-0.5 border rounded transition-colors ${userVote === 1 ? "bg-black text-white border-black" : "border-gray-400 text-gray-500 hover:border-black hover:text-black"}`}
      >
        ▲ More like this
      </button>
      <button
        onClick={() => onVote(articleId, -1)}
        className={`text-xs px-2 py-0.5 border rounded transition-colors ${userVote === -1 ? "bg-gray-700 text-white border-gray-700" : "border-gray-400 text-gray-500 hover:border-black hover:text-black"}`}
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

function HeadlineBlock({
  article,
  label,
  onVote,
  userVote,
}: {
  article: Article;
  label: string;
  onVote: (id: string, value: 1 | -1) => void;
  userVote: 1 | -1 | 0;
}) {
  const [wide, setWide] = useState<boolean | null>(null);

  function handleImageLoad(e: React.SyntheticEvent<HTMLImageElement>) {
    const img = e.currentTarget;
    setWide(img.naturalWidth / img.naturalHeight > 1.4);
  }

  const meta = (
    <div className="flex items-center gap-2 mb-2">
      <span className="text-xs font-bold uppercase tracking-widest border border-black px-2 py-0.5">
        {label}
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

  const headlineText = (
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

  const description = article.description && (
    <p className="text-base font-serif leading-relaxed text-gray-800 mt-3">
      {article.description}
    </p>
  );

  const voteRow = (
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

  const preloadImg = article.imageUrl && wide === null && (
    <img
      src={article.imageUrl}
      alt=""
      className="absolute opacity-0 pointer-events-none w-0 h-0"
      onLoad={handleImageLoad}
      onError={() => setWide(false)}
    />
  );

  // Wide landscape → full-width hero above text
  if (!article.imageUrl || wide === true) {
    return (
      <article className="border-b-4 border-black pb-6 mb-6">
        {preloadImg}
        {meta}
        {headlineText}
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
        {voteRow}
      </article>
    );
  }

  // Portrait / square → side-by-side
  const imgLeft = parseInt(article.id.slice(-1), 16) % 2 === 0;

  return (
    <article className="border-b-4 border-black pb-6 mb-6">
      {preloadImg}
      {meta}
      <div
        className={`flex flex-col md:flex-row gap-6 mt-2 ${imgLeft ? "" : "md:flex-row-reverse"}`}
      >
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
        <div className="flex-1 flex flex-col justify-between">
          <div>
            {headlineText}
            {description}
          </div>
          {voteRow}
        </div>
      </div>
    </article>
  );
}

export default function CategoryFeed({
  category,
  label,
  edition,
}: {
  category: string;
  label: string;
  edition: string;
}) {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [votes, setVotes] = useState<VoteState>({});
  const [jobMessage, setJobMessage] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch(
          `/api/articles?edition=${edition}&category=${category}`,
        );
        const data = (await res.json()) as { ok: boolean; articles: Article[] };
        if (data.ok) setArticles(data.articles);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [edition, category],
  );

  // Use refs to avoid stale closures in SSE/interval callbacks
  const fetchingRef = useRef(false);
  const lastSeenFinish = useRef<number>(0);

  // Poll for fetch job status so we detect fetches triggered from the News Room
  useEffect(() => {
    load();
    let poll: ReturnType<typeof setInterval> | null = null;
    let es: EventSource | null = null;
    let closed = false;

    function startPolling() {
      if (!poll) {
        poll = setInterval(() => load(true), 3000);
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
            if (!fetchingRef.current) {
              fetchingRef.current = true;
              setFetching(true);
              setJobMessage(
                "The presses are running \u2014 check the News Room for progress",
              );
              startPolling();
            }
          } else if (data.phase === "done") {
            const finishedAt = data.finishedAt ?? 0;
            if (finishedAt > lastSeenFinish.current) {
              lastSeenFinish.current = finishedAt;
              stopPolling();
              load(true).finally(() => {
                fetchingRef.current = false;
                setFetching(false);
                setJobMessage(null);
              });
            }
            es?.close();
          } else {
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
  }, [load]);

  async function handleVote(articleId: string, value: 1 | -1) {
    const current = votes[articleId] ?? 0;
    if (current === value) return;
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

  if (loading) {
    return (
      <div className="text-center py-24">
        <p className="font-serif italic text-gray-400 animate-pulse">
          Setting the {label} type…
        </p>
      </div>
    );
  }

  const headline = articles.find((a) => a.isHeadline);
  const rest = articles.filter((a) => !a.isHeadline).slice(0, 9);
  const third = Math.ceil(rest.length / 3);
  const col1 = rest.slice(0, third);
  const col2 = rest.slice(third, third * 2);
  const col3 = rest.slice(third * 2);

  if (articles.length === 0) {
    return (
      <div className="text-center py-24 border-y border-gray-300">
        <p className="font-serif text-2xl italic text-gray-500 mb-2">
          No {label} stories yet.
        </p>
        {fetching && jobMessage ? (
          <p className="font-serif text-sm italic text-gray-500">
            <span className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-pulse mr-2 align-middle" />
            {jobMessage}
          </p>
        ) : (
          <>
            <p className="font-serif text-sm text-gray-400 mb-6">
              Head to the News Room to check the wire for today's stories.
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

  return (
    <div>
      {/* Status bar */}
      {fetching && jobMessage && (
        <div className="flex items-center gap-2 mb-4 text-[10px] text-gray-500 italic font-serif">
          <span className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
          {jobMessage}
        </div>
      )}

      {/* Headline */}
      {headline && (
        <HeadlineBlock
          article={headline}
          label={label}
          onVote={handleVote}
          userVote={votes[headline.id] ?? 0}
        />
      )}

      {/* 3-column body with smart image sizing */}
      {rest.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-0 border-b-2 border-black mb-6">
          {[col1, col2, col3].map((col, ci) => (
            <div
              key={ci}
              className={`${ci < 2 ? "md:border-r border-black" : ""} ${ci === 0 ? "md:pr-4" : ci === 1 ? "md:px-4" : "md:pl-4"}`}
            >
              {col.map((a, ai) => {
                const serif = {
                  fontFamily: "Georgia, 'Times New Roman', serif",
                };
                const isFirst = ci === 0 && ai === 0;
                // Smart image sizing: col1[0]=large, col2[0]=medium, col3[0]=medium, scattered thumbs
                const imgSize =
                  ai === 0
                    ? ci === 0
                      ? "large"
                      : "medium"
                    : ai === 2 && a.imageUrl
                      ? "thumb"
                      : "none";
                const imgH =
                  imgSize === "large"
                    ? "max-h-56"
                    : imgSize === "medium"
                      ? "max-h-40"
                      : "max-h-28";
                const excerpt = cleanExcerpt(
                  a.description,
                  imgSize === "large" ? 3 : 2,
                );

                // Thumbnail layout
                if (imgSize === "thumb" && a.imageUrl) {
                  return (
                    <article
                      key={a.id}
                      className="border-b border-gray-300 pb-3 mb-3"
                    >
                      <div className="flex items-center gap-1 mb-1">
                        {a.sourceBias && <BiasTag bias={a.sourceBias} />}
                        <span className="text-[9px] text-gray-500 font-serif uppercase tracking-wide">
                          {a.sourceName}
                        </span>
                        <span className="text-[9px] text-gray-400 font-serif ml-auto">
                          {formatPublished(a.publishedAt)} ·{" "}
                          {timeAgo(a.publishedAt)}
                        </span>
                      </div>
                      <div className="flex gap-3">
                        <a
                          href={`/article/${a.id}`}
                          className="shrink-0 block w-24 h-20 bg-[#e8e3db] border border-gray-300 overflow-hidden"
                        >
                          <img
                            src={a.imageUrl}
                            alt=""
                            className="w-full h-full object-cover block"
                            onError={(e) => {
                              (
                                e.target as HTMLImageElement
                              ).parentElement!.style.display = "none";
                            }}
                          />
                        </a>
                        <div className="flex-1 min-w-0">
                          <a href={`/article/${a.id}`} className="group block">
                            <h4
                              className="text-sm font-bold leading-snug group-hover:underline"
                              style={serif}
                            >
                              {a.title}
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
                        articleId={a.id}
                        voteSum={a.voteSum}
                        onVote={handleVote}
                        userVote={votes[a.id] ?? 0}
                      />
                    </article>
                  );
                }

                return (
                  <article
                    key={a.id}
                    className="border-b border-gray-300 pb-4 mb-4"
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      {a.sourceBias && <BiasTag bias={a.sourceBias} />}
                      <span className="text-[10px] text-gray-500 font-serif uppercase tracking-wide">
                        {a.sourceName}
                      </span>
                      <span className="text-[10px] text-gray-400 font-serif ml-auto">
                        {formatPublished(a.publishedAt)} ·{" "}
                        {timeAgo(a.publishedAt)}
                      </span>
                    </div>
                    {imgSize !== "none" && a.imageUrl && (
                      <a href={`/article/${a.id}`} className="block mb-2.5">
                        <div className="bg-[#e8e3db] border border-gray-300 overflow-hidden">
                          <img
                            src={a.imageUrl}
                            alt={a.title}
                            className={`w-full ${imgH} object-cover block`}
                            onError={(e) => {
                              (
                                e.target as HTMLImageElement
                              ).parentElement!.style.display = "none";
                            }}
                          />
                        </div>
                      </a>
                    )}
                    <a href={`/article/${a.id}`} className="group block mb-1.5">
                      <h3
                        className={`font-black leading-tight group-hover:underline ${imgSize === "large" ? "text-lg md:text-xl" : "text-base md:text-lg"}`}
                        style={serif}
                      >
                        {a.title}
                      </h3>
                    </a>
                    {excerpt && (
                      <p
                        className="text-[13px] text-gray-800 leading-relaxed mb-1.5"
                        style={serif}
                      >
                        {isFirst && excerpt.length > 0 && (
                          <span
                            className="float-left font-black mr-1 mt-0.5"
                            style={{
                              ...serif,
                              fontSize: "3.2em",
                              lineHeight: "0.78",
                            }}
                          >
                            {excerpt[0]}
                          </span>
                        )}
                        {isFirst ? excerpt.slice(1) : excerpt}
                      </p>
                    )}
                    {a.author && (
                      <p className="text-[10px] font-serif italic text-gray-500 mb-1.5">
                        By {a.author}
                      </p>
                    )}
                    <VoteButtons
                      articleId={a.id}
                      voteSum={a.voteSum}
                      onVote={handleVote}
                      userVote={votes[a.id] ?? 0}
                    />
                  </article>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
