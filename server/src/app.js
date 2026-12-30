import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { openDatabase } from './db.js';
import { createAdminRouter } from './routes/admin.js';
import { createHistoryRouter } from './routes/history.js';
import { createTasksRouter } from './routes/tasks.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB_PATH = path.join(__dirname, '../data/todo.db');
const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

function readCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

/**
 * Build the CORS origin allow-list from the environment.
 *
 * CORS_ORIGIN is a comma-separated list where each entry is one of:
 *   - exact origin:   https://my-app.vercel.app
 *   - wildcard host:  https://*.vercel.app   ("*" matches any host labels)
 *   - "*"             reflect any request origin (credential-safe: the request
 *                     origin is echoed, never the literal "*")
 *
 * CORS_ALLOW_VERCEL_PREVIEWS=1 additionally allows every https://*.vercel.app
 * deployment URL, which keeps preview/hashed Vercel URLs working without
 * editing env vars after every deploy.
 *
 * Returns null when CORS should stay wide open (same-origin single service).
 * When CROSS_ORIGIN=1 but no list is configured, it returns a match-all list
 * so a split Vercel -> Render deploy is never bricked by a missing env var.
 */
export function buildCorsOrigins(env = process.env) {
  const patterns = [];

  const addEntry = (rawEntry) => {
    let entry = String(rawEntry ?? '').trim();
    if (!entry) return;
    if (entry === '*') {
      patterns.push(/.*/);
      return;
    }
    // Normalize: origins are case-insensitive and must not carry a path/trailing slash.
    entry = entry.toLowerCase().replace(/\/+$/, '');
    if (entry.includes('*')) {
      const source = entry
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '[^/]+?');
      patterns.push(new RegExp(`^${source}$`, 'i'));
    } else {
      patterns.push(entry);
    }
  };

  if (env.CORS_ORIGIN) env.CORS_ORIGIN.split(',').forEach(addEntry);

  if (env.CORS_ALLOW_VERCEL_PREVIEWS === '1') {
    patterns.push(/^https:\/\/([a-z0-9-]+\.)*vercel\.app$/i);
  }

  if (patterns.length === 0 && env.CROSS_ORIGIN === '1') {
    patterns.push(/.*/);
  }

  return patterns.length > 0 ? patterns : null;
}

function describeCorsOrigins(list) {
  return list.map((origin) => (origin instanceof RegExp ? origin.toString() : origin)).join(', ');
}

/** Simple per-IP sliding-window limiter: protects a single-instance deploy from abuse. */
function rateLimiter({ max = 180, windowMs = 60_000 } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const recent = (hits.get(ip) ?? []).filter((time) => now - time < windowMs);
    if (recent.length >= max) {
      res.set('Retry-After', String(Math.ceil((windowMs - (now - recent[0])) / 1000)));
      return res.status(429).json({ error: 'Too many requests. Please slow down.' });
    }
    recent.push(now);
    hits.set(ip, recent);
    if (hits.size > 5000) {
      for (const [key, times] of hits) {
        if (times.every((time) => now - time >= windowMs)) hits.delete(key);
      }
    }
    return next();
  };
}

