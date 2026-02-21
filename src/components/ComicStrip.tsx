import { useEffect, useState } from "react";

interface Comic {
  id: string;
  title: string;
  imageUrl: string;
  alt: string;
  sourceUrl: string;
  sourceName: string;
  date: string;
}

export default function ComicStrip() {
  const [comics, setComics] = useState<Comic[]>([]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    fetch("/api/comics")
      .then((r) => r.json())
      .then((data: any) => {
        if (data.ok && data.comics?.length > 0) {
          setComics(data.comics);
        }
      })
      .catch(() => {});
  }, []);

  if (comics.length === 0) return null;

  const comic = comics[index % comics.length];

  return (
    <div className="py-6 my-8">
      <div className="flex items-center justify-between mb-4">
        <div className="text-xs font-bold uppercase tracking-widest border-b border-black pb-1">
          The Funnies
        </div>
        <div className="flex items-center gap-2">
          {comics.length > 1 && (
            <>
              <button
                onClick={() =>
                  setIndex((i) => (i - 1 + comics.length) % comics.length)
                }
                className="border border-black px-2 py-0.5 text-xs font-bold hover:bg-black hover:text-white transition-colors"
              >
                ← Prev
              </button>
              <span className="text-[10px] font-mono text-gray-500">
                {(index % comics.length) + 1}/{comics.length}
              </span>
              <button
                onClick={() => setIndex((i) => (i + 1) % comics.length)}
                className="border border-black px-2 py-0.5 text-xs font-bold hover:bg-black hover:text-white transition-colors"
              >
                Next →
              </button>
            </>
          )}
        </div>
      </div>

      <div className="text-center">
        <h3
          className="font-black text-lg mb-1"
          style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
        >
          {comic.title}
        </h3>
        <p className="text-[10px] text-gray-500 font-serif mb-3">
          {comic.sourceName} · {comic.date}
        </p>
        <a
          href={comic.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block"
        >
          <img
            src={comic.imageUrl}
            alt={comic.alt}
            className="mx-auto max-w-full max-h-125 border border-gray-300"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        </a>
        <p className="text-[10px] text-gray-400 font-serif italic mt-2 max-w-xl mx-auto">
          {comic.alt}
        </p>
        <a
          href={comic.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[10px] text-gray-500 font-serif hover:underline mt-1 inline-block"
        >
          View on {comic.sourceName} →
        </a>
      </div>
    </div>
  );
}
