/** Canvas painting for the day/night sky (state lives in skyCycle.ts, which stays DOM-free). */

import {
  HONEYPOT_COUNTER_DIGIT_W,
  HONEYPOT_COUNTER_DIGITS,
  HONEYPOT_EMBER_COLOR,
  HONEYPOT_FLAME_INNER_COLOR,
  HONEYPOT_FLAME_MAX_ROWS,
  HONEYPOT_FLAME_OUTER_COLOR,
  HONEYPOT_SMOKE_COLOR,
  HONEYPOT_SMOKE_CYCLE_SEC,
  HONEYPOT_SMOKE_PUFFS,
  HONEYPOT_SMOKE_RISE_ROWS,
  HONEYPOT_SPARK_ARC_ROWS,
  HONEYPOT_SPARKS,
  SKY_AIRFIELD_TREE_STEP,
  SKY_BAND_SPRITE_PX,
  SKY_BIG_STAR_BODY_COLOR,
  SKY_BIG_STAR_DASH_COLORS,
  SKY_BIG_STAR_HEART_COLOR,
  SKY_BIG_STAR_PALE_COLOR,
  SKY_BIG_STARS,
  SKY_BIRD_COLOR,
  SKY_BIRD_CROSS_SEC,
  SKY_BIRD_FLAP_SEC,
  SKY_BODY_RADIUS_SPRITE_PX,
  SKY_CLOUD_COLOR,
  SKY_CLOUD_CROSS_SEC,
  SKY_CLOUD_SHADE_COLOR,
  SKY_CLOUD_SUNSET_COLOR,
  SKY_CLOUD_SUNSET_LIT_COLOR,
  SKY_GROUND_DAY_COLORS,
  SKY_GROUND_NIGHT_COLORS,
  SKY_HILL_DAY_COLOR,
  SKY_HILL_NIGHT_COLOR,
  SKY_HORIZON_LIFT_SPRITE_PX,
  SKY_MASK_COLOR,
  SKY_MOON_COLOR,
  SKY_MOON_CRATER_COLOR,
  SKY_MOON_DESIGN_RADIUS,
  SKY_MOON_GLOW_COLOR,
  SKY_MOON_MARE_COLOR,
  SKY_MOON_MAX_CANVAS_SHARE,
  SKY_MOON_RADIUS_SPRITE_PX,
  SKY_MOON_SHADE_COLOR,
  SKY_MOON_TRACK_RADIUS_SPRITE_PX,
  SKY_NIGHT_BAND_COLOR,
  SKY_NIGHT_BASE_COLOR,
  SKY_NIGHT_FRAMES,
  SKY_NIGHT_LOOP_SEC,
  SKY_RING_COLORS,
  SKY_RING_DAY_ALPHA,
  SKY_RING_SHARE,
  SKY_RING_SUNSET_SHARE,
  SKY_SKYLINE_DAY_COLOR,
  SKY_SKYLINE_NIGHT_COLOR,
  SKY_STAR_COLOR,
  SKY_STAR_FADE,
  SKY_STROKE_AREA_SPRITE_PX,
  SKY_STROKE_MAX,
  SKY_STROKE_STYLES,
  SKY_SUN_CORE_COLOR,
  SKY_SWIRL_COLORS,
  SKY_TREE_DAY_COLORS,
  SKY_TREE_MIN_GAP_SPRITE_PX,
  SKY_TREE_NIGHT_COLORS,
  SKY_TREE_SPACING_SPRITE_PX,
  SKY_TWINKLE_SEC,
  SKY_VILLAGE_HOUSES,
  SKY_VILLAGE_WIDTH,
  SKY_VORTICES,
  SKY_WINDOW_COLOR,
  SKY_WINDOW_DARK_COLOR,
  SKY_WIPE_BAND_SPRITE_PX,
  type SkyStrokeStyle,
} from '../../constants.js';
import {
  frontStrengthAt,
  getHoneypot,
  honeypotCounterRects,
  honeypotFire,
  villageWindowShaded,
} from './honeypot.js';
import { airfieldLayout, drawAirfield, setAirfieldSite } from './skyAirfield.js';
import {
  BIRDS,
  CLOUDS,
  mix,
  parseHex,
  skyAt,
  skyFractionNow,
  skyOverride,
  STARS,
  toCss,
} from './skyCycle.js';
import { paintSkyLimits } from './skyDish.js';
import { drawGroundPlanes, drawSkyFlyers, setSkyBorder, setSkyNight } from './skyTasks.js';
import { treeHidesVillage, villageLeft } from './villageLayout.js';

function disc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  px: number,
): void {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= radius * radius + radius) {
        ctx.fillRect(cx + dx * px, cy + dy * px, px, px);
      }
    }
  }
}

/** A filled pixel disc drawn as one span per row: cheap enough for rings hundreds of pixels wide. */
function spanDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  px: number,
  w: number,
  h: number,
): void {
  for (let dy = -radius; dy <= radius; dy++) {
    const y = cy + dy * px;
    if (y < -px || y > h) continue;
    const half = Math.floor(Math.sqrt(radius * radius - dy * dy));
    const x0 = Math.max(0, cx - half * px);
    const x1 = Math.min(w, cx + (half + 1) * px);
    if (x1 > x0) ctx.fillRect(x0, y, x1 - x0, px);
  }
}

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
let ditherPatterns: { px: number; patterns: CanvasPattern[] } | null = null;
let nightTemp: HTMLCanvasElement | null = null;
const DITHER_LEVELS = 4;

/**
 * The night backdrop with a hole cut round (cx, cy): fully open inside `radius`,
 * then closing through rings of ordered dither over `bandW`. The curved, pixelated
 * edge that night closes in behind at dusk and opens from at dawn.
 */
