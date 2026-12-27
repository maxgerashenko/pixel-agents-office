/**
 * The GitHub limits gauge in the forest left of the office: a radio dish for the Actions
 * minutes used (it tilts from 9 o'clock over the top to 3 o'clock, and a row of small lights
 * inside the bowl lights up) and a lamp mast beside it for the API requests used. A red beacon
 * on the mast blinks, and the dish horn's light is on, while tracking runs. Draws nothing until
 * `setSkyLimits` is given values; DOM-free state, canvas painting only.
 */
import {
  SKY_LIMITS_AMBER_BELOW,
  SKY_LIMITS_BEACON_COLORS,
  SKY_LIMITS_BLINK_RATE,
  SKY_LIMITS_DARK,
  SKY_LIMITS_DATA_CENTER,
  SKY_LIMITS_DATA_CENTER_GAP_UNITS,
  SKY_LIMITS_DATA_CENTER_WIDTH_UNITS,
  SKY_LIMITS_DISH_BODY,
  SKY_LIMITS_DISH_LIGHT_COLOR,
  SKY_LIMITS_DISH_LIGHT_GLOW_COLOR,
  SKY_LIMITS_DISH_LIGHTS,
  SKY_LIMITS_DISH_SHADE,
  SKY_LIMITS_GAP_UNITS,
  SKY_LIMITS_GREEN_BELOW,
  SKY_LIMITS_LAMP_COLORS,
  SKY_LIMITS_LAMP_OFF,
  SKY_LIMITS_LAMPS,
  SKY_LIMITS_MAST_BRACE,
  SKY_LIMITS_MAST_STEEL,
  SKY_LIMITS_PAD_SIDE,
  SKY_LIMITS_PAD_TOP,
  SKY_LIMITS_PIXEL_SCALE,
  SKY_LIMITS_SIZE_SHARE,
  SKY_LIMITS_STEEL,
  SKY_LIMITS_UNLIT,
  SKY_TESTS_GAP_UNITS,
} from '../../constants.js';
import { mix, parseHex, toCss } from './skyCycle.js';
import { paintSkyTestRuns } from './skyTests.js';

export interface SkyLimits {
  /** 0..1 share of the Actions Linux minutes used */
  actions: number;
  /** 0..1 share of the API request limit used */
  api: number;
  /** limit tracking is running: the lights are on */
  tracking: boolean;
}

/** One GitHub limit as the server reports it. */
export interface SkyLimitDetail {
  used: number;
  limit: number;
  /** ms since the epoch; absent for a monthly allowance */
  resetsAt?: number;
}

/** The numbers behind the gauge, for the usage dashboard a tap on it opens. */
export interface SkyLimitsDetail {
  actions: SkyLimitDetail | null;
  api: SkyLimitDetail | null;
  tracking: boolean;
}

let limits: SkyLimits | null = null;
let limitsDetail: SkyLimitsDetail | null = null;
let dataCenterHit: { x0: number; x1: number; y0: number; y1: number } | null = null;

/** Whether a device-pixel point is on the data center: a tap there opens its rules view. */
export function skyDataCenterAt(deviceX: number, deviceY: number): boolean {
  const h = dataCenterHit;
  return !!h && deviceX >= h.x0 && deviceX <= h.x1 && deviceY >= h.y0 && deviceY <= h.y1;
}
let gaugeHit: { x0: number; x1: number; y0: number; y1: number } | null = null;

/** Set the raw numbers the dashboard shows (null = unknown). */
export function setSkyLimitsDetail(next: SkyLimitsDetail | null): void {
  limitsDetail = next;
}

export function getSkyLimitsDetail(): SkyLimitsDetail | null {
  return limitsDetail;
}

/** Whether a device-pixel point is on the dish or the mast: a tap there opens the dashboard. */
export function skyLimitsAt(deviceX: number, deviceY: number): boolean {
  const h = gaugeHit;
  return (
    !!limits && !!h && deviceX >= h.x0 && deviceX <= h.x1 && deviceY >= h.y0 && deviceY <= h.y1
  );
}

