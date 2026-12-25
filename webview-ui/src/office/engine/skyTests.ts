/**
 * Test runs in the forest below the data center: a power tower for the e2e (Playwright) tests
 * and a substation for the python (pytest) tests. Each carries a small plate with the number of
 * runs going right now (digits); the progress is electricity on a wire (passed share blue or violet,
 * failed share red, the rest bare); while a run goes a spark runs along it and the bushings arc.
 * Draws nothing until `setSkyTestRuns` is given values; DOM-free state, canvas painting only.
 */
import {
  SKY_LIMITS_SIZE_SHARE,
  SKY_TESTS,
  SKY_TESTS_ARC_COLOR,
  SKY_TESTS_FAIL_COLOR,
  SKY_TESTS_RUN_COLOR,
  SKY_TESTS_STATION_PASS_COLOR,
  SKY_TESTS_TOWER_PASS_COLOR,
  SKY_TESTS_WIDTH_UNITS,
} from '../../constants.js';
import { mix, parseHex, toCss } from './skyCycle.js';

export interface SkyTestProcess {
  pid: number;
  command: string;
  elapsed: string;
}

export interface SkyTestKind {
  running: number;
  processes?: SkyTestProcess[];
  failed?: string[];
  passed?: number;
  total?: number;
}

export interface SkyTestRuns {
  e2e: SkyTestKind;
  python: SkyTestKind;
}

let runs: SkyTestRuns | null = null;
let hits: { kind: 'e2e' | 'python'; x0: number; x1: number; y0: number; y1: number }[] = [];

/** Which building a device-pixel point is on (a tap there opens the test details), or null. */
export function skyTestsAt(deviceX: number, deviceY: number): 'e2e' | 'python' | null {
  for (const h of hits) {
    if (deviceX >= h.x0 && deviceX <= h.x1 && deviceY >= h.y0 && deviceY <= h.y1) return h.kind;
  }
  return null;
}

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
  // never round a run with failures up to a full green row
  const pass = share < 1 ? Math.min(cols - 1, Math.round(share * cols)) : cols;
  return { pass, fail: cols - pass };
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

/** A small plate with the number of runs going right now. */
function plate(b: Brush, x: number, y: number, kind: SkyTestKind): void {
  b.rect(x - 1, y - 1, 12, 11, b.c('plateEdge'));
  b.rect(x, y, 10, 9, b.c('plate'));
  const text = String(Math.min(99, Math.max(0, Math.round(kind.running))));
  let dx = x + (text.length === 1 ? 3 : 1);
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
}

/** Pure: the points of a hanging wire from (xa, ya) to (xb, yb) sagging `sag` units. */
export function wirePoints(
  xa: number,
  ya: number,
  xb: number,
  yb: number,
  sag: number,
): [number, number][] {
  const n = Math.max(2, Math.ceil(Math.hypot(xb - xa, yb - ya)));
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([
      Math.round(xa + (xb - xa) * t),
      Math.round(ya + (yb - ya) * t + sag * 4 * t * (1 - t)),
    ]);
  }
  return pts;
}

/**
 * The progress, as electricity on the wire: the passed share of the wire carries a crackling
 * current in `passColor`, the failed share a red one, and the rest is bare wire. While a run
 * goes a bright spark runs along the wire.
 */
function current(
  b: Brush,
  pts: [number, number][],
  kind: SkyTestKind,
  passColor: string,
  sec: number,
  night: number,
): void {
  const n = pts.length;
  const split = barSplit(kind, n);
  const flicker = Math.floor(sec * 14);
  for (let i = 0; i < n; i++) {
    const [x, y] = pts[i];
    const pass = split !== null && i < split.pass;
    const fail = split !== null && !pass && i < split.pass + split.fail;
    if (!pass && !fail) {
      b.rect(x, y, 1, 1, b.c('steelDark'));
      continue;
    }
    const color = pass ? passColor : SKY_TESTS_FAIL_COLOR;
    const jitter = ((i * 7 + flicker * 13) % 3) - 1;
    b.rect(x, y + jitter, 1, 1, color);
    if ((i + flicker) % 5 === 0) b.rect(x, y + jitter - 1, 1, 1, SKY_TESTS_ARC_COLOR);
    if (night > 0.3 && i % 6 === 0) b.glow(x, y, 3, color, 0.22 * night);
  }
  if (kind.running > 0) {
    const at = Math.floor(sec * 18) % n;
    for (let k = 0; k < 3; k++) {
      const [x, y] = pts[Math.max(0, at - k)];
      b.rect(x, y - 1, 1, 3, SKY_TESTS_ARC_COLOR);
    }
    if (night > 0.3) b.glow(pts[at][0], pts[at][1], 4, SKY_TESTS_ARC_COLOR, 0.3 * night);
  }
}

/** The power tower: a lattice pylon with two wire spans on its cross-arms. */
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
  // two cross-arms, an insulator at each end, a wire hanging between the ends of each
  const arms: [number, number][] = [
    [H - 6, 13],
    [H - 14, 9],
  ];
  const wire: [number, number][] = [];
  for (const [y, w] of arms) {
    b.rect(cx - w, ground - y, w * 2 + 1, 1, steel);
    b.rect(cx - w, ground - y + 1, 1, 2, b.c('insulator'));
    b.rect(cx + w, ground - y + 1, 1, 2, b.c('insulator'));
    wire.push(...wirePoints(cx - w, ground - y + 3, cx + w, ground - y + 3, 7));
  }
  current(b, wire, kind, SKY_TESTS_TOWER_PASS_COLOR, sec, night);
  b.rect(cx - 1, ground - H - 2, 2, 2, b.c('barEmpty'));
}

/** The substation: a fenced yard, a transformer whose bushings arc while tests run, and a wire
 *  across two poles above it that carries the progress as current. */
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
  for (let k = 0; k < 8; k++) b.rect(x0 + Math.round((W * k) / 7), ground - 9, 1, 7, b.c('fence'));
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
  // two poles with a wire between them above the bushings
  for (const px of [x0 + 1, x0 + W - 1]) {
    b.rect(px, ground - 26, 1, 24, b.c('steel'));
    b.rect(px - 1, ground - 26, 3, 1, b.c('steel'));
  }
  current(
    b,
    wirePoints(x0 + 1, ground - 27, x0 + W - 1, ground - 27, 4),
    kind,
    SKY_TESTS_STATION_PASS_COLOR,
    sec,
    night,
  );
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
  hits = [];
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
  const bottom = 33 + 14; // the plates end 14 units below the shared ground line
  hits = [
    { kind: 'python', x0: x0, x1: x0 + 42 * u, y0: top, y1: top + bottom * u },
    {
      kind: 'e2e',
      x0: x0 + 42 * u,
      x1: x0 + SKY_TESTS_WIDTH_UNITS * u,
      y0: top,
      y1: top + bottom * u,
    },
  ];
  const ground = 33; // the shared ground line, in design units below `top`
  tower(b, 56, ground, runs.e2e, sec, night);
  substation(b, 1, ground, runs.python, sec, night);
  plate(b, 50, ground + 3, runs.e2e);
  plate(b, 15, ground + 3, runs.python);
}