function nightAroundSun(
  backdrop: HTMLCanvasElement,
  w: number,
  h: number,
  px: number,
  cx: number,
  cy: number,
  radius: number,
  bandW: number,
): HTMLCanvasElement | null {
  if (!nightTemp || nightTemp.width !== w || nightTemp.height !== h) {
    nightTemp = document.createElement('canvas');
    nightTemp.width = w;
    nightTemp.height = h;
  }
  const tc = nightTemp.getContext('2d');
  if (!tc) return null;
  if (ditherPatterns?.px !== px) {
    const patterns: CanvasPattern[] = [];
    for (let level = 0; level < DITHER_LEVELS; level++) {
      const tile = document.createElement('canvas');
      tile.width = 4 * px;
      tile.height = 4 * px;
      const c = tile.getContext('2d');
      if (!c) return null;
      // innermost ring erases most of the night, outermost least
      const cut = ((DITHER_LEVELS - level) / (DITHER_LEVELS + 1)) * 16;
      c.fillStyle = SKY_MASK_COLOR;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          if (BAYER4[y][x] < cut) c.fillRect(x * px, y * px, px, px);
        }
      }
      const pattern = tc.createPattern(tile, 'repeat');
      if (!pattern) return null;
      patterns.push(pattern);
    }
    ditherPatterns = { px, patterns };
  }
  tc.globalCompositeOperation = 'source-over';
  tc.clearRect(0, 0, w, h);
  tc.drawImage(backdrop, 0, 0);
  tc.globalCompositeOperation = 'destination-out';
  tc.fillStyle = SKY_MASK_COLOR;
  tc.beginPath();
  tc.arc(cx, cy, radius, 0, Math.PI * 2);
  tc.fill();
  const ring = bandW / DITHER_LEVELS;
  ditherPatterns.patterns.forEach((pattern, level) => {
    tc.fillStyle = pattern;
    tc.beginPath();
    tc.arc(cx, cy, radius + (level + 1) * ring, 0, Math.PI * 2);
    tc.arc(cx, cy, radius + level * ring, 0, Math.PI * 2);
    tc.fill('evenodd');
  });
  return nightTemp;
}

/**
 * The skyline: pines, power lines and a bridge on the left; a cypress, rolling
 * hills and a village with a spire on the right; and the ground the office sits
 * on. `dusk` (0 day → 1 night) darkens it from deep green to near-black.
 */
function drawSkyline(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  px: number,
  horizon: number,
  dusk: number,
  nowSec: number,
): void {
  const u = px;
  const base = Math.round(horizon / px) * px;
  const at = (f: number): number => Math.round((f * w) / px) * px;
  const dark = toCss(mix(parseHex(SKY_SKYLINE_DAY_COLOR), parseHex(SKY_SKYLINE_NIGHT_COLOR), dusk));
  const hill = toCss(mix(parseHex(SKY_HILL_DAY_COLOR), parseHex(SKY_HILL_NIGHT_COLOR), dusk));

  // rolling hills behind everything on the right
  ctx.fillStyle = hill;
  for (let x = at(0.62); x < w; x += 2 * u) {
    const f = (x / w - 0.62) / 0.38;
    const hgt = Math.round(6 + 5 * Math.sin(f * 9) + 3 * Math.sin(f * 23) + 12 * f);
    ctx.fillRect(x, base - hgt * u, 2 * u, hgt * u);
  }

  ctx.fillStyle = dark;
  ctx.fillRect(0, base, w, h - base);

  const pine = (cx: number, hgt: number): void => {
    for (let i = 0; i < hgt; i++) {
      const half = 1 + Math.floor((i % 7) * 0.8 + i * 0.1);
      ctx.fillRect(cx - half * u, base - (hgt - i) * u, (2 * half + 1) * u, u);
    }
  };
  for (const [f, hgt] of [
    [0.03, 22],
    [0.07, 30],
    [0.45, 24],
    [0.49, 34],
    [0.53, 28],
    [0.56, 40],
  ]) {
    pine(at(f), hgt);
  }

  // power poles and sagging wires
  const poleH = 30;
  const poles = [at(0.11), at(0.41)];
  for (const x of poles) {
    ctx.fillRect(x, base - poleH * u, u, poleH * u);
    ctx.fillRect(x - 3 * u, base - (poleH - 2) * u, 7 * u, u);
  }
  const wire = (x0: number, y0: number, x1: number, y1: number, sag: number): void => {
    for (let x = x0; x <= x1; x += u) {
      const k = (x - x0) / Math.max(u, x1 - x0);
      const y = y0 + (y1 - y0) * k + sag * 4 * k * (1 - k);
      ctx.fillRect(x, base - Math.round(y) * u, u, u);
    }
  };
  for (const drop of [2, 5]) {
    wire(0, poleH - drop + 3, poles[0], poleH - drop, -3);
    wire(poles[0], poleH - drop, poles[1], poleH - drop, -6);
    wire(poles[1], poleH - drop, at(0.6), poleH - drop - 10, -3);
  }

  // bridge: deck, dotted railing, three arches
  const bx0 = at(0.16);
  const bx1 = at(0.39);
  const deck = 10;
  for (let x = bx0; x < bx1; x += 2 * u) ctx.fillRect(x, base - (deck + 2) * u, u, u);
  ctx.fillRect(bx0, base - (deck + 1) * u, bx1 - bx0, 2 * u);
  const span = (bx1 - bx0) / 3;
  const rad = span / 2 - 2 * u;
  for (let x = bx0; x < bx1; x += u) {
    const local = ((x - bx0) % span) - span / 2;
    const arch = Math.abs(local) < rad ? Math.sqrt(rad * rad - local * local) : 0;
    const open = Math.min((deck - 2) * u, Math.round(arch / u) * u);
    ctx.fillRect(x, base - (deck - 1) * u, u, (deck - 1) * u - open);
  }

  // cypress: a tall flame, with a smaller one beside it
  const cypress = (cx: number, hgt: number, wide: number): void => {
    for (let i = 0; i < hgt; i++) {
      const k = i / hgt;
      const half = Math.round(
        wide * Math.sin(Math.PI * Math.pow(k, 0.55)) * (0.92 + 0.08 * Math.sin(i * 0.9)),
      );
      ctx.fillRect(cx - half * u, base - (hgt - i) * u, (2 * half + 1) * u, u);
    }
  };
  cypress(at(0.61), 62, 7);
  cypress(at(0.61) + 11 * u, 32, 5);

  // village: houses, a church with a spire, windows lit after dusk. It stands right beside the
  // big oval tree (the cypress), whatever the width: further right the airfield's woods and
  // the screen edge crowd it out.
  const vx = villageLeft(w, u);
  const houses = SKY_VILLAGE_HOUSES;
  villageHit = {
    x0: vx,
    x1: vx + SKY_VILLAGE_WIDTH * u,
    y0: base - Math.max(...houses.map(([, hw, hh]) => hh + Math.floor(hw / 2) + 1)) * u,
    y1: base,
  };
  for (const [dx, hw, hh] of houses) {
    ctx.fillRect(vx + dx * u, base - hh * u, hw * u, hh * u);
    for (let rI = 0; rI < Math.floor(hw / 2); rI++) {
      ctx.fillRect(vx + (dx + rI) * u, base - (hh + rI + 1) * u, (hw - 2 * rI) * u, u);
    }
  }
  const fire = honeypotFire(getHoneypot());
  if (fire) {
    const frontX = fire.frontX;
    if (frontX !== null) {
      for (const [dx, hw, hh] of houses) {
        drawHouseFire(ctx, u, vx + dx * u, base, hw, hh, nowSec, (col) =>
          frontStrengthAt(dx + col, frontX),
        );
      }
    }
    for (const { house, strength } of fire.roofs) {
      const [dx, hw, hh] = houses[house];
      drawHouseFire(ctx, u, vx + dx * u, base, hw, hh, nowSec, () => strength);
    }
    if (fire.spark) {
      const peak = ([dx, hw, hh]: readonly [number, number, number]): [number, number] => [
        dx + hw / 2,
        hh + Math.floor(hw / 2) + 1,
      ];
      const [ax, ay] = peak(houses[fire.spark.from]);
      const [bx, by] = peak(houses[fire.spark.to]);
      for (let i = 0; i < HONEYPOT_SPARKS; i++) {
        // each ember takes off a little after the one before it
        const p = fire.spark.t * 1.5 - (i / HONEYPOT_SPARKS) * 0.5;
        if (p <= 0 || p >= 1) continue;
        const sx = Math.round(ax + (bx - ax) * p);
        const sy = Math.round(ay + (by - ay) * p + Math.sin(Math.PI * p) * HONEYPOT_SPARK_ARC_ROWS);
        ctx.fillStyle = i % 2 ? HONEYPOT_FLAME_OUTER_COLOR : HONEYPOT_FLAME_INNER_COLOR;
        ctx.fillRect(vx + sx * u, base - sy * u, u, u);
      }
    }
  }
  // the fire painted in its own colours; the spire is skyline again
  ctx.fillStyle = dark;
  for (let i = 0; i < 16; i++) {
    const half = Math.floor((16 - i) / 6);
    ctx.fillRect(vx + (33 - half) * u, base - (10 + 16 - i) * u, (2 * half + 1) * u, u);
  }
  // The windows tell whether the honeypot runs: lit while its decoy listens (now and then someone
  // walks past one, and it goes grey for a moment), all grey while it is off.
  const tally = getHoneypot();
  if (dusk > 0.5) {
    const on = tally?.active === true;
    const pane = (lit: boolean, x: number, y: number, pw: number, ph: number): void => {
      ctx.fillStyle = lit ? SKY_WINDOW_COLOR : SKY_WINDOW_DARK_COLOR;
      ctx.fillRect(vx + x * u, base - y * u, pw * u, ph * u);
    };
    for (const [n, [dx, hw, hh]] of houses.entries()) {
      // the rightmost house shows the attack counter instead of windows, lit like one
      if (n === houses.length - 1) {
        const left =
          dx +
          Math.floor((hw - (HONEYPOT_COUNTER_DIGITS * (HONEYPOT_COUNTER_DIGIT_W + 1) - 1)) / 2);
        for (const [x, y, rw, rh] of honeypotCounterRects(tally?.alarms ?? 0)) {
          pane(on, left + x, hh - y, rw, rh);
        }
        continue;
      }
      pane(on && !villageWindowShaded(n, 0, nowSec), dx + 2, hh - 2, 1, 2);
      if (hw > 7) pane(on && !villageWindowShaded(n, 1, nowSec), dx + hw - 3, hh - 2, 1, 2);
    }
  }
}