/** Set what the gauge shows (null = hide it). */
export function setSkyLimits(next: SkyLimits | null): void {
  limits = next;
}

/** The lamp colour for a lamp standing at this share of the mast. */
export function lampColor(share: number): string {
  if (share < SKY_LIMITS_GREEN_BELOW) return SKY_LIMITS_LAMP_COLORS.green;
  return share < SKY_LIMITS_AMBER_BELOW ? SKY_LIMITS_LAMP_COLORS.amber : SKY_LIMITS_LAMP_COLORS.red;
}

/** How many of `count` lights a used share lights. */
export function litCount(used: number, count: number): number {
  return Math.round(Math.min(1, Math.max(0, used)) * count);
}

/** Day colour blended toward the night colour. */
function tone(pair: readonly [string, string], night: number): string {
  return toCss(mix(parseHex(pair[0]), parseHex(pair[1]), night));
}

interface Pen {
  ctx: CanvasRenderingContext2D;
  /** device px per gauge pixel */
  px: number;
  ox: number;
  oy: number;
}

const K = SKY_LIMITS_SIZE_SHARE;

function dot(p: Pen, x: number, y: number, color: string, s = 1): void {
  p.ctx.fillStyle = color;
  p.ctx.fillRect(
    p.ox + Math.round(x * K) * p.px,
    p.oy + Math.round(y * K) * p.px,
    s * p.px,
    s * p.px,
  );
}

function line(p: Pen, x0: number, y0: number, x1: number, y1: number, color: string, s = 1): void {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let i = 0; i <= n; i++) {
    dot(p, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, color, s);
  }
}

function glow(p: Pen, x: number, y: number, radius: number, color: string, alpha: number): void {
  const c = p.ctx;
  c.globalAlpha = alpha;
  c.fillStyle = color;
  c.beginPath();
  c.arc(
    p.ox + Math.round(x * K) * p.px + p.px / 2,
    p.oy + Math.round(y * K) * p.px + p.px / 2,
    radius * p.px,
    0,
    Math.PI * 2,
  );
  c.fill();
  c.globalAlpha = 1;
}

const DISH_RADIUS = 18;
/** Tallest part of the gauge above its base (the mast top and its beacon), in design units. */
const GAUGE_HEIGHT_UNITS = 48;

function drawDish(p: Pen, used: number, tracking: boolean, night: number): void {
  const r = DISH_RADIUS;
  const h = r + 8;
  const body = tone(SKY_LIMITS_DISH_BODY, night);
  const shade = tone(SKY_LIMITS_DISH_SHADE, night);
  const steel = tone(SKY_LIMITS_STEEL, night);
  const dark = tone(SKY_LIMITS_DARK, night);
  line(p, -7, 0, -1, -h + 2, steel, 2);
  line(p, 7, 0, 1, -h + 2, steel, 2);
  line(p, -5, -4, 4, -h / 2 - 1, dark);
  line(p, 5, -4, -4, -h / 2 - 1, dark);
  for (let x = -10; x <= 9; x++) {
    dot(p, x, -1, dark);
    dot(p, x, 0, dark);
  }
  // 0 = 9 o'clock (the bowl faces left), PI/2 = straight up, PI = 3 o'clock
  const phi = Math.min(1, Math.max(0, used)) * Math.PI;
  const dx = -Math.cos(phi);
  const dy = -Math.sin(phi);
  const nx = -dy;
  const ny = dx;
  const depth = r * 0.55;
  const at = (t: number, k: number): [number, number] => [
    nx * t * r + dx * k,
    -h + ny * t * r + dy * k,
  ];
  for (let t = -1; t <= 1.0001; t += 1 / (r * 1.3)) {
    const [bx, by] = at(t, t * t * depth);
    const [cx, cy] = at(t, depth);
    line(p, bx, by, cx, cy, shade);
  }
  // the level: small warm lights inside the bowl, lit from one rim towards the other
  const lit = litCount(used, SKY_LIMITS_DISH_LIGHTS);
  for (let i = 0; i < SKY_LIMITS_DISH_LIGHTS; i++) {
    const t = -0.9 + (1.8 * i) / (SKY_LIMITS_DISH_LIGHTS - 1);
    const [lx, ly] = at(t, t * t * depth + 2.5);
    const on = i < lit;
    if (on && night > 0.3) glow(p, lx, ly, 2.4, SKY_LIMITS_DISH_LIGHT_GLOW_COLOR, 0.18 * night);
    dot(p, lx, ly, on ? SKY_LIMITS_DISH_LIGHT_COLOR : tone(SKY_LIMITS_UNLIT, night));
  }
  for (let t = -1; t <= 1.0001; t += 1 / (r * 1.6)) {
    const [bx, by] = at(t, t * t * depth);
    dot(p, bx, by, body, 2);
  }
  for (let i = -3; i <= 3; i++) {
    const [bx, by] = at(i / 3.4, (i / 3.4) ** 2 * depth);
    const [cx, cy] = at(i / 3.4, depth * 0.85);
    line(p, bx, by, cx, cy, steel);
  }
  // feed arm and horn, with one small steady light on the horn while tracking runs
  const fx = dx * (depth + r * 0.55);
  const fy = -h + dy * (depth + r * 0.55);
  const [ax, ay] = at(-1, depth);
  const [bx, by] = at(1, depth);
  line(p, ax, ay, fx, fy, dark);
  line(p, bx, by, fx, fy, dark);
  dot(p, fx - 1, fy - 1, body, 3);
  dot(p, -1, -h - 1, dark, 3);
  dot(p, fx, fy - 2, tracking ? SKY_LIMITS_DISH_LIGHT_COLOR : tone(SKY_LIMITS_UNLIT, night));
}

