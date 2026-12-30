import crypto from 'node:crypto';
import { Router } from 'express';

/** Token-protected backup download used by scheduled off-site backups. */
export function createAdminRouter({ store }) {
  const router = Router();

  router.post('/backup', async (req, res, next) => {
    const token = process.env.BACKUP_TOKEN;
    if (!token) {
      return res.status(503).json({ error: 'Backups are not configured' });
    }
    const provided = req.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
    const a = Buffer.from(provided);
    const b = Buffer.from(token);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
      const backup = await store.exportBackup();
      if (backup.format === 'sqlite') {
        return res.download(backup.filePath, backup.fileName);
      }
      res.set('Content-Disposition', `attachment; filename="${backup.fileName}"`);
      return res.type('application/json').send(backup.body);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
