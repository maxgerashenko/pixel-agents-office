/**
 * The honeypot's tally (`honeypotUpdate`), kept for the sky and the red label. Pure and DOM-free.
 * The server sends the age of the newest alarm, not its time, so the alarm is dated on THIS clock the
 * moment the message arrives and a browser on another clock burns the house for the right length.
 */
import type { HoneypotUpdate } from '../../../../core/src/messages.js';
import {
  HONEYPOT_COUNTER_DIGIT_H,
  HONEYPOT_COUNTER_DIGIT_W,
  HONEYPOT_COUNTER_DIGITS,
  HONEYPOT_COUNTER_MAX,
  HONEYPOT_FIRE_DIE_DOWN_FRACTION,
  HONEYPOT_FIRE_MS,
  HONEYPOT_FRONT_HALF_WIDTH,
  HONEYPOT_FRONT_TRAIL,
  HONEYPOT_ROOF_MS,
  HONEYPOT_SMOULDER_STRENGTH,
  HONEYPOT_WALK_PASS_SEC,
  HONEYPOT_WALK_PERIOD_BASE_SEC,
  HONEYPOT_WALK_PERIOD_SPREAD_SEC,
  MISSION_SCREEN_DIGIT_SEGMENTS,
  SKY_VILLAGE_HOUSES,
  SKY_VILLAGE_WIDTH,
} from '../../constants.js';

export interface HoneypotState {
  /** The decoy server is listening: the village's windows are lit. */
  active: boolean;
  hits: number;
  alarms: number;
  /** This clock's time of the newest alarm; 0 when there is none. */
  lastAlarmAt: number;
  recent: HoneypotUpdate['recent'];
  /** This clock's time the update arrived: each hit's `ageMs` counts back from it. */
  receivedAt: number;
}

let state: HoneypotState | null = null;
const listeners = new Set<() => void>();

/** Null until the server reports a honeypot (it sends nothing when none is running). */
export function getHoneypot(): HoneypotState | null {
  return state;
}

export function setHoneypot(msg: HoneypotUpdate, receivedAt: number = Date.now()): void {
  state = {
    active: msg.active === true,
    hits: msg.hits,
    alarms: msg.alarms,
    lastAlarmAt: msg.alarms > 0 ? receivedAt - msg.sinceLastAlarmMs : 0,
    recent: msg.recent,
    receivedAt,
  };
  for (const fn of listeners) fn();
}

