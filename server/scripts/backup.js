import path from 'node:path';
import { createBackup } from '../src/backup.js';

const dbPath = process.env.DB_PATH || path.join(process.cwd(), 'server/data/todo.db');
const backupDir = process.env.BACKUP_DIR;
const { filePath, size } = createBackup({ dbPath, backupDir });

console.log(`Backup saved: ${filePath} (${Math.round(size / 1024)} KB)`);
