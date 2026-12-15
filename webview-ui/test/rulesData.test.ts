import { describe, expect, it } from 'vitest';

import { rulesDataFromUpdate } from '../src/components/rulesData.js';

describe('rulesDataFromUpdate', () => {
  it('falls back to the sample when nothing was found', () => {
    expect(rulesDataFromUpdate({ found: false, tiers: [] }).sample).toBe(true);
  });

  it('takes the live entries per tier and keeps the tier order and titles', () => {
    const data = rulesDataFromUpdate({
      found: true,
      tiers: [
        {
          id: 'long',
          entries: [{ name: 'CLAUDE.md', size: '4 KB', note: 'n', items: ['a', 'b'] }],
        },
        { id: 'short', entries: [] },
      ],
    });
    expect(data.sample).toBe(false);
    expect(data.tiers.map((t) => t.id)).toEqual(['short', 'mid', 'long']);
    expect(data.tiers[2].entries[0].items).toEqual(['a', 'b']);
    expect(data.tiers[1].entries).toEqual([]);
  });

  it('drops malformed entries', () => {
    const data = rulesDataFromUpdate({
      found: true,
      tiers: [{ id: 'mid', entries: [{ name: 1 }] }],
    });
    expect(data.tiers[1].entries).toEqual([]);
  });
});
