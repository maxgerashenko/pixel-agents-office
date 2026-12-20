/**
 * The sky shows the board's issues: which board cards fly, which wait, which stay out.
 *
 * Run with: npm test
 */

import assert from 'node:assert/strict';

import { test } from 'vitest';

import { honeypotCounterRects } from '../src/office/engine/honeypot.js';
import type { IssueBoardCardView } from '../src/office/engine/issueBoard.js';
import { skyTasksFromBoard } from '../src/office/engine/skyFromBoard.js';
import { activeTaskCount, drawActiveCount } from '../src/office/engine/skyTasks.js';

const card = (
  number: number,
  status: IssueBoardCardView['status'],
  progress?: IssueBoardCardView['progress'],
): IssueBoardCardView => ({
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
  ...(progress ? { progress } : {}),
});

const stageOf = (c: IssueBoardCardView) => skyTasksFromBoard([c])[0]?.stage;

test('needs design flies while the agent writes the plan and parks once the plan is ready', () => {
  assert.equal(stageOf(card(1, 'needs_design', 'writing_plan')), 'designing');
  assert.equal(stageOf(card(1, 'needs_design')), 'designing');
  assert.equal(stageOf(card(1, 'needs_design', 'plan_ready')), 'plan_ready');
});

test('in progress flies as coding, or testing once the pull request is in tests or review', () => {
  assert.equal(stageOf(card(2, 'in_progress', 'coding')), 'coding');
  assert.equal(stageOf(card(2, 'in_progress')), 'coding');
  assert.equal(stageOf(card(2, 'in_progress', 'testing')), 'testing');
});

test('ready, in review, needs decision and done map to their own stage', () => {
  assert.equal(stageOf(card(3, 'ready')), 'ready');
  assert.equal(stageOf(card(3, 'in_review')), 'in_review');
  assert.equal(stageOf(card(3, 'needs_decision')), 'needs_decision');
  assert.equal(stageOf(card(3, 'done')), 'done');
});

test('new and blocked issues stay out of the sky', () => {
  assert.deepEqual(skyTasksFromBoard([card(4, 'new'), card(5, 'blocked')]), []);
});

test('a task carries its id, title and issue page', () => {
  assert.deepEqual(skyTasksFromBoard([card(6, 'ready')]), [
    { id: 'o/r#6', title: 'issue 6', stage: 'ready', url: 'https://github.com/o/r/issues/6' },
  ]);
});

test('activeTaskCount counts coding, tests, design and review, not waiting statuses', () => {
  const mk = (stage: string, i: number) => ({ id: `t#${i}`, title: stage, stage }) as never;
  const list = [
    'coding',
    'testing',
    'designing',
    'plan_ready',
    'in_review',
    'ready',
    'needs_decision',
  ].map(mk);
  assert.equal(activeTaskCount(list), 5);
});

test('the active sign shows three building-style digits, centred on a panel as tall as they are', () => {
  const draw = (count: number): { rects: number[][]; texts: number } => {
    const rects: number[][] = [];
    let texts = 0;
    const ctx = {
      fillRect: (...r: number[]) => {
        rects.push(r);
      },
      fillText: () => {
        texts++;
      },
    } as unknown as CanvasRenderingContext2D;
    drawActiveCount(ctx, { left: 0, top: 100, width: 50, twinDx: 0 } as never, 2, count);
    return { rects, texts };
  };
  const seven = draw(7);
  assert.equal(seven.texts, 0, 'no lettering, digits only');
  // legs (2), shadow, plate, then the digits' bars
  const plate = seven.rects[3];
  assert.deepEqual(
    plate.slice(2),
    [13 * 2, 7 * 2],
    'three 3x5 digits, 1 apart, 1 of yellow round them',
  );
  assert.equal(plate[0] + plate[2] / 2, 25, 'centred over the field');
  const bars = seven.rects.slice(4);
  assert.deepEqual(
    bars,
    honeypotCounterRects(7).map(([x, y, w, h]) => [
      plate[0] + (1 + x) * 2,
      plate[1] + (1 + y) * 2,
      w * 2,
      h * 2,
    ]),
  );
  assert.notDeepEqual(draw(128).rects.slice(4), bars);
});
