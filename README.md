# Daily Todo — Full-Stack Learning Project

A mobile-first daily to-do list web app built as a hands-on project for the 6–7 month full-stack roadmap in `fullstack_6month_roadmap.md` and `todo_app_prompt.md`.

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | React 19 + Vite | Component/hook practice, fast dev server |
| Styling | Plain CSS with custom-property design tokens ("Indigo Focus") | Learn CSS fundamentals directly; gradient hero, soft elevation, ambient mesh, light + dark themes |
| UI components | [React Bits](https://www.reactbits.dev/) source-you-own components + `motion` | Polished springs, gliding tabs, spotlight cards, odometer counters |
| Backend | Node.js 22 + Express 5 | REST API, middleware, validation |
| Database | SQLite via built-in `node:sqlite` | Real SQL with zero install or DB service; file at `server/data/todo.db` |
| Resilience | `localStorage` fallback | App keeps working when the API is offline |
| Tests | `node:test` + `fetch` | Built-in, no test framework needed |

> No MongoDB/PostgreSQL account is needed to start. SQLite teaches the same SQL concepts (`SELECT`, `INSERT`, `UPDATE`, `DELETE`, indexes) and upgrading to Postgres later is mostly swapping `server/src/db.js`.

## Quick start

Requirements: **Node.js 22.13+** (check with `node -v`).

```bash
npm install       # installs both workspaces from the project root
npm run dev       # starts API on :3001 and Vite on :5173
```

Open **http://localhost:5173** on your computer.

Other commands:

```bash
npm test          # backend API tests
npm run build     # builds client/dist
npm start         # single-server mode: Express serves API + built app on http://localhost:3001
```

### Use it on your phone

1. Connect your phone to the same Wi-Fi as your computer.
2. Run `npm run dev` (Vite already uses `--host`, listening on `0.0.0.0`).
3. Open `http://<your-computer-LAN-IP>:5173` in your phone's browser.
   - Find your LAN IP with `ipconfig` on Windows (IPv4 Address).
   - If Windows Firewall blocks it, allow Node.js on Private networks.
4. In the phone browser menu, choose **Add to Home Screen** — the app has a web manifest (`client/public/manifest.webmanifest`) so it opens full-screen like a native app.

## Features

- Add tasks with priority (`low` / `medium` / `high`), mark complete, delete, clear completed, and archive the day (with confirmation).
- Daily progress counter and percentage bar (`X of Y tasks completed`).
- **Nothing is auto-deleted**: tasks are scoped by local date (`YYYY-MM-DD`), and **unfinished tasks from earlier days carry forward** into today's list (marked "Carried") until you complete them. Completed tasks stay in their original day's history. "Reset today" and delete use a **soft archive** (`archived` column), so cleared tasks remain visible in History and backups instead of being permanently erased.
- **Yesterday summary** and a **7-day activity chart** with clickable bars to inspect archived tasks.
- **Per-browser privacy**: on first API call the server sets an `HttpOnly` cookie (`tid`) and every query is scoped to that user, so multiple people can use one deployment without seeing each other's tasks. This is frictionless anonymous isolation, not full authentication — add bcrypt/JWT later if you need real accounts across devices.
- **Offline fallback & caching**: tasks are cached in `localStorage` under `daily-todo:YYYY-MM-DD`, weekly history is cached too, and a production service worker (`client/public/sw.js`) caches the app shell, hashed assets, and read-only API responses for instant repeat loads. Express serves hashed assets with `immutable` cache headers and API reads with ETag revalidation.
- **Mobile performance**: touch devices get solid surfaces (no `backdrop-filter`), a static ambient gradient, plain stat numbers, and lightweight tap controls — while laptops keep the full React Bits motion set. Mutations apply the server response immediately instead of refetching the whole list on every tap.
- Dark/light theme toggle, large 44px+ touch targets, accessible labels/roles, `prefers-reduced-motion` support, and safe-area padding for notches/home indicators.

### React Bits components used

Installed as source in `client/src/components/react-bits/` (you own and can edit every file):

| Component | Where it's used |
| --- | --- |
| `BlurText` | Animated "Today's tasks" / "Your history" display heading |
| `SpotlightCard` | Pointer-lit hero progress cards (Today + History) |
| `Counter` | Odometer-style task count and completion percentage |
| `RubberSegment` | Gliding All / Active / Done filter control |
| `SpringCheck` | Task checkbox with spring fill, drawn tick, and animated strikethrough |

The bottom Today / History bar uses a purpose-built tap-safe nav (`BottomNav.jsx`) so switching tabs is instant on touch screens and laptops alike. `PillNav.jsx` is also in the React Bits folder if you want to experiment with it on desktop.

To add more later: `npx shadcn@latest add @react-bits/<Component>-JS-CSS`, or copy the source from [reactbits.dev](https://www.reactbits.dev/).

## Project structure

```
├── package.json                 # npm workspaces + root scripts
├── server/
│   ├── src/
│   │   ├── index.js             # HTTP server entry point
│   │   ├── app.js               # Express app, middleware, static serving, errors
│   │   ├── db.js                # SQLite schema + all SQL queries
│   │   ├── routes/
│   │   │   ├── tasks.js         # /api/tasks CRUD + daily reset
│   │   │   └── history.js       # /api/history + archive
│   │   └── utils/date.js        # local YYYY-MM-DD helpers
│   └── tests/api.test.js        # API integration tests
└── client/
    ├── index.html               # mobile viewport + PWA manifest links
    ├── vite.config.js           # /api proxy to Express
    ├── public/                  # manifest + SVG app icon
    └── src/
        ├── api.js               # fetch wrapper (ApiError class)
        ├── localStore.js        # localStorage fallback
        ├── hooks/
        │   ├── useTasks.js      # data fetching, mutations, date rollover
        │   └── useTheme.js      # theme state + persistence
        ├── components/          # presentational components + SVG icons
        └── styles.css           # design tokens + mobile-first layout
```

## API reference

All dates are local calendar dates `YYYY-MM-DD` (not UTC timestamps), so "today" matches the user's device.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check |
| `GET` | `/api/tasks?date=YYYY-MM-DD` | Tasks + stats for a date (defaults to today) |
| `POST` | `/api/tasks` | Create task `{ title, priority?, date? }` → `201` |
| `PUT` | `/api/tasks/:id` | Update `{ title?, completed?, priority? }` |
| `DELETE` | `/api/tasks/:id` | Delete one task → `204` |
| `DELETE` | `/api/tasks?date=YYYY-MM-DD` | Daily reset (clears that day's tasks) |
| `GET` | `/api/history?days=7&endDate=YYYY-MM-DD` | Daily stats for last N days + `yesterday` |
| `GET` | `/api/history/archive?date=YYYY-MM-DD` | Archived tasks for a past day |

Example task object:

```json
{
  "id": 1,
  "title": "Study React hooks",
  "priority": "high",
  "completed": false,
  "taskDate": "2026-12-30",
  "createdDate": "2026-12-30",
  "completedDate": null,
  "createdAt": "2026-12-30T09:15:00.000Z",
  "updatedAt": "2026-12-30T09:15:00.000Z"
}
```

## Deploy for $0/month: Vercel + Render (Docker Free) + Neon Free Postgres

**Why this stack:** Render Free has **no persistent disk** — any SQLite file inside the container is erased on restart or 15-minute idle spin-down. Setting `DATABASE_URL` switches the backend to **PostgreSQL** (`pg`), so your data lives safely in Neon's free cloud database while Render Free and Vercel Free stay $0.

```
10 different mobile handsets
        │ HTTPS
        ▼
Vercel Free ── React frontend (global CDN)                     $0
        │  VITE_API_URL + X-User-Id
        ▼
Render Free Web Service (Docker) ── Express API + built app    $0
        │  DATABASE_URL (SSL)
        ▼
Neon Free PostgreSQL ── tasks table, persists forever         $0
        │  daily POST /api/admin/backup (JSON export)
        ▼
GitHub Actions artifact (90-day retention)                    $0
```

### Step 1 — Create the free database (Neon)
1. Sign up at [neon.tech](https://neon.tech) → **Create project** (free tier).
2. Copy the **Connection string** from the dashboard (starts with `postgresql://...`).
3. The backend creates the `tasks` table and index automatically on first request — no manual SQL needed.

### Step 2 — Push code to GitHub
```bash
git init
git add .
git commit -m "Daily Todo full-stack app"
git branch -M main
git remote add origin https://github.com/<you>/To-Do-List.git
git push -u origin main
```

### Step 3 — Render Free Web Service (Docker)
In your screenshot Render already detected the `Dockerfile` and shows **$0 / month · 0.1 CPU · 512 MB RAM** — that's correct.

1. **Name:** `daily-todo-api` · **Language:** `Docker` · **Branch:** `main`
2. Click **Deploy web service**, then go to **Environment** and add:

   | Key | Value |
   | --- | --- |
   | `DATABASE_URL` | your Neon connection string |
   | `NODE_ENV` | `production` |
   | `CORS_ORIGIN` | `https://to-do-list-self-one-37.vercel.app` (**no trailing slash**), or `https://*.vercel.app` after deploying the wildcard-aware server |
   | `CROSS_ORIGIN` | `1` |
   | `BACKUP_TOKEN` | a fresh random secret, e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
   | `NODE_VERSION` | `22.23.2` *(Dockerfile uses `node:22-alpine` already)* |

   > **CORS gotcha:** browsers send the `Origin` header without a trailing slash. Pasting `https://your-app.vercel.app/` (with `/`) into `CORS_ORIGIN` makes exact matching fail and the app shows **"Offline mode"** even though the API is healthy. The server now strips trailing slashes and supports wildcard entries (`https://*.vercel.app`) plus `CORS_ALLOW_VERCEL_PREVIEWS=1`, so hashed Vercel deployment URLs keep working. Multiple origins can be comma-separated.

3. **Health Check Path:** `/api/health` (returns `{"status":"ok","backend":"postgres"}`).
4. **No persistent disk needed** — data is in Neon. Render injects `PORT`; the Dockerfile uses `npm ci`, `npm run build`, `npm start` and binds to that port.

### Step 4 — Vercel Free Frontend
In the **Root Directory** dialog: **select the root option** (`To-Do-List... (root)`) and click **Continue** — *not* `client/`, because `vercel.json` lives at the root and configures `npm install && npm run build` → `client/dist`.

1. **Framework Preset:** Vite (auto-detected from `vercel.json`; pick it manually if detection warns about a missing cache directory)
2. **Environment Variable:** `VITE_API_URL` = `https://daily-todo-api.onrender.com`
3. Click **Deploy**.

After deploy, open the Vercel URL (currently `https://to-do-list-self-one-37.vercel.app/`) on your phone — tasks added on one handset should not appear on another (per-browser `X-User-Id` isolation). Each new Vercel deployment can get a new hashed URL; either use the stable production domain from **Vercel → Project → Domains**, or set `CORS_ORIGIN=https://*.vercel.app` on Render.

### Step 5 — Automatic daily backups (free)

Generate a token locally (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) and set the **same value** in both Render (`BACKUP_TOKEN`) and GitHub:

GitHub repo → **Settings → Secrets and variables → Actions**, add:

| Secret | Value |
| --- | --- |
| `APP_URL` | `https://daily-todo-api.onrender.com` |
| `BACKUP_TOKEN` | the same random token set on Render (never commit it) |

`.github/workflows/daily-backup.yml` runs at 03:00 UTC, calls `POST /api/admin/backup` (which exports all rows as a timestamped JSON, protected by the bearer token), gzips it, and stores it as a **90-day GitHub Actions artifact**. Test via **Actions → Daily Todo Backup → Run workflow**. Restore by importing the JSON into Neon (or re-running the same `tasks` schema and inserting rows).

**Backup without GitHub Actions (works from your PC now):** add `BACKUP_TOKEN=<same token>` to `.env.local` (or set it in your shell), then run:

```bash
npm run backup:remote
```

This calls the live admin endpoint and writes both `server/backups/remote-todo-<timestamp>.json` and a `.gz` copy (the folder is git-ignored). Useful if GitHub Actions runners are queued or unavailable.

### Step 6 — Verify and keep it warm (free)
```bash
curl https://daily-todo-api.onrender.com/api/health   # {"status":"ok","backend":"postgres"}
curl -X POST -H "Authorization: Bearer $BACKUP_TOKEN" \
  https://daily-todo-api.onrender.com/api/admin/backup -o backup.json
```
Open your Vercel URL on your phone, add a task, refresh, switch to History. Each of the 10 handsets stores a UUID in `localStorage` and sends `X-User-Id`, so each person sees only their own tasks — no third-party cookie issues.

> **Free-tier cold starts:** Render Free sleeps after 15 min idle and Neon Free suspends after 5 min; the first request after sleep can take ~30–60 s. Optional $0 fix: create a free [UptimeRobot](https://uptimerobot.com) monitor pinging `https://daily-todo-api.onrender.com/api/health` every 5 minutes to keep both awake.

### Also supported
- **Local study (SQLite):** just `npm run dev` or `npm run build && npm start` — no `DATABASE_URL`, keeps using `server/data/todo.db`.
- **Paid single-service Render (optional):** Starter + 1 GB disk at `/data`, `DB_PATH=/data/todo.db`, no `DATABASE_URL` → SQLite on disk, one URL, no CORS.
- **Docker on your own VPS:** `docker build -t daily-todo . && docker run -d --restart unless-stopped -p 3001:3001 -e NODE_ENV=production -e DATABASE_URL=<neon-url> daily-todo` + Caddy for HTTPS.

### Production checklist

| Concern | In place / action |
| --- | --- |
| Storage | Neon Postgres persists across Render restarts/deploys (SQLite only for local/paid disk) |
| 10 daily users | Indexed `(user_id, task_date)`, 600 req/min per-IP limit, 16 KB JSON limit; measured 100 concurrent reads 129 ms / writes 312 ms |
| Mobile reliability | `X-User-Id` from `localStorage` isolates each handset; CORS locked to your Vercel origin; no third-party cookie dependency |
| Speed | Vercel edge CDN, immutable cached assets, ETag API reads, optimistic mutations, service worker shell cache |
| Backups | `POST /api/admin/backup` + GitHub Actions daily artifact (90 days) |
| Monitoring | `GET /api/health` shows `backend: postgres`; server logs method, path, status, duration |

## Study guide: mapping to your roadmap

| Roadmap weeks | Where to look / what to try |
| --- | --- |
| 1–2 HTML/CSS/JS | `client/index.html`, `client/src/styles.css` (flexbox, responsive, custom properties) |
| 3–4 React basics | `TaskForm.jsx`, `TaskItem.jsx`, `TaskList.jsx` (`useState`, props, events) |
| 5–6 Styling & UI | Design tokens in `styles.css`, glass surfaces, dark mode in `useTheme.js`, 44px touch targets, React Bits motion components |
| 7–8 Advanced React | `hooks/useTasks.js` (custom hook, loading/error/offline states, derived data) |
| 9–10 Express | `server/src/app.js`, `server/src/routes/tasks.js` (routing, middleware) |
| 11–14 Database | `server/src/db.js` (schema, `idx_tasks_date` index, parameterized SQL) |
| 15–16 Integration | `client/src/api.js`, Vite proxy in `client/vite.config.js` |
| 21–24 Daily features | Date rollover in `useTasks.js`, `getHistory()` in `db.js`, `HistoryView.jsx` |
| 27–28 Testing | `server/tests/api.test.js` — add React component tests next |
| 29–30 Deployment | `npm run build && npm start` (single-port), then try Vercel + a hosted DB |

### Good next exercises

1. Add server-side Jest/Node tests for edge cases (leap days, duplicate titles, 200-char limit).
2. Add user accounts with `bcrypt` + JWT so each user sees only their own tasks (roadmap weeks 17–20).
3. Add search and pagination to `GET /api/tasks`.
4. Swap `node:sqlite` for PostgreSQL + Sequelize or MongoDB + Mongoose — only `server/src/db.js` needs to change.
5. Add a service worker for full offline app-shell caching (currently offline uses `localStorage`, not cached HTML/JS).