function drawMast(p: Pen, used: number, tracking: boolean, night: number, sec: number): void {
  const segs = SKY_LIMITS_LAMPS;
  const pitch = 4;
  const top = -pitch * segs - 2;
  const steel = tone(SKY_LIMITS_MAST_STEEL, night);
  const brace = tone(SKY_LIMITS_MAST_BRACE, night);
  const half = (y: number): number => 4 - (2 * y) / top; // 4 at the foot, 2 at the top
  line(p, -4, 0, -2, top, steel);
  line(p, 4, 0, 2, top, steel);
  for (let i = 0; i <= segs; i++) {
    const y = -pitch * i;
    line(p, -half(y), y, half(y), y, brace);
    if (i < segs) {
      const y2 = -pitch * (i + 1);
      line(p, i % 2 ? half(y) : -half(y), y, i % 2 ? -half(y2) : half(y2), y2, brace);
    }
  }
  // a lamp in each bay: a level meter in green, amber and red
  const lit = litCount(used, segs);
  for (let i = 0; i < segs; i++) {
    const y = -pitch * i - 2;
    const on = i < lit;
    const color = lampColor((i + 0.5) / segs);
    if (on && night > 0.3) glow(p, 0, y, 2.2, color, 0.2 * night);
    dot(p, 0, y, on ? color : tone(SKY_LIMITS_LAMP_OFF, night));
  }
  // the only red dot: blinks while tracking runs
  const blink = Math.floor(sec * SKY_LIMITS_BLINK_RATE) % 2 === 0;
  const beacon = !tracking
    ? SKY_LIMITS_BEACON_COLORS.off
    : blink
      ? SKY_LIMITS_BEACON_COLORS.on
      : SKY_LIMITS_BEACON_COLORS.dim;
  dot(p, -1, top - 2, beacon, 2);
  if (tracking && blink) glow(p, 0, top - 1, 3.2, SKY_LIMITS_BEACON_COLORS.on, 0.16 + 0.2 * night);
}

/**
 * Pure: where the dish and the mast stand (device px, their centres): a fixed gap apart at every
 * zoom, centred in the forest strip left of the office. Null when the strip is too narrow to hold
 * both (a big zoom pushes the office to the left edge), so the gauge never overlaps the office.
 */
export function gaugeCenters(
  officeX: number,
  gaugePx: number,
): { dishX: number; mastX: number } | null {
  const gap = SKY_LIMITS_GAP_UNITS * gaugePx;
  const halfDish = (DISH_RADIUS * K + 4) * gaugePx;
  if (officeX < gap + 2 * halfDish) return null;
  const center = officeX / 2;
  return { dishX: center - gap / 2, mastX: center + gap / 2 };
}

