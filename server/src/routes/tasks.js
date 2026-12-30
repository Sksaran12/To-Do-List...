import { Router } from 'express';
import { isValidDateISO, toLocalDateISO } from '../utils/date.js';

const VALID_PRIORITIES = new Set(['high', 'medium', 'low']);

function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function resolveDate(value) {
  if (value === undefined) return toLocalDateISO();
  if (!isValidDateISO(value)) throw badRequest('date must be a valid YYYY-MM-DD calendar date');
  return value;
}

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('id must be a positive integer');
  return id;
}

function validateTitle(title) {
  if (typeof title !== 'string') throw badRequest('title must be a string');
  const trimmed = title.trim();
  if (!trimmed || trimmed.length > 200) {
    throw badRequest('title must be between 1 and 200 characters');
  }
  return trimmed;
}

export function createTasksRouter(store) {
  const router = Router();

  // GET /api/tasks?date=YYYY-MM-DD -> today's tasks + daily stats (defaults to today)
  router.get('/', async (req, res) => {
    res.json(await store.listTasks(resolveDate(req.query.date), req.userId));
  });

  // POST /api/tasks -> create a task
  router.post('/', async (req, res) => {
    const { title, priority = 'medium', date } = req.body ?? {};
    const cleanTitle = validateTitle(title);
    if (!VALID_PRIORITIES.has(priority)) {
      throw badRequest('priority must be high, medium, or low');
    }
    const task = await store.createTask({
      title: cleanTitle,
      priority,
      date: resolveDate(date),
      userId: req.userId,
    });
    res.status(201).json(task);
  });

  // PUT /api/tasks/:id -> update title, completion, or priority
  router.put('/:id', async (req, res) => {
    const id = parseId(req.params.id);
    const { title, completed, priority } = req.body ?? {};
    const changes = {};

    if (title !== undefined) changes.title = validateTitle(title);
    if (completed !== undefined) {
      if (typeof completed !== 'boolean') throw badRequest('completed must be a boolean');
      changes.completed = completed;
    }
    if (priority !== undefined) {
      if (!VALID_PRIORITIES.has(priority)) {
        throw badRequest('priority must be high, medium, or low');
      }
      changes.priority = priority;
    }
    if (Object.keys(changes).length === 0) {
      throw badRequest('provide at least one field to update');
    }

    const task = await store.updateTask(id, changes, req.userId);
    if (!task) return res.status(404).json({ error: 'task not found' });
    return res.json(task);
  });

  // DELETE /api/tasks/:id -> delete one task
  router.delete('/:id', async (req, res) => {
    const id = parseId(req.params.id);
    if (!(await store.deleteTask(id, req.userId))) {
      return res.status(404).json({ error: 'task not found' });
    }
    return res.status(204).end();
  });

  // DELETE /api/tasks?date=YYYY-MM-DD -> daily reset (clears that day's tasks)
  router.delete('/', async (req, res) => {
    const date = resolveDate(req.query.date);
    res.json({ date, deletedCount: await store.clearTasks(date, req.userId) });
  });

  return router;
}
