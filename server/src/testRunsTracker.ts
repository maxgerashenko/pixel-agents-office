import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import type { AgentStateStore } from './agentStateStore.js';
import {
  TEST_RUNS_POLL_ENV,
  TEST_RUNS_POLL_INTERVAL_MS,
  TEST_RUNS_POLL_TIMEOUT_MS,
  TEST_RUNS_PROGRESS_FILE,
} from './constants.js';

/** One test type as the office draws it (the `TestRunKind` wire shape). */
export interface TestRunKind {
  /** test processes running on this machine right now */
  running: number;
  /** the latest run's result, when a script reported one */
  passed?: number;
  total?: number;
}

export interface TestRunsSnapshot {
  e2e: TestRunKind;
  python: TestRunKind;
}

/** Playwright test runs (this repo's wrapper included); the browser children are not counted. */
const E2E_PATTERN = /(playwright(\.js)?|@playwright\/test\/cli\.js)\s+test\b|scripts\/run-e2e\.mjs/;
/** pytest, directly or as `python -m pytest`. */
const PYTHON_PATTERN = /(^|[\s/])pytest(\s|$)|-m\s+pytest\b/;

/** Pure: how many e2e and python test commands a `ps` listing holds. */
export function countTestProcesses(psOutput: string): { e2e: number; python: number } {
  let e2e = 0;
  let python = 0;
  for (const raw of psOutput.split('\n')) {
    const line = raw.trim();
    if (!line || /\bps\s+-/.test(line) || /^(\S*\/)?e?grep\s/.test(line)) continue;
    if (E2E_PATTERN.test(line)) e2e++;
    else if (PYTHON_PATTERN.test(line)) python++;
  }
  return { e2e, python };
}

function counts(value: unknown): { passed: number; total: number } | null {
  const v = value as { passed?: unknown; total?: unknown } | undefined;
  if (!v || typeof v.passed !== 'number' || typeof v.total !== 'number' || v.total <= 0)
    return null;
  return { passed: Math.max(0, Math.min(v.passed, v.total)), total: v.total };
}

/** Pure: the reported result of a test type out of the progress file's JSON, or null. */
export function parseProgress(
  json: string,
  kind: 'e2e' | 'python',
): { passed: number; total: number } | null {
  try {
    return counts((JSON.parse(json) as Record<string, unknown>)[kind]);
  } catch {
    return null;
  }
}

function runPs(): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      'ps',
      ['-axo', 'command'],
      { timeout: TEST_RUNS_POLL_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 },
      (err, stdout) => resolve(err ? null : stdout),
    );
  });
}

function readProgressFile(): string | null {
  try {
    return fs.readFileSync(
      path.join(os.homedir(), '.pixel-agents', TEST_RUNS_PROGRESS_FILE),
      'utf8',
    );
  } catch {
    return null;
  }
}

export interface TestRunsTrackerOptions {
  listProcesses?: () => Promise<string | null>;
  readProgress?: () => string | null;
  intervalMs?: number;
}

/**
 * Counts the test processes running on the server's machine while a page is open (the tower
 * is the e2e runs, the substation the python runs) and broadcasts `testRunsUpdate` when they
 * change. Progress comes from an optional `~/.pixel-agents/test-runs.json`.
 */
export class TestRunsTracker {
  private latest: TestRunsSnapshot = { e2e: { running: 0 }, python: { running: 0 } };
  private timer: NodeJS.Timeout | null = null;
  private viewers = 0;
  private inFlight = false;
  private disposed = false;
  private readonly listProcesses: () => Promise<string | null>;
  private readonly readProgress: () => string | null;
  private readonly intervalMs: number;

  constructor(
    private readonly store: AgentStateStore,
    opts: TestRunsTrackerOptions = {},
  ) {
    this.listProcesses = opts.listProcesses ?? runPs;
    this.readProgress = opts.readProgress ?? readProgressFile;
    this.intervalMs = opts.intervalMs ?? TEST_RUNS_POLL_INTERVAL_MS;
  }

  currentMessage(): Record<string, unknown> {
    return { type: 'testRunsUpdate', ...this.latest };
  }

  addViewer(): () => void {
    if (this.disposed) return () => {};
    this.viewers++;
    if (this.viewers === 1) this.schedule(0);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.viewers--;
      if (this.viewers === 0 && this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
    };
  }

  dispose(): void {
    this.disposed = true;
    this.viewers = 0;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(ms: number): void {
    if (process.env[TEST_RUNS_POLL_ENV] === '0') return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.poll();
    }, ms);
  }

  async poll(): Promise<void> {
    if (this.inFlight || this.disposed) return;
    this.inFlight = true;
    try {
      const ps = await this.listProcesses();
      if (ps === null) return; // keep the last numbers
      const running = countTestProcesses(ps);
      const file = this.readProgress();
      const kind = (k: 'e2e' | 'python'): TestRunKind => ({
        running: running[k],
        ...(file ? (parseProgress(file, k) ?? {}) : {}),
      });
      const next: TestRunsSnapshot = { e2e: kind('e2e'), python: kind('python') };
      if (JSON.stringify(next) !== JSON.stringify(this.latest)) {
        this.latest = next;
        this.store.broadcast(this.currentMessage());
      }
    } finally {
      this.inFlight = false;
      if (!this.disposed && this.viewers > 0) this.schedule(this.intervalMs);
    }
  }
}
