import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';
import * as path from 'path';
import { afterEach, describe, expect, it } from 'vitest';

import { AgentStateStore } from '../src/agentStateStore.js';
import {
  cleanHoneypotField,
  honeypotPortFromEnv,
  HoneypotTracker,
} from '../src/honeypotTracker.js';
import { createHttpServer } from '../src/httpServer.js';

const get = (port: number, path: string, headers: http.OutgoingHttpHeaders = {}) =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    http
      .get({ host: '127.0.0.1', port, path, headers }, (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
      })
      .on('error', reject);
  });

describe('honeypotPortFromEnv', () => {
  it('is off unless the variable holds a valid port', () => {
    expect(honeypotPortFromEnv({})).toBeNull();
    expect(honeypotPortFromEnv({ PIXEL_AGENTS_HONEYPOT_PORT: 'abc' })).toBeNull();
    expect(honeypotPortFromEnv({ PIXEL_AGENTS_HONEYPOT_PORT: '0' })).toBeNull();
    expect(honeypotPortFromEnv({ PIXEL_AGENTS_HONEYPOT_PORT: '70000' })).toBeNull();
    expect(honeypotPortFromEnv({ PIXEL_AGENTS_HONEYPOT_PORT: '8081' })).toBe(8081);
  });
});

describe('cleanHoneypotField', () => {
  it('drops control characters and caps the length', () => {
    expect(cleanHoneypotField('/a\r\nb\u0000c')).toBe('/abc');
    expect(cleanHoneypotField('x'.repeat(500))).toHaveLength(120);
    expect(cleanHoneypotField(undefined)).toBe('');
  });
});

describe('HoneypotTracker', () => {
  let tracker: HoneypotTracker | null = null;
  afterEach(() => tracker?.dispose());
  const make = (clock: () => number = Date.now, logFile: string | null = null) => {
    const sent: Array<Record<string, unknown>> = [];
    tracker = new HoneypotTracker(
      { broadcast: (m) => sent.push(m as never) },
      { now: clock, logFile },
    );
    return { tracker, sent };
  };

  it('answers every decoy request 404 and broadcasts the hit: one request is noise, not an alarm', async () => {
    let clock = 1000;
    const { tracker: t, sent } = make(() => clock);
    const port = await t.start(0);

    const res = await get(port, '/.env', { 'cf-connecting-ip': '203.0.113.9' });
    expect(res).toEqual({ status: 404, body: 'Not found' });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      type: 'honeypotUpdate',
      active: true,
      hits: 1,
      alarms: 0,
      sinceLastAlarmMs: 0,
    });
    expect((sent[0].recent as unknown[])[0]).toMatchObject({
      method: 'GET',
      path: '/.env',
      source: '203.0.113.9',
      origin: 'decoy',
      alarm: false,
    });
    clock = 4000;
    expect(t.currentMessage()).toMatchObject({ hits: 1, alarms: 0 });
  });

  it('keeps only the newest few hits', async () => {
    const { tracker: t } = make();
    const port = await t.start(0);
    for (let i = 0; i < 10; i++) await get(port, `/p${i}`, { 'cf-connecting-ip': `10.0.0.${i}` });
    const msg = t.currentMessage() as { hits: number; recent: Array<{ path: string }> };
    expect(msg.hits).toBe(10);
    expect(msg.recent).toHaveLength(8);
    expect(msg.recent[0].path).toBe('/p9');
  });

  it('the fifth hit from one source inside a minute is an alarm; other sources and old hits do not add up', () => {
    let clock = 0;
    const { tracker: t } = make(() => clock);
    const hit = (source: string) => t.report({ method: 'GET', path: '/x', source });
    for (let i = 0; i < 4; i++) hit('1.1.1.1');
    hit('2.2.2.2');
    expect(t.currentMessage()).toMatchObject({ hits: 5, alarms: 0 });
    clock = 61_000; // the first four have aged out
    hit('1.1.1.1');
    expect(t.currentMessage()).toMatchObject({ alarms: 0 });
    for (let i = 0; i < 4; i++) hit('1.1.1.1');
    clock = 63_000;
    expect(t.currentMessage()).toMatchObject({ hits: 10, alarms: 1, sinceLastAlarmMs: 2000 });
  });

  it('a targeted report from the app is an alarm at once', () => {
    const { tracker: t } = make();
    expect(
      t.report({ method: 'POST', path: '/owner/unlock', source: '9.9.9.9', targeted: true }),
    ).toBe(true);
    const msg = t.currentMessage() as { alarms: number; recent: Array<Record<string, unknown>> };
    expect(msg.alarms).toBe(1);
    expect(msg.recent[0]).toMatchObject({ origin: 'app', alarm: true, path: '/owner/unlock' });
  });

  it('is active only while the decoy listens, and says so the moment it stops', async () => {
    const { tracker: t, sent } = make();
    expect(t.currentMessage()).toMatchObject({ active: false });
    await t.start(0);
    expect(t.currentMessage()).toMatchObject({ active: true });
    t.dispose();
    expect(sent.at(-1)).toMatchObject({ active: false });
  });

  it('drops a malformed report', () => {
    const { tracker: t, sent } = make();
    expect(t.report(null)).toBe(false);
    expect(t.report('x')).toBe(false);
    expect(t.report({ path: 1, source: 'a' })).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it('appends every hit to the log file and rotates it past the size cap', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'honeypot-'));
    const file = path.join(dir, 'honeypot.log');
    const { tracker: t } = make(() => Date.parse('2026-12-06T10:00:00Z'), file);
    t.report({ method: 'GET', path: '/a', source: '1.1.1.1' });
    t.report({ method: 'GET', path: '/b', source: '1.1.1.1', targeted: true });
    const lines = fs
      .readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatchObject({
      at: '2026-12-06T10:00:00.000Z',
      path: '/b',
      origin: 'app',
      alarm: true,
    });

    fs.writeFileSync(file, 'x'.repeat(1_000_001));
    t.report({ method: 'GET', path: '/c', source: '1.1.1.1' });
    expect(fs.statSync(`${file}.1`).size).toBe(1_000_001);
    expect(fs.readFileSync(file, 'utf8').trim().split('\n')).toHaveLength(1);
    fs.rmSync(dir, { recursive: true });
  });
});

describe('POST /api/honeypot', () => {
  it('takes a report only with the server token, and refuses a malformed one', async () => {
    const store = new AgentStateStore();
    const tracker = new HoneypotTracker(store, { logFile: null });
    const { app } = await createHttpServer({
      embedded: true,
      token: 'secret',
      store,
      honeypot: tracker,
    });
    try {
      const post = (payload: unknown, token?: string) =>
        app.inject({
          method: 'POST',
          url: '/api/honeypot',
          headers: token ? { authorization: `Bearer ${token}` } : {},
          payload: payload as never,
        });
      const report = { method: 'GET', path: '/docs', source: '203.0.113.9', targeted: true };
      expect((await post(report)).statusCode).toBe(401);
      expect((await post(report, 'wrong')).statusCode).toBe(401);
      expect(tracker.currentMessage()).toMatchObject({ hits: 0 });
      expect((await post({ path: 1 }, 'secret')).statusCode).toBe(400);
      expect((await post(report, 'secret')).statusCode).toBe(200);
      expect(tracker.currentMessage()).toMatchObject({ hits: 1, alarms: 1 });
    } finally {
      await app.close();
    }
  });
});
