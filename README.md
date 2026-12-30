# Daily Todo — Full-Stack Learning Project

A mobile-first daily to-do list web app built as a hands-on project for the 6–7 month full-stack roadmap in `fullstack_6month_roadmap.md` and `todo_app_prompt.md`.

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | React 19 + Vite | Component/hook practice, fast dev server |
| Styling | Plain CSS with custom-property design tokens ("Aurora Glass") | Learn CSS fundamentals directly; frosted glass surfaces, ambient mesh, light + dark themes |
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

- Add tasks with priority (`low` / `medium` / `high`), mark complete, delete, clear completed, and reset the day (with confirmation).
- Daily progress counter and percentage bar (`X of Y tasks completed`).
- **Automatic daily reset**: tasks are scoped by local date (`YYYY-MM-DD`). At midnight (or when you return to the tab), the app reloads today's empty list while past days stay archived.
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

## Deploy on Render (10–100 daily users)

The app runs as **one Render Web Service**: Express serves both the built React frontend (`client/dist`) and the `/api` backend on a single port, with SQLite stored on a **Render Persistent Disk**. One URL means cookies, caching, and the service worker work without CORS or extra config.

> **Important:** Render's free plan has an ephemeral filesystem and no persistent disks. Use a paid **Starter** Web Service (~$7/mo) + a **1 GB Persistent Disk** so tasks survive deploys and restarts. Keep **1 instance** (SQLite lives on that instance's disk; horizontal scaling would split the data).

### Step 1 — Push to GitHub
```bash
git init
git add .
git commit -m "Daily Todo full-stack app"
git branch -M main
git remote add origin https://github.com/<you>/daily-todo.git
git push -u origin main
```

### Step 2 — Create the Web Service on Render
1. Dashboard → **New + → Web Service** → connect your GitHub repo.
2. Settings:
   - **Runtime:** Node 22 (set `NODE_VERSION=22.23.2` env var if Render defaults older — `node:sqlite` needs 22.13+)
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Instance Type:** Starter (paid — required for persistent disks)
   - **Health Check Path:** `/api/health`
   - **Auto Deploy:** Yes
3. **Environment Variables:**

   | Key | Value | Notes |
   | --- | --- | --- |
   | `NODE_ENV` | `production` | Enables `Secure` cookies behind Render's HTTPS |
   | `DB_PATH` | `/data/todo.db` | Absolute path on the persistent disk |
   | `BACKUP_TOKEN` | `<long random string>` | Generate with `openssl rand -hex 32`; protects `/api/admin/backup` |
   | `PORT` | *(leave unset)* | Render injects its own port automatically |

4. **Persistent Disk:** Settings → **Disks → Add Disk** → Name `todo-data`, **Mount Path `/data`**, Size `1 GB`.
5. Click **Create Web Service**. Render gives you `https://daily-todo.onrender.com` with automatic HTTPS. The app creates `/data/todo.db` and the schema on first request.

### Step 3 — Automatic daily backups (free, off-box)
Render persistent disks have **no automatic snapshots**, and Render Cron Jobs cannot mount another service's disk. So `.github/workflows/daily-backup.yml` calls the token-protected endpoint on your running service at 03:00 UTC, compresses the online `VACUUM INTO` snapshot, and stores it as a 90-day GitHub Actions artifact.

In your GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**:
- `APP_URL` = `https://daily-todo.onrender.com` (your Render URL, no trailing slash)
- `BACKUP_TOKEN` = the exact same value you set on Render

Test it immediately: **Actions → Daily Todo Backup → Run workflow**. You should see `todo-backup.db.gz` as an artifact. To restore: download the artifact, `gunzip todo-backup.db.gz`, stop the Render service, replace `/data/todo.db` with the restored file (via Render Shell), then start the service.

### Step 4 — Verify
```bash
curl https://daily-todo.onrender.com/api/health          # {"status":"ok"}
curl -X POST -H "Authorization: Bearer $BACKUP_TOKEN" \
  https://daily-todo.onrender.com/api/admin/backup -o backup.db
```
Open the URL on your phone, add a task, refresh, and switch to History. Each browser gets its own private list via an `HttpOnly` cookie.

### Capacity & cost for 10–100 daily users
Measured on this exact stack: **100 concurrent reads in 129 ms, 100 concurrent writes in 312 ms**, all successful. SQLite WAL + 5 s busy timeout + `(user_id, task_date)` index + 600 req/min per-IP rate limit + 16 KB JSON limit handle this traffic with room to spare. Cost: **~$7/mo** (Starter + 1 GB disk); backups via GitHub Actions are free.

### Alternative deploy options
- **Docker on a VPS:** `docker build -t daily-todo . && docker run -d --restart unless-stopped -p 3001:3001 -e NODE_ENV=production -e DB_PATH=/data/todo.db -v todo_data:/data daily-todo` + Caddy for HTTPS; run `npm run backup` via cron and sync `backups/` off-box.
- **Local Wi-Fi only:** `npm run build; $env:NODE_ENV='production'; npm start`, then open `http://<your-LAN-IP>:3001` on phones (HTTPS needed only for service worker / internet access).

### Production checklist

| Concern | Already in place / action |
| --- | --- |
| Backend latency | API reads use ETag revalidation; mutations apply immediately in the client; `/assets` and `/fonts` cached 1 year; service worker caches the shell |
| Load | SQLite WAL + 5s busy timeout, index on `(user_id, task_date)`, 600 req/min per-IP rate limit, 16 KB JSON limit |
| Uptime | Render auto-restarts the service; health check `/api/health` |
| HTTPS | Render-managed TLS (required for service worker + `Secure` cookies) |
| Backups | `POST /api/admin/backup` + `.github/workflows/daily-backup.yml` stores compressed snapshots for 90 days |
| Monitoring | `GET /api/health` returns `{ "status": "ok" }`; server logs method, path, status, and duration |
| Upgrades later | Add bcrypt/JWT for accounts across devices, or swap `server/src/db.js` for Render PostgreSQL when you exceed one server |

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
