import { describe, expect, it } from 'vitest';

import {
  barSplit,
  getSkyTestRuns,
  setSkyTestRuns,
  skyTestsAt,
} from '../src/office/engine/skyTests.js';

describe('barSplit', () => {
  it('is null until a result is reported', () => {
    expect(barSplit({ running: 2 }, 8)).toBeNull();
    expect(barSplit({ running: 0, passed: 1, total: 0 }, 8)).toBeNull();
  });

  it('splits the columns into passed and failed', () => {
    expect(barSplit({ running: 0, passed: 15, total: 20 }, 8)).toEqual({ pass: 6, fail: 2 });
    expect(barSplit({ running: 0, passed: 12, total: 12 }, 8)).toEqual({ pass: 8, fail: 0 });
  });

  it('never rounds a run with failures up to a full row', () => {
    expect(barSplit({ running: 0, passed: 99, total: 100 }, 8)).toEqual({ pass: 7, fail: 1 });
  });
});

describe('test runs state', () => {
  it('keeps what was set and clears with null', () => {
    setSkyTestRuns({ e2e: { running: 1 }, python: { running: 3 } });
    expect(getSkyTestRuns()?.python.running).toBe(3);
    setSkyTestRuns(null);
    expect(getSkyTestRuns()).toBeNull();
  });

  it('has no tap target before anything was painted', () => {
    expect(skyTestsAt(10, 10)).toBeNull();
  });
});
