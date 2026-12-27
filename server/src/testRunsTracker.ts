import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import type { AgentStateStore } from './agentStateStore.js';
import {
  TEST_RUNS_COMMAND_MAX_CHARS,
  TEST_RUNS_MAX_FAILED,
  TEST_RUNS_MAX_PROCESSES,
  TEST_RUNS_POLL_ENV,
  TEST_RUNS_POLL_INTERVAL_MS,
  TEST_RUNS_POLL_TIMEOUT_MS,
  TEST_RUNS_PROGRESS_FILE,
} from './constants.js';

/** One test type as the office draws it (the `TestRunKind` wire shape). */
export interface TestRunProcess {
  pid: number;
  /** the command line, cut short */
  command: string;
  /** how long it has run, as ps prints it (`01:23`, `2-03:04:05`) */
  elapsed: string;
}

export interface TestRunKind {
  /** test processes running on this machine right now */
  running: number;
  /** the running ones, newest information first (at most `TEST_RUNS_MAX_PROCESSES`) */
  processes?: TestRunProcess[];
  /** names of the tests the latest reported run failed (from the progress file) */
  failed?: string[];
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

/** Pure: the e2e and python test commands in a `ps -axo pid=,etime=,command=` listing. */
export function findTestProcesses(psOutput: string): {
  e2e: TestRunProcess[];
  python: TestRunProcess[];
} {
  const found: { e2e: TestRunProcess[]; python: TestRunProcess[] } = { e2e: [], python: [] };
  for (const raw of psOutput.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^(\d+)\s+([\d:.-]+)\s+(.*)$/.exec(line);
    const command = m ? m[3] : line;
    if (/\bps\s+-/.test(command) || /^(\S*\/)?e?grep\s/.test(command)) continue;
    const proc: TestRunProcess = {
      pid: m ? Number(m[1]) : 0,
      command: command.slice(0, TEST_RUNS_COMMAND_MAX_CHARS),
      elapsed: m ? m[2] : '',
    };
    if (E2E_PATTERN.test(command)) found.e2e.push(proc);
    else if (PYTHON_PATTERN.test(command)) found.python.push(proc);
  }
  return found;
}

/** Pure: how many e2e and python test commands a `ps` listing holds. */
export function countTestProcesses(psOutput: string): { e2e: number; python: number } {
  const found = findTestProcesses(psOutput);
  return { e2e: found.e2e.length, python: found.python.length };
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

/** Pure: the failed test names a progress file lists for a type (strings only, capped). */
export function parseFailed(json: string, kind: 'e2e' | 'python'): string[] {
  try {
    const failed = ((JSON.parse(json) as Record<string, { failed?: unknown }>)[kind] ?? {}).failed;
    if (!Array.isArray(failed)) return [];
    return failed
      .filter((x): x is string => typeof x === 'string')
      .slice(0, TEST_RUNS_MAX_FAILED)
      .map((x) => x.slice(0, TEST_RUNS_COMMAND_MAX_CHARS));
  } catch {
    return [];
  }
}

function runPs(): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      'ps',
      ['-axo', 'pid=,etime=,command='],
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
      const running = findTestProcesses(ps);
      const file = this.readProgress();
      const kind = (k: 'e2e' | 'python'): TestRunKind => {
        const failed = file ? parseFailed(file, k) : [];
        return {
          running: running[k].length,
          ...(running[k].length > 0
            ? { processes: running[k].slice(0, TEST_RUNS_MAX_PROCESSES) }
            : {}),
          ...(failed.length > 0 ? { failed } : {}),
          ...(file ? (parseProgress(file, k) ?? {}) : {}),
        };
      };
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
