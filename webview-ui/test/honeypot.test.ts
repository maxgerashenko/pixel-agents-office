/**
 * The honeypot tally: a hit is dated on this clock from the age the server sent, and the fire
 * walks the village's roofs right to left, one every three seconds.
 *
 * Run with: npm test
 */

import assert from 'node:assert/strict';

import { beforeEach, test } from 'vitest';

import {
  HONEYPOT_FIRE_MS,
  HONEYPOT_FRONT_HALF_WIDTH,
  HONEYPOT_ROOF_MS,
  SKY_VILLAGE_HOUSES,
  SKY_VILLAGE_WIDTH,
} from '../src/constants.js';
import {
  frontStrengthAt,
  getHoneypot,
  honeypotCounterRects,
  honeypotFire,
  type HoneypotFireStyle,
  resetHoneypot,
  setHoneypot,
  villageWindowShaded,
} from '../src/office/engine/honeypot.js';

/** A tally in which every hit was an alarm, the newest `sinceLastAlarmMs` ago. */
const update = (alarms: number, sinceLastAlarmMs: number, hits: number = alarms) => ({
  type: 'honeypotUpdate' as const,
  active: true,
  hits,
  alarms,
  sinceLastAlarmMs,
  recent: [],
});

beforeEach(resetHoneypot);

const fireAt = (now: number, style: HoneypotFireStyle) => honeypotFire(getHoneypot(), now, style);
const last = SKY_VILLAGE_HOUSES.length - 1;

test('no honeypot, or no hit yet: no fire', () => {
  assert.equal(getHoneypot(), null);
  assert.equal(fireAt(1000, 'front'), null);
  setHoneypot(update(0, 0), 1000);
  assert.equal(fireAt(1000, 'sparks'), null);
});

test('plain hits are noise: the counter moves, the village does not burn', () => {
  setHoneypot(update(0, 0, 12), 1000);
  assert.equal(getHoneypot()?.hits, 12);
  assert.equal(fireAt(1000, 'crossfade'), null);
});

test('every style lasts 30 seconds', () => {
  assert.equal(HONEYPOT_FIRE_MS, 30_000);
  setHoneypot(update(1, 0), 0);
  for (const style of ['crossfade', 'sparks', 'front'] as const) {
    assert.notEqual(fireAt(HONEYPOT_FIRE_MS - 1, style), null);
    assert.equal(fireAt(HONEYPOT_FIRE_MS, style), null);
  }
});

test('crossfade: rightmost roof first, and the next one lights while it dies down', () => {
  setHoneypot(update(1, 0), 0);
  assert.deepEqual(fireAt(0, 'crossfade')?.roofs, [{ house: last, strength: 1 }]);
  const roofs = fireAt(HONEYPOT_ROOF_MS * 0.9, 'crossfade')?.roofs ?? [];
  assert.deepEqual(
    roofs.map((r) => r.house),
    [last, last - 1],
  );
  assert.ok(Math.abs(roofs[0].strength + roofs[1].strength - 1) < 1e-9);
  assert.deepEqual(fireAt(HONEYPOT_ROOF_MS, 'crossfade')?.roofs, [
    { house: last - 1, strength: 1 },
  ]);
  // the leftmost roof has nothing to hand over to
  assert.equal(fireAt(HONEYPOT_FIRE_MS - 1, 'crossfade')?.roofs.length, 1);
});

test('sparks: rightmost roof first, one roof left every 3 seconds, dying down at the end', () => {
  setHoneypot(update(1, 0), 0);
  assert.deepEqual(fireAt(0, 'sparks')?.roofs, [{ house: last, strength: 1 }]);
  const dying = fireAt(HONEYPOT_ROOF_MS * 0.9, 'sparks')?.roofs[0];
  assert.equal(dying?.house, last);
  assert.ok((dying?.strength ?? 0) > 0 && (dying?.strength ?? 1) < 1);
  assert.deepEqual(fireAt(HONEYPOT_ROOF_MS, 'sparks')?.roofs, [{ house: last - 1, strength: 1 }]);
  assert.equal(fireAt(HONEYPOT_FIRE_MS - 1, 'sparks')?.roofs[0].house, 0);
});

