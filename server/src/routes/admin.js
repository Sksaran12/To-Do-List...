import crypto from 'node:crypto';
import { Router } from 'express';
import { createBackup } from '../backup.js';

/** Token-protected backup download used by scheduled off-site backups. */
export function createAdminRouter({ dbPath, backupDir }) {
  const router = Router();

  router.post('/backup', (req, res) => {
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

    const backup = createBackup({ dbPath, backupDir });
    return res.download(backup.filePath, backup.fileName);
  });

  return router;
}
