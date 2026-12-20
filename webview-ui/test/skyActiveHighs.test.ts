import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { updateActiveHighs } from '../src/office/engine/skyTasks.js';

describe('airfield active highs', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T10:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps today and all-time highs, and resets today on a new day', () => {
    expect(updateActiveHighs(2)).toEqual({ today: 2, ever: 2 });
    expect(updateActiveHighs(1)).toEqual({ today: 2, ever: 2 });
    expect(updateActiveHighs(3)).toEqual({ today: 3, ever: 3 });
    vi.setSystemTime(new Date('2026-12-21T10:00:00Z'));
    expect(updateActiveHighs(1)).toEqual({ today: 1, ever: 3 });
  });
});
