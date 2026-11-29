import { describe, expect, it } from 'vitest';

import {
  SKY_BUTTON_BALLOON,
  SKY_BUTTON_ISS,
  SKY_BUTTON_SCALE,
  SKY_BUTTON_ZOOM_INSET,
} from '../src/constants.js';

describe('sky button and zoom sign layout', () => {
  it('centres the 36px zoom sign under the sky button (68px sprite + 8px padding)', () => {
    const buttonWidth = SKY_BUTTON_ISS[0].length * SKY_BUTTON_SCALE + 8;
    expect(SKY_BUTTON_ZOOM_INSET * 2 + 36).toBe(buttonWidth);
  });

  it('keeps the ISS the widest sprite, so the fixed box fits both', () => {
    expect(SKY_BUTTON_ISS[0].length).toBeGreaterThanOrEqual(SKY_BUTTON_BALLOON[0].length);
    expect(SKY_BUTTON_BALLOON.length).toBeGreaterThanOrEqual(SKY_BUTTON_ISS.length);
  });
});
