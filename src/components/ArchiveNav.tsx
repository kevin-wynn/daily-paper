import { useEffect, useState } from "react";

interface EditionInfo {
  edition: string;
  count: number;
}

function formatEditionLabel(edition: string): string {
  const [y, m, d] = edition.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function ArchiveNav({
  currentEdition: propEdition,
  onSelect,
}: {
  currentEdition?: string;
  onSelect?: (edition: string) => void;
}) {
  const [editions, setEditions] = useState<EditionInfo[]>([]);
  const today = new Date().toISOString().slice(0, 10);
  const currentEdition = propEdition ?? today;

  useEffect(() => {
    fetch("/api/editions")
      .then((r) => r.json())
      .then((data) => {
        const d = data as { ok: boolean; editions: EditionInfo[] };
        if (d.ok) setEditions(d.editions);
      })
      .catch(() => {});
  }, []);

  if (editions.length <= 1) return null;

  function handleSelect(edition: string) {
    if (onSelect) {
      onSelect(edition);
    } else {
      // For standalone pages, reload with edition param
      const url = new URL(window.location.href);
      url.searchParams.set("edition", edition);
      window.location.href = url.toString();
    }
  }

  return (
    <div className="border-t border-gray-300 mt-8 pt-4 pb-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[10px] uppercase tracking-widest font-bold text-gray-500 mr-2">
          Archive:
        </span>
        {editions.map((e) => (
          <button
            key={e.edition}
            onClick={() => handleSelect(e.edition)}
            className={`text-xs font-serif px-2 py-0.5 border rounded transition-colors ${
              e.edition === currentEdition
                ? "bg-black text-white border-black"
                : "border-gray-300 text-gray-600 hover:border-black hover:text-black"
            }`}
          >
            {formatEditionLabel(e.edition)}
            <span className="ml-1 text-[9px] opacity-60">({e.count})</span>
          </button>
        ))}
      </div>
    </div>
  );
}
