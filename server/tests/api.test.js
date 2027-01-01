import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { shiftDateISO, toLocalDateISO } from '../src/utils/date.js';

let app;
let server;
let baseUrl;
let store;
let cookie = '';
const backupDir = path.join(os.tmpdir(), 'daily-todo-test-backups');

async function api(path, options = {}) {
  const { user, headers, ...rest } = options;
  const setCookie = user ? `tid=${user}` : cookie;
  const response = await fetch(`${baseUrl}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(setCookie ? { Cookie: setCookie } : {}),
      ...(headers ?? {}),
    },
    body: rest.body === undefined ? undefined : JSON.stringify(rest.body),
  });
  const newCookie = response.headers.get('set-cookie');
  if (!user && newCookie) cookie = newCookie.split(';')[0];
  const text = await response.text();
  return {
    status: response.status,
    body: text ? JSON.parse(text) : null,
    cookie: newCookie?.split(';')[0] ?? null,
  };
}

before(async () => {
  ({ app, store } = await createApp({ dbPath: ':memory:', backupDir, quiet: true }));
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await store.close();
  fs.rmSync(backupDir, { recursive: true, force: true });
});

beforeEach(async () => {
  // Fresh anonymous identity per test: archived rows are intentionally kept
  // forever, so a unique user id guarantees complete isolation between tests.
  cookie = `tid=${crypto.randomUUID()}`;
});

describe('Daily Todo API', () => {
  it('responds to health checks', async () => {
    const res = await api('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.backend, 'sqlite');
    assert.equal(res.body.db, 'up');
  });

  it('answers HEAD health checks without a body', async () => {
    const res = await fetch(`${baseUrl}/api/health`, { method: 'HEAD' });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
  });

  it('supports full task CRUD and daily stats', async () => {
    const created = await api('/api/tasks', {
      method: 'POST',
      body: { title: '  Study React hooks  ', priority: 'high' },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.title, 'Study React hooks');
    assert.equal(created.body.completed, false);
    assert.equal(created.body.completedDate, null);
    assert.equal(created.body.taskDate, toLocalDateISO());

    const second = await api('/api/tasks', { method: 'POST', body: { title: 'Walk' } });
    assert.equal(second.status, 201);

    const toggled = await api(`/api/tasks/${created.body.id}`, {
      method: 'PUT',
      body: { completed: true },
    });
    assert.equal(toggled.status, 200);
    assert.equal(toggled.body.completed, true);
    assert.ok(toggled.body.completedDate);

    const list = await api('/api/tasks');
    assert.equal(list.body.tasks.length, 2);
    assert.deepEqual(list.body.stats, {
      date: toLocalDateISO(),
      totalTasks: 2,
      completedTasks: 1,
      completionPercentage: 50,
    });

    const deleted = await api(`/api/tasks/${second.body.id}`, { method: 'DELETE' });
    assert.equal(deleted.status, 204);

    const missing = await api(`/api/tasks/${second.body.id}`, { method: 'DELETE' });
    assert.equal(missing.status, 404);
  });

  it('validates bad input with 400 responses', async () => {
    const cases = [
      ['/api/tasks', { method: 'POST', body: { title: '   ' } }],
      ['/api/tasks', { method: 'POST', body: { title: 'x'.repeat(201) } }],
      ['/api/tasks', { method: 'POST', body: { title: 'A', priority: 'urgent' } }],
      ['/api/tasks?date=2026-99-99', { method: 'GET' }],
      ['/api/tasks/abc', { method: 'DELETE' }],
      ['/api/history?days=400', { method: 'GET' }],
    ];
    for (const [path, options] of cases) {
      const res = await api(path, options);
      assert.equal(res.status, 400, `expected 400 for ${path}`);
      assert.ok(typeof res.body.error === 'string');
    }

    const missing = await api('/api/tasks/999999', {
      method: 'PUT',
      body: { completed: true },
    });
    assert.equal(missing.status, 404);
  });

  it('carries unfinished past tasks forward, archives today on reset, and keeps history', async () => {
    const yesterday = shiftDateISO(toLocalDateISO(), -1);
    const carried = await api('/api/tasks', {
      method: 'POST',
      body: { title: 'Yesterday open', date: yesterday },
    });
    const doneYesterday = await api('/api/tasks', {
      method: 'POST',
      body: { title: 'Yesterday done', date: yesterday },
    });
    await api(`/api/tasks/${doneYesterday.body.id}`, { method: 'PUT', body: { completed: true } });
    const done = await api('/api/tasks', {
      method: 'POST',
      body: { title: 'Today done', date: toLocalDateISO() },
    });
    await api(`/api/tasks/${done.body.id}`, { method: 'PUT', body: { completed: true } });
    await api('/api/tasks', { method: 'POST', body: { title: 'Today open' } });

    const todayList = await api('/api/tasks');
    // Today's 2 tasks + yesterday's unfinished task carried forward.
    assert.equal(todayList.body.tasks.length, 3);
    const carriedItem = todayList.body.tasks.find((task) => task.id === carried.body.id);
    assert.equal(carriedItem.carriedOver, true);
    assert.equal(todayList.body.tasks.some((task) => task.id === doneYesterday.body.id), false);

    const history = await api('/api/history?days=7');
    assert.equal(history.body.daily.length, 7);
    assert.equal(history.body.yesterday.totalTasks, 2);
    assert.equal(history.body.yesterday.completedTasks, 1);
    assert.equal(history.body.daily.at(-1).completionPercentage, 50);

    // Reset today archives today's rows only; the carried-over task stays active.
    const cleared = await api('/api/tasks', { method: 'DELETE' });
    assert.equal(cleared.body.deletedCount, 2);
    const afterReset = await api('/api/tasks');
    assert.equal(afterReset.body.tasks.length, 1);
    assert.equal(afterReset.body.tasks[0].id, carried.body.id);

    // Soft-archived tasks remain visible in History instead of being erased.
    assert.equal((await api(`/api/history/archive?date=${toLocalDateISO()}`)).body.tasks.length, 2);
    assert.equal((await api(`/api/history/archive?date=${yesterday}`)).body.tasks.length, 2);
  });

  it('issues an HttpOnly cookie and isolates each browser user', async () => {
    cookie = ''; // simulate a first-time visitor with no cookie
    const firstUser = await api('/api/tasks');
    assert.ok(firstUser.cookie?.startsWith('tid='));
    const created = await api('/api/tasks', { method: 'POST', body: { title: 'Private task' } });
    assert.equal(created.status, 201);

    const otherUserCookie = 'tid=11111111-2222-4333-8444-555555555555';
    const otherList = await api('/api/tasks', { user: otherUserCookie.slice(4) });
    assert.equal(otherList.body.tasks.length, 0);

    // Another user cannot update or delete the first user's task.
    const blockedUpdate = await api(`/api/tasks/${created.body.id}`, {
      method: 'PUT',
      user: otherUserCookie.slice(4),
      body: { completed: true },
    });
    assert.equal(blockedUpdate.status, 404);

    const blockedDelete = await api(`/api/tasks/${created.body.id}`, {
      method: 'DELETE',
      user: otherUserCookie.slice(4),
    });
    assert.equal(blockedDelete.status, 404);

    // The owner still sees it.
    const ownerList = await api('/api/tasks');
    assert.equal(ownerList.body.tasks.length, 1);
  });

  it('protects the backup endpoint with a bearer token', async () => {
    const disabled = await fetch(`${baseUrl}/api/admin/backup`, { method: 'POST' });
    assert.equal(disabled.status, 503);

    process.env.BACKUP_TOKEN = 'test-secret-token';
    try {
      const denied = await fetch(`${baseUrl}/api/admin/backup`, {
        method: 'POST',
        headers: { Authorization: 'Bearer wrong-token' },
      });
      assert.equal(denied.status, 401);

      const ok = await fetch(`${baseUrl}/api/admin/backup`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test-secret-token' },
      });
      assert.equal(ok.status, 200);
      assert.match(ok.headers.get('content-disposition') ?? '', /attachment/);
      assert.ok((await ok.arrayBuffer()).byteLength > 0);
    } finally {
      delete process.env.BACKUP_TOKEN;
    }
  });

  it('isolates cross-origin Vercel clients by X-User-Id header', async () => {
    const userA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const userB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const created = await api('/api/tasks', {
      method: 'POST',
      headers: { 'X-User-Id': userA },
      body: { title: 'Vercel mobile user' },
    });
    assert.equal(created.status, 201);
    assert.equal((await api('/api/tasks', { headers: { 'X-User-Id': userA } })).body.tasks.length, 1);
    assert.equal((await api('/api/tasks', { headers: { 'X-User-Id': userB } })).body.tasks.length, 0);
  });
});
