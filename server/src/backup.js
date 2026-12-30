import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Online SQLite snapshot via VACUUM INTO — safe while the server is serving users.
 * Returns the created file so it can be downloaded or uploaded off-box.
 */
export function createBackup({ dbPath, backupDir, keep = 14 }) {
  const dir = backupDir ?? path.join(path.dirname(dbPath), 'backups');
  fs.mkdirSync(dir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
  const fileName = `todo-${stamp}.db`;
  const target = path.join(dir, fileName);
  const escaped = target.replace(/'/g, "''");

  const db = new DatabaseSync(dbPath, { timeout: 5000 });
  db.exec(`VACUUM INTO '${escaped}'`);
  db.close();

  // Prune old local snapshots (off-site copies are handled by the backup workflow).
  const files = fs
    .readdirSync(dir)
    .filter((name) => name.startsWith('todo-') && name.endsWith('.db'))
    .sort();
  for (const old of files.slice(0, -keep)) fs.unlinkSync(path.join(dir, old));

  return { fileName, filePath: target, size: fs.statSync(target).size };
}