/**
 * The honeypot's fire: flames licking up from the roof of one village house, each roof
 * column as hard as `strengthAt` says (`honeypotFire` decides which roofs burn), with embers on the roof and smoke
 * rising. Pixel columns flicker on a sine of the clock, so it needs no state of its own.
 */
function drawHouseFire(
  ctx: CanvasRenderingContext2D,
  u: number,
  x0: number,
  base: number,
  hw: number,
  hh: number,
  nowSec: number,
  strengthAt: (col: number) => number,
): void {
  const roofTop = (col: number): number => base - (hh + Math.min(col, hw - 1 - col) + 1) * u;
  let strongest = 0;
  let strongestCol = 0;
  for (let col = 0; col < hw; col++) {
    const strength = strengthAt(col);
    if (strength <= 0) continue;
    if (strength > strongest) {
      strongest = strength;
      strongestCol = col;
    }
    const x = x0 + col * u;
    const top = roofTop(col);
    ctx.fillStyle = HONEYPOT_EMBER_COLOR;
    if (Math.sin(nowSec * 5 + col * 2.3) > 1 - strength) ctx.fillRect(x, top, u, u);
    const flicker = 0.55 + 0.45 * Math.abs(Math.sin(nowSec * 7 + col * 1.7));
    // the middle of the roof burns highest
    const bulge = 1 - Math.abs(col - (hw - 1) / 2) / ((hw + 1) / 2);
    const rows = Math.round(HONEYPOT_FLAME_MAX_ROWS * strength * flicker * (0.4 + 0.6 * bulge));
    ctx.fillStyle = HONEYPOT_FLAME_OUTER_COLOR;
    ctx.fillRect(x, top - rows * u, u, rows * u);
    const inner = Math.round(rows * 0.5);
    if (inner > 0 && col > 0 && col < hw - 1) {
      ctx.fillStyle = HONEYPOT_FLAME_INNER_COLOR;
      ctx.fillRect(x, top - inner * u, u, inner * u);
    }
  }
  if (strongest <= 0) return;
  // smoke: puffs climbing from where the roof burns hardest, fading as they rise
  const puffs = Math.max(1, Math.round(HONEYPOT_SMOKE_PUFFS * strongest));
  const smokeX = x0 + strongestCol * u;
  const smokeY = roofTop(strongestCol) - Math.round(HONEYPOT_FLAME_MAX_ROWS * strongest) * u;
  ctx.fillStyle = HONEYPOT_SMOKE_COLOR;
  const savedAlpha = ctx.globalAlpha;
  for (let i = 0; i < puffs; i++) {
    const age = (((nowSec / HONEYPOT_SMOKE_CYCLE_SEC + i / HONEYPOT_SMOKE_PUFFS) % 1) + 1) % 1;
    ctx.globalAlpha = savedAlpha * (1 - age) * 0.85 * Math.min(1, strongest * 2);
    const sway = Math.round(Math.sin(nowSec + i * 2) * 2);
    const size = 2 + Math.round(age * 2);
    ctx.fillRect(
      smokeX + (sway + i - Math.floor(puffs / 2)) * u,
      smokeY - Math.round(age * HONEYPOT_SMOKE_RISE_ROWS) * u,
      size * u,
      size * u,
    );
  }
  ctx.globalAlpha = savedAlpha;
}

