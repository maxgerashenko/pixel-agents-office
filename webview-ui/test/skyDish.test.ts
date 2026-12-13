import { describe, expect, it } from 'vitest';

import {
  SKY_LIMITS_DATA_CENTER_GAP_UNITS,
  SKY_LIMITS_GAP_UNITS,
  SKY_LIMITS_LAMP_COLORS,
  SKY_LIMITS_SIZE_SHARE,
} from '../src/constants.js';
import {
  fitGaugePx,
  gaugeCenters,
  getSkyLimitsDetail,
  lampColor,
  litCount,
  paintSkyLimits,
  setSkyLimits,
  setSkyLimitsDetail,
  skyLimitsAt,
} from '../src/office/engine/skyDish.js';

describe('sky limits gauge', () => {
  it('colours lamps green, then amber, then red as the share climbs', () => {
    expect(lampColor(0.1)).toBe(SKY_LIMITS_LAMP_COLORS.green);
    expect(lampColor(0.7)).toBe(SKY_LIMITS_LAMP_COLORS.amber);
    expect(lampColor(0.95)).toBe(SKY_LIMITS_LAMP_COLORS.red);
  });

  it('lights a rounded share of the lights and clamps out-of-range values', () => {
    expect(litCount(0.5, 10)).toBe(5);
    expect(litCount(0.04, 10)).toBe(0);
    expect(litCount(2, 10)).toBe(10);
    expect(litCount(-1, 10)).toBe(0);
  });

  it('is small, with the data center standing just below the dish and mast', () => {
    expect(SKY_LIMITS_DATA_CENTER_GAP_UNITS).toBeGreaterThan(0);
    expect(SKY_LIMITS_SIZE_SHARE).toBeCloseTo(0.8 / 1.5, 5);
  });

  it('keeps the dish and mast the same number of gauge pixels apart at every zoom', () => {
    for (const gaugePx of [2, 4, 6]) {
      const spot = gaugeCenters(1000, gaugePx);
      expect(spot).not.toBeNull();
      expect((spot!.mastX - spot!.dishX) / gaugePx).toBe(SKY_LIMITS_GAP_UNITS);
    }
  });

  it('keeps the dish clear of the mast: closer than before, never overlapping', () => {
    // the widest dish reach (radius) plus the mast's half width, in gauge pixels
    const reach = (18 + 4) * SKY_LIMITS_SIZE_SHARE;
    expect(SKY_LIMITS_GAP_UNITS).toBeLessThan(26);
    expect(SKY_LIMITS_GAP_UNITS).toBeGreaterThan(reach);
  });

  it('hides the gauge when the forest strip is too narrow for both', () => {
    expect(gaugeCenters(60, 4)).toBeNull();
  });

  it('shrinks the gauge to fit a thin strip instead of hiding it', () => {
    expect(fitGaugePx(5000, 8)).toBe(8);
    // an iPad at a big zoom: 110 device px of forest, a gauge sized for 8
    const gp = fitGaugePx(110, 8);
    expect(gp).toBeLessThan(8);
    expect(gaugeCenters(110, gp)).not.toBeNull();
    // too thin even for one pixel per unit: still hidden
    expect(gaugeCenters(20, fitGaugePx(20, 8))).toBeNull();
  });

  it('opens no dashboard from an unpainted gauge, and keeps the raw numbers it is given', () => {
    expect(skyLimitsAt(10, 10)).toBe(false);
    setSkyLimitsDetail({ actions: { used: 5, limit: 10 }, api: null, tracking: true });
    expect(getSkyLimitsDetail()?.actions?.used).toBe(5);
  });

  it('puts the tap area on the painted dish and mast', () => {
    const ctx = new Proxy({}, { get: () => () => undefined, set: () => true });
    setSkyLimits({ actions: 0.5, api: 0.5, tracking: true });
    const office = { x: 900, y: 400, w: 600, h: 500 };
    paintSkyLimits(ctx as unknown as CanvasRenderingContext2D, 300, 4, office, 0, 0);
    const spot = gaugeCenters(office.x, 4 * 2);
    expect(spot).not.toBeNull();
    const inside = (spot?.dishX ?? 0) + 1;
    let hit = false;
    for (let y = 300; y < 700 && !hit; y += 4) hit = skyLimitsAt(inside, y);
    expect(hit).toBe(true);
    expect(skyLimitsAt(office.x + 10, 350)).toBe(false);
  });
});
