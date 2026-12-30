import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { buildCorsOrigins, createApp } from '../src/app.js';

describe('buildCorsOrigins', () => {
  it('returns null when nothing CORS-related is configured', () => {
    assert.equal(buildCorsOrigins({}), null);
    assert.equal(buildCorsOrigins({ CROSS_ORIGIN: '0' }), null);
  });

  it('defaults to match-all when CROSS_ORIGIN=1 but no list is given', () => {
    const list = buildCorsOrigins({ CROSS_ORIGIN: '1' });
    assert.equal(list.length, 1);
    assert.ok(list[0] instanceof RegExp);
    assert.ok(list[0].test('https://anything.example'));
  });

  it('parses exact origins, strips trailing slashes, and lowercases', () => {
    const list = buildCorsOrigins({
      CORS_ORIGIN: 'https://My-App.vercel.app/, https://other.com',
    });
    assert.deepEqual(list, ['https://my-app.vercel.app', 'https://other.com']);
  });

  it('converts "*" to a credential-safe match-all RegExp', () => {
    const list = buildCorsOrigins({ CORS_ORIGIN: '*' });
    assert.ok(list[0] instanceof RegExp);
    assert.ok(list[0].test('https://any-origin.dev'));
  });

  it('converts wildcard hosts to anchored RegExps', () => {
    const list = buildCorsOrigins({ CORS_ORIGIN: 'https://*.vercel.app' });
    const matcher = list[0];
    assert.ok(matcher instanceof RegExp);
    assert.ok(matcher.test('https://to-do-list-self-one-37.vercel.app'));
    assert.ok(matcher.test('https://preview-abc.vercel.app'));
    // Must not match look-alike suffixes or other schemes.
    assert.equal(matcher.test('https://evilvercel.app'), false);
    assert.equal(matcher.test('https://vercel.app.evil.com'), false);
    assert.equal(matcher.test('http://preview.vercel.app'), false);
  });

  it('adds the Vercel preview pattern when CORS_ALLOW_VERCEL_PREVIEWS=1', () => {
    const list = buildCorsOrigins({ CORS_ALLOW_VERCEL_PREVIEWS: '1' });
    assert.ok(list[0].test('https://to-do-list-self-one-37.vercel.app'));
    assert.equal(list[0].test('https://evil.com'), false);
  });
});

describe('CORS headers over HTTP', () => {
  let app;
  let server;
  let baseUrl;
  let store;
  const backupDir = path.join(os.tmpdir(), 'daily-todo-cors-test-backups');

  before(async () => {
    fs.rmSync(backupDir, { recursive: true, force: true });
    process.env.CORS_ORIGIN = 'https://allowed.vercel.app,https://*.preview.app';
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
    delete process.env.CORS_ORIGIN;
  });

  it('echoes an exact allowed origin with credentials', async () => {
    const res = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://allowed.vercel.app' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), 'https://allowed.vercel.app');
    assert.equal(res.headers.get('access-control-allow-credentials'), 'true');
  });

  it('echoes a wildcard-matched origin', async () => {
    const res = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://deploy-123.preview.app' },
    });
    assert.equal(res.headers.get('access-control-allow-origin'), 'https://deploy-123.preview.app');
  });

  it('omits allow-origin for a non-allowed origin', async () => {
    const res = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil.example' },
    });
    assert.equal(res.headers.get('access-control-allow-origin'), null);
  });

  it('answers preflight with the custom X-User-Id header allowed', async () => {
    const res = await fetch(`${baseUrl}/api/tasks`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://allowed.vercel.app',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,x-user-id',
      },
    });
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('access-control-allow-origin'), 'https://allowed.vercel.app');
    assert.match(res.headers.get('access-control-allow-headers') ?? '', /X-User-Id/i);
  });
});