/**
 * Paint the gauge in the forest left of the office, below the horizon line and above the
 * cabin. `px` is device px per sprite px, `office` the office's pixel rect.
 */
export function paintSkyLimits(
  ctx: CanvasRenderingContext2D,
  horizonY: number,
  px: number,
  office: { x: number; y: number; w: number; h: number } | undefined,
  sec: number,
  night: number,
): void {
  gaugeHit = null;
  dataCenterHit = null;
  if (!office) return;
  const spot = gaugeCenters(office.x, px * SKY_LIMITS_PIXEL_SCALE);
  if (!spot) return;
  const pen = (x: number): Pen => ({
    ctx,
    px: px * SKY_LIMITS_PIXEL_SCALE,
    ox: Math.round(x / px) * px,
    oy: Math.round((horizonY + GAUGE_HEIGHT_UNITS * K * px * SKY_LIMITS_PIXEL_SCALE) / px) * px,
  });
  const gp = px * SKY_LIMITS_PIXEL_SCALE;
  const baseY = pen(0).oy;
  const halfW = (DISH_RADIUS * K + 4) * gp;
  gaugeHit = !limits
    ? null
    : {
        x0: spot.dishX - halfW,
        x1: spot.mastX + halfW,
        y0: baseY - (DISH_RADIUS * 2 + 8) * K * gp,
        y1: baseY + 4 * K * gp,
      };
  const dishPen = pen(spot.dishX);
  const mastPen = pen(spot.mastX);
  // a small concrete pad under each, so they stand on the forest floor
  for (const q of limits ? [dishPen, mastPen] : []) {
    for (let x = -8; x <= 7; x++) {
      dot(q, x, 1, tone(SKY_LIMITS_PAD_TOP, night));
      dot(q, x, 2, tone(SKY_LIMITS_PAD_SIDE, night));
    }
  }
  const gaugePx = px * SKY_LIMITS_PIXEL_SCALE;
  if (limits) {
    drawDish(dishPen, limits.actions, limits.tracking, night);
    drawMast(mastPen, limits.api, limits.tracking, night, sec);
    paintDataCenter(
      ctx,
      gaugePx,
      Math.round(office.x / 2 / px) * px,
      dishPen.oy + SKY_LIMITS_DATA_CENTER_GAP_UNITS * K * gaugePx,
      office.x,
      sec,
      night,
    );
  }
  // the test runs stand below the data center, which ends at its 28th unit
  paintSkyTestRuns(
    ctx,
    gaugePx,
    Math.round(office.x / 2 / px) * px,
    dishPen.oy + (SKY_LIMITS_DATA_CENTER_GAP_UNITS + 28 + SKY_TESTS_GAP_UNITS) * K * gaugePx,
    office.x,
    sec,
    night,
  );
}

/** The DATA CENTER ALPHA, seen from above like the reference: a fenced lot, a grey roof with
 *  rows of solar panels, a cooling stack with a fan pair in each corner, an entrance strip. */
