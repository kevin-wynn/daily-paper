import { useState } from "react";
import Masthead from "./Masthead";
import ArticleFeed from "./ArticleFeed";
import ArchiveNav from "./ArchiveNav";

export default function NewspaperApp() {
  const [edition, setEdition] = useState(() => new Date().toISOString().slice(0, 10));

  return (
    <div className="min-h-screen bg-[#f5f0e8] text-black">
      <div className="max-w-7xl mx-auto px-4 py-4">
        <Masthead edition={edition} />
        <main className="mt-4">
          <ArchiveNav currentEdition={edition} onSelect={setEdition} />
          <ArticleFeed edition={edition} />
        </main>
        <footer className="mt-12 border-t-2 border-black pt-4 pb-8 text-center">
          <p className="text-xs font-serif text-gray-500 italic">
            The Daily Paper — Aggregating news from across the political spectrum since {new Date().getFullYear()}.
            Vote on articles to personalize your feed. All articles link to their original sources.
          </p>
          <p className="text-[10px] font-serif text-gray-400 mt-1 uppercase tracking-widest">
            Sources: Reuters · AP · BBC · NYT · Guardian · Fox · Breitbart · Mother Jones · Al Jazeera · and more
          </p>
        </footer>
      </div>
    </div>
  );
}