/** One tree of the woods, standing on `foot`: a pine or a cypress. */
function drawWoodTree(
  ctx: CanvasRenderingContext2D,
  u: number,
  cx: number,
  foot: number,
  size: number,
  phase: number,
  pine: boolean,
  c: { dark: string; lit: string; trunk: string },
): void {
  if (pine) {
    // pine: a spike over ragged tiers that widen downwards, on a short trunk
    const tiers = 3 + Math.floor(size / 3);
    const tierH = 5;
    const top = foot - (tiers * tierH + 5) * u;
    ctx.fillStyle = c.dark;
    ctx.fillRect(cx, top, u, 3 * u);
    for (let t = 0; t < tiers; t++) {
      const wide = 3 + t * 1.6;
      for (let i = 0; i < tierH + 1; i++) {
        const half = Math.max(1, Math.round(wide * (0.3 + (0.7 * i) / tierH)));
        const y = top + (2 + t * tierH + i) * u;
        ctx.fillStyle = c.dark;
        ctx.fillRect(cx - half * u, y, (2 * half + 1) * u, u);
        if (i === tierH) {
          ctx.fillStyle = c.lit;
          ctx.fillRect(cx - half * u, y, u, u);
        }
      }
    }
    ctx.fillStyle = c.trunk;
    ctx.fillRect(cx, foot - 3 * u, u, 3 * u);
  } else {
    // cypress: a tall dark flame, swaying to a point
    const hgt = size * 4;
    const wide = Math.max(3, size * 0.55);
    for (let i = 0; i < hgt; i++) {
      const s = i / hgt;
      const body = s < 0.65 ? Math.pow(s / 0.65, 0.75) : 1 - 0.3 * ((s - 0.65) / 0.35);
      const half = Math.max(0, Math.round(wide * body + Math.sin(i * 0.8 + phase) * 0.7));
      const sway = Math.round(Math.sin(i * 0.22 + phase) * (1 - s) * 2);
      const y = foot - (hgt - i) * u;
      ctx.fillStyle = c.dark;
      ctx.fillRect(cx + (sway - half) * u, y, (2 * half + 1) * u, u);
      if (i % 6 === 3 && half > 1) {
        ctx.fillStyle = c.lit;
        ctx.fillRect(cx + (sway - half) * u, y, u, u);
      }
    }
  }
}

/** Trees standing round the airfield in the woods, so it sits in a clearing. */
function drawAirfieldTrees(
  ctx: CanvasRenderingContext2D,
  f: { left: number; top: number; width: number; height: number; px: number },
  night: number,
): void {
  const u = f.px;
  const blend = (day: string, dark: string): string =>
    toCss(mix(parseHex(day), parseHex(dark), night));
  const c = {
    dark: blend(SKY_TREE_DAY_COLORS.dark, SKY_TREE_NIGHT_COLORS.dark),
    lit: blend(SKY_TREE_DAY_COLORS.lit, SKY_TREE_NIGHT_COLORS.lit),
    trunk: blend(SKY_TREE_DAY_COLORS.trunk, SKY_TREE_NIGHT_COLORS.trunk),
  };
  let seed = 4242;
  const r = (): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const step = SKY_AIRFIELD_TREE_STEP * u;
  // down both sides, each tree's crown leaning over the edge
  for (let y = f.top + step * 0.6; y <= f.top + f.height + step * 0.5; y += step) {
    for (const side of [-1, 1]) {
      const edge = side < 0 ? f.left : f.left + f.width;
      const cx = Math.round((edge + side * (3 + r() * 3) * u) / u) * u;
      const foot = Math.round((y + (r() - 0.5) * step * 0.4) / u) * u;
      drawWoodTree(ctx, u, cx, foot, 3 + Math.floor(r() * 3), r() * Math.PI * 2, r() < 0.6, c);
    }
  }
}

/**
 * The land round the office: banded ground, round trees and pines filling the gaps
 * to its left and right, and plain ground below it.
 * `night` (0..1) blends every colour from the golden day set to the blue night set.
 */
function drawGround(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  px: number,
  base: number,
  rect: { x: number; y: number; w: number; h: number },
  night: number,
): void {
  const u = px;
  const blend = (day: string, dark: string): string =>
    toCss(mix(parseHex(day), parseHex(dark), night));
  // ground in broad alternating bands
  const bandH = 8 * u;
  for (let y = base, n = 0; y < h; y += bandH, n++) {
    ctx.fillStyle = blend(SKY_GROUND_DAY_COLORS[n % 2], SKY_GROUND_NIGHT_COLORS[n % 2]);
    ctx.fillRect(0, y, w, bandH);
  }

  // trees in the side gaps, nearer ones lower and bigger
  const dark = blend(SKY_TREE_DAY_COLORS.dark, SKY_TREE_NIGHT_COLORS.dark);
  const lit = blend(SKY_TREE_DAY_COLORS.lit, SKY_TREE_NIGHT_COLORS.lit);
  const trunk = blend(SKY_TREE_DAY_COLORS.trunk, SKY_TREE_NIGHT_COLORS.trunk);
  const floor = h;
  const spacing = SKY_TREE_SPACING_SPRITE_PX * u;
  let treeSeed = 9001;
  const tr = (): number => {
    treeSeed = (treeSeed * 1103515245 + 12345) & 0x7fffffff;
    return treeSeed / 0x7fffffff;
  };
  for (const [g0, g1] of [
    [0, rect.x],
    [rect.x + rect.w, w],
  ]) {
    const gap = g1 - g0;
    if (gap < SKY_TREE_MIN_GAP_SPRITE_PX * u) continue;
    const cols = Math.max(1, Math.round(gap / spacing));
    for (let y = base + spacing * 0.7, row = 0; y <= floor; y += spacing, row++) {
      for (let col = 0; col < cols; col++) {
        const cx =
          Math.round(
            (g0 + ((col + 0.5 + (tr() - 0.5) * 0.5) / cols) * gap + (row % 2) * u * 4) / px,
          ) * px;
        const foot = Math.round((y + (tr() - 0.5) * spacing * 0.3) / px) * px;
        const size = 7 + Math.floor(tr() * 4) + Math.min(3, row);
        const phase = tr() * Math.PI * 2;
        const pine = tr() < 0.62;
        // a tree tall enough to stand up over the horizon must not hide a house
        if (treeHidesVillage(cx, foot, size, pine, base, w, px)) continue;
        drawWoodTree(ctx, u, cx, foot, size, phase, pine, { dark, lit, trunk });
      }
    }
  }
}

