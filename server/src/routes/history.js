import { Router } from 'express';
import { isValidDateISO, toLocalDateISO } from '../utils/date.js';

export function createHistoryRouter(store) {
  const router = Router();

  // GET /api/history?days=7 -> daily completion stats + yesterday's summary
  router.get('/', async (req, res) => {
    const days = req.query.days === undefined ? 7 : Number(req.query.days);
    if (!Number.isInteger(days) || days < 1 || days > 90) {
      return res.status(400).json({ error: 'days must be an integer between 1 and 90' });
    }

    let endDate = toLocalDateISO();
    if (req.query.endDate !== undefined) {
      if (!isValidDateISO(req.query.endDate)) {
        return res.status(400).json({ error: 'endDate must be a valid YYYY-MM-DD date' });
      }
      endDate = req.query.endDate;
    }

    return res.json(await store.getHistory(days, endDate, req.userId));
  });

  // GET /api/history/archive?date=YYYY-MM-DD -> tasks from a past day
  router.get('/archive', async (req, res) => {
    if (!isValidDateISO(req.query.date)) {
      return res.status(400).json({ error: 'date must be a valid YYYY-MM-DD date' });
    }
    return res.json(await store.listTasksByDate(req.query.date, req.userId));
  });

  return router;
}
