/**
 * Thin fetch wrapper for the Express API.
 * Vite proxies /api to http://127.0.0.1:3001 during development.
 */
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
    signal: AbortSignal.timeout(4000),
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
