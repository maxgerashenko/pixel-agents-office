import { execFile } from 'child_process';

import type { AgentStateStore } from './agentStateStore.js';
import {
  GITHUB_ACTIONS_INCLUDED_MINUTES,
  GITHUB_BILLING_API_VERSION,
  GITHUB_LIMITS_ACTIONS_INCLUDED_ENV,
  GITHUB_LIMITS_POLL_ENV,
  GITHUB_LIMITS_POLL_INTERVAL_MS,
  GITHUB_LIMITS_POLL_TIMEOUT_MS,
} from './constants.js';

/** One limit as the office draws it (the `GithubLimit` wire shape). */
export interface GithubLimit {
  used: number;
  limit: number;
  /** When the window resets, ms since the epoch; absent for a monthly allowance. */
  resetsAt?: number;
}

/** The `githubLimitsUpdate` wire shape: `tracking` is false when the last poll failed. */
export interface GithubLimitsSnapshot {
  tracking: boolean;
  /** GitHub Actions Linux minutes used this month, against the plan's included minutes. */
  actions?: GithubLimit;
  /** GitHub REST API requests used this hour, against the rate limit. */
  api?: GithubLimit;
}

/** Pure: the core REST rate limit out of `gh api rate_limit`'s JSON, or null. */
export function parseRateLimit(stdout: string): GithubLimit | null {
  try {
    const core = (JSON.parse(stdout) as { resources?: { core?: Record<string, unknown> } })
      .resources?.core;
    if (!core) return null;
    const { used, limit, reset } = core;
    if (typeof used !== 'number' || typeof limit !== 'number' || limit <= 0) return null;
    return {
      used,
      limit,
      ...(typeof reset === 'number' ? { resetsAt: reset * 1000 } : {}),
    };
  } catch {
    return null;
  }
}

/** Pure: the user's login and plan name out of `gh api user`'s JSON, or null. */
export function parseUser(stdout: string): { login: string; plan: string } | null {
  try {
    const user = JSON.parse(stdout) as { login?: unknown; plan?: { name?: unknown } };
    if (typeof user.login !== 'string') return null;
    const plan = typeof user.plan?.name === 'string' ? user.plan.name.toLowerCase() : '';
    return { login: user.login, plan };
  } catch {
    return null;
  }
}

/** Pure: Actions minutes a month the plan includes, or null for a plan it does not know. */
export function includedActionsMinutes(
  plan: string,
  env: NodeJS.ProcessEnv = process.env,
): number | null {
  const override = Number(env[GITHUB_LIMITS_ACTIONS_INCLUDED_ENV]);
  if (Number.isFinite(override) && override > 0) return override;
  return GITHUB_ACTIONS_INCLUDED_MINUTES[plan] ?? null;
}

/**
 * Pure: the Actions Linux minutes in a billing usage report (`usageItems`). Only the plain
 * "Actions Linux" SKU counts, since larger runners bill other SKUs at other rates. Null when
 * the response is not a usage report.
 */
export function parseActionsLinuxMinutes(stdout: string): number | null {
  try {
    const items = (JSON.parse(stdout) as { usageItems?: unknown }).usageItems;
    if (!Array.isArray(items)) return null;
    let minutes = 0;
    for (const item of items as Record<string, unknown>[]) {
      const isLinux =
        typeof item.product === 'string' &&
        item.product.toLowerCase() === 'actions' &&
        typeof item.sku === 'string' &&
        item.sku.toLowerCase() === 'actions linux' &&
        item.unitType === 'minutes';
      if (isLinux && typeof item.quantity === 'number') minutes += item.quantity;
    }
    return Math.round(minutes);
  } catch {
    return null;
  }
}

function runGh(args: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      'gh',
      args,
      { timeout: GITHUB_LIMITS_POLL_TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => {
        if (err) {
          console.warn(`[Pixel Agents] gh ${args[0]} failed: ${err.message}`);
          resolve(null);
          return;
        }
        resolve(stdout);
      },
    );
  });
}

export interface GithubLimitsFetchers {
  rateLimit: () => Promise<GithubLimit | null>;
  actions: () => Promise<GithubLimit | null>;
}

/** The user's own `gh` (its own sign-in; no credentials are read here). */
export function ghFetchers(now: () => number = Date.now): GithubLimitsFetchers {
  let user: { login: string; plan: string } | null = null;
  let billingDenied = false;
  return {
    rateLimit: async () => {
      const out = await runGh(['api', 'rate_limit']);
      return out ? parseRateLimit(out) : null;
    },
    actions: async () => {
      if (billingDenied) return null;
      if (!user) {
        const out = await runGh(['api', 'user']);
        user = out ? parseUser(out) : null;
      }
      if (!user) return null;
      const included = includedActionsMinutes(user.plan);
      if (included === null) return null;
      const date = new Date(now());
      const out = await runGh([
        'api',
        `/users/${user.login}/settings/billing/usage?year=${date.getUTCFullYear()}&month=${date.getUTCMonth() + 1}`,
        '-H',
        `X-GitHub-Api-Version: ${GITHUB_BILLING_API_VERSION}`,
      ]);
      if (out === null) {
        // Usually a token without the "Plan" permission: stop asking every minute.
        billingDenied = true;
        return null;
      }
      const used = parseActionsLinuxMinutes(out);
      return used === null ? null : { used, limit: included };
    },
  };
}

export interface GithubLimitsTrackerOptions {
  fetchers?: GithubLimitsFetchers;
  intervalMs?: number;
}

/**
 * Keeps the two GitHub limits fresh while at least one page is open, and broadcasts
 * `githubLimitsUpdate` when they changed. A failed poll keeps the last numbers and only flips
 * `tracking` off, so the gauge's lights go out instead of its needle jumping.
 */
export class GithubLimitsTracker {
  private latest: GithubLimitsSnapshot = { tracking: false };
  private timer: NodeJS.Timeout | null = null;
  private viewers = 0;
  private inFlight = false;
  private disposed = false;
  private readonly fetchers: GithubLimitsFetchers;
  private readonly intervalMs: number;

  constructor(
    private readonly store: AgentStateStore,
    opts: GithubLimitsTrackerOptions = {},
  ) {
    this.fetchers = opts.fetchers ?? ghFetchers();
    this.intervalMs = opts.intervalMs ?? GITHUB_LIMITS_POLL_INTERVAL_MS;
  }

  currentMessage(): Record<string, unknown> {
    return { type: 'githubLimitsUpdate', ...this.latest };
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
    if (process.env[GITHUB_LIMITS_POLL_ENV] === '0') return;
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
      const [api, actions] = await Promise.all([
        this.fetchers.rateLimit(),
        this.fetchers.actions(),
      ]);
      // Tracking means the rate-limit call worked: it needs nothing but a signed-in `gh`.
      const next: GithubLimitsSnapshot = {
        tracking: api !== null,
        ...((actions ?? this.latest.actions) ? { actions: actions ?? this.latest.actions } : {}),
        ...((api ?? this.latest.api) ? { api: api ?? this.latest.api } : {}),
      };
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
