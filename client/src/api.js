/**
 * Thin fetch wrapper for the Express API.
 * - Same-origin (single Render service): Vite proxies /api in dev, Express serves all in prod.
 * - Split deploy (Vercel frontend + Render backend): set VITE_API_URL to the Render URL.
 *   A stable anonymous user id is stored in localStorage and sent as X-User-Id so
 *   mobile browsers never lose their task list to third-party cookie blocking.
 */
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
const USER_KEY = 'daily-todo-user-id';

function getUserId() {
  try {
    let id = localStorage.getItem(USER_KEY);
    if (!id) {
      id =
        typeof crypto?.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      localStorage.setItem(USER_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

async function request(path, options = {}) {
  const crossOrigin = Boolean(API_BASE);
  const userId = crossOrigin ? getUserId() : null;
  const response = await fetch(`${API_BASE}/api${path}`, {
    credentials: crossOrigin ? 'include' : 'same-origin',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(userId ? { 'X-User-Id': userId } : {}),
      ...(options.headers ?? {}),
    },
    // Render/Neon free tiers sleep when idle; first request can take 30–60s to wake.
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch {
      // Keep the status-based message.
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) return null;
  return response.json();
}

export const todoApi = {
  getTasks: (date) => request(`/tasks?date=${encodeURIComponent(date)}`),
  createTask: (payload) => request('/tasks', { method: 'POST', body: JSON.stringify(payload) }),
  updateTask: (id, changes) =>
    request(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(changes) }),
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),
  clearTasks: (date) => request(`/tasks?date=${encodeURIComponent(date)}`, { method: 'DELETE' }),
  getHistory: (days, endDate) =>
    request(`/history?days=${days}&endDate=${encodeURIComponent(endDate)}`),
  getArchive: (date) => request(`/history/archive?date=${encodeURIComponent(date)}`),
};
