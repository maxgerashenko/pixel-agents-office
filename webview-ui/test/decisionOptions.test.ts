/** Draft parsing and which cards offer the local model's options. Run with: npm test */

import assert from 'node:assert/strict';

import { test } from 'vitest';

import {
  draftFromMessage,
  offersGeneratedOptions,
  stepHealth,
} from '../src/components/decisionOptions.js';

test('an error message becomes an error draft', () => {
  assert.deepEqual(draftFromMessage({ error: 'down' }), { state: 'error', error: 'down' });
});

test('options become a ready draft, malformed ones are skipped', () => {
  const draft = draftFromMessage({
    summary: 's',
    options: [{ label: 'A', does: 'x', cost: 'y', recommended: true }, { nope: 1 }],
  });
  assert.equal(draft?.state, 'ready');
  assert.equal(draft?.state === 'ready' && draft.options.length, 1);
  assert.equal(draftFromMessage({ options: [] }), null);
  assert.equal(draftFromMessage({}), null);
});

test('only Decision and Blocked cards offer options', () => {
  assert.equal(offersGeneratedOptions('needs_decision'), true);
  assert.equal(offersGeneratedOptions('blocked'), true);
  assert.equal(offersGeneratedOptions('ready'), false);
});

test('the diagram rides along and a bad break index means nothing breaks', () => {
  const options = [{ label: 'A' }];
  const steps = [{ label: 'User', arrow: 'asks' }, { label: 'Bot' }];
  const good = draftFromMessage({ options, steps, breaksAt: 1, breakNote: 'n' });
  assert.equal(good?.state === 'ready' && good.breaksAt, 1);
  assert.equal(good?.state === 'ready' && good.steps[1].arrow, '');
  const bad = draftFromMessage({ options, steps, breaksAt: 5, breakNote: 'n' });
  assert.equal(bad?.state === 'ready' && bad.breaksAt, -1);
  assert.equal(bad?.state === 'ready' && bad.breakNote, '');
});

test('boxes before the break work, after it are never reached', () => {
  assert.deepEqual(
    [0, 1, 2].map((i) => stepHealth(i, 1)),
    ['ok', 'broken', 'unreached'],
  );
  assert.equal(stepHealth(2, -1), 'ok');
});
