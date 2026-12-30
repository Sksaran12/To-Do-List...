import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { nowTimestamp, shiftDateISO, toLocalDateISO } from './utils/date.js';

/**
 * Open the SQLite database and make sure the schema exists.
 * `node:sqlite` ships with Node.js 22+, so no native packages or DB server are required.
 */
export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  // timeout makes a second process (e.g. nightly backup) wait instead of failing with SQLITE_BUSY.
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
      task_date      TEXT    NOT NULL,
      created_date   TEXT    NOT NULL,
      completed_date TEXT,
      created_at     TEXT    NOT NULL,
      updated_at     TEXT    NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_user_date ON tasks(user_id, task_date);
  `);

  // Migrate databases created before per-user isolation was added.
  const columns = db.prepare('PRAGMA table_info(tasks)').all();
  if (!columns.some((col) => col.name === 'user_id')) {
    db.exec("ALTER TABLE tasks ADD COLUMN user_id TEXT NOT NULL DEFAULT 'default';");
    db.exec('CREATE INDEX IF NOT EXISTS idx_tasks_user_date ON tasks(user_id, task_date);');
  }

  return createStore(db);
}

function toTask(row) {
  if (!row) return null;
  return {
    id: row.id,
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

/** Small data-access layer: all SQL lives here and every query is scoped by userId. */
export function createStore(db) {
  return {
    close() {
      db.close();
    },

    listTasks(date = toLocalDateISO(), userId = 'default') {
      const rows = db
        .prepare(
          'SELECT * FROM tasks WHERE user_id = ? AND task_date = ? ORDER BY completed ASC, id ASC',
        )
        .all(userId, date);
      const tasks = rows.map(toTask);
      return { date, tasks, stats: summarize(date, tasks) };
    },

    getTask(id, userId = 'default') {
      return toTask(db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(id, userId));
    },

    createTask({ title, priority = 'medium', date = toLocalDateISO(), userId = 'default' }) {
      const timestamp = nowTimestamp();
      const result = db
        .prepare(`
          INSERT INTO tasks (user_id, title, priority, completed, task_date, created_date, created_at, updated_at)
          VALUES (?, ?, ?, 0, ?, ?, ?, ?)
        `)
        .run(userId, title, priority, date, date, timestamp, timestamp);
      return this.getTask(Number(result.lastInsertRowid), userId);
    },

    updateTask(id, changes, userId = 'default') {
      const existing = this.getTask(id, userId);
      if (!existing) return null;

      const title = changes.title ?? existing.title;
      const priority = changes.priority ?? existing.priority;
      const completed = changes.completed ?? existing.completed;
      // Record when a task is marked done; clear the timestamp if reopened.
      const completedDate = completed
        ? existing.completedDate ?? nowTimestamp()
        : null;

      db.prepare(`
        UPDATE tasks
        SET title = ?, priority = ?, completed = ?, completed_date = ?, updated_at = ?
        WHERE id = ? AND user_id = ?
      `).run(title, priority, completed ? 1 : 0, completedDate, nowTimestamp(), id, userId);

      return this.getTask(id, userId);
    },

    deleteTask(id, userId = 'default') {
      const result = db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(id, userId);
      return result.changes > 0;
    },

    clearTasks(date = toLocalDateISO(), userId = 'default') {
      const result = db.prepare('DELETE FROM tasks WHERE task_date = ? AND user_id = ?').run(date, userId);
      return result.changes;
    },

    /** Daily summary for the last `days` calendar days (used by the History view). */
    getHistory(days = 7, endDate = toLocalDateISO(), userId = 'default') {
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

      const byDate = new Map(rows.map((row) => [row.date, row]));
      const daily = [];
      for (let i = 0; i < safeDays; i += 1) {
        const date = shiftDateISO(startDate, i);
        const row = byDate.get(date) ?? { totalTasks: 0, completedTasks: 0 };
        daily.push({
          date,
          totalTasks: row.totalTasks,
          completedTasks: row.completedTasks,
          completionPercentage:
            row.totalTasks === 0 ? 0 : Math.round((row.completedTasks / row.totalTasks) * 100),
        });
      }

      const yesterdayDate = shiftDateISO(endDate, -1);
      const yesterday = byDate.get(yesterdayDate)
        ? {
            date: yesterdayDate,
            totalTasks: byDate.get(yesterdayDate).totalTasks,
            completedTasks: byDate.get(yesterdayDate).completedTasks,
            completionPercentage: Math.round(
              (byDate.get(yesterdayDate).completedTasks / byDate.get(yesterdayDate).totalTasks) * 100,
            ),
          }
        : null;

      return { endDate, daily, yesterday };
    },

    listTasksByDate(date, userId = 'default') {
      return this.listTasks(date, userId);
    },
  };
}
