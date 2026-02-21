// All available categories with display metadata
export const ALL_CATEGORIES = [
  { id: "general", label: "General", path: "/general" },
  { id: "politics", label: "Politics", path: "/politics" },
  { id: "tech", label: "Technology", path: "/tech" },
  { id: "international", label: "International", path: "/international" },
  { id: "entertainment", label: "Entertainment", path: "/entertainment" },
  { id: "sports", label: "Sports", path: "/sports" },
  { id: "science", label: "Science", path: "/science" },
  { id: "health", label: "Health", path: "/health" },
  { id: "business", label: "Business", path: "/business" },
  { id: "music", label: "Music", path: "/music" },
] as const;

export type CategoryId = (typeof ALL_CATEGORIES)[number]["id"];

// Default enabled categories (all on by default)
export const DEFAULT_ENABLED_CATEGORIES: CategoryId[] = ALL_CATEGORIES.map(
  (c) => c.id,
);
