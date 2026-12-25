/**
 * Test runs in the forest below the data center: a power tower for the e2e (Playwright) tests
 * and a substation for the python (pytest) tests. Each carries a small plate with the number of
 * runs going right now (seven-segment digits) and a bar with the latest result (green passed,
 * red failed); while a run goes the tower's arm lamps blink and the substation's bushings arc.
 * Draws nothing until `setSkyTestRuns` is given values; DOM-free state, canvas painting only.
 */
import {
  SKY_LIMITS_SIZE_SHARE,
  SKY_TESTS,
  SKY_TESTS_ARC_COLOR,
  SKY_TESTS_FAIL_COLOR,
  SKY_TESTS_PASS_COLOR,
  SKY_TESTS_RUN_COLOR,
  SKY_TESTS_WIDTH_UNITS,
} from '../../constants.js';
import { mix, parseHex, toCss } from './skyCycle.js';

export interface SkyTestKind {
  running: number;
  passed?: number;
  total?: number;
}

export interface SkyTestRuns {
  e2e: SkyTestKind;
  python: SkyTestKind;
}

let runs: SkyTestRuns | null = null;

/** Set what the tower and the substation show (null = hide them). */
export function setSkyTestRuns(next: SkyTestRuns | null): void {
  runs = next;
}

export function getSkyTestRuns(): SkyTestRuns | null {
  return runs;
}

/** Pure: the bar's lit columns out of `cols`: passed share, then the failed rest, then empty. */
export function barSplit(kind: SkyTestKind, cols: number): { pass: number; fail: number } | null {
  if (typeof kind.passed !== 'number' || typeof kind.total !== 'number' || kind.total <= 0) {
    return null;
  }
  const share = Math.min(1, Math.max(0, kind.passed / kind.total));
  const pass = Math.round(share * cols);
  return { pass, fail: share < 1 ? Math.max(1, cols - pass) : 0 };
}

const DIGITS: Record<string, string> = {
  '0': '111101101101111',
  '1': '010110010010111',
  '2': '111001111100111',
  '3': '111001111001111',
  '4': '101101111001001',
  '5': '111100111001111',
  '6': '111100111101111',
  '7': '111001001001001',
  '8': '111101111101111',
  '9': '111101111001111',
};

function tone(pair: readonly [string, string], night: number): string {
  return toCss(mix(parseHex(pair[0]), parseHex(pair[1]), night));
}

interface Brush {
  rect: (x: number, y: number, w: number, h: number, color: string) => void;
  line: (x0: number, y0: number, x1: number, y1: number, color: string) => void;
  glow: (x: number, y: number, radius: number, color: string, alpha: number) => void;
  c: (name: string) => string;
}

/** A plate with the running count on the left and the result bar on the right. */
function plate(b: Brush, x: number, y: number, kind: SkyTestKind): void {
  b.rect(x - 1, y - 1, 30, 11, b.c('plateEdge'));
  b.rect(x, y, 28, 9, b.c('plate'));
  const text = String(Math.min(99, Math.max(0, Math.round(kind.running))));
  let dx = x + 2;
  for (const ch of text) {
    const bits = DIGITS[ch] ?? DIGITS['0'];
    for (let i = 0; i < 15; i++) {
      if (bits[i] === '1') {
        b.rect(
          dx + (i % 3),
          y + 2 + Math.floor(i / 3),
          1,
          1,
          kind.running > 0 ? SKY_TESTS_RUN_COLOR : b.c('digit'),
        );
      }
    }
    dx += 4;
  }
  const cols = 16;
  const bx = x + 11;
  b.rect(bx, y + 3, cols, 3, b.c('barEmpty'));
  const split = barSplit(kind, cols);
  if (split) {
    b.rect(bx, y + 3, split.pass, 3, SKY_TESTS_PASS_COLOR);
    if (split.fail > 0) b.rect(bx + split.pass, y + 3, split.fail, 3, SKY_TESTS_FAIL_COLOR);
  }
}

/** The power tower: a lattice pylon, two cross-arms hung with lamps, a beacon on top. */
function tower(
  b: Brush,
  cx: number,
  ground: number,
  kind: SkyTestKind,
  sec: number,
  night: number,
): void {
  const steel = b.c('steel');
  const dark = b.c('steelDark');
  const H = 30;
  const half = (y: number): number => 7 - (5 * y) / H; // 7 at the foot, 2 at the top
  b.line(cx - 7, ground, cx - 2, ground - H, steel);
  b.line(cx + 7, ground, cx + 2, ground - H, steel);
  for (let y = 0; y <= H; y += 6) {
    b.line(cx - half(y), ground - y, cx + half(y), ground - y, dark);
    if (y + 6 <= H) {
      const flip = (y / 6) % 2 === 0;
      b.line(
        flip ? cx - half(y) : cx + half(y),
        ground - y,
        flip ? cx + half(y + 6) : cx - half(y + 6),
        ground - y - 6,
        dark,
      );
    }
  }
  // two cross-arms; each end hangs one insulator and a lamp, lit by the runs going
  const arms: [number, number][] = [
    [H - 6, 13],
    [H - 14, 9],
  ];
  const ends: [number, number][] = [];
  for (const [y, w] of arms) {
    b.rect(cx - w, ground - y, w * 2 + 1, 1, steel);
    ends.push([cx - w, ground - y + 1], [cx + w, ground - y + 1]);
  }
  const blink = Math.floor(sec * 3) % 2 === 0;
  ends.forEach(([ex, ey], i) => {
    b.rect(ex, ey, 1, 3, b.c('insulator'));
    const on = i < kind.running;
    const color = on && blink ? SKY_TESTS_RUN_COLOR : b.c('barEmpty');
    b.rect(ex - 1, ey + 3, 3, 2, color);
    if (on && blink && night > 0.3) b.glow(ex, ey + 4, 4, SKY_TESTS_RUN_COLOR, 0.25 * night);
  });
  const lit = kind.running > 0 && blink;
  b.rect(cx - 1, ground - H - 2, 2, 2, lit ? SKY_TESTS_FAIL_COLOR : b.c('barEmpty'));
}

