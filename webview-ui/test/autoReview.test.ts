import { describe, expect, it } from 'vitest';

import {
  autoReviewFromUpdate,
  beaconLit,
  blimpPalette,
  nextAutoReview,
  spriteRuns,
} from '../src/components/autoReview.js';
import {
  AUTO_REVIEW_BLIMP,
  AUTO_REVIEW_PALETTE_DAY_OFF,
  AUTO_REVIEW_PALETTE_DAY_ON,
  AUTO_REVIEW_PALETTE_NIGHT_OFF,
  AUTO_REVIEW_PALETTE_NIGHT_ON,
} from '../src/constants.js';

describe('autoReviewFromUpdate', () => {
  it('reads the state, pending and error', () => {
    expect(autoReviewFromUpdate({ state: 'on', pending: false })).toEqual({
      state: 'on',
      pending: false,
      error: null,
      known: true,
    });
    expect(autoReviewFromUpdate({ state: 'off', pending: true, error: 'no' })).toEqual({
      state: 'off',
      pending: true,
      error: 'no',
      known: true,
    });
  });

  it('treats anything else as unknown', () => {
    expect(autoReviewFromUpdate({ state: 'maybe' }).state).toBe('unknown');
    expect(autoReviewFromUpdate({}).state).toBe('unknown');
  });
});

describe('blimpPalette', () => {
  it('lights only a known on, by day and by night', () => {
    expect(blimpPalette('on', false)).toBe(AUTO_REVIEW_PALETTE_DAY_ON);
    expect(blimpPalette('on', true)).toBe(AUTO_REVIEW_PALETTE_NIGHT_ON);
    expect(blimpPalette('off', false)).toBe(AUTO_REVIEW_PALETTE_DAY_OFF);
    expect(blimpPalette('off', true)).toBe(AUTO_REVIEW_PALETTE_NIGHT_OFF);
    expect(blimpPalette('unknown', false)).toBe(AUTO_REVIEW_PALETTE_DAY_OFF);
  });

  it('colours every character the sprite uses, in all four palettes', () => {
    const used = new Set(AUTO_REVIEW_BLIMP.join('').replaceAll('.', ''));
    for (const palette of [
      AUTO_REVIEW_PALETTE_DAY_ON,
      AUTO_REVIEW_PALETTE_DAY_OFF,
      AUTO_REVIEW_PALETTE_NIGHT_ON,
      AUTO_REVIEW_PALETTE_NIGHT_OFF,
    ]) {
      for (const ch of used) expect(palette[ch], ch).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe('spriteRuns', () => {
  it('merges neighbours of one colour and skips the gaps', () => {
    expect(spriteRuns(['.aab.', 'c...c'])).toEqual([
      { x: 1, y: 0, width: 2, ch: 'a' },
      { x: 3, y: 0, width: 1, ch: 'b' },
      { x: 0, y: 1, width: 1, ch: 'c' },
      { x: 4, y: 1, width: 1, ch: 'c' },
    ]);
  });

  it('covers every pixel of the blimp, whose rows are all one width', () => {
    const width = AUTO_REVIEW_BLIMP[0].length;
    for (const row of AUTO_REVIEW_BLIMP) expect(row.length).toBe(width);
    const pixels = AUTO_REVIEW_BLIMP.join('').replaceAll('.', '').length;
    expect(spriteRuns(AUTO_REVIEW_BLIMP).reduce((n, r) => n + r.width, 0)).toBe(pixels);
  });
});

describe('nextAutoReview', () => {
  const view = { pending: false, error: null, known: true } as const;
  it('flips a known state, asks for on when unknown, and waits while pending', () => {
    expect(nextAutoReview({ ...view, state: 'on' })).toBe(false);
    expect(nextAutoReview({ ...view, state: 'off' })).toBe(true);
    expect(nextAutoReview({ ...view, state: 'unknown' })).toBe(true);
    expect(nextAutoReview({ ...view, state: 'off', pending: true })).toBeNull();
  });
});

describe('beaconLit', () => {
  it('blinks only while on', () => {
    expect(beaconLit('on', 0)).toBe(true);
    expect(beaconLit('on', 1)).toBe(true);
    expect(beaconLit('on', 2)).toBe(false);
    expect(beaconLit('on', 6)).toBe(true);
    expect(beaconLit('off', 0)).toBe(false);
    expect(beaconLit('unknown', 0)).toBe(false);
  });
});