/** Build the Express app. Passing dbPath makes isolated tests easy. */
export async function createApp({
  dbPath = process.env.DB_PATH || DEFAULT_DB_PATH,
  backupDir = process.env.BACKUP_DIR || path.join(path.dirname(dbPath), 'backups'),
  quiet = false,
} = {}) {
  const store = await openDatabase(dbPath);
  const app = express();

  // Respect X-Forwarded-Proto behind Caddy / Nginx / Render / Railway.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Split deploy (Vercel -> Render): exact origins, wildcard hosts, or "*".
  // With credentials we must echo the request origin (cors does this for
  // RegExp/array matches); a literal "*" is converted to a match-all RegExp.
  const corsOrigins = buildCorsOrigins();
  if (!quiet) {
    console.log(
      corsOrigins
        ? `CORS allow-list: ${describeCorsOrigins(corsOrigins)}`
        : 'CORS: default wide-open (set CORS_ORIGIN to restrict to your Vercel domain)',
    );
  }
  app.use(
    corsOrigins
      ? cors({
          origin: corsOrigins,
          credentials: true,
          allowedHeaders: ['Content-Type', 'X-User-Id'],
          methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        })
      : cors(),
  );

  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.set('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  app.use(express.json({ limit: '16kb' }));

  if (!quiet) {
    app.use((req, res, next) => {
      const started = Date.now();
      res.on('finish', () => {
        console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - started}ms`);
      });
      next();
    });
  }

  // Anonymous per-browser identity: X-User-Id (from Vercel's localStorage) takes
  // priority, otherwise an HttpOnly cookie (same-origin Render deployment).
  // Each user gets a private task list with no signup friction; upgrade to JWT later.
  const crossOrigin = process.env.CROSS_ORIGIN === '1';
  app.use('/api', (req, res, next) => {
    const headerUser = req.get('X-User-Id');
    let userId =
      headerUser && /^[0-9a-f-]{36}$/i.test(headerUser)
        ? headerUser
        : readCookie(req.headers.cookie, 'tid');
    if (!userId || !/^[0-9a-f-]{36}$/i.test(userId)) {
      userId = crypto.randomUUID();
      res.cookie('tid', userId, {
        httpOnly: true,
        sameSite: crossOrigin ? 'none' : 'lax',
        secure: crossOrigin || (process.env.NODE_ENV === 'production' && req.secure),
        maxAge: 365 * 24 * 60 * 60 * 1000,
        path: '/',
      });
    }
    req.userId = userId;
    next();
  });

  // ETag + no-cache lets browsers revalidate API reads cheaply (304) without
  // serving stale task data after a mutation.
  app.use('/api', (req, res, next) => {
    if (req.method === 'GET') res.set('Cache-Control', 'private, no-cache');
    next();
  });
  app.use('/api', rateLimiter({ max: 600, windowMs: 60_000 }));

  // Deep health check: verifies the database too, so uptime monitors hitting
  // /api/health also wake a suspended Neon compute and catch a real outage.
  app.get('/api/health', async (_req, res) => {
    try {
      await store.ping();
      res.json({ status: 'ok', backend: store.backend, db: 'up' });
    } catch (error) {
      if (!quiet) console.error('Health check failed:', error?.message || error);
      res.status(503).json({ status: 'degraded', backend: store.backend, db: 'down' });
    }
  });
  app.use('/api/tasks', createTasksRouter(store));
  app.use('/api/history', createHistoryRouter(store));
  app.use('/api/admin', createAdminRouter({ store }));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found' }));

  // When the React app has been built, Express serves it too (single-port deploy).
  // Vite's hashed /assets files can be cached forever; index.html must stay fresh.
  if (fs.existsSync(CLIENT_DIST)) {
    app.use('/assets', express.static(path.join(CLIENT_DIST, 'assets'), {
      maxAge: '1y',
      immutable: true,
    }));
    app.use('/fonts', express.static(path.join(CLIENT_DIST, 'fonts'), {
      maxAge: '1y',
      immutable: true,
    }));
    app.use(express.static(CLIENT_DIST, {
      index: false,
      setHeaders(res, filePath) {
        res.setHeader(
          'Cache-Control',
          filePath.endsWith('index.html') ? 'no-cache' : 'public, max-age=3600',
        );
      },
    }));
    app.use((req, res, next) => {
      // HEAD must behave like GET for monitors and caches (no body, same status/headers).
      if ((req.method === 'GET' || req.method === 'HEAD') && !req.path.startsWith('/api')) {
        res.set('Cache-Control', 'no-cache');
        if (req.method === 'HEAD') {
          res.set('Content-Type', 'text/html; charset=UTF-8');
          return res.status(200).end();
        }
        return res.sendFile(path.join(CLIENT_DIST, 'index.html'));
      }
      return next();
    });
  }

  // Centralized error handler: errors with .status become 4xx, everything else 500.
  app.use((err, _req, res, _next) => {
    const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
    if (status >= 500 && !quiet) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
  });

  return { app, store };
}
