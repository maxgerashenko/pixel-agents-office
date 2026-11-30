import { describe, expect, it, vi } from 'vitest';

import {
  type BoardItem,
  BoardLabelSync,
  boardSyncLiveness,
  boardSyncTickMsFromEnv,
  columnOfLabels,
  planLabelChanges,
  screenStateFromIoreg,
  type ScreenState,
} from '../src/boardLabelSync.js';

const item = (number: number, status: string, labels: string[] = []): BoardItem => ({
  repo: 'o/r',
  number,
  status,
  labels,
});

describe('planLabelChanges', () => {
  it('records only on first sight', () => {
    expect(planLabelChanges([item(1, 'coding')], {})).toEqual([]);
  });
  it('swaps the flow label when the card moved', () => {
    const plan = planLabelChanges([item(1, 'review', ['coding', 'area:x'])], {
      'o/r#1': 'coding',
    });
    expect(plan).toEqual([
      {
        repo: 'o/r',
        number: 1,
        from: 'coding',
        to: 'review',
        add: ['review'],
        remove: ['coding'],
      },
    ]);
  });
  it('leaves a card alone when its column did not change', () => {
    expect(planLabelChanges([item(1, 'coding', [])], { 'o/r#1': 'coding' })).toEqual([]);
  });
  it('skips cards labelled local-only', () => {
    expect(planLabelChanges([item(1, 'ready', ['local-only'])], { 'o/r#1': 'new' })).toEqual([]);
  });
  it('syncs cards labelled runs-on:mac, so the Mac picker sees ready', () => {
    const changes = planLabelChanges([item(1, 'ready', ['runs-on:mac'])], { 'o/r#1': 'new' });
    expect(changes).toHaveLength(1);
    expect(changes[0]?.add).toEqual(['ready']);
  });
  it('skips when labels already agree', () => {
    expect(planLabelChanges([item(1, 'review', ['review'])], { 'o/r#1': 'coding' })).toEqual([]);
  });
  it('moving to New removes flow labels, Done changes nothing', () => {
    expect(
      planLabelChanges([item(1, 'new', ['blocked'])], { 'o/r#1': 'blocked' })[0]?.remove,
    ).toEqual(['blocked']);
    expect(planLabelChanges([item(2, 'done', ['coding'])], { 'o/r#2': 'coding' })).toEqual([]);
  });
});

describe('columnOfLabels', () => {
  it('uses the board sync priority', () => {
    expect(columnOfLabels(['coding', 'decision'])).toBe('decision');
    expect(columnOfLabels([])).toBe('new');
  });
});

describe('boardSyncLiveness', () => {
  const hb = {
    lastTickAt: 1000,
    tickMs: 100,
    mode: 'on' as const,
    ok: true,
    itemsSeen: 0,
    changes: 0,
  };
  it('live, stale, off', () => {
    expect(boardSyncLiveness(hb, 1150)).toBe('live');
    expect(boardSyncLiveness(hb, 1300)).toBe('stale');
    expect(boardSyncLiveness(null, 0)).toBe('off');
    expect(boardSyncLiveness({ ...hb, mode: 'off' }, 1000)).toBe('off');
  });
});

describe('BoardLabelSync.tick', () => {
  const make = (mode: 'dry-run' | 'on', fail = false) => {
    const applied: unknown[] = [];
    let seen: Record<string, string> = { 'o/r#1': 'coding' };
    const beats: unknown[] = [];
    const sync = new BoardLabelSync({
      mode,
      now: () => 5,
      log: () => {},
      fetchItems: async () => [item(1, 'review')],
      loadLabels: async () => ['coding'],
      applyChange: async (c) => {
        if (fail) throw new Error('boom');
        applied.push(c);
      },
      loadLastSeen: () => seen,
      saveLastSeen: (s) => {
        seen = s;
      },
      writeHeartbeat: (h) => beats.push(h),
    });
    return { sync, applied, beats, seen: () => seen };
  };
  it('dry-run applies nothing and keeps the snapshot', async () => {
    const t = make('dry-run');
    const hb = await t.sync.tick();
    expect(t.applied).toEqual([]);
    expect(t.seen()['o/r#1']).toBe('coding');
    expect(hb?.ok).toBe(true);
    expect(t.beats).toHaveLength(1);
  });
  it('on applies and records', async () => {
    const t = make('on');
    const hb = await t.sync.tick();
    expect(t.applied).toHaveLength(1);
    expect(hb?.changes).toBe(1);
    expect(t.seen()['o/r#1']).toBe('review');
  });
  it('a failed edit keeps the old column and flags the heartbeat', async () => {
    const t = make('on', true);
    const hb = await t.sync.tick();
    expect(hb?.ok).toBe(false);
    expect(t.seen()['o/r#1']).toBe('coding');
  });
});

describe('boardSyncTickMsFromEnv', () => {
  it('defaults to 2 minutes and reads the override', () => {
    expect(boardSyncTickMsFromEnv({})).toBe(120_000);
    expect(boardSyncTickMsFromEnv({ PIXEL_AGENTS_BOARD_SYNC_MINUTES: '4' })).toBe(240_000);
    expect(boardSyncTickMsFromEnv({ PIXEL_AGENTS_BOARD_SYNC_MINUTES: 'x' })).toBe(120_000);
  });
});

describe('screenStateFromIoreg', () => {
  it('locked, display off, awake, and unreadable counts as awake', () => {
    expect(screenStateFromIoreg('"CGSSessionScreenIsLocked" = Yes', '')).toBe('locked');
    expect(screenStateFromIoreg('"CGSSessionScreenIsLocked" = No', '"CurrentPowerState"=4')).toBe(
      'awake',
    );
    expect(screenStateFromIoreg('', '"CurrentPowerState"=0')).toBe('display-off');
    expect(screenStateFromIoreg('', '"CurrentPowerState"=3')).toBe('display-off');
    expect(screenStateFromIoreg('', '')).toBe('awake');
  });
});

describe('BoardLabelSync screen pause', () => {
  it('skips ticks while locked and syncs at once when unlocked', async () => {
    vi.useFakeTimers();
    let state: ScreenState = 'locked';
    const logs: string[] = [];
    const fetchItems = vi.fn(async () => []);
    const sync = new BoardLabelSync({
      mode: 'on',
      tickMs: 120_000,
      screenPollMs: 10_000,
      screenState: async () => state,
      fetchItems,
      loadLastSeen: () => ({}),
      saveLastSeen: () => {},
      writeHeartbeat: () => {},
      log: (m) => logs.push(m),
    });
    sync.start();
    await vi.advanceTimersByTimeAsync(300_000);
    expect(fetchItems).not.toHaveBeenCalled();
    expect(logs).toEqual(['board sync paused: screen locked']);
    state = 'awake';
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchItems).toHaveBeenCalledTimes(1);
    expect(logs[1]).toBe('board sync resumed: screen is on');
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchItems).toHaveBeenCalledTimes(2);
    sync.dispose();
    vi.useRealTimers();
  });
});