let nightCache: {
  key: string;
  canvas: HTMLCanvasElement;
  tick: string;
  frames: (HTMLCanvasElement | undefined)[];
} | null = null;

let nightLineStyle: SkyStrokeStyle = 'thin';
let moonHit: { x: number; y: number; r: number } | null = null;
/** The village as last drawn, in device px: a tap there opens the attack log. */
let villageHit: { x0: number; x1: number; y0: number; y1: number } | null = null;

export function skyVillageAt(deviceX: number, deviceY: number): boolean {
  const h = villageHit;
  return !!h && deviceX >= h.x0 && deviceX <= h.x1 && deviceY >= h.y0 && deviceY <= h.y1;
}

/** Switch the night-sky brushstrokes between the thin hairlines and the original thick blocks. */
export function toggleNightLineStyle(): SkyStrokeStyle {
  nightLineStyle = nightLineStyle === 'thin' ? 'thick' : 'thin';
  return nightLineStyle;
}

export function getNightLineStyle(): SkyStrokeStyle {
  return nightLineStyle;
}

/** Whether a device-pixel point lies on the moon as last drawn (false by day). */
export function skyMoonAt(deviceX: number, deviceY: number): boolean {
  if (!moonHit) return false;
  return Math.hypot(deviceX - moonHit.x, deviceY - moonHit.y) <= moonHit.r;
}

/**
 * One frame of the Starry Night sky at sprite resolution, as the plane
 * (`pw` x `ph`, wider and taller than the canvas) the whole sky travels on: thousands of short brushstrokes
 * following a flow field that curls around spirals and rolls in gentle waves
 * elsewhere. Each stroke is a window travelling along its own looping
 * streamline, so over `SKY_NIGHT_FRAMES` frames the paint flows round the
 * spirals and the loop closes seamlessly.
 */
export function paintNightFrame(
  pw: number,
  ph: number,
  frame: number,
  vortices: ReadonlyArray<{ x: number; y: number; r: number }>,
  /** The canvas the plane is seen through at rest: how big it is, and where the plane's corner sits in it. */
  view: { sw: number; sh: number; ox: number; oy: number },
  style: SkyStrokeStyle = nightLineStyle,
): HTMLCanvasElement {
  const stroke = SKY_STROKE_STYLES[style];
  const { sw, sh, ox, oy } = view;
  const canvas = document.createElement('canvas');
  canvas.width = pw;
  canvas.height = ph;
  const c = canvas.getContext('2d');
  if (!c) return canvas;
  c.fillStyle = SKY_NIGHT_BASE_COLOR;
  c.fillRect(0, 0, pw, ph);
  let seed = 2024;
  const rnd = (): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const count = Math.min(SKY_STROKE_MAX, Math.floor((pw * ph) / SKY_STROKE_AREA_SPRITE_PX));
  const last = SKY_SWIRL_COLORS.length - 1;
  for (let n = 0; n < count; n++) {
    let x = rnd() * pw;
    let y = rnd() * ph;
    // how close this stroke starts to a spiral core (paler there)
    let near = 0;
    for (const v of vortices) {
      const d = Math.hypot(x - v.x, y - v.y) / v.r;
      near = Math.max(near, Math.exp(-d * d));
    }
    const band = 0.66 + 0.07 * Math.sin(((x + ox) / sw) * 5 + 0.6);
    const inBand = Math.abs((y + oy) / sh - band) < 0.05 && rnd() < 0.55;
    c.fillStyle = inBand
      ? SKY_NIGHT_BAND_COLOR
      : SKY_SWIRL_COLORS[Math.min(last, Math.floor(rnd() * 3.4 + near * 2.4))];
    const len = Math.round((8 + Math.floor(rnd() * 8)) * (2 / stroke.step));
    // the stroke is a `len`-step window on a loop twice as long, starting at
    // its own phase and advancing one loop per animation cycle
    const loop = len * 2;
    const head = (Math.floor(rnd() * loop) + Math.floor((frame * loop) / SKY_NIGHT_FRAMES)) % loop;
    for (let s = 0; s < loop; s++) {
      if ((s - head + loop) % loop < len)
        c.fillRect(Math.round(x), Math.round(y), stroke.w, stroke.h);
      // flow: gentle rolling waves, bent into a spiral near each vortex
      const wave = Math.sin(((x + ox) / sw) * 7 + ((y + oy) / sh) * 4) * 0.5;
      let fx = Math.cos(wave) * 0.5;
      let fy = Math.sin(wave) * 0.5;
      for (const v of vortices) {
        const dx = x - v.x;
        const dy = y - v.y;
        const dist = Math.hypot(dx, dy) || 1;
        const reach = dist / (v.r * 1.7);
        const pull = Math.exp(-reach * reach) * 2.2;
        fx += pull * (-dy / dist - (0.3 * dx) / dist);
        fy += pull * (dx / dist - (0.3 * dy) / dist);
      }
      const mag = Math.hypot(fx, fy) || 1;
      x += (fx / mag) * stroke.step;
      y += (fy / mag) * stroke.step;
    }
  }
  return canvas;
}

