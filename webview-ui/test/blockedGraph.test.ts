/**
 * The Blocked graph: nodes are issues, arrows run blocker -> blocked.
 *
 * Run with: npm test
 */

import assert from 'node:assert/strict';

import { test } from 'vitest';

import { blockedGraph, blockerNumbersOf } from '../src/office/engine/blockedGraph.js';
import type { IssueBoardCardView } from '../src/office/engine/issueBoard.js';

function card(
  number: number,
  status: IssueBoardCardView['status'],
  blockedBy = '',
): IssueBoardCardView {
  return {
    id: `o/r#${number}`,
    number,
    title: `Issue ${number}`,
    status,
    url: `https://github.com/o/r/issues/${number}`,
    details: {
      labels: [],
      beforeAfter: '',
      doneWhen: '',
      blockedBy,
      scope: '',
      verify: '',
      decisions: [],
    },
  };
}

test('blocker numbers come from #refs and issue links; none names nothing', () => {
  assert.deepEqual(blockerNumbersOf('#12, #13 and #12'), [12, 13]);
  assert.deepEqual(blockerNumbersOf('- https://github.com/o/r/issues/7'), [7]);
  assert.deepEqual(blockerNumbersOf('none'), []);
});

test('starts from Blocked issues and follows blockers of blockers', () => {
  const graph = blockedGraph([
    card(1, 'in_progress'),
    card(2, 'ready', '#1'),
    card(3, 'blocked', '#2, #9'),
    card(4, 'ready', '#1'), // not blocked and blocks nothing blocked: left out
  ]);
  const byNumber = new Map(graph.nodes.map((n) => [n.number, n]));
  assert.deepEqual([...byNumber.keys()].sort(), [1, 2, 3, 9]);
  assert.deepEqual(graph.edges.map((e) => `${e.from}>${e.to}`).sort(), [
    'o/r#1>o/r#2',
    'o/r#2>o/r#3',
    'o/r#9>o/r#3',
  ]);
  assert.equal(byNumber.get(1)?.level, 0);
  assert.equal(byNumber.get(2)?.level, 1);
  assert.equal(byNumber.get(3)?.level, 2);
  assert.equal(byNumber.get(9)?.status, 'unknown');
  assert.equal(graph.levels, 3);
});

test('a blocked issue with no named blocker stands alone; rows number each column', () => {
  const graph = blockedGraph([card(5, 'blocked'), card(6, 'blocked', 'none')]);
  assert.equal(graph.edges.length, 0);
  assert.deepEqual(
    graph.nodes.map((n) => [n.number, n.level, n.row]),
    [
      [5, 0, 0],
      [6, 0, 1],
    ],
  );
  assert.equal(graph.rows, 2);
});

test('a blocker loop and a self reference do not hang', () => {
  const graph = blockedGraph([card(1, 'blocked', '#2 #1'), card(2, 'blocked', '#1')]);
  assert.equal(graph.nodes.length, 2);
  assert.equal(graph.edges.length, 2);
});

test('no blocked issues gives an empty graph', () => {
  assert.deepEqual(blockedGraph([card(1, 'ready', '#2')]), {
    nodes: [],
    edges: [],
    levels: 0,
    rows: 0,
  });
});