export function subscribeHoneypot(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * How the fire gets from roof to roof:
 * - `crossfade`: the next roof lights while this one dies down, so two burn during the hand-over;
 * - `sparks`: this roof dies down while embers arc over to the next, which lights as they land;
 * - `front`: no steps at all, a fire front slides left at constant speed and every roof column
 *   burns by its distance from it, smouldering for a while after it has passed.
 */
export type HoneypotFireStyle = 'crossfade' | 'sparks' | 'front';

let fireStyle: HoneypotFireStyle = 'crossfade';

export function setHoneypotFireStyle(style: HoneypotFireStyle): void {
  fireStyle = style;
}

export function getHoneypotFireStyle(): HoneypotFireStyle {
  return fireStyle;
}

export interface HoneypotFire {
  /** Whole roofs on fire (`crossfade`, `sparks`): index into SKY_VILLAGE_HOUSES, strength 0 to 1. */
  roofs: Array<{ house: number; strength: number }>;
  /** Embers in the air between two roofs (`sparks`), `t` 0 at take-off to 1 at landing. */
  spark: { from: number; to: number; t: number } | null;
  /** The fire front (`front`), sprite px from the village's left edge; null in the stepped styles. */
  frontX: number | null;
}

/** The fire now, or null. After an alarm (never a plain hit) it starts on the rightmost house and reaches the leftmost in
 *  HONEYPOT_FIRE_MS; the stepped styles give each roof HONEYPOT_ROOF_MS. */
export function honeypotFire(
  s: HoneypotState | null,
  now: number = Date.now(),
  style: HoneypotFireStyle = fireStyle,
): HoneypotFire | null {
  if (!s || s.alarms === 0) return null;
  const age = Math.max(0, now - s.lastAlarmAt);
  if (age >= HONEYPOT_FIRE_MS) return null;
  if (style === 'front') {
    // from just off the right edge to just off the left, so the fire grows in and burns out
    const span = SKY_VILLAGE_WIDTH + 2 * HONEYPOT_FRONT_HALF_WIDTH;
    const frontX = span * (1 - age / HONEYPOT_FIRE_MS) - HONEYPOT_FRONT_HALF_WIDTH;
    return { roofs: [], spark: null, frontX };
  }
  const step = Math.floor(age / HONEYPOT_ROOF_MS);
  const turn = (age - step * HONEYPOT_ROOF_MS) / HONEYPOT_ROOF_MS;
  const dieDownStart = 1 - HONEYPOT_FIRE_DIE_DOWN_FRACTION;
  const handOver = turn <= dieDownStart ? 0 : (turn - dieDownStart) / (1 - dieDownStart);
  const house = SKY_VILLAGE_HOUSES.length - 1 - step;
  const roofs = [{ house, strength: 1 - handOver }];
  const next = house - 1;
  if (style === 'crossfade') {
    if (handOver > 0 && next >= 0) roofs.push({ house: next, strength: handOver });
    return { roofs, spark: null, frontX: null };
  }
  return {
    roofs,
    spark: handOver > 0 && next >= 0 ? { from: house, to: next, t: handOver } : null,
    frontX: null,
  };
}

/** How hard column `col` (sprite px from the village's left edge) burns under a fire front at
 *  `frontX`: full at the front, falling off to each side, a smoulder on the side it came from. */
export function frontStrengthAt(col: number, frontX: number): number {
  const d = col - frontX;
  const flame = Math.max(0, 1 - Math.abs(d) / HONEYPOT_FRONT_HALF_WIDTH);
  const smoulder =
    d > 0 && d < HONEYPOT_FRONT_TRAIL
      ? HONEYPOT_SMOULDER_STRENGTH * (1 - d / HONEYPOT_FRONT_TRAIL)
      : 0;
  return Math.max(flame, smoulder);
}

/**
 * Life in the village while the honeypot runs: true while someone is walking past window
 * `windowIndex` (0 = left, 1 = right) of house `house`, which darkens it for a moment. Each
 * house has its own rhythm, and odd houses are crossed right to left. Pure: only the clock.
 */
export function villageWindowShaded(house: number, windowIndex: number, nowSec: number): boolean {
  const period = HONEYPOT_WALK_PERIOD_BASE_SEC + ((house * 7) % HONEYPOT_WALK_PERIOD_SPREAD_SEC);
  const t = (((nowSec + house * 3.7) % period) + period) % period;
  if (t >= HONEYPOT_WALK_PASS_SEC) return false;
  const half = HONEYPOT_WALK_PASS_SEC / 2;
  const first = house % 2 === 0 ? 0 : 1;
  // a short gap between the two windows: the walker is behind the wall
  return windowIndex === first ? t < half * 0.8 : t >= half && t < half * 1.8;
}

/** [x, y, w, h] of the seven bars, a to g, of a counter digit (one sprite px thick). */
const COUNTER_SEGMENTS: ReadonlyArray<readonly [number, number, number, number]> = (() => {
  const w = HONEYPOT_COUNTER_DIGIT_W;
  const h = HONEYPOT_COUNTER_DIGIT_H;
  const mid = (h - 1) / 2;
  return [
    [0, 0, w, 1],
    [w - 1, 0, 1, mid + 1],
    [w - 1, mid, 1, mid + 1],
    [0, h - 1, w, 1],
    [0, mid, 1, mid + 1],
    [0, 0, 1, mid + 1],
    [0, mid, w, 1],
  ];
})();

/** The attack counter as lit rectangles in sprite px from its top-left: the alarm count in three
 *  seven-segment digits (zero-padded, capped at 999), drawn on the village's rightmost house. */
export function honeypotCounterRects(
  alarms: number,
): Array<readonly [number, number, number, number]> {
  const shown = Math.max(0, Math.min(HONEYPOT_COUNTER_MAX, Math.floor(alarms)));
  return [...String(shown).padStart(HONEYPOT_COUNTER_DIGITS, '0')].flatMap((digit, i) => {
    const lit = MISSION_SCREEN_DIGIT_SEGMENTS[digit] ?? '';
    return COUNTER_SEGMENTS.filter((_, s) => lit.includes('abcdefg'[s])).map(
      ([x, y, w, h]) => [x + i * (HONEYPOT_COUNTER_DIGIT_W + 1), y, w, h] as const,
    );
  });
}

/** Test hook: forget the tally. */
export function resetHoneypot(): void {
  state = null;
  fireStyle = 'crossfade';
  for (const fn of listeners) fn();
}