function paintDataCenter(
  ctx: CanvasRenderingContext2D,
  gaugePx: number,
  cx: number,
  top: number,
  officeX: number,
  sec: number,
  night: number,
): void {
  const W = SKY_LIMITS_DATA_CENTER_WIDTH_UNITS;
  const u = K * gaugePx;
  if (officeX < (W + 4) * u) return; // the strip is too narrow: never overlap the office
  const C = SKY_LIMITS_DATA_CENTER;
  const x0 = cx - (W * u) / 2;
  const r = (x: number, y: number, w: number, h: number, pair: readonly [string, string]): void => {
    ctx.fillStyle = tone(pair, night);
    const rx = Math.round(x0 + x * u);
    const ry = Math.round(top + y * u);
    ctx.fillRect(
      rx,
      ry,
      Math.max(1, Math.round(x0 + (x + w) * u) - rx),
      Math.max(1, Math.round(top + (y + h) * u) - ry),
    );
  };
  // 3/4 view: a box with a roof face carrying the cooling fans, a lit front wall and a shaded
  // right wall, standing straight on the forest floor
  const FX0 = 2; // front wall x range
  const FX1 = 54;
  const FY0 = 16; // front wall y range (top edge = roof front edge)
  const FY1 = 26;
  const DX = 12; // the roof and side wall recede this far right and up
  const DY = 12;
  dataCenterHit = {
    x0: x0 + FX0 * u,
    x1: x0 + (FX1 + DX) * u,
    y0: top + (FY0 - DY) * u,
    y1: top + FY1 * u,
  };
  // a soft shadow on the forest floor under it
  r(FX0 - 1, FY1, FX1 - FX0 + DX + 2, 2, C.wallShade);
  // roof face: rows from the back edge to the front edge, each shifted left as it nears
  for (let i = 0; i <= DY; i++) {
    const y = FY0 - DY + i;
    const shift = DX - (i * DX) / DY;
    r(FX0 + shift, y, FX1 - FX0, 1, i === 0 ? C.roofEdge : C.roof);
  }
  // right wall: columns that climb as they recede
  for (let c = 0; c < DX; c++) {
    const lift = (c * DY) / DX;
    r(FX1 + c, FY0 - lift, 1, FY1 - FY0, c === DX - 1 ? C.wallEdge : C.wallShade);
  }
  // front wall: lit, with rows of server window lights, a door and a base
  r(FX0, FY0, FX1 - FX0, FY1 - FY0, C.wall);
  r(FX0, FY0, FX1 - FX0, 1, C.roofEdge);
  r(FX0, FY1 - 1, FX1 - FX0, 1, C.wallEdge);
  const blink = Math.floor(sec * 2);
  for (let k = 0; k < 12; k++) {
    if (k === 5 || k === 6) continue; // the door
    const lit = (blink + k * 3) % 4 !== 0;
    const wx = FX0 + 3 + k * 4;
    r(wx, FY0 + 3, 3, 2, C.windowFrame);
    r(wx, FY0 + 3, 3, 1, lit ? C.windowLit : C.windowOff);
  }
  r(FX0 + 24, FY1 - 7, 4, 6, C.door);
  r(FX0 + 25, FY1 - 6, 2, 5, C.doorLit);
  // the roof carries one row of cooling fans at the back (blades turning, a plus then an x)
  // and two rows of solar panels in front of them
  const turn = Math.floor(sec * 4) % 2 === 0;
  const roofRow = (i: number): [number, number] => [FX0 + DX - (i * DX) / DY, FY0 - DY + i];
  {
    const [rx, fy] = roofRow(1);
    for (let k = 0; k < 7; k++) {
      const fx = rx + 2 + k * 7;
      r(fx, fy, 5, 3, C.fanFrame);
      r(fx + 1, fy, 3, 3, C.fan);
      if (turn) {
        r(fx + 2, fy, 1, 3, C.fanBlade);
        r(fx + 1, fy + 1, 3, 1, C.fanBlade);
      } else {
        r(fx + 1, fy, 1, 1, C.fanBlade);
        r(fx + 3, fy, 1, 1, C.fanBlade);
        r(fx + 1, fy + 2, 1, 1, C.fanBlade);
        r(fx + 3, fy + 2, 1, 1, C.fanBlade);
        r(fx + 2, fy + 1, 1, 1, C.fanBlade);
      }
    }
  }
  for (const i of [5, 8]) {
    const [rx, py] = roofRow(i);
    for (let k = 0; k < 3; k++) r(rx + 2 + k * 17, py, 15, 2, C.panel);
  }
  // a status light on the roof: blinks while the world is awake
  const on = Math.floor(sec * 1.2) % 2 === 0;
  r(FX1 - 3, FY0 + 2, 2, 2, on ? C.lightOn : C.lightOff);
  if (on && night > 0.3) {
    ctx.globalAlpha = 0.2 * night;
    ctx.fillStyle = C.lightOn[0];
    ctx.beginPath();
    ctx.arc(x0 + (FX1 - 2) * u, top + (FY0 + 3) * u, 4 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}
