import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';
import * as path from 'path';

import type { AgentStateStore } from './agentStateStore.js';
import {
  HONEYPOT_ALARM_HITS,
  HONEYPOT_ALARM_WINDOW_MS,
  HONEYPOT_BIND_HOST,
  HONEYPOT_FIELD_MAX_CHARS,
  HONEYPOT_LOG_FILE,
  HONEYPOT_LOG_MAX_BYTES,
  HONEYPOT_PORT_ENV,
  HONEYPOT_RECENT_MAX,
  HONEYPOT_REQUEST_TIMEOUT_MS,
  HONEYPOT_SOURCES_MAX,
  LAYOUT_FILE_DIR,
} from './constants.js';

/** `decoy` = a request to the decoy server; `app` = one the real app's own guard refused. */
export type HoneypotOrigin = 'decoy' | 'app';

interface Hit {
  at: number;
  method: string;
  path: string;
  source: string;
  origin: HoneypotOrigin;
  alarm: boolean;
}

export interface HoneypotTrackerOptions {
  now?: () => number;
  /** JSONL file every hit is appended to; null = no log (tests). */
  logFile?: string | null;
}

/** ~/.pixel-agents/honeypot.log */
export function defaultHoneypotLogFile(): string {
  return path.join(os.homedir(), LAYOUT_FILE_DIR, HONEYPOT_LOG_FILE);
}

/** Port from PIXEL_AGENTS_HONEYPOT_PORT, or null (off) when unset or not a valid port. */
export function honeypotPortFromEnv(env: NodeJS.ProcessEnv = process.env): number | null {
  const raw = env[HONEYPOT_PORT_ENV];
  if (!raw) return null;
  const port = Number(raw);
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : null;
}

/** Untrusted text from a request, safe to show: control characters dropped, length capped. */
export function cleanHoneypotField(value: unknown): string {
  const text = Array.isArray(value) ? String(value[0] ?? '') : String(value ?? '');

  return text.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, HONEYPOT_FIELD_MAX_CHARS);
}

/**
 * Probes against the public prototypeRAG address, from two places. The decoy: a tiny server that
 * answers every request with the same bland 404 (off unless PIXEL_AGENTS_HONEYPOT_PORT is set;
 * loopback only, so a tunnel hostname pointed at the port is what makes it public). And the real
 * app, which reports the requests its own guard refused to POST /api/honeypot (`report`).
 *
 * Every hit moves the counter and goes to the log file. Only an ALARM sets the village on fire:
 * a hit the app marked `targeted` (it aimed at something real), or HONEYPOT_ALARM_HITS from one
 * source inside HONEYPOT_ALARM_WINDOW_MS. A lone scanner request is the internet's background
 * noise; burning for each one would teach the user to ignore the fire.
 */
export class HoneypotTracker {
  private server: http.Server | null = null;
  private hits = 0;
  private alarms = 0;
  private lastAlarmAt = 0;
  private readonly recent: Hit[] = [];
  /** Recent hit times per source, for the alarm rule. Insertion order = age of first sight. */
  private readonly bySource = new Map<string, number[]>();
  private readonly now: () => number;
  private readonly logFile: string | null;

  constructor(
    private readonly store: Pick<AgentStateStore, 'broadcast'>,
    opts: HoneypotTrackerOptions = {},
  ) {
    this.now = opts.now ?? Date.now;
    this.logFile = opts.logFile === undefined ? defaultHoneypotLogFile() : opts.logFile;
  }

