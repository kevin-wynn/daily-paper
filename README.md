# The Daily Paper

A smart news feed styled like a real newspaper. Aggregates RSS feeds from across the full political spectrum — left, center, right, and international — into a daily edition. Vote on articles to personalize your feed over time.

**Stack:** Astro 5 · React · Tailwind CSS · Drizzle ORM · SQLite (better-sqlite3 locally / Cloudflare D1 in prod) · Cloudflare Workers

---

## Getting Started

```bash
npm install
npm run migrate      # creates data/daily-paper.db and seeds news sources
npm run dev          # http://localhost:4321
```

Once the dev server is running, click **Fetch Today's News** on the front page to pull articles from all RSS sources.

---

## Commands

| Command | Action |
| :--- | :--- |
| `npm run dev` | Start dev server at `localhost:4321` |
| `npm run build` | Build for production |
| `npm run migrate` | Create/migrate local SQLite DB and seed sources |
| `npm run db:studio` | Open Drizzle Studio to browse the DB |
| `npm run preview` | Preview production build locally |

---

## Self-Hosting with Docker

```bash
# Quickstart
docker run -d \
  --name daily-paper \
  -p 4321:4321 \
  -v ./data:/app/data \
  --restart unless-stopped \
  ghcr.io/kevin-wynn/daily-paper:latest
```

Or with Docker Compose (recommended):

```bash
# docker-compose.yml is included — just run:
docker compose up -d
```

Then open **http://localhost:4321** and click **Fetch Today's News**.

### Behind a reverse proxy

```
# Caddyfile
news.yourdomain.com {
  reverse_proxy localhost:4321
}
```

### Data & backups

All data lives in `./data/daily-paper.db` (SQLite). Back it up with:

```bash
cp data/daily-paper.db data/backup-$(date +%Y%m%d).db
```

The database auto-creates and auto-migrates on first boot — no manual setup needed.

---

## News Sources

30+ RSS feeds spanning the full spectrum:

- **Left:** Mother Jones, The Nation, Democracy Now, Jacobin
- **Center-Left:** NYT, The Guardian, Washington Post, Vox, MSNBC
- **Center:** Reuters, AP, BBC, NPR, Axios, PBS NewsHour
- **Center-Right:** WSJ, The Economist, The Hill, Reason
- **Right:** Fox News, NY Post, Daily Wire, Breitbart, The Federalist
- **International:** Al Jazeera, Deutsche Welle, France 24
- **Tech/Science:** Ars Technica, Wired, The Verge, Science Daily

---

## How Personalization Works

Every article has **▲ More like this** / **▼ Less like this** vote buttons. Votes update a `preferences` table keyed by source and category. The feed re-ranks articles using your preference weights on every page load — the more you vote, the more tailored it gets.
