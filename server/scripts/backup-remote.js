/**
 * Download a backup from the deployed admin endpoint (Render + Neon Postgres)
 * without depending on GitHub Actions runners.
 *
 * Usage:
 *   $env:BACKUP_TOKEN="..."   # PowerShell
 *   npm run backup:remote
 *
 * Reads BACKUP_TOKEN / APP_URL from the environment, or from .env.local at the
 * project root (real environment variables take precedence). Saves both the
 * raw export and a .gz copy into server/backups/ (git-ignored).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../..');

// Minimal .env.local loader so the token never has to be pasted into the command line.
const envLocalPath = path.join(root, '.env.local');
if (fs.existsSync(envLocalPath)) {
  for (const line of fs.readFileSync(envLocalPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match || line.trimStart().startsWith('#')) continue;
    let value = match[2];
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[match[1]] ??= value;
  }
}

const APP_URL = (process.env.APP_URL || 'https://daily-todo-api.onrender.com').replace(/\/+$/, '');
const TOKEN = process.env.BACKUP_TOKEN;

if (!TOKEN) {
  console.error(
    'Missing BACKUP_TOKEN. Set it in your environment or add BACKUP_TOKEN=<token> to .env.local',
  );
  process.exit(1);
}

const outDir = path.join(root, 'server', 'backups');
fs.mkdirSync(outDir, { recursive: true });

async function run() {
  console.log(`Requesting backup from ${APP_URL}/api/admin/backup ...`);
  const response = await fetch(`${APP_URL}/api/admin/backup`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}` },
    signal: AbortSignal.timeout(180_000), // free-tier cold start + export
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Backup failed: HTTP ${response.status} ${body.slice(0, 300)}`);
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('json');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const rawPath = path.join(outDir, `remote-todo-${stamp}.${isJson ? 'json' : 'db'}`);
  const gzPath = `${rawPath}.gz`;

  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length === 0) throw new Error('Backup response was empty.');

  fs.writeFileSync(rawPath, buffer);
  fs.writeFileSync(gzPath, zlib.gzipSync(buffer, { level: 9 }));

  console.log(`Backup saved: ${path.relative(root, rawPath)} (${buffer.length} bytes)`);
  console.log(`Compressed:   ${path.relative(root, gzPath)} (${fs.statSync(gzPath).size} bytes)`);
}

run().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
