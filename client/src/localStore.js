import { shiftDateISO } from './utils/date.js';

/**
 * localStorage fallback so the app still works when the API is offline.
 * Each calendar date is stored under its own key: daily-todo:YYYY-MM-DD
 */
const KEY_PREFIX = 'daily-todo:';
const HISTORY_KEY = 'daily-todo:history';

export function computeStats(date, tasks) {
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((task) => task.completed).length;
  return {
    date,
    totalTasks,
    completedTasks,
    completionPercentage: totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100),
  };
}

function keyFor(date) {
  return `${KEY_PREFIX}${date}`;
}

export function loadLocalDay(date) {
  try {
    const tasks = JSON.parse(localStorage.getItem(keyFor(date)) ?? '[]');
    const safeTasks = Array.isArray(tasks) ? tasks : [];
    return { date, tasks: safeTasks, stats: computeStats(date, safeTasks) };
  } catch {
    return { date, tasks: [], stats: computeStats(date, []) };
  }
}

export function saveLocalDay(date, tasks) {
  try {
    localStorage.setItem(keyFor(date), JSON.stringify(tasks));
  } catch {
    // Storage might be full or disabled; the in-memory state still works.
  }
  return { date, tasks, stats: computeStats(date, tasks) };
}

export function loadLocalHistory(days, endDate) {
  const startDate = shiftDateISO(endDate, -(days - 1));
  const daily = [];
  for (let i = 0; i < days; i += 1) {
    const date = shiftDateISO(startDate, i);
    daily.push(loadLocalDay(date).stats);
  }
  return {
    endDate,
    daily,
    yesterday: daily.find((item) => item.date === shiftDateISO(endDate, -1)) ?? null,
  };
}

export function loadCachedHistory() {
  try {
    const value = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? 'null');
    return value && Array.isArray(value.daily) ? value : null;
  } catch {
    return null;
  }
}

export function saveCachedHistory(history) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    // Ignore storage errors.
  }
}

export function makeLocalTask(title, priority, date) {
  const timestamp = new Date().toISOString();
  return {
    id: Date.now(),
    title,
    priority,
    completed: false,
    taskDate: date,
    createdDate: date,
    completedDate: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}
