import { describe, expect, it } from 'vitest';

import type { DetectedHold } from '../models';

import {
  calibrateHoldsVisually,
  PixelBuffer,
} from './hold-visual-calibration.utils';

function makeHold(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
): DetectedHold {
  return {
    id,
    x,
    y,
    w,
    h,
    confidence: 0.9,
    source: 'yolo',
    role: 'both',
    difficulty: 3,
    calibrated_difficulty: null,
    route_samples: 0,
    ascent_samples: 0,
  };
}

function createSolidBuffer(
  width: number,
  height: number,
  gray: number,
): PixelBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = gray;
    data[i + 1] = gray;
    data[i + 2] = gray;
    data[i + 3] = 255;
  }
  return { data, width, height };
}

function paintRect(
  buf: PixelBuffer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  gray: number,
): void {
  const sx0 = Math.max(0, Math.floor(x0));
  const sy0 = Math.max(0, Math.floor(y0));
  const sx1 = Math.min(buf.width, Math.ceil(x1));
  const sy1 = Math.min(buf.height, Math.ceil(y1));
  for (let y = sy0; y < sy1; y++) {
    for (let x = sx0; x < sx1; x++) {
      const idx = (y * buf.width + x) * 4;
      buf.data[idx] = gray;
      buf.data[idx + 1] = gray;
      buf.data[idx + 2] = gray;
    }
  }
}

describe('hold-visual-calibration.utils', () => {
  it('rates deep jugs with undercut shadow easier than equal-sized smooth slopers', () => {
    const W = 400;
    const H = 400;
    const buf = createSolidBuffer(W, H, 200); // bright wall

    const holds: DetectedHold[] = [];
    // 6 deep jugs (top half) + 6 large smooth slopers of identical size + 6 small holds
    for (let i = 0; i < 6; i++) {
      const x = 0.12 + i * 0.15;
      const jug = makeHold(`jug-${i}`, x, 0.22, 0.07, 0.07);
      const sloper = makeHold(`sloper-${i}`, x, 0.48, 0.07, 0.07);
      const small = makeHold(`small-${i}`, x, 0.72, 0.025, 0.025);
      holds.push(jug, sloper, small);

      // Paint jug: bright outer rim + dark inner cavity + sharp dark undercut shadow below
      paintRect(
        buf,
        (jug.x - 0.03) * W,
        (jug.y - 0.03) * H,
        (jug.x + 0.03) * W,
        (jug.y + 0.03) * H,
        230,
      );
      paintRect(
        buf,
        (jug.x - 0.018) * W,
        (jug.y - 0.01) * H,
        (jug.x + 0.018) * W,
        (jug.y + 0.015) * H,
        40,
      );
      paintRect(
        buf,
        (jug.x - 0.028) * W,
        (jug.y + 0.03) * H,
        (jug.x + 0.028) * W,
        (jug.y + 0.06) * H,
        25,
      );

      // Paint sloper: uniform smooth dome with no cavity and no dark undercut shadow
      paintRect(
        buf,
        (sloper.x - 0.03) * W,
        (sloper.y - 0.03) * H,
        (sloper.x + 0.03) * W,
        (sloper.y + 0.03) * H,
        185,
      );
    }

    const calibrated = calibrateHoldsVisually(holds, buf, 1);
    const avgJugDiff =
      calibrated
        .filter((h) => h.id.startsWith('jug-'))
        .reduce((s, h) => s + h.difficulty, 0) / 6;
    const avgSloperDiff =
      calibrated
        .filter((h) => h.id.startsWith('sloper-'))
        .reduce((s, h) => s + h.difficulty, 0) / 6;

    expect(avgJugDiff).toBeLessThan(avgSloperDiff);
    expect(avgJugDiff).toBeLessThanOrEqual(2);
    expect(avgSloperDiff).toBeGreaterThanOrEqual(3);
  });

  it('penalizes thin elongated crimps relative to chunky holds of equal area', () => {
    const holds: DetectedHold[] = [];
    for (let i = 0; i < 6; i++) {
      const x = 0.12 + i * 0.15;
      // Same area (~0.0016), but crimp is thin (0.010 tall) while chunky is square (0.040x0.040)
      holds.push(makeHold(`chunky-${i}`, x, 0.25, 0.04, 0.04));
      holds.push(makeHold(`crimp-${i}`, x, 0.52, 0.16, 0.01));
      holds.push(makeHold(`foot-${i}`, x, 0.9, 0.02, 0.02));
    }

    const calibrated = calibrateHoldsVisually(holds, null, 1);
    const avgChunky =
      calibrated
        .filter((h) => h.id.startsWith('chunky-'))
        .reduce((s, h) => s + h.difficulty, 0) / 6;
    const avgCrimp =
      calibrated
        .filter((h) => h.id.startsWith('crimp-'))
        .reduce((s, h) => s + h.difficulty, 0) / 6;

    expect(avgCrimp).toBeGreaterThan(avgChunky);
    expect(
      calibrated
        .filter((h) => h.id.startsWith('foot-'))
        .every((h) => h.role === 'foot'),
    ).toBe(true);
  });

  it('handles empty hold arrays cleanly', () => {
    expect(calibrateHoldsVisually([], null, 1)).toEqual([]);
  });
});