  start(port: number): Promise<number> {
    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => this.handle(req, res));
      server.requestTimeout = HONEYPOT_REQUEST_TIMEOUT_MS;
      server.headersTimeout = HONEYPOT_REQUEST_TIMEOUT_MS;
      server.once('error', reject);
      server.listen(port, HONEYPOT_BIND_HOST, () => {
        server.off('error', reject);
        // a later socket error must never take the office down
        server.on('error', (err) => console.warn('[Pixel Agents] Honeypot error:', err.message));
        this.server = server;
        const address = server.address();
        resolve(typeof address === 'object' && address ? address.port : port);
      });
    });
  }

  private handle(req: http.IncomingMessage, res: http.ServerResponse): void {
    this.record(
      'decoy',
      req.method,
      req.url,
      req.headers['cf-connecting-ip'] ?? req.headers['x-forwarded-for'] ?? req.socket.remoteAddress,
      false,
    );
    // the body is never read or kept
    res.writeHead(404, { 'content-type': 'text/plain', connection: 'close' });
    res.end('Not found', () => req.destroy());
  }

  /** A refusal reported by the real app. Anything but an object with string fields is dropped. */
  report(body: unknown): boolean {
    if (!body || typeof body !== 'object') return false;
    const b = body as Record<string, unknown>;
    if (typeof b.path !== 'string' || typeof b.source !== 'string') return false;
    this.record('app', b.method, b.path, b.source, b.targeted === true);
    return true;
  }

  private record(
    origin: HoneypotOrigin,
    method: unknown,
    url: unknown,
    from: unknown,
    targeted: boolean,
  ): void {
    const at = this.now();
    const source = cleanHoneypotField(from);
    const alarm = targeted || this.isRepeat(source, at);
    const hit: Hit = {
      at,
      method: cleanHoneypotField(method),
      path: cleanHoneypotField(url),
      source,
      origin,
      alarm,
    };
    this.hits += 1;
    if (alarm) {
      this.alarms += 1;
      this.lastAlarmAt = at;
    }
    this.recent.unshift(hit);
    if (this.recent.length > HONEYPOT_RECENT_MAX) this.recent.length = HONEYPOT_RECENT_MAX;
    console.log(
      `[Pixel Agents] Honeypot ${alarm ? 'ALARM' : 'hit'} (${origin}): ${hit.method} ${hit.path} from ${source}`,
    );
    this.appendLog(hit);
    this.store.broadcast(this.currentMessage());
  }

  /** True when this hit is the source's HONEYPOT_ALARM_HITS-th (or later) inside the window. */
  private isRepeat(source: string, at: number): boolean {
    const times = (this.bySource.get(source) ?? []).filter(
      (t) => at - t < HONEYPOT_ALARM_WINDOW_MS,
    );
    times.push(at);
    // re-insert so the map's first key is always the source seen longest ago
    this.bySource.delete(source);
    this.bySource.set(source, times.slice(-HONEYPOT_ALARM_HITS));
    if (this.bySource.size > HONEYPOT_SOURCES_MAX) {
      const oldest = this.bySource.keys().next().value;
      if (oldest !== undefined) this.bySource.delete(oldest);
    }
    return times.length >= HONEYPOT_ALARM_HITS;
  }

  private appendLog(hit: Hit): void {
    const file = this.logFile;
    if (!file) return;
    try {
      // one small sync write per hit: order is kept, and a log that fails never stops the count
      if (fs.existsSync(file) && fs.statSync(file).size > HONEYPOT_LOG_MAX_BYTES) {
        fs.renameSync(file, `${file}.1`);
      }
      const line = { ...hit, at: new Date(hit.at).toISOString() };
      fs.appendFileSync(file, JSON.stringify(line) + '\n', { mode: 0o600 });
    } catch (err) {
      console.warn(
        '[Pixel Agents] Honeypot log write failed:',
        err instanceof Error ? err.message : err,
      );
    }
  }

  currentMessage(): Record<string, unknown> {
    const now = this.now();
    return {
      type: 'honeypotUpdate',
      active: this.server !== null,
      hits: this.hits,
      alarms: this.alarms,
      sinceLastAlarmMs: this.alarms ? Math.max(0, now - this.lastAlarmAt) : 0,
      recent: this.recent.map((h) => ({
        method: h.method,
        path: h.path,
        source: h.source,
        origin: h.origin,
        alarm: h.alarm,
        ageMs: Math.max(0, now - h.at),
      })),
    };
  }

  dispose(): void {
    const wasActive = this.server !== null;
    this.server?.close();
    this.server = null;
    // the village goes dark at once, not at the next hit
    if (wasActive) this.store.broadcast(this.currentMessage());
  }
}
