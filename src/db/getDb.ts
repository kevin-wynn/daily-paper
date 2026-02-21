import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { existsSync, mkdirSync } from "fs";
import { join } from "path";
import * as schema from "./schema";
import { DEFAULT_SOURCES } from "./seeds";

export type AppDb = ReturnType<typeof drizzle<typeof schema>>;

let _db: AppDb | null = null;

export function getDb(): AppDb {
  if (_db) return _db;

  const dbDir = process.env.DB_DIR ?? join(process.cwd(), "data");
  if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });

  const dbPath = process.env.DB_PATH ?? join(dbDir, "daily-paper.db");
  const sqlite = new Database(dbPath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");

  // Auto-migrate on first connection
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
      text_value TEXT,
      updated_at INTEGER NOT NULL
    );
  `);

  // Add columns to existing DBs that predate them
  for (const migration of [
    `ALTER TABLE preferences ADD COLUMN text_value TEXT;`,
    `ALTER TABLE articles ADD COLUMN content_html TEXT;`,
    `ALTER TABLE articles ADD COLUMN images_json TEXT;`,
  ]) {
    try {
      sqlite.exec(migration);
    } catch {
      /* column already exists */
    }
  }

  _db = drizzle(sqlite, { schema });

  // Seed sources — insert any that don't already exist (handles both fresh DBs and upgrades)
  {
    const now = Date.now();
    const insert = sqlite.prepare(
      `INSERT OR IGNORE INTO sources (id, name, url, rss_url, category, bias, enabled, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    );
    const insertMany = sqlite.transaction((srcs: typeof DEFAULT_SOURCES) => {
      for (const s of srcs)
        insert.run(s.id, s.name, s.url, s.rssUrl, s.category, s.bias, now);
    });
    insertMany(DEFAULT_SOURCES);
  }

  return _db;
}
