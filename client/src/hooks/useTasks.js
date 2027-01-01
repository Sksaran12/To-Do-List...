import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, todoApi } from '../api.js';
import {
  computeStats,
  loadCachedHistory,
  loadLocalDay,
  loadLocalHistory,
  makeLocalTask,
  saveCachedHistory,
  saveLocalDay,
} from '../localStore.js';
import { toLocalDateISO } from '../utils/date.js';

const withStats = (date, tasks) => ({ date, tasks, stats: computeStats(date, tasks) });

/**
 * Custom hook holding all task state and API/localStorage logic.
 * Mutations apply the server's response immediately instead of refetching
 * the whole list on every tap, which keeps mobile interactions snappy.
 */
export function useTasks() {
  const [today, setToday] = useState(() => toLocalDateISO());
  const [day, setDay] = useState(() => loadLocalDay(toLocalDateISO()));
  const [history, setHistory] = useState(
    () => loadCachedHistory() ?? loadLocalHistory(7, toLocalDateISO()),
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [filter, setFilter] = useState('all');
  const [tab, setTab] = useState('today');

  const inflight = useRef(null);
  const lastSync = useRef({ date: '', at: 0 });

  const fetchFresh = useCallback(async (date) => {
    const [freshDay, freshHistory] = await Promise.all([
      todoApi.getTasks(date),
      todoApi.getHistory(7, date),
    ]);
    setDay(freshDay);
    setHistory(freshHistory);
    saveLocalDay(freshDay.date, freshDay.tasks);
    saveCachedHistory(freshHistory);
    setOffline(false);
    lastSync.current = { date, at: Date.now() };
  }, []);

  const refreshHistory = useCallback(async (date) => {
    try {
      const freshHistory = await todoApi.getHistory(7, date);
      setHistory(freshHistory);
      saveCachedHistory(freshHistory);
    } catch {
      // Day data is already current; keep the cached history for later.
    }
  }, []);

  const load = useCallback(
    async ({ force = false } = {}) => {
      if (inflight.current && !force) return inflight.current;
      if (!force && lastSync.current.date === today && Date.now() - lastSync.current.at < 10_000) {
        setLoading(false);
        return undefined;
      }
      setRefreshing(true);
      const promise = fetchFresh(today)
        .catch(() => {
          setDay(loadLocalDay(today));
          setHistory(loadCachedHistory() ?? loadLocalHistory(7, today));
          setOffline(true);
        })
        .finally(() => {
          inflight.current = null;
          setLoading(false);
          setRefreshing(false);
        });
      inflight.current = promise;
      return promise;
    },
    [fetchFresh, today],
  );

  useEffect(() => {
    load();
  }, [load]);

  // Detect midnight while the page stays open; skip redundant reloads on tab focus.
  useEffect(() => {
    const checkDate = () => {
      const current = toLocalDateISO();
      setToday((previous) => (previous === current ? previous : current));
    };
    const timer = setInterval(checkDate, 30_000);
    const onVisible = () => {
      checkDate();
      if (document.visibilityState === 'visible' && Date.now() - lastSync.current.at > 30_000) {
        load();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  const commitLocal = useCallback(
    (tasks) => {
      const next = withStats(today, tasks);
      setDay(next);
      saveLocalDay(today, tasks);
      setHistory((previous) => {
        const daily = (previous.daily ?? []).some((item) => item.date === today)
          ? previous.daily.map((item) => (item.date === today ? next.stats : item))
          : [...(previous.daily ?? []), next.stats];
        const updated = { endDate: today, daily: daily.slice(-7), yesterday: previous.yesterday };
        saveCachedHistory(updated);
        return updated;
      });
    },
    [today],
  );

  /**
   * Try the API first; if the network is down, apply the same change locally.
   * ApiError (4xx/5xx from our server) is shown to the user instead of faking success.
   */
  const runMutation = useCallback(
    async (serverAction, localTransform) => {
      setBusy(true);
      setError('');
      try {
        if (offline) throw new TypeError('offline');
        const result = await serverAction();
        if (result?.clearAll) {
          commitLocal([]);
        } else if (result?.id !== undefined) {
          const tasks = day.tasks.some((item) => item.id === result.id)
            ? day.tasks.map((item) =>
                item.id === result.id
                  ? { ...result, ...(item.carriedOver ? { carriedOver: true } : {}) }
                  : item,
              )
            : [...day.tasks, result];
          commitLocal(tasks);
        } else {
          commitLocal(localTransform(day.tasks));
        }
        setOffline(false);
        refreshHistory(today);
      } catch (err) {
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setOffline(true);
          commitLocal(localTransform(day.tasks));
        }
      } finally {
        setBusy(false);
      }
    },
    [offline, day.tasks, commitLocal, refreshHistory, today],
  );

  const addTask = useCallback(
    (title, priority) => {
      const cleanTitle = title.trim();
      if (!cleanTitle) {
        setError('Please enter a task first.');
        return Promise.resolve();
      }
      return runMutation(
        () => todoApi.createTask({ title: cleanTitle, priority, date: today }),
        (tasks) => [...tasks, makeLocalTask(cleanTitle, priority, today)],
      );
    },
    [runMutation, today],
  );

  const toggleTask = useCallback(
    (task) =>
      runMutation(
        () => todoApi.updateTask(task.id, { completed: !task.completed }),
        (tasks) =>
          tasks.map((item) =>
            item.id === task.id
              ? {
                  ...item,
                  completed: !item.completed,
                  completedDate: !item.completed ? new Date().toISOString() : null,
                }
              : item,
          ),
      ),
    [runMutation],
  );

  const deleteTask = useCallback(
    (id) =>
      runMutation(
        () => todoApi.deleteTask(id),
        (tasks) => tasks.filter((item) => item.id !== id),
      ),
    [runMutation],
  );

  const clearToday = useCallback(
    () =>
      runMutation(
        async () => ({ ...(await todoApi.clearTasks(today)), clearAll: true }),
        () => [],
      ),
    [runMutation, today],
  );

  const clearCompleted = useCallback(
    () =>
      runMutation(
        () =>
          Promise.all(
            day.tasks.filter((task) => task.completed).map((task) => todoApi.deleteTask(task.id)),
          ),
        (tasks) => tasks.filter((task) => !task.completed),
      ),
    [runMutation, day.tasks],
  );

  const visibleTasks = day.tasks.filter((task) => {
    if (filter === 'active') return !task.completed;
    if (filter === 'completed') return task.completed;
    return true;
  });

  const activeCount = day.tasks.filter((task) => !task.completed).length;
  const completedCount = day.tasks.length - activeCount;

  return {
    today,
    day,
    visibleTasks,
    history,
    loading,
    refreshing,
    busy,
    error,
    offline,
    filter,
    setFilter,
    tab,
    setTab,
    activeCount,
    completedCount,
    addTask,
    toggleTask,
    deleteTask,
    clearToday,
    clearCompleted,
    dismissError: () => setError(''),
    reload: () => load({ force: true }),
  };
}
