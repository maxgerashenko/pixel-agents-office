/** Draft parsing and which cards offer the local model's options. Run with: npm test */

import assert from 'node:assert/strict';

import { test } from 'vitest';

import { draftFromMessage, offersGeneratedOptions } from '../src/components/decisionOptions.js';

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