/**
 * The night sky for this moment, at canvas size. The sky is one plane, wider
 * and taller than the canvas, that travels in one piece along the moon's arc —
 * moon, stars and paint all on the same path, as if the ground were turning
 * under them. `travel` and `rise` (canvas px) are how far the plane must reach
 * beyond the canvas sideways and upwards; (shiftX, shiftY) is where its
 * top-left corner is now. Frames are painted small (one canvas pixel per
 * sprite pixel) the first time each is needed and scaled up onto one reused
 * full-size canvas once per animation tick.
 */
function nightBackdrop(
  w: number,
  h: number,
  px: number,
  sec: number,
  plane: { travel: number; rise: number; shiftX: number; shiftY: number },
): HTMLCanvasElement {
  const sw = Math.ceil(w / px);
  const sh = Math.ceil(h / px);
  const travel = Math.ceil(plane.travel / px);
  const rise = Math.ceil(plane.rise / px);
  const key = `${w}x${h}x${px}x${travel}x${rise}x${nightLineStyle}`;
  if (nightCache?.key !== key) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    nightCache = { key, canvas, tick: '', frames: [] };
  }
  const cache = nightCache;
  const frame =
    Math.floor(((sec % SKY_NIGHT_LOOP_SEC) / SKY_NIGHT_LOOP_SEC) * SKY_NIGHT_FRAMES) %
    SKY_NIGHT_FRAMES;
  const ox = Math.round(plane.shiftX / px);
  const oy = Math.round(plane.shiftY / px);
  const tick = `${frame}:${ox}:${oy}`;
  if (cache.tick === tick) return cache.canvas;
  const side = Math.min(sw, sh);
  const frameCanvas = (cache.frames[frame] ??= paintNightFrame(
    sw + travel,
    sh + rise,
    frame,
    // the spirals where they sit at mid-night, and again further along the
    // plane each way, so some are in view all night
    [-0.8, 0, 0.8].flatMap((along) =>
      SKY_VORTICES.map((v) => ({
        x: v.x * sw + travel / 2 + along * sw,
        y: v.y * sh + rise,
        r: v.r * side,
      })),
    ),
    { sw, sh, ox: -travel / 2, oy: -rise },
  ));
  const c = cache.canvas.getContext('2d');
  if (c) {
    c.imageSmoothingEnabled = false;
    c.drawImage(frameCanvas, ox * px, oy * px, (sw + travel) * px, (sh + rise) * px);
    cache.tick = tick;
  }
  return cache.canvas;
}

/**
 * Where a body is on its rainbow arc: left to right across the canvas, rising
 * from the horizon (just inside the layout's top edge, so it ducks behind the
 * office) to a peak in the sky above it. Returns canvas pixels.
 */
function arcPosition(
  p: number,
  lift: number,
  r: number,
  w: number,
  h: number,
  rect?: { x: number; y: number; w: number; h: number },
): [number, number] {
  const horizon = rect ? rect.y + 2 * r : h * 0.9;
  const peak = Math.max(0, horizon - 3 * r);
  return [-r + p * (w + 2 * r), Math.max(r, horizon - lift * peak)];
}

