import { describe, expect, it } from 'vitest';

import { isActiveCardStatus } from '../src/components/cardBar.js';
import {
  agentsNeedingPermission,
  formatWait,
  needsYouEntries,
  needsYouSkyIsNight,
  permissionRequests,
} from '../src/components/needsYou.js';

describe('agentsNeedingPermission', () => {
  it('is empty when nothing waits', () => {
    expect(agentsNeedingPermission({})).toEqual([]);
    expect(agentsNeedingPermission({ 1: [{ done: false }], 2: undefined })).toEqual([]);
  });

  it('lists every agent with an open permission prompt', () => {
    expect(
      agentsNeedingPermission({
        1: [{ done: false, permissionWait: true }],
        2: [{ done: false }],
        3: [{ done: true }, { done: false, permissionWait: true }],
      }),
    ).toEqual([1, 3]);
  });

  it('stops as soon as the permission is answered', () => {
    expect(agentsNeedingPermission({ 1: [{ done: false, permissionWait: false }] })).toEqual([]);
    expect(agentsNeedingPermission({ 1: [{ done: true, permissionWait: true }] })).toEqual([]);
  });

  it('keeps a permission card in the active group', () => {
    expect(isActiveCardStatus('permission')).toBe(true);
  });
});

describe('needsYouSkyIsNight', () => {
  it('is day at midday and night late in the hour', () => {
    expect(needsYouSkyIsNight(0.15)).toBe(false);
    expect(needsYouSkyIsNight(0.8)).toBe(true);
  });
});

describe('needsYouEntries', () => {
  const tools = {
    5: [{ done: false, permissionWait: true, status: 'Running: gh run watch' }],
    2: [
      { done: true, permissionWait: true, status: 'old' },
      { done: false, permissionWait: true, status: 'Editing a.md' },
    ],
    9: [{ done: false, status: 'Reading' }],
  };
  it('lists each agent with an open permission prompt, by id, with the tool it waits on', () => {
    expect(needsYouEntries(tools, (id) => `agent${id}`)).toEqual([
      { id: 2, name: 'agent2', tool: 'Editing a.md' },
      { id: 5, name: 'agent5', tool: 'Running: gh run watch' },
    ]);
  });
});

describe('formatWait', () => {
  it('shows seconds, then minutes', () => {
    expect(formatWait(42_000)).toBe('42s');
    expect(formatWait(185_000)).toBe('3m 05s');
    expect(formatWait(-5)).toBe('0s');
  });
});

describe('permissionRequests', () => {
  it('lists the blocked tool of each waiting agent', () => {
    expect(
      permissionRequests({
        1: [{ done: false, permissionWait: true, status: 'Running: git push' }],
        2: [{ done: false, status: 'Reading a.ts' }],
        3: [
          { done: true, permissionWait: true, status: 'old' },
          { done: false, permissionWait: true, status: 'Editing b.ts' },
          { done: false, permissionWait: true },
        ],
      }),
    ).toEqual({ 1: ['Running: git push'], 3: ['Editing b.ts', 'a tool'] });
  });
});
