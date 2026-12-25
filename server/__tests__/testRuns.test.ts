import { describe, expect, it } from 'vitest';

import type { AgentStateStore } from '../src/agentStateStore.js';
import {
  countTestProcesses,
  findTestProcesses,
  parseFailed,
  parseProgress,
  TestRunsTracker,
} from '../src/testRunsTracker.js';

describe('countTestProcesses', () => {
  it('counts playwright and pytest commands, not their helpers', () => {
    const ps = [
      'node /repo/node_modules/.bin/playwright test --workers=1',
      'node scripts/run-e2e.mjs --grep lifecycle',
      '/usr/bin/python3 -m pytest tests/ -x',
      '/opt/venv/bin/pytest -q',
      '/Applications/Chromium --headless',
      'grep pytest',
      'ps -axo command',
    ].join('\n');
    expect(countTestProcesses(ps)).toEqual({ e2e: 2, python: 2 });
  });
});

describe('findTestProcesses', () => {
  it('reads pid, elapsed time and command from a ps listing', () => {
    const found = findTestProcesses(
      '  412 01:23 /opt/venv/bin/pytest -q tests/\n  9 2-03:04:05 node cli.js',
    );
    expect(found.python).toEqual([
      { pid: 412, command: '/opt/venv/bin/pytest -q tests/', elapsed: '01:23' },
    ]);
    expect(found.e2e).toEqual([]);
  });
});

describe('parseFailed', () => {
  it('lists failed test names and ignores junk', () => {
    expect(parseFailed('{"e2e":{"failed":["a","b",3]}}', 'e2e')).toEqual(['a', 'b']);
    expect(parseFailed('nope', 'e2e')).toEqual([]);
  });
});

describe('parseProgress', () => {
  it('reads one type and clamps passed to total', () => {
    const json = '{"e2e":{"passed":19,"total":20},"python":{"passed":9,"total":4}}';
    expect(parseProgress(json, 'e2e')).toEqual({ passed: 19, total: 20 });
    expect(parseProgress(json, 'python')).toEqual({ passed: 4, total: 4 });
    expect(parseProgress('nope', 'e2e')).toBeNull();
  });
});

describe('TestRunsTracker', () => {
  it('broadcasts only when the numbers change', async () => {
    const sent: unknown[] = [];
    const store = { broadcast: (m: unknown) => sent.push(m) } as unknown as AgentStateStore;
    let ps = 'pytest -q';
    const tracker = new TestRunsTracker(store, {
      listProcesses: async () => ps,
      readProgress: () => null,
    });
    await tracker.poll();
    await tracker.poll();
    ps = '';
    await tracker.poll();
    expect(sent).toEqual([
      {
        type: 'testRunsUpdate',
        e2e: { running: 0 },
        python: { running: 1, processes: [{ pid: 0, command: 'pytest -q', elapsed: '' }] },
      },
      { type: 'testRunsUpdate', e2e: { running: 0 }, python: { running: 0 } },
    ]);
  });
});
