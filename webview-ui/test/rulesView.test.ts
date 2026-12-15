import { describe, expect, it } from 'vitest';

import { RULES_TIERS } from '../src/components/rulesView.js';

describe('rules view tiers', () => {
  it('has the three memory tiers, short then mid then long', () => {
    expect(RULES_TIERS.map((t) => t.id)).toEqual(['short', 'mid', 'long']);
  });

  it('keeps every sample tier within its capacity and every entry named', () => {
    for (const tier of RULES_TIERS) {
      expect(tier.entries.length).toBeGreaterThan(0);
      expect(tier.entries.length).toBeLessThanOrEqual(tier.capacity);
      for (const e of tier.entries) {
        expect(e.name).not.toBe('');
        expect(e.items.length).toBeGreaterThan(0);
      }
    }
  });

  it('lists every item in full, with no "and N more" placeholder', () => {
    for (const tier of RULES_TIERS) {
      for (const e of tier.entries) {
        for (const item of e.items) expect(item).not.toMatch(/^and \d+ more/i);
      }
    }
    const log = RULES_TIERS[0].entries.find((e) => e.name === 'session.log');
    expect(log?.items.length).toBeGreaterThan(10);
  });
});
