/**
 * The sky village stands right beside the big oval tree, and no woods tree that stands up over the
 * horizon is drawn in front of it.
 *
 * Run with: npm test
 */

import assert from 'node:assert/strict';

import { test } from 'vitest';

import { SKY_VILLAGE_WIDTH } from '../src/constants.js';
import {
  treeHidesVillage,
  VILLAGE_CYPRESS_FRACTION,
  VILLAGE_CYPRESS_GAP,
  villageLeft,
  woodTreeHeight,
} from '../src/office/engine/villageLayout.js';

test('the village starts a fixed gap after the oval tree, at every width', () => {
  for (const [width, px] of [
    [960, 2],
    [2360, 4],
    [3840, 4],
  ] as const) {
    const cypress = Math.round((VILLAGE_CYPRESS_FRACTION * width) / px) * px;
    assert.equal(villageLeft(width, px), cypress + VILLAGE_CYPRESS_GAP * px);
    assert.equal(villageLeft(width, px) % px, 0);
  }
});

test('a tree is as tall as drawWoodTree draws it', () => {
  assert.equal(woodTreeHeight(8, false), 32);
  // a pine of size 7 has 3 + floor(7 / 3) = 5 tiers of 5 rows on a 5-row base
  assert.equal(woodTreeHeight(7, true), 30);
  assert.equal(woodTreeHeight(12, true), 40);
});

test('only a tall tree inside the village span is dropped', () => {
  const width = 2360;
  const px = 4;
  const base = 400;
  const inside = villageLeft(width, px) + 40 * px;
  const tall = { size: 12, pine: true }; // 7 tiers: 40 sprite px
  // its crown stands over the horizon from a foot close to it
  assert.ok(treeHidesVillage(inside, base + 10 * px, tall.size, tall.pine, base, width, px));
  // the same tree standing far enough down keeps its crown below the horizon
  assert.ok(!treeHidesVillage(inside, base + 60 * px, tall.size, tall.pine, base, width, px));
  // a tree left of the oval tree or right of the village is never touched
  assert.ok(!treeHidesVillage(100, base + 10 * px, tall.size, tall.pine, base, width, px));
  const past = villageLeft(width, px) + (SKY_VILLAGE_WIDTH + 20) * px;
  assert.ok(!treeHidesVillage(past, base + 10 * px, tall.size, tall.pine, base, width, px));
});