/** The substation: a fenced gravel yard with a transformer whose bushings arc while tests run. */
function substation(
  b: Brush,
  x0: number,
  ground: number,
  kind: SkyTestKind,
  sec: number,
  night: number,
): void {
  const W = 40;
  b.rect(x0, ground - 3, W, 4, b.c('gravel'));
  for (let x = 0; x <= W; x += 4) b.rect(x0 + x, ground - 9, 1, 7, b.c('fence'));
  b.rect(x0, ground - 9, W + 1, 1, b.c('fence'));
  // transformer: radiator fins on the left, tank, three bushings on top
  const tx = x0 + 10;
  const ty = ground - 6;
  for (let i = 0; i < 4; i++) b.rect(tx - 5 + i * 2, ty - 8, 1, 8, b.c('fin'));
  b.rect(tx, ty - 9, 18, 9, b.c('tank'));
  b.rect(tx, ty - 3, 18, 3, b.c('tankShade'));
  b.rect(tx + 13, ty - 12, 6, 3, b.c('tankShade'));
  const arc = Math.floor(sec * 6) % 2 === 0;
  for (let i = 0; i < 3; i++) {
    const bx = tx + 3 + i * 5;
    b.rect(bx, ty - 15, 1, 6, b.c('insulator'));
    b.rect(bx - 1, ty - 16, 3, 1, b.c('steelDark'));
    if (i < kind.running && kind.running > 0) {
      const next = tx + 3 + ((i + 1) % 3) * 5;
      if (arc) b.line(bx, ty - 17, next, ty - 17 + (i % 2 ? 2 : -1), SKY_TESTS_ARC_COLOR);
      b.rect(bx, ty - 17, 1, 1, SKY_TESTS_ARC_COLOR);
      if (night > 0.3) b.glow(bx, ty - 16, 4, SKY_TESTS_ARC_COLOR, 0.22 * night);
    }
  }
  // a gantry post with a crossbar on the right
  b.rect(x0 + 32, ground - 18, 1, 16, b.c('steel'));
  b.rect(x0 + 29, ground - 18, 7, 1, b.c('steel'));
  b.rect(x0 + 29, ground - 17, 1, 2, b.c('insulator'));
  b.rect(x0 + 35, ground - 17, 1, 2, b.c('insulator'));
}

/**
 * Paint the tower (left) and the substation (right), centred on `cx`, `top` device px below the
 * data center's foot. `gaugePx` is device px per gauge pixel; sizes are design units like the
 * data center's. Returns nothing when the strip is too narrow to keep clear of the office.
 */
export function paintSkyTestRuns(
  ctx: CanvasRenderingContext2D,
  gaugePx: number,
  cx: number,
  top: number,
  officeX: number,
  sec: number,
  night: number,
): void {
  if (!runs) return;
  const u = SKY_LIMITS_SIZE_SHARE * gaugePx;
  if (officeX < (SKY_TESTS_WIDTH_UNITS + 4) * u) return;
  const x0 = cx - (SKY_TESTS_WIDTH_UNITS * u) / 2;
  const fill = (x: number, y: number, w: number, h: number, color: string): void => {
    ctx.fillStyle = color;
    const rx = Math.round(x0 + x * u);
    const ry = Math.round(top + y * u);
    ctx.fillRect(
      rx,
      ry,
      Math.max(1, Math.round(x0 + (x + w) * u) - rx),
      Math.max(1, Math.round(top + (y + h) * u) - ry),
    );
  };
  const b: Brush = {
    rect: fill,
    line: (xa, ya, xb, yb, color) => {
      const n = Math.max(1, Math.ceil(Math.hypot(xb - xa, yb - ya)));
      for (let i = 0; i <= n; i++) {
        fill(
          Math.round(xa + ((xb - xa) * i) / n),
          Math.round(ya + ((yb - ya) * i) / n),
          1,
          1,
          color,
        );
      }
    },
    glow: (x, y, radius, color, alpha) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x0 + x * u, top + y * u, radius * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    },
    c: (name) => tone(SKY_TESTS[name], night),
  };
  const ground = 33; // the shared ground line, in design units below `top`
  tower(b, 15, ground, runs.e2e, sec, night);
  substation(b, 30, ground, runs.python, sec, night);
  plate(b, 1, ground + 3, runs.e2e);
  plate(b, 36, ground + 3, runs.python);
}
