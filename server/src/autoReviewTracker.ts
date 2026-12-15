import { execFile } from 'child_process';

import type { AgentStateStore } from './agentStateStore.js';
import {
  AUTO_REVIEW_DEFAULT_REPO,
  AUTO_REVIEW_OFF_VALUE,
  AUTO_REVIEW_ON_VALUE,
  AUTO_REVIEW_POLL_ENV,
  AUTO_REVIEW_POLL_INTERVAL_MS,
  AUTO_REVIEW_REPO_ENV,
  AUTO_REVIEW_TIMEOUT_MS,
  AUTO_REVIEW_VARIABLE,
} from './constants.js';

/** What the blimp shows: `unknown` when the variable could not be read. */
export type AutoReviewState = 'on' | 'off' | 'unknown';

/** The `autoReviewUpdate` wire shape. */
export interface AutoReviewSnapshot {
  state: AutoReviewState;
  /** True while a tap's `gh variable set` is running. */
  pending: boolean;
  /** Why the last tap did not take; cleared by the next one that does. */
  error?: string;
}

/** What one `gh` run came back with. */
export interface GhResult {
  ok: boolean;
  stdout: string;
  stderr: string;
}

/** Pure: the repo whose variable the blimp switches (`owner/name`), from the environment. */
export function autoReviewRepo(env: NodeJS.ProcessEnv = process.env): string {
  const repo = env[AUTO_REVIEW_REPO_ENV]?.trim();
  return repo && /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : AUTO_REVIEW_DEFAULT_REPO;
}

/**
 * Pure: the switch position out of a `gh variable get`. Only the exact on value (any case)
 * is on. A variable that does not exist is off, since nothing has switched it on; any other
 * failure (no `gh`, no sign-in, no network) is unknown.
 */
export function parseAutoReview(result: GhResult): AutoReviewState {
  if (result.ok) {
    return result.stdout.trim().toLowerCase() === AUTO_REVIEW_ON_VALUE ? 'on' : 'off';
  }
  return /not found|HTTP 404/i.test(result.stderr) ? 'off' : 'unknown';
}

/** Pure: one short line for the office out of a failed `gh variable set`. */
export function autoReviewError(result: GhResult): string {
  const text = result.stderr.trim();
  if (/HTTP 403|not accessible|permission/i.test(text)) {
    return 'gh may not change variables here: its token needs the Variables write permission';
  }
  if (/ENOENT/.test(text)) return 'gh is not installed on the office machine';
  if (/auth login|not logged/i.test(text)) return 'gh is not signed in on the office machine';
  const first = text.split('\n')[0] ?? '';
  return first ? first.slice(0, 160) : 'gh could not change the variable';
}

function runGh(args: string[]): Promise<GhResult> {
  return new Promise((resolve) => {
    execFile('gh', args, { timeout: AUTO_REVIEW_TIMEOUT_MS }, (err, stdout, stderr) => {
      if (err) {
        console.warn(`[Pixel Agents] gh ${args.slice(0, 2).join(' ')} failed: ${err.message}`);
        resolve({ ok: false, stdout: String(stdout), stderr: String(stderr) || err.message });
        return;
      }
      resolve({ ok: true, stdout: String(stdout), stderr: String(stderr) });
    });
  });
}

export interface AutoReviewGh {
  get: () => Promise<GhResult>;
  set: (value: string) => Promise<GhResult>;
}

/** The user's own `gh` (its own sign-in; no credentials are read here). */
export function ghAutoReview(repo: string = autoReviewRepo()): AutoReviewGh {
  return {
    get: () => runGh(['variable', 'get', AUTO_REVIEW_VARIABLE, '--repo', repo]),
    set: (value) =>
      runGh(['variable', 'set', AUTO_REVIEW_VARIABLE, '--body', value, '--repo', repo]),
  };
}

export interface AutoReviewTrackerOptions {
  gh?: AutoReviewGh;
  intervalMs?: number;
}

/**
 * The auto-review switch (the blimp in the sky): keeps the repo variable's real value fresh
 * while a page is open, and sets it on a tap. The office always shows what GitHub holds, never
 * the tap: after a set the variable is read back, and a failed set leaves the old position
 * with the reason beside it.
 */
export class AutoReviewTracker {
  private latest: AutoReviewSnapshot = { state: 'unknown', pending: false };
  private timer: NodeJS.Timeout | null = null;
  private viewers = 0;
  private inFlight = false;
  private disposed = false;
  private readonly gh: AutoReviewGh;
  private readonly intervalMs: number;

  constructor(
    private readonly store: AgentStateStore,
    opts: AutoReviewTrackerOptions = {},
  ) {
    this.gh = opts.gh ?? ghAutoReview();
    this.intervalMs = opts.intervalMs ?? AUTO_REVIEW_POLL_INTERVAL_MS;
  }

  currentMessage(): Record<string, unknown> {
    return { type: 'autoReviewUpdate', ...this.latest };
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

  private publish(next: AutoReviewSnapshot): void {
    if (JSON.stringify(next) === JSON.stringify(this.latest)) return;
    this.latest = next;
    this.store.broadcast(this.currentMessage());
  }

  private schedule(ms: number): void {
    if (process.env[AUTO_REVIEW_POLL_ENV] === '0') return;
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
      const state = parseAutoReview(await this.gh.get());
      // A set that started meanwhile owns the snapshot until it has read back.
      if (!this.latest.pending) this.publish({ ...this.latest, state });
    } finally {
      this.inFlight = false;
      if (!this.disposed && this.viewers > 0) this.schedule(this.intervalMs);
    }
  }

  /** A tap: set the variable, then show what GitHub holds now. One at a time. */
  async set(enabled: boolean): Promise<void> {
    if (this.disposed || this.latest.pending) return;
    this.publish({ state: this.latest.state, pending: true });
    const result = await this.gh.set(enabled ? AUTO_REVIEW_ON_VALUE : AUTO_REVIEW_OFF_VALUE);
    const state = parseAutoReview(await this.gh.get());
    if (this.disposed) return;
    this.publish({
      state,
      pending: false,
      ...(result.ok ? {} : { error: autoReviewError(result) }),
    });
    // The reason is news for the offices open now, not state: a page that connects later
    // must not be greeted by an old refusal.
    this.latest = { state, pending: false };
  }
}
