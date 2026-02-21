import Database from "better-sqlite3";
import { existsSync, mkdirSync } from "fs";
import { join } from "path";
import { getDb } from "../db/getDb";
import { sources } from "../db/schema";
import { DEFAULT_SOURCES } from "../db/seeds";

export async function runMigrations() {
  const dbDir = join(process.cwd(), "data");
  if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });

  const dbPath = process.env.DB_PATH ?? join(dbDir, "daily-paper.db");
  const sqlite = new Database(dbPath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      rss_url TEXT NOT NULL,
      category TEXT NOT NULL,
      bias TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL REFERENCES sources(id),
      title TEXT NOT NULL,
      description TEXT,
      content TEXT,
      url TEXT NOT NULL UNIQUE,
      image_url TEXT,
      author TEXT,
      published_at INTEGER NOT NULL,
      fetched_at INTEGER NOT NULL,
      edition TEXT NOT NULL,
      is_headline INTEGER NOT NULL DEFAULT 0,
      category TEXT,
      score REAL NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_articles_edition ON articles(edition);
    CREATE INDEX IF NOT EXISTS idx_articles_score ON articles(score DESC);
    CREATE INDEX IF NOT EXISTS idx_articles_source ON articles(source_id);

    CREATE TABLE IF NOT EXISTS votes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      article_id TEXT NOT NULL REFERENCES articles(id),
      value INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS preferences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      value REAL NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
  `);

  sqlite.close();

  // Seed sources
  const db = getDb();
  const now = new Date();
  for (const source of DEFAULT_SOURCES) {
    await db
      .insert(sources)
      .values({ ...source, enabled: true, createdAt: now })
      .onConflictDoNothing();
  }

  console.log("[migrate] Done.");
}
