/**
 * The mission screen: a MISSION_SCREEN item, a floor-standing unit one cell deep, shows how many
 * issues the GitHub board (engine/issueBoard, the same data the sky and the whiteboard read) holds
 * in each of the seven statuses that are active work, as seven big coloured two-digit counts with
 * the status name under each. A tap on it opens the board, like the whiteboard; a tap on the
 * Blocked count opens the board's Blocked graph. Pure and
 * DOM-free; the renderer draws the counts over the sprite, in the scene's depth order.
 */
import type { IssueBoardStatus } from '../../../../core/src/messages.js';
import {
  MISSION_SCREEN_COLUMN_W,
  MISSION_SCREEN_COUNT_MAX,
  MISSION_SCREEN_DIGIT_H,
  MISSION_SCREEN_DIGIT_SEGMENTS,
  MISSION_SCREEN_DIGIT_STROKE,
  MISSION_SCREEN_DIGIT_W,
  MISSION_SCREEN_FURNITURE_TYPE,
  MISSION_SCREEN_INNER_X,
} from '../../constants.js';
import { ISSUE_BOARD_COLUMNS, type IssueBoardCardView } from './issueBoard.js';

/** Statuses the screen counts (every board column but New and Done); their order comes from the board's own list. */
const MISSION_STATUSES: ReadonlySet<IssueBoardStatus> = new Set([
  'ready',
  'in_progress',
  'needs_design',
  'needs_decision',
  'person',
  'in_review',
  'blocked',
]);

/** The screen's columns, in the board's order: a board status and the word shown under its count. */
export const MISSION_SCREEN_COLUMNS: ReadonlyArray<{ status: IssueBoardStatus; label: string }> =
  ISSUE_BOARD_COLUMNS.filter(({ status }) => MISSION_STATUSES.has(status)).map(
    ({ status, label }) => ({ status, label: label.toUpperCase() }),
  );

/** Issues per column, in column order. */
export function missionCounts(cards: IssueBoardCardView[]): number[] {
  return MISSION_SCREEN_COLUMNS.map(
    ({ status }) => cards.filter((c) => c.status === status).length,
  );
}

/** A count as the screen shows it: two digits, zero-padded, capped at 99. */
export function missionDigits(count: number): string {
  const shown = Math.max(0, Math.min(MISSION_SCREEN_COUNT_MAX, Math.floor(count)));
  return String(shown).padStart(2, '0');
}

/** The status whose count sits under a tap, from the tap's x inside the sprite (sprite pixels); null on the frame. */
export function missionStatusAt(spriteX: number): IssueBoardStatus | null {
  const column = Math.floor((spriteX - MISSION_SCREEN_INNER_X) / MISSION_SCREEN_COLUMN_W);
  return MISSION_SCREEN_COLUMNS[column]?.status ?? null;
}

/** True when the furniture a tap landed on is a mission screen. */
export function isMissionScreen(type: string | undefined): boolean {
  return type === MISSION_SCREEN_FURNITURE_TYPE;
}

/** [x, y, w, h] of each seven-segment bar, a to g, inside a digit's box. */
const SEGMENT_RECTS: ReadonlyArray<readonly [number, number, number, number]> = (() => {
  const w = MISSION_SCREEN_DIGIT_W;
  const h = MISSION_SCREEN_DIGIT_H;
  const t = MISSION_SCREEN_DIGIT_STROKE;
  const mid = (h - t) / 2;
  const half = mid + t;
  return [
    [0, 0, w, t], // a: top
    [w - t, 0, t, half], // b: upper right
    [w - t, mid, t, half], // c: lower right
    [0, h - t, w, t], // d: bottom
    [0, mid, t, half], // e: lower left
    [0, 0, t, half], // f: upper left
    [0, mid, w, t], // g: middle
  ];
})();

/** The lit bars of one digit as rectangles in sprite pixels, relative to the digit's top-left. */
export function digitRects(digit: string): Array<readonly [number, number, number, number]> {
  const lit = MISSION_SCREEN_DIGIT_SEGMENTS[digit] ?? '';
  return SEGMENT_RECTS.filter((_, i) => lit.includes('abcdefg'[i]));
}
