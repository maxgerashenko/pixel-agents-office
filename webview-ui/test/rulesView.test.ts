import { describe, expect, it } from 'vitest';

import { RULES_TIERS, tierFill } from '../src/components/rulesView.js';

describe('rules view tiers', () => {
  it('has the three memory tiers, short then mid then long', () => {
    expect(RULES_TIERS.map((t) => t.id)).toEqual(['short', 'mid', 'long']);
  });

  it('fills a tier by its entries over its capacity, never past full', () => {
    const tier = RULES_TIERS[0];
    expect(tierFill({ ...tier, entries: [], capacity: 4 })).toBe(0);
    expect(tierFill({ ...tier, entries: tier.entries.slice(0, 2), capacity: 4 })).toBe(0.5);
    expect(tierFill({ ...tier, capacity: 1 })).toBe(1);
  });

  it('keeps every sample tier within its capacity', () => {
    for (const tier of RULES_TIERS) {
      expect(tier.entries.length).toBeLessThanOrEqual(tier.capacity);
    }
  });
});
