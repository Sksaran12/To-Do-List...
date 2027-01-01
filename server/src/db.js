import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';
import { createBackup } from './backup.js';
import { nowTimestamp, shiftDateISO, toLocalDateISO } from './utils/date.js';

/** Choose backend: DATABASE_URL (Neon/Postgres) for free cloud hosting, else local SQLite. */
export async function openDatabase(dbPath, databaseUrl = process.env.DATABASE_URL) {
  if (databaseUrl) return createPostgresStore(databaseUrl);
  return createSqliteStore(dbPath);
}

function toTask(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    title: row.title,
    priority: row.priority,
    completed: Boolean(row.completed),
    taskDate: row.task_date,
    createdDate: row.created_date,
    completedDate: row.completed_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function summarize(date, rows) {
  const totalTasks = rows.length;
  const completedTasks = rows.filter((task) => task.completed).length;
  return {
    date,
    totalTasks,
    completedTasks,
    completionPercentage: totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100),
  };
}

function formatHistory(rows, days, endDate) {
  const safeDays = Math.min(Math.max(days, 1), 90);
  const startDate = shiftDateISO(endDate, -(safeDays - 1));
  const byDate = new Map(rows.map((row) => [row.date, row]));
  const daily = [];
  for (let i = 0; i < safeDays; i += 1) {
    const date = shiftDateISO(startDate, i);
    const row = byDate.get(date) ?? { totalTasks: 0, completedTasks: 0 };
    daily.push({
      date,
      totalTasks: Number(row.totalTasks),
      completedTasks: Number(row.completedTasks),
      completionPercentage:
        row.totalTasks === 0 ? 0 : Math.round((Number(row.completedTasks) / Number(row.totalTasks)) * 100),
    });
  }

  const yesterdayDate = shiftDateISO(endDate, -1);
  const y = byDate.get(yesterdayDate);
  const yesterday = y && Number(y.totalTasks) > 0
    ? {
        date: yesterdayDate,
        totalTasks: Number(y.totalTasks),
        completedTasks: Number(y.completedTasks),
        completionPercentage: Math.round((Number(y.completedTasks) / Number(y.totalTasks)) * 100),
      }
    : null;

  return { endDate, daily, yesterday };
}

/* ----------------------------- SQLite (local / paid disk) ----------------------------- */