/** Paint the sky over the whole canvas. `zoom` = device pixels per sprite pixel. */
export function drawSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  zoom: number,
  avoid?: { x: number; y: number; w: number; h: number },
  now: Date = new Date(),
): void {
  const t = skyOverride() ?? skyFractionNow(now);
  const sky = skyAt(t);
  moonHit = null;
  villageHit = null;
  const px = Math.max(1, Math.round(zoom));
  const band = SKY_BAND_SPRITE_PX * px;
  const top = parseHex(sky.top);
  const bottom = parseHex(sky.bottom);
  const bands = Math.max(1, Math.ceil(h / band));
  for (let n = 0; n < bands; n++) {
    ctx.fillStyle = toCss(mix(top, bottom, bands === 1 ? 0 : n / (bands - 1)));
    ctx.fillRect(0, n * band, w, band);
  }

  // the skyline stands a wall's height above the top row of tiles, where the office's roofline is
  const horizonY = avoid ? avoid.y - SKY_HORIZON_LIFT_SPRITE_PX * px : Math.round(h * 0.9);
  const r = SKY_BODY_RADIUS_SPRITE_PX;
  const moonR = Math.max(
    6,
    Math.min(
      SKY_MOON_RADIUS_SPRITE_PX,
      Math.floor((SKY_MOON_MAX_CANVAS_SHARE * Math.min(w, h)) / px),
    ),
  );
  // the moon's path was laid out for a smaller moon; it keeps that path at any size
  const moonTrack = Math.min(moonR, SKY_MOON_TRACK_RADIUS_SPRITE_PX);
  const sunPos = sky.sun ? arcPosition(sky.sun.p, sky.sun.lift, (r + 1) * px, w, h, avoid) : null;
  // Pixel-art glow: flat stepped rings of colour around the sun, small and pale at
  // midday, growing into a full orange-to-mauve sunset; then the cream sun itself
  if (sunPos && sky.sun) {
    const warmth = 1;
    const fade = Math.min(1, (1 - sky.sun.p) / 0.06);
    const reach = (Math.min(w, h) / px) * (SKY_RING_SHARE + SKY_RING_SUNSET_SHARE * warmth);
    const ox = Math.round(sunPos[0] / px) * px;
    const oy = Math.round(sunPos[1] / px) * px;
    SKY_RING_COLORS.forEach((color, i) => {
      // midday shows only the inner, yellow rings, faintly; sunset brings them all in, solid
      const inner = i >= SKY_RING_COLORS.length / 2 ? SKY_RING_DAY_ALPHA : 0;
      ctx.globalAlpha = (warmth + (1 - warmth) * inner) * fade;
      ctx.fillStyle = color;
      spanDisc(ctx, ox, oy, Math.round(reach * (1 - i / SKY_RING_COLORS.length)), px, w, h);
    });
    ctx.globalAlpha = fade;
    ctx.fillStyle = SKY_SUN_CORE_COLOR;
    spanDisc(ctx, ox, oy, r, px, w, h);
    ctx.globalAlpha = 1;
  }

  // Night follows the sun's last rays: at dusk it closes in round the setting sun
  // along a curved, dithered edge; at dawn it opens the same way round the rising sun.
  const bandW = SKY_WIPE_BAND_SPRITE_PX * px;
  setSkyBorder(null);
  if (sky.starAlpha > 0) {
    const sec0 = now.getTime() / 1000;
    // The whole night rides the moon's arc in one piece: the plane's corner is
    // where the moon is now, measured from where it sets. Before the moon is
    // up (dawn) the sky rests where the night left it.
    const moonAt = (q: number): [number, number] =>
      arcPosition(q, Math.sin(Math.PI * q), (moonTrack + 1) * px, w, h, avoid);
    const [setX, setY] = moonAt(1);
    const [riseX] = moonAt(0);
    const [, topY] = moonAt(0.5);
    const [nowX, nowY] = moonAt(sky.moon?.p ?? 1);
    const plane = {
      travel: setX - riseX,
      rise: setY - topY,
      shiftX: Math.round((nowX - setX) / px) * px,
      shiftY: Math.round((nowY - setY) / px) * px,
    };
    const backdrop = nightBackdrop(w, h, px, sec0, plane);
    const tiles = Math.ceil((w + plane.travel) / w);
    /** Where a star laid out on the canvas sits now, once per canvas-width of plane. */
    const placed = (x: number, y: number): [number, number][] =>
      Array.from({ length: tiles }, (_, k): [number, number] => [
        x + k * w + plane.shiftX,
        // every other width uses the strip above the canvas, seen when the sky dips
        y + (k % 2 === 0 ? plane.rise : plane.rise * 0.35) + plane.shiftY,
      ]);
    const dawn = t < SKY_STAR_FADE.out1;
    const anchor = sunPos ?? arcPosition(dawn ? 0 : 1, 0, (r + 1) * px, w, h, avoid);
    const cx = Math.round(anchor[0] / px) * px;
    const cy = Math.round(anchor[1] / px) * px;
    const far = Math.max(
      Math.hypot(cx, cy),
      Math.hypot(w - cx, cy),
      Math.hypot(cx, h - cy),
      Math.hypot(w - cx, h - cy),
    );
    const open = Math.round(((1 - sky.starAlpha) * (far + bandW) - bandW) / px) * px;
    if (sky.starAlpha >= 1 || open + bandW <= 0) {
      ctx.drawImage(backdrop, 0, 0);
    } else {
      setSkyBorder({ cx, cy, open: Math.max(0, open), band: bandW });
      const cut = nightAroundSun(backdrop, w, h, px, cx, cy, Math.max(0, open), bandW);
      if (cut) ctx.drawImage(cut, 0, 0);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.arc(cx, cy, Math.max(0, open + bandW / 2), 0, Math.PI * 2);
    ctx.clip('evenodd');
    // Starry Night stars: a soft glow, a yellow body and a bright four-point sparkle
    for (const [n, st] of SKY_BIG_STARS.entries()) {
      const outer = st.size * 2 + 2;
      const edge = outer * 2 * px;
      const up = placed(st.x * w, st.y * horizonY * 0.8).find(
        ([x, y]) => x >= -edge && x <= w + edge && y >= -edge && y <= horizonY + edge,
      );
      if (!up) continue;
      const sx = Math.round(up[0] / px) * px;
      const sy = Math.round(up[1] / px) * px;
      // rings of short curved dashes, each ring turning slowly the other way
      SKY_BIG_STAR_DASH_COLORS.forEach((color, k) => {
        const rad = outer * (0.66 + k * 0.17);
        const dashes = 7 + k * 3;
        const spin = sec0 * (k % 2 === 0 ? 0.25 : -0.2) + n * 1.7;
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.95 - k * 0.2;
        for (let j = 0; j < dashes; j++) {
          const a0 = (j / dashes) * Math.PI * 2 + spin;
          const sweep = ((Math.PI * 2) / dashes) * 0.6;
          const steps = Math.max(2, Math.round(rad * sweep));
          for (let s = 0; s <= steps; s++) {
            const ang = a0 + (s / steps) * sweep;
            ctx.fillRect(
              Math.round((sx + Math.cos(ang) * rad * px) / px) * px,
              Math.round((sy + Math.sin(ang) * rad * px) / px) * px,
              px,
              px,
            );
          }
        }
      });
      ctx.globalAlpha = 1;
      const pulse = 0.5 * Math.sin(sec0 * 1.1 + n * 2.3);
      ctx.fillStyle = SKY_BIG_STAR_PALE_COLOR;
      spanDisc(ctx, sx, sy, Math.round(outer * 0.52 + pulse), px, w, h);
      ctx.fillStyle = SKY_BIG_STAR_BODY_COLOR;
      spanDisc(ctx, sx, sy, Math.round(outer * 0.32), px, w, h);
      ctx.fillStyle = SKY_BIG_STAR_HEART_COLOR;
      spanDisc(ctx, sx, sy, Math.max(1, Math.round(outer * 0.12)), px, w, h);
    }
    ctx.fillStyle = SKY_STAR_COLOR;
    for (const star of STARS) {
      const tw = 0.6 + 0.4 * Math.sin((sec0 / SKY_TWINKLE_SEC + star.phase) * Math.PI * 2);
      ctx.globalAlpha = tw;
      for (const [x, y] of placed(star.x * w, (star.y / 0.85) * horizonY)) {
        if (y > horizonY || y < 0 || x < 0 || x > w) continue;
        ctx.fillRect(Math.round(x / px) * px, Math.round(y / px) * px, px, px);
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  if (sky.moon) {
    const mr = moonR;
    const k = mr / SKY_MOON_DESIGN_RADIUS;
    const sc = (n: number): number => Math.round(n * k);
    const [cx, cy] = arcPosition(sky.moon.p, sky.moon.lift, (moonTrack + 1) * px, w, h, avoid);
    const mx = Math.round(cx / px) * px;
    const my = Math.round(cy / px) * px;
    moonHit = { x: mx, y: my, r: mr * px };
    const dot = (dx: number, dy: number, sw = 1, sh = 1): void =>
      ctx.fillRect(mx + dx * px, my + dy * px, sw * px, sh * px);
    // soft glow
    ctx.fillStyle = SKY_MOON_GLOW_COLOR;
    for (const [gr, ga] of [
      [mr + sc(6), 0.07],
      [mr + sc(4), 0.1],
      [mr + sc(2), 0.16],
    ]) {
      ctx.globalAlpha = ga;
      disc(ctx, mx, my, gr, px);
    }
    ctx.globalAlpha = 1;
    // sphere: lit face, shadow creeping in from the lower right
    ctx.fillStyle = SKY_MOON_COLOR;
    disc(ctx, mx, my, mr, px);
    ctx.fillStyle = SKY_MOON_MARE_COLOR;
    for (const [mxo, myo, mrad] of [
      [-5, -5, 5],
      [3, -8, 3],
      [-8, 3, 4],
      [4, 2, 4],
    ]) {
      disc(ctx, mx + sc(mxo) * px, my + sc(myo) * px, sc(mrad), px);
    }
    ctx.fillStyle = SKY_MOON_SHADE_COLOR;
    for (let dy = -mr; dy <= mr; dy++) {
      for (let dx = -mr; dx <= mr; dx++) {
        if (dx * dx + dy * dy > mr * mr + mr) continue;
        const lit = (dx - sc(7)) * (dx - sc(7)) + (dy - sc(7)) * (dy - sc(7));
        if (lit > (mr + sc(7)) * (mr + sc(7)) - 40 * k * k) dot(dx, dy);
      }
    }
    // craters: dark bowl with a bright rim on the lit side
    for (const [cdx, cdy, cr] of [
      [-9, -9, 2],
      [-2, -11, 1],
      [8, -4, 2],
      [-12, 0, 1],
      [-4, 4, 3],
      [3, 9, 2],
      [9, 7, 1],
      [-8, 9, 1],
      [1, -3, 1],
      [-1, 12, 1],
    ]) {
      ctx.fillStyle = SKY_MOON_CRATER_COLOR;
      disc(ctx, mx + sc(cdx) * px, my + sc(cdy) * px, sc(cr), px);
      ctx.fillStyle = SKY_MOON_COLOR;
      ctx.fillRect(mx + (sc(cdx) - sc(cr)) * px, my + (sc(cdy) - sc(cr)) * px, sc(cr) * px, px);
    }
  }

  // Skyline: silhouettes standing on the office's top edge, and the ground around it
  const dusk = 1;
  setAirfieldSite(avoid ? { h, office: avoid } : null);
  const field = airfieldLayout(w, horizonY, px);
  drawSkyline(ctx, w, h, px, horizonY, dusk, now.getTime() / 1000);
  if (avoid) {
    drawGround(ctx, w, h, px, Math.round(horizonY / px) * px, avoid, sky.starAlpha);
  }
  // the airfield at the right, with the planes resting and rolling on it
  const nowSec = now.getTime() / 1000;
  drawAirfield(ctx, field, nowSec, sky.starAlpha);
  if (field.top >= horizonY && !field.strip)
    drawAirfieldTrees(ctx, { ...field, width: field.width + field.twinDx }, sky.starAlpha);
  setSkyNight(sky.starAlpha);
  drawGroundPlanes(ctx, w, horizonY, px, nowSec);
  paintSkyLimits(ctx, horizonY, px, avoid, nowSec, sky.starAlpha);

  if (sky.dayAlpha > 0) {
    const sec = now.getTime() / 1000;
    const warmth = 1;
    const cloud = toCss(mix(parseHex(SKY_CLOUD_COLOR), parseHex(SKY_CLOUD_SUNSET_COLOR), warmth));
    const lit = toCss(
      mix(parseHex(SKY_CLOUD_SHADE_COLOR), parseHex(SKY_CLOUD_SUNSET_LIT_COLOR), warmth),
    );
    ctx.globalAlpha = sky.dayAlpha;
    // Clouds: long flat streaks with stepped ends, drifting right and wrapping around
    for (const c of CLOUDS) {
      const u = px * c.scale;
      const cw = 44 * u;
      const x =
        Math.round((((c.phase + (sec / SKY_CLOUD_CROSS_SEC) * c.speed) % 1) * (w + cw) - cw) / px) *
        px;
      const y = Math.round((c.y * horizonY * 1.3) / px) * px;
      ctx.fillStyle = cloud;
      ctx.fillRect(x + 10 * u, y, 22 * u, u);
      ctx.fillRect(x + 4 * u, y + u, 36 * u, u);
      ctx.fillRect(x, y + 2 * u, 44 * u, u);
      ctx.fillRect(x + 8 * u, y + 3 * u, 30 * u, u);
      ctx.fillStyle = lit;
      ctx.fillRect(x + 14 * u, y + 4 * u, 20 * u, u);
    }
    // Birds: a loose flock of small v shapes, wings beating
    ctx.fillStyle = SKY_BIRD_COLOR;
    for (const [i, b] of BIRDS.entries()) {
      const flapUp = Math.floor(sec / SKY_BIRD_FLAP_SEC + b.phase * 7) % 2 === 0;
      const bu = px;
      const x =
        Math.round(
          (((sec / SKY_BIRD_CROSS_SEC) % 1) * (w + 80 * px) - 70 * px + b.phase * 60 * px) / px,
        ) * px;
      const y =
        Math.round(
          (horizonY * 0.2 + b.y * horizonY * 0.7 + Math.sin(sec * 1.2 + b.bob + i) * 2 * px) / px,
        ) * px;
      if (flapUp) {
        ctx.fillRect(x, y, 2 * bu, bu);
        ctx.fillRect(x + bu, y + bu, 2 * bu, bu);
        ctx.fillRect(x + 3 * bu, y + 2 * bu, bu, bu);
        ctx.fillRect(x + 4 * bu, y + bu, 2 * bu, bu);
        ctx.fillRect(x + 5 * bu, y, 2 * bu, bu);
      } else {
        ctx.fillRect(x, y + bu, 3 * bu, bu);
        ctx.fillRect(x + 3 * bu, y + 2 * bu, bu, bu);
        ctx.fillRect(x + 4 * bu, y + bu, 3 * bu, bu);
      }
    }
    ctx.globalAlpha = 1;
  }
  // planes by day, satellites by night, morphing into each other over dusk and dawn
  drawSkyFlyers(ctx, w, horizonY, px, nowSec);
}
