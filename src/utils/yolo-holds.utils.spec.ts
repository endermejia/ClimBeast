import { describe, expect, it } from 'vitest';

import {
  computeCalibratedHoldOverlayItems,
  computeLetterbox,
  decodeYoloHoldsOutput,
  estimateInitialHoldProperties,
  findNearestDetectedHold,
  getEffectiveHoldDifficulty,
  HOLD_DIFFICULTY_COLORS,
  nonMaxSuppression,
} from './yolo-holds.utils';

describe('yolo-holds.utils', () => {
  it('computes letterbox metrics preserving aspect ratio', () => {
    const metrics = computeLetterbox(2000, 1000, 2560);
    expect(metrics.scale).toBeCloseTo(1.28, 3);
    expect(metrics.scaledW).toBe(2560);
    expect(metrics.scaledH).toBe(1280);
    expect(metrics.padX).toBe(0);
    expect(metrics.padY).toBe(640);
  });

  it('suppresses overlapping boxes via NMS keeping higher confidence', () => {
    const kept = nonMaxSuppression(
      [
        { x: 0.5, y: 0.5, w: 0.05, h: 0.05, confidence: 0.6 },
        { x: 0.505, y: 0.505, w: 0.05, h: 0.05, confidence: 0.92 },
        { x: 0.2, y: 0.2, w: 0.04, h: 0.04, confidence: 0.8 },
      ],
      0.45,
    );

    expect(kept.length).toBe(2);
    expect(kept[0].confidence).toBe(0.92);
    expect(kept[1].confidence).toBe(0.8);
  });

  it('decodes [1, 5, N] YOLOv8 output tensor into normalized holds with estimated difficulty', () => {
    const N = 3;
    // Channel-first layout: [cx..., cy..., w..., h..., conf...]
    const data = new Float32Array([
      // cx (in 2560x2560 letterboxed square for a 1000x1000 image: scale=2.56, pad=0)
      1280,
      640, 2000,
      // cy
      1280, 1920, 500,
      // w (large hold, small hold, medium hold)
      256, 64, 140,
      // h
      256, 64, 140,
      // conf (third below threshold)
      0.9, 0.8, 0.1,
    ]);

    const holds = decodeYoloHoldsOutput(data, N, {
      srcWidth: 1000,
      srcHeight: 1000,
      inputSize: 2560,
      confThreshold: 0.25,
    });

    expect(holds.length).toBe(2);
    expect(holds[0].x).toBeCloseTo(0.5, 2);
    expect(holds[0].y).toBeCloseTo(0.5, 2);
    expect(holds[0].difficulty).toBe(1); // largest hold
    expect(holds[1].x).toBeCloseTo(0.25, 2);
    expect(holds[1].y).toBeCloseTo(0.75, 2);
    expect(holds[1].difficulty).toBe(5); // smallest hold
  });

  it('blends prior and Phase C calibrated difficulty with Bayesian smoothing', () => {
    const eff = getEffectiveHoldDifficulty({
      id: 'h-1',
      x: 0.5,
      y: 0.5,
      w: 0.04,
      h: 0.04,
      confidence: 0.9,
      source: 'yolo',
      role: 'both',
      difficulty: 2,
      calibrated_difficulty: 4.5,
      route_samples: 4,
      ascent_samples: 4,
    });
    // (2*2 + 4.5*6) / (2 + 6) = 31 / 8 = 3.875 -> rounded to 4
    expect(eff).toBe(4);
  });

  it('automatically marks very low holds as foot-only regardless of size', () => {
    const holds = estimateInitialHoldProperties([
      { x: 0.2, y: 0.3, w: 0.02, h: 0.02, confidence: 0.9 },
      { x: 0.3, y: 0.4, w: 0.08, h: 0.08, confidence: 0.9 },
      { x: 0.5, y: 0.86, w: 0.08, h: 0.08, confidence: 0.9 },
    ]);

    expect(holds[1].role).toBe('both');
    expect(holds[2].role).toBe('foot');
  });

  it('computes calibrated hold overlay items with difficulty colors, labels, and foot dashes', () => {
    const items = computeCalibratedHoldOverlayItems(
      [
        {
          id: 'h-easy',
          x: 0.25,
          y: 0.5,
          w: 0.05,
          h: 0.05,
          confidence: 0.9,
          source: 'yolo',
          role: 'both',
          difficulty: 1,
        },
        {
          id: 'h-cal',
          x: 0.5,
          y: 0.5,
          w: 0.04,
          h: 0.04,
          confidence: 0.9,
          source: 'yolo',
          role: 'hand',
          difficulty: 2,
          calibrated_difficulty: 4.5,
          route_samples: 4,
          ascent_samples: 4,
        },
        {
          id: 'h-foot',
          x: 0.75,
          y: 0.9,
          w: 0.03,
          h: 0.03,
          confidence: 0.9,
          source: 'yolo',
          role: 'foot',
          difficulty: 3,
        },
      ],
      1000,
      1000,
    );

    expect(items.length).toBe(3);
    expect(items[0]).toMatchObject({
      id: 'h-easy',
      cx: 250,
      cy: 500,
      stroke: HOLD_DIFFICULTY_COLORS[1],
      dash: null,
      label: '1',
    });
    expect(items[1]).toMatchObject({
      id: 'h-cal',
      cx: 500,
      cy: 500,
      stroke: HOLD_DIFFICULTY_COLORS[4],
      dash: null,
      label: '4',
    });
    expect(items[2]).toMatchObject({
      id: 'h-foot',
      cx: 750,
      cy: 900,
      dash: '6 4',
      label: 'F',
    });
  });

  it('finds the nearest detected hold accounting for aspect ratio', () => {
    const holds = [
      {
        id: 'h-left',
        x: 0.2,
        y: 0.5,
        w: 0.04,
        h: 0.04,
        confidence: 0.9,
        source: 'yolo' as const,
        role: 'both' as const,
        difficulty: 2,
      },
      {
        id: 'h-right',
        x: 0.6,
        y: 0.5,
        w: 0.04,
        h: 0.04,
        confidence: 0.9,
        source: 'yolo' as const,
        role: 'both' as const,
        difficulty: 3,
      },
    ];

    expect(findNearestDetectedHold(0.24, 0.52, holds, 1.5)?.id).toBe('h-left');
    expect(findNearestDetectedHold(0.55, 0.48, holds, 1.5)?.id).toBe('h-right');
    expect(findNearestDetectedHold(0.5, 0.5, [], 1)).toBeNull();
  });
});
