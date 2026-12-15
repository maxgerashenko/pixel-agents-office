/**
 * The whiteboard's big view: issues grouped into the board's Status columns.
 *
 * Run with: npm test
 */

import assert from 'node:assert/strict';

import { test } from 'vitest';

import {
  getIssueBoard,
  isOpenableIssueUrl,
  type IssueBoardCardView,
  issueBoardColumns,
  issueDetailSections,
  issueDetailsLine,
  nextIssueCardId,
  setIssueBoard,
} from '../src/office/engine/issueBoard.js';

const card = (number: number, status: IssueBoardCardView['status']): IssueBoardCardView => ({
  id: `o/r#${number}`,
  number,
  title: `issue ${number}`,
  status,
  url: `https://github.com/o/r/issues/${number}`,
  details: {
    labels: [],
    beforeAfter: '',
    doneWhen: '',
    blockedBy: '',
    scope: '',
    verify: '',
    decisions: [],
  },
});

test('columns follow the board left to right, each with its own issues, empty ones kept', () => {
  const columns = issueBoardColumns([
    card(3, 'in_progress'),
    card(1, 'new'),
    card(2, 'in_progress'),
  ]);
  assert.deepEqual(
    columns.map((c) => c.label),
    ['Ready', 'Coding', 'Design', 'Review', 'Decision', 'Person', 'Blocked'],
  );
  assert.deepEqual(
    columns.map((c) => c.cards.map((x) => x.number)),
    [[], [2, 3], [], [], [], [], []],
  );
});

test('Blocked ends the board; New and Done are not shown on the board', () => {
  const columns = issueBoardColumns([card(1, 'new'), card(2, 'blocked'), card(3, 'done')]);
  assert.deepEqual(
    columns.map((c) => c.status),
    ['ready', 'in_progress', 'needs_design', 'in_review', 'needs_decision', 'person', 'blocked'],
  );
  assert.deepEqual(
    columns.map((c) => c.cards.length),
    [0, 0, 0, 0, 0, 0, 1],
  );
});

test('the store keeps the latest board and drops cards with an unknown status', () => {
  setIssueBoard([card(1, 'blocked'), { ...card(2, 'new'), status: 'later' as never }]);
  assert.deepEqual(
    getIssueBoard().map((c) => c.number),
    [1],
  );
});

test('only GitHub pages open from a card', () => {
  assert.equal(isOpenableIssueUrl('https://github.com/o/r/issues/1'), true);
  assert.equal(isOpenableIssueUrl('javascript:alert(1)'), false);
  assert.equal(isOpenableIssueUrl('https://github.com.evil.test/o/r/issues/1'), false);
});

test('details line names the column and the progress step', () => {
  assert.equal(issueDetailsLine(card(1, 'ready')), 'Ready');
  assert.equal(
    issueDetailsLine({ ...card(2, 'in_progress'), progress: 'plan_ready' }),
    'Coding \u00b7 plan ready',
  );
});

test('detail sections always list Before / After and Done when, flagged missing when empty', () => {
  const sections = issueDetailSections(card(1, 'new'));
  assert.deepEqual(
    sections.map((s) => [s.label, s.missing, s.collapsed]),
    [
      ['Before / After', true, false],
      ['Done when', true, false],
    ],
  );
});

test('detail sections add Blocked by (not when none), Scope and Verify (collapsed) when filled', () => {
  const full: IssueBoardCardView = {
    ...card(1, 'new'),
    details: {
      ...card(1, 'new').details,
      beforeAfter: '- Before: a\n- After: b',
      doneWhen: 'ships',
      blockedBy: '#12',
      scope: 'files',
      verify: 'run it',
    },
  };
  assert.deepEqual(
    issueDetailSections(full).map((s) => [s.label, s.missing, s.collapsed]),
    [
      ['Before / After', false, false],
      ['Done when', false, false],
      ['Blocked by', false, false],
      ['Scope', false, true],
      ['Verify', false, true],
    ],
  );
  const none = { ...full, details: { ...full.details, blockedBy: 'none' } };
  assert.ok(!issueDetailSections(none).some((s) => s.label === 'Blocked by'));
});

test('Next walks the board column by column, wraps at the end, and copes with no board', () => {
  const cards = [card(5, 'blocked'), card(1, 'ready'), card(3, 'in_progress'), card(2, 'ready')];
  assert.equal(nextIssueCardId(cards, 'o/r#1'), 'o/r#2');
  assert.equal(nextIssueCardId(cards, 'o/r#2'), 'o/r#3');
  assert.equal(nextIssueCardId(cards, 'o/r#3'), 'o/r#5');
  assert.equal(nextIssueCardId(cards, 'o/r#5'), 'o/r#1');
  assert.equal(nextIssueCardId(cards, 'gone'), 'o/r#1');
  assert.equal(nextIssueCardId([], 'o/r#1'), null);
});
