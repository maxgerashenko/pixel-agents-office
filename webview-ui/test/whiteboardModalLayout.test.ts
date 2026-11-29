/**
 * The board modal keeps column titles pinned and opens card details on the visible screen.
 * Guards the layout contract in the component source (no DOM runner in this suite).
 *
 * Run with: npm test
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { test } from 'vitest';

const source = readFileSync(
  new URL('../src/components/WhiteboardModal.tsx', import.meta.url),
  'utf8',
);

test('the board is its own bounded scroller so titles can stick', () => {
  assert.match(source, /BOARD_SCROLL_MAX_HEIGHT\s*=\s*'calc\(100vh/);
  assert.match(source, /data-testid="issue-board"[\s\S]*?overflow-auto/);
});

test('column titles are sticky at the top of the board scroller', () => {
  assert.match(source, /data-testid=\{`issue-board-heading-[\s\S]*?sticky top-0/);
});

test('details panel overlays the non-scrolling wrapper, not the scrolled content', () => {
  assert.match(source, /data-testid="issue-details"[\s\S]*?absolute inset-0/);
});
