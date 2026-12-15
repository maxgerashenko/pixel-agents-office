import { describe, expect, it } from 'vitest';

import type { AgentStateStore } from '../src/agentStateStore.js';
import {
  GithubLimitsTracker,
  includedActionsMinutes,
  parseActionsLinuxMinutes,
  parseRateLimit,
  parseUser,
} from '../src/githubLimitsTracker.js';

describe('parseRateLimit', () => {
  it('reads the core REST limit and turns the reset into ms', () => {
    const out = JSON.stringify({
      resources: { core: { limit: 5000, used: 1234, reset: 1_700_000_000 } },
    });
    expect(parseRateLimit(out)).toEqual({ used: 1234, limit: 5000, resetsAt: 1_700_000_000_000 });
  });

  it('is null for junk or a zero limit', () => {
    expect(parseRateLimit('nope')).toBeNull();
    expect(parseRateLimit('{"resources":{"core":{"limit":0,"used":0}}}')).toBeNull();
    expect(parseRateLimit('{}')).toBeNull();
  });
});

describe('parseUser and includedActionsMinutes', () => {
  it('reads the login and lower-cased plan', () => {
    expect(parseUser('{"login":"max","plan":{"name":"Pro"}}')).toEqual({
      login: 'max',
      plan: 'pro',
    });
    expect(parseUser('{}')).toBeNull();
  });

  it('maps a plan to its included minutes, with an env override', () => {
    expect(includedActionsMinutes('free', {})).toBe(2000);
    expect(includedActionsMinutes('pro', {})).toBe(3000);
    expect(includedActionsMinutes('mystery', {})).toBeNull();
    expect(
      includedActionsMinutes('mystery', { PIXEL_AGENTS_ACTIONS_INCLUDED_MINUTES: '7500' }),
    ).toBe(7500);
  });
});

describe('parseActionsLinuxMinutes', () => {
  it('sums only plain Actions Linux minutes', () => {
    const out = JSON.stringify({
      usageItems: [
        { product: 'Actions', sku: 'Actions Linux', unitType: 'minutes', quantity: 120.4 },
        { product: 'Actions', sku: 'Actions Linux', unitType: 'minutes', quantity: 30 },
        { product: 'Actions', sku: 'Actions macOS', unitType: 'minutes', quantity: 900 },
        { product: 'Actions', sku: 'Actions Linux 4-core', unitType: 'minutes', quantity: 50 },
        { product: 'Copilot', sku: 'Actions Linux', unitType: 'minutes', quantity: 5 },
      ],
    });
    expect(parseActionsLinuxMinutes(out)).toBe(150);
  });

  it('is null when the response is not a usage report', () => {
    expect(parseActionsLinuxMinutes('{"message":"Not Found"}')).toBeNull();
  });
});

describe('GithubLimitsTracker', () => {
  function trackerWith(
    rate: { used: number; limit: number } | null,
    actions: { used: number; limit: number } | null,
  ): { tracker: GithubLimitsTracker; sent: Record<string, unknown>[] } {
    const sent: Record<string, unknown>[] = [];
    const store = {
      broadcast: (m: Record<string, unknown>) => sent.push(m),
    } as unknown as AgentStateStore;
    const tracker = new GithubLimitsTracker(store, {
      fetchers: { rateLimit: async () => rate, actions: async () => actions },
    });
    return { tracker, sent };
  }

  it('broadcasts both limits once, and tracking is on when the rate limit worked', async () => {
    const { tracker, sent } = trackerWith({ used: 10, limit: 5000 }, { used: 300, limit: 2000 });
    await tracker.poll();
    await tracker.poll();
    expect(sent).toEqual([
      {
        type: 'githubLimitsUpdate',
        tracking: true,
        actions: { used: 300, limit: 2000 },
        api: { used: 10, limit: 5000 },
      },
    ]);
  });

  it('keeps the last numbers and turns tracking off when a poll fails', async () => {
    let fail = false;
    const sent: Record<string, unknown>[] = [];
    const store = {
      broadcast: (m: Record<string, unknown>) => sent.push(m),
    } as unknown as AgentStateStore;
    const tracker = new GithubLimitsTracker(store, {
      fetchers: {
        rateLimit: async () => (fail ? null : { used: 1, limit: 5000 }),
        actions: async () => (fail ? null : { used: 5, limit: 2000 }),
      },
    });
    await tracker.poll();
    fail = true;
    await tracker.poll();
    expect(sent[1]).toEqual({
      type: 'githubLimitsUpdate',
      tracking: false,
      actions: { used: 5, limit: 2000 },
      api: { used: 1, limit: 5000 },
    });
  });
});
