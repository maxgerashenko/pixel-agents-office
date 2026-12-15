import {
  AUTO_REVIEW_BEACON_CYCLE_BEATS,
  AUTO_REVIEW_BEACON_LIT_BEATS,
  AUTO_REVIEW_PALETTE_DAY_OFF,
  AUTO_REVIEW_PALETTE_DAY_ON,
  AUTO_REVIEW_PALETTE_NIGHT_OFF,
  AUTO_REVIEW_PALETTE_NIGHT_ON,
} from '../constants.js';

/** The auto-review switch as the office knows it (the `autoReviewUpdate` message). */
export interface AutoReviewView {
  /** What GitHub holds; `unknown` when it could not be read (or nothing arrived yet). */
  state: 'on' | 'off' | 'unknown';
  /** A tap is being applied. */
  pending: boolean;
  /** Why the last tap did not take. */
  error: string | null;
  /** False until the server said anything: an office without the switch draws no blimp. */
  known: boolean;
}

const NONE: AutoReviewView = { state: 'unknown', pending: false, error: null, known: false };

let current: AutoReviewView = NONE;
const listeners = new Set<() => void>();

/** Pure: the view out of an `autoReviewUpdate` message. */
export function autoReviewFromUpdate(msg: {
  state?: unknown;
  pending?: unknown;
  error?: unknown;
}): AutoReviewView {
  return {
    state: msg.state === 'on' || msg.state === 'off' ? msg.state : 'unknown',
    pending: msg.pending === true,
    error: typeof msg.error === 'string' && msg.error ? msg.error : null,
    known: true,
  };
}

export function setAutoReviewUpdate(msg: {
  state?: unknown;
  pending?: unknown;
  error?: unknown;
}): void {
  current = autoReviewFromUpdate(msg);
  for (const l of listeners) l();
}

export function getAutoReview(): AutoReviewView {
  return current;
}

export function subscribeAutoReview(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Pure: the blimp's colours. Only a known "on" is lit; off and unknown share the drained hull. */
export function blimpPalette(
  state: AutoReviewView['state'],
  night: boolean,
): Readonly<Record<string, string>> {
  if (state === 'on') return night ? AUTO_REVIEW_PALETTE_NIGHT_ON : AUTO_REVIEW_PALETTE_DAY_ON;
  return night ? AUTO_REVIEW_PALETTE_NIGHT_OFF : AUTO_REVIEW_PALETTE_DAY_OFF;
}

/** One horizontal run of same-coloured sprite pixels. */
export interface SpriteRun {
  x: number;
  y: number;
  width: number;
  ch: string;
}

/** Pure: a sprite's rows as horizontal runs, so a wide hull is a few rects, not hundreds. */
export function spriteRuns(rows: readonly string[]): SpriteRun[] {
  const runs: SpriteRun[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === ch) end++;
      if (ch !== '.') runs.push({ x, y, width: end - x, ch });
      x = end;
    }
  });
  return runs;
}

/** Pure: what a tap asks for. Nothing while one is pending; an unknown switch asks for on. */
export function nextAutoReview(view: AutoReviewView): boolean | null {
  if (view.pending) return null;
  return view.state !== 'on';
}

/** Pure: whether the beacon is lit on this beat. It blinks only on a known "on". */
export function beaconLit(state: AutoReviewView['state'], beat: number): boolean {
  return state === 'on' && beat % AUTO_REVIEW_BEACON_CYCLE_BEATS < AUTO_REVIEW_BEACON_LIT_BEATS;
}