function createSqliteStore(dbPath) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath, { timeout: 5000 });
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id        TEXT    NOT NULL DEFAULT 'default',
      title          TEXT    NOT NULL CHECK (length(trim(title)) > 0),
      priority       TEXT    NOT NULL DEFAULT 'medium'
                     CHECK (priority IN ('high', 'medium', 'low')),
      completed      INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
      archived       INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
      task_date      TEXT    NOT NULL,
      created_date   TEXT    NOT NULL,
      completed_date TEXT,
      created_at     TEXT    NOT NULL,
      updated_at     TEXT    NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tasks_user_date ON tasks(user_id, task_date);
  `);

  const columns = db.prepare('PRAGMA table_info(tasks)').all();
  if (!columns.some((col) => col.name === 'user_id')) {
    db.exec("ALTER TABLE tasks ADD COLUMN user_id TEXT NOT NULL DEFAULT 'default';");
    db.exec('CREATE INDEX IF NOT EXISTS idx_tasks_user_date ON tasks(user_id, task_date);');
  }
  if (!columns.some((col) => col.name === 'archived')) {
    db.exec('ALTER TABLE tasks ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;');
  }

  const getTask = (id, userId = 'default') =>
    toTask(db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(id, userId));

  return {
    backend: 'sqlite',

    async close() {
      db.close();
    },

    async ping() {
      db.prepare('SELECT 1').get();
    },

    // Active list = today's tasks + unfinished tasks carried forward from earlier days.
    // Nothing is auto-deleted at midnight; completed tasks stay in their original day's history.
    async listTasks(date = toLocalDateISO(), userId = 'default') {
      const rows = db
        .prepare(`
          SELECT * FROM tasks
          WHERE user_id = ? AND archived = 0
            AND (task_date = ? OR (task_date < ? AND completed = 0))
          ORDER BY (task_date < ?) DESC, completed ASC, id ASC
        `)
        .all(userId, date, date, date);
      const tasks = rows.map((row) => ({ ...toTask(row), carriedOver: row.task_date < date }));
      return { date, tasks, stats: summarize(date, tasks) };
    },

    getTask,

    async createTask({ title, priority = 'medium', date = toLocalDateISO(), userId = 'default' }) {
      const timestamp = nowTimestamp();
      const result = db
        .prepare(`
          INSERT INTO tasks (user_id, title, priority, completed, task_date, created_date, created_at, updated_at)
          VALUES (?, ?, ?, 0, ?, ?, ?, ?)
        `)
        .run(userId, title, priority, date, date, timestamp, timestamp);
      return getTask(Number(result.lastInsertRowid), userId);
    },

    async updateTask(id, changes, userId = 'default') {
      const existing = getTask(id, userId);
      if (!existing) return null;
      const title = changes.title ?? existing.title;
      const priority = changes.priority ?? existing.priority;
      const completed = changes.completed ?? existing.completed;
      const completedDate = completed ? existing.completedDate ?? nowTimestamp() : null;

      db.prepare(`
        UPDATE tasks
        SET title = ?, priority = ?, completed = ?, completed_date = ?, updated_at = ?
        WHERE id = ? AND user_id = ?
      `).run(title, priority, completed ? 1 : 0, completedDate, nowTimestamp(), id, userId);
      return getTask(id, userId);
    },

    // Soft-archive: tasks are hidden from the active list but kept for History/backups.
    async deleteTask(id, userId = 'default') {
      return db
        .prepare('UPDATE tasks SET archived = 1 WHERE id = ? AND user_id = ? AND archived = 0')
        .run(id, userId).changes > 0;
    },

    async clearTasks(date = toLocalDateISO(), userId = 'default') {
      return db
        .prepare('UPDATE tasks SET archived = 1 WHERE task_date = ? AND user_id = ? AND archived = 0')
        .run(date, userId).changes;
    },

    async getHistory(days = 7, endDate = toLocalDateISO(), userId = 'default') {
      const safeDays = Math.min(Math.max(days, 1), 90);
      const startDate = shiftDateISO(endDate, -(safeDays - 1));
      const rows = db
        .prepare(`
          SELECT task_date AS date,
                 COUNT(*) AS totalTasks,
                 SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS completedTasks
          FROM tasks
          WHERE user_id = ? AND task_date >= ? AND task_date <= ?
          GROUP BY task_date
          ORDER BY task_date ASC
        `)
        .all(userId, startDate, endDate);
      return formatHistory(rows, safeDays, endDate);
    },

    // History archive for a past day includes archived (reset/deleted) tasks.
    async listTasksByDate(date, userId = 'default') {
      const rows = db
        .prepare('SELECT * FROM tasks WHERE user_id = ? AND task_date = ? ORDER BY completed ASC, id ASC')
        .all(userId, date);
      const tasks = rows.map(toTask);
      return { date, tasks, stats: summarize(date, tasks) };
    },

    async exportBackup() {
      const backup = createBackup({ dbPath });
      return { fileName: backup.fileName, filePath: backup.filePath, format: 'sqlite' };
    },
  };
}

/* --------------------------- Postgres (Neon free tier) --------------------------- */

async function createPostgresStore(databaseUrl) {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 8_000,
  });

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tasks (
      id             BIGSERIAL PRIMARY KEY,
      user_id        TEXT    NOT NULL DEFAULT 'default',
      title          TEXT    NOT NULL CHECK (length(trim(title)) > 0),
      priority       TEXT    NOT NULL DEFAULT 'medium'
                     CHECK (priority IN ('high', 'medium', 'low')),
      completed      BOOLEAN NOT NULL DEFAULT FALSE,
      archived       BOOLEAN NOT NULL DEFAULT FALSE,
      task_date      TEXT    NOT NULL,
      created_date   TEXT    NOT NULL,
      completed_date TEXT,
      created_at     TEXT    NOT NULL,
      updated_at     TEXT    NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tasks_user_date ON tasks(user_id, task_date);
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE;
  `);

  const getTask = async (id, userId = 'default') => {
    const { rows } = await pool.query('SELECT * FROM tasks WHERE id = $1 AND user_id = $2', [id, userId]);
    return toTask(rows[0]);
  };

  return {
    backend: 'postgres',

    async close() {
      await pool.end();
    },

    async ping() {
      await pool.query('SELECT 1');
    },

    // Active list = today's tasks + unfinished tasks carried forward from earlier days.
    async listTasks(date = toLocalDateISO(), userId = 'default') {
      const { rows } = await pool.query(
        `SELECT * FROM tasks
         WHERE user_id = $1 AND archived = FALSE
           AND (task_date = $2 OR (task_date < $2 AND completed = FALSE))
         ORDER BY (task_date < $2) DESC, completed ASC, id ASC`,
        [userId, date],
      );
      const tasks = rows.map((row) => ({ ...toTask(row), carriedOver: row.task_date < date }));
      return { date, tasks, stats: summarize(date, tasks) };
    },

    getTask,

    async createTask({ title, priority = 'medium', date = toLocalDateISO(), userId = 'default' }) {
      const timestamp = nowTimestamp();
      const { rows } = await pool.query(
        `INSERT INTO tasks (user_id, title, priority, completed, task_date, created_date, created_at, updated_at)
         VALUES ($1, $2, $3, FALSE, $4, $5, $6, $7) RETURNING *`,
        [userId, title, priority, date, date, timestamp, timestamp],
      );
      return toTask(rows[0]);
    },

    async updateTask(id, changes, userId = 'default') {
      const existing = await getTask(id, userId);
      if (!existing) return null;
      const title = changes.title ?? existing.title;
      const priority = changes.priority ?? existing.priority;
      const completed = changes.completed ?? existing.completed;
      const completedDate = completed ? existing.completedDate ?? nowTimestamp() : null;

      const { rows } = await pool.query(
        `UPDATE tasks
         SET title = $1, priority = $2, completed = $3, completed_date = $4, updated_at = $5
         WHERE id = $6 AND user_id = $7 RETURNING *`,
        [title, priority, completed, completedDate, nowTimestamp(), id, userId],
      );
      return toTask(rows[0]);
    },

    // Soft-archive instead of DELETE so History and backups keep every task.
    async deleteTask(id, userId = 'default') {
      const { rowCount } = await pool.query(
        'UPDATE tasks SET archived = TRUE WHERE id = $1 AND user_id = $2 AND archived = FALSE',
        [id, userId],
      );
      return rowCount > 0;
    },

    async clearTasks(date = toLocalDateISO(), userId = 'default') {
      const { rowCount } = await pool.query(
        'UPDATE tasks SET archived = TRUE WHERE task_date = $1 AND user_id = $2 AND archived = FALSE',
        [date, userId],
      );
      return rowCount;
    },

    async getHistory(days = 7, endDate = toLocalDateISO(), userId = 'default') {
      const safeDays = Math.min(Math.max(days, 1), 90);
      const startDate = shiftDateISO(endDate, -(safeDays - 1));
      const { rows } = await pool.query(
        `SELECT task_date AS date,
                COUNT(*) AS "totalTasks",
                SUM(CASE WHEN completed THEN 1 ELSE 0 END) AS "completedTasks"
         FROM tasks
         WHERE user_id = $1 AND task_date >= $2 AND task_date <= $3
         GROUP BY task_date
         ORDER BY task_date ASC`,
        [userId, startDate, endDate],
      );
      return formatHistory(rows, safeDays, endDate);
    },

    // History archive for a past day includes archived (reset/deleted) tasks.
    async listTasksByDate(date, userId = 'default') {
      const { rows } = await pool.query(
        'SELECT * FROM tasks WHERE user_id = $1 AND task_date = $2 ORDER BY completed ASC, id ASC',
        [userId, date],
      );
      const tasks = rows.map(toTask);
      return { date, tasks, stats: summarize(date, tasks) };
    },

    async exportBackup() {
      const { rows } = await pool.query('SELECT * FROM tasks ORDER BY id');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
      return {
        fileName: `todo-${stamp}.json`,
        body: JSON.stringify({ exportedAt: new Date().toISOString(), tasks: rows }, null, 2),
        format: 'json',
      };
    },
  };
}