test('sparks: embers fly to the next roof only during the die-down', () => {
  setHoneypot(update(1, 0), 0);
  assert.equal(fireAt(HONEYPOT_ROOF_MS * 0.5, 'sparks')?.spark, null);
  const spark = fireAt(HONEYPOT_ROOF_MS * 0.9, 'sparks')?.spark;
  assert.equal(spark?.from, last);
  assert.equal(spark?.to, last - 1);
  assert.ok((spark?.t ?? 0) > 0 && (spark?.t ?? 1) < 1);
  assert.equal(fireAt(HONEYPOT_FIRE_MS - 1, 'sparks')?.spark, null);
});

test('front: slides right to left at constant speed, burning hardest at the front', () => {
  setHoneypot(update(1, 0), 0);
  const x = (t: number) => fireAt(t, 'front')?.frontX ?? NaN;
  assert.ok(x(0) > SKY_VILLAGE_WIDTH);
  assert.ok(x(HONEYPOT_FIRE_MS - 1) < 0);
  assert.ok(Math.abs(x(10_000) - x(11_000) - (x(20_000) - x(21_000))) < 1e-9);
  assert.equal(frontStrengthAt(40, 40), 1);
  // ahead of the front nothing burns yet; behind it the roof smoulders
  assert.equal(frontStrengthAt(40 - HONEYPOT_FRONT_HALF_WIDTH - 1, 40), 0);
  const behind = frontStrengthAt(40 + HONEYPOT_FRONT_HALF_WIDTH + 2, 40);
  assert.ok(behind > 0 && behind < 0.5);
});

test('a replay on reload keeps the real age: an old hit does not relight the village', () => {
  setHoneypot(update(5, HONEYPOT_FIRE_MS + 1), 50_000);
  assert.equal(fireAt(50_000, 'sparks'), null);
  setHoneypot(update(5, 4000), 50_000);
  assert.equal(fireAt(50_000, 'sparks')?.roofs[0].house, last - 1);
});

test('the attack counter: three seven-segment digits, zero-padded, capped at 999', () => {
  const cells = (alarms: number) => {
    const lit = new Set<string>();
    for (const [x, y, w, h] of honeypotCounterRects(alarms)) {
      for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) lit.add(`${x + i},${y + j}`);
    }
    return lit;
  };
  // "000": each digit a 3x5 ring (12 cells), one starting every 4 px
  assert.equal(cells(0).size, 36);
  assert.ok(
    cells(0).has('0,0') && cells(0).has('10,4') && !cells(0).has('1,2') && !cells(0).has('3,0'),
  );
  // "001": the 1 is the right-hand column of the last digit only
  assert.equal(cells(1).size, 24 + 5);
  assert.deepEqual([...cells(2500)].sort(), [...cells(999)].sort());
  // it fits the house it is drawn on
  const widest = Math.max(...[...cells(888)].map((c) => Number(c.split(',')[0]))) + 1;
  assert.ok(widest <= SKY_VILLAGE_HOUSES[SKY_VILLAGE_HOUSES.length - 1][1]);
});

test('walk-bys: each window is lit most of the time, and the two are never shaded together', () => {
  for (let house = 0; house < SKY_VILLAGE_HOUSES.length; house++) {
    let shaded0 = 0;
    let shaded1 = 0;
    const samples = 6000; // 10 minutes at 0.1 s
    for (let i = 0; i < samples; i++) {
      const a = villageWindowShaded(house, 0, i / 10);
      const b = villageWindowShaded(house, 1, i / 10);
      assert.ok(!(a && b));
      if (a) shaded0++;
      if (b) shaded1++;
    }
    assert.ok(shaded0 > 0 && shaded0 < samples * 0.15, `house ${house} left window`);
    assert.ok(shaded1 > 0 && shaded1 < samples * 0.15, `house ${house} right window`);
  }
});

test('the server says whether the decoy listens', () => {
  setHoneypot({ ...update(0, 0), active: false }, 0);
  assert.equal(getHoneypot()?.active, false);
  setHoneypot(update(0, 0), 0);
  assert.equal(getHoneypot()?.active, true);
});

test('the tally remembers when it arrived, so the attack log can age each hit', () => {
  setHoneypot(update(1, 0), 4200);
  assert.equal(getHoneypot()?.receivedAt, 4200);
});
