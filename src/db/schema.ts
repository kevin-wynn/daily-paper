import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const sources = sqliteTable("sources", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  rssUrl: text("rss_url").notNull(),
  category: text("category").notNull(), // left, center-left, center, center-right, right, international, tech, science, etc.
  bias: text("bias").notNull(), // left, center, right
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const articles = sqliteTable("articles", {
  id: text("id").primaryKey(),
  sourceId: text("source_id")
    .notNull()
    .references(() => sources.id),
  title: text("title").notNull(),
  description: text("description"),
  content: text("content"),
  contentHtml: text("content_html"),
  imagesJson: text("images_json"), // JSON array of body image URLs
  url: text("url").notNull().unique(),
  imageUrl: text("image_url"),
  author: text("author"),
  publishedAt: integer("published_at", { mode: "timestamp" }).notNull(),
  fetchedAt: integer("fetched_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  edition: text("edition").notNull(), // YYYY-MM-DD — the "newspaper edition" date
  isHeadline: integer("is_headline", { mode: "boolean" })
    .notNull()
    .default(false),
  category: text("category"), // world, politics, tech, science, sports, etc.
  score: real("score").notNull().default(0), // computed relevance/engagement score
});

export const votes = sqliteTable("votes", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  articleId: text("article_id")
    .notNull()
    .references(() => articles.id),
  value: integer("value").notNull(), // 1 = upvote, -1 = downvote
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const preferences = sqliteTable("preferences", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  key: text("key").notNull().unique(), // e.g. "bias_left", "category_sports", "source_fox", "setting_*"
  value: real("value").notNull().default(0), // numeric weight/setting
  textValue: text("text_value"), // for string settings like stock symbols
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export type Source = typeof sources.$inferSelect;
export type Article = typeof articles.$inferSelect;
export type Vote = typeof votes.$inferSelect;
export type Preference = typeof preferences.$inferSelect;
export type NewArticle = typeof articles.$inferInsert;
export type NewVote = typeof votes.$inferInsert;
