import { describe, expect, it } from 'vitest';

import {
  GRADE_NUMBER_TO_LABEL,
  type DetectedHold,
  type VERTICAL_LIFE_GRADES,
} from '../models';

import { generateSprayWallRoutes } from './route-generator.utils';

function createDenseSprayWallHolds(): DetectedHold[] {
  const holds: DetectedHold[] = [];
  let idx = 1;
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 10; col++) {
      const x = 0.08 + col * 0.092 + (row % 2 === 0 ? 0 : 0.02);
      const y = 0.08 + row * 0.09;
      holds.push({
        id: `h-${idx}`,
        x: Number(Math.min(0.95, x).toFixed(4)),
        y: Number(Math.min(0.95, y).toFixed(4)),
        w: 0.03,
        h: 0.03,
        confidence: 0.9,
        source: 'yolo',
        role: row >= 8 && col % 2 === 0 ? 'foot' : 'both',
        difficulty: ((row + col) % 5) + 1,
        calibrated_difficulty: null,
        route_samples: 0,
        ascent_samples: 0,
      });
      idx++;
    }
  }
  return holds;
}

describe('route-generator.utils', () => {
  it('generates 25 diverse boulders and traverses with valid states and move counts', () => {
    const holds = createDenseSprayWallHolds();
    const proposals = generateSprayWallRoutes(
      holds,
      { totalCount: 25, includeTraverses: true },
      [],
      42,
    );

    expect(proposals.length).toBe(25);

    const boulders = proposals.filter((p) => !p.isTraverse);
    const traverses = proposals.filter((p) => p.isTraverse);
    expect(boulders.length).toBeGreaterThanOrEqual(15);
    expect(traverses.length).toBeGreaterThanOrEqual(5);

    for (const p of proposals) {
      expect(
        GRADE_NUMBER_TO_LABEL[p.grade as VERTICAL_LIFE_GRADES],
      ).toBeDefined();
      expect(p.path.type).toBe('circle');
      const starts = p.path.points.filter((pt) => pt.state === 'start');
      expect(starts.length).toBeGreaterThanOrEqual(1);
      // Start holds must be reachable, never on the ceiling
      expect(starts.every((pt) => pt.y >= 0.34)).toBe(true);
      if (starts.length === 2) {
        const startSpread = Math.hypot(
          starts[1].x - starts[0].x,
          starts[1].y - starts[0].y,
        );
        expect(startSpread).toBeLessThanOrEqual(0.12 + 1e-6);
      }
      expect(p.path.points.some((pt) => pt.state === 'top')).toBe(true);
      expect(p.movesCount).toBeGreaterThanOrEqual(3);
      if (p.isTraverse) {
        expect(p.path.isTraverse).toBe(true);
        expect(p.movesCount).toBeGreaterThanOrEqual(5);
        const hands = p.path.points.filter((pt) => pt.state !== 'foot');
        const feet = p.path.points.filter((pt) => pt.state === 'foot');
        expect(feet.length).toBeGreaterThanOrEqual(2);
        // Traverse hands must leave enough vertical room below for a climber's body
        expect(hands.every((h) => h.y <= 0.56)).toBe(true);
        // Start and top must stay well separated even on bounce-back traverses
        const startHand = hands[0];
        const topHand = hands[hands.length - 1];
        const startTopDist = Math.hypot(
          topHand.x - startHand.x,
          topHand.y - startHand.y,
        );
        expect(startTopDist).toBeGreaterThanOrEqual(0.18);
        const minX = Math.min(...hands.map((h) => h.x));
        const maxX = Math.max(...hands.map((h) => h.x));
        const span = maxX - minX;
        if (span > 0.3) {
          // Ensure at least one foot exists in the middle half of the traverse
          const hasMidFoot = feet.some(
            (f) => f.x >= minX + span * 0.2 && f.x <= maxX - span * 0.2,
          );
          expect(hasMidFoot).toBe(true);
        }
      }
    }
  });

  it('respects includeTraverses = false and grade bounds', () => {
    const holds = createDenseSprayWallHolds();
    const proposals = generateSprayWallRoutes(
      holds,
      {
        totalCount: 10,
        includeTraverses: false,
        minGrade: 14,
        maxGrade: 18,
      },
      [],
      123,
    );

    expect(proposals.length).toBe(10);
    expect(proposals.every((p) => !p.isTraverse)).toBe(true);
    expect(proposals.every((p) => p.grade >= 14 && p.grade <= 18)).toBe(true);
  });

  it('generates boulders with real lateral progression instead of stacked holds or a vertical ladder', () => {
    const holds = createDenseSprayWallHolds();
    const proposals = generateSprayWallRoutes(
      holds,
      {
        totalCount: 12,
        includeTraverses: false,
        aspectRatio: 0.8,
      },
      [],
      42,
    );

    expect(proposals.length).toBe(12);
    for (const proposal of proposals) {
      const hands = proposal.path.points.filter((pt) => pt.state !== 'foot');
      expect(hands.length).toBeGreaterThanOrEqual(4);
      const lateralMoves = hands
        .slice(1)
        .filter((pt, idx) => Math.abs(pt.x - hands[idx].x) * 0.8 >= 0.028);
      // Most hand moves should move meaningfully sideways, not just upward.
      expect(lateralMoves.length).toBeGreaterThanOrEqual(
        Math.ceil((hands.length - 1) * 0.6),
      );
      const xs = hands.map((pt) => pt.x * 0.8);
      // The whole route should visibly travel across a meaningful part of the
      // wall, not oscillate around a narrow column.
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThanOrEqual(0.16);
      // And it should still finish in the top band of the wall.
      const top = hands[hands.length - 1];
      expect(top.y).toBeLessThanOrEqual(0.08 + 0.09 + 1e-6);
    }
  });

  it('allows hand holds (including route hand holds) to be reused as foot holds', () => {
    const holds: DetectedHold[] = [
      { x: 0.4, y: 0.2 },
      { x: 0.48, y: 0.27 },
      { x: 0.4, y: 0.34 },
      { x: 0.48, y: 0.41 },
      { x: 0.4, y: 0.48 },
      { x: 0.48, y: 0.55 },
      { x: 0.4, y: 0.62 },
      { x: 0.48, y: 0.69 },
      { x: 0.4, y: 0.76 },
      { x: 0.48, y: 0.83 },
    ].map((pos, index) => ({
      id: `hand-${index + 1}`,
      ...pos,
      w: 0.04,
      h: 0.04,
      confidence: 0.9,
      source: 'manual',
      role: 'hand',
      difficulty: 3,
      calibrated_difficulty: null,
      route_samples: 0,
      ascent_samples: 0,
    }));

    const proposals = generateSprayWallRoutes(
      holds,
      {
        totalCount: 3,
        includeTraverses: false,
        minGrade: 18,
        maxGrade: 18,
        minBoulderMoves: 5,
        maxBoulderMoves: 5,
      },
      [],
      7,
    );

    expect(proposals.length).toBeGreaterThan(0);
    for (const proposal of proposals) {
      const hands = proposal.path.points.filter((pt) => pt.state !== 'foot');
      const feet = proposal.path.points.filter((pt) => pt.state === 'foot');
      expect(feet.length).toBeGreaterThanOrEqual(2);
      // Hand-role holds are valid feet; some feet may reuse intermediate hand holds.
      const reusedHandHolds = feet.filter((foot) =>
        hands
          .slice(1, -1)
          .some((hand) => hand.x === foot.x && hand.y === foot.y),
      );
      expect(reusedHandHolds.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('returns empty array when wall has fewer than 4 holds', () => {
    const holds = createDenseSprayWallHolds().slice(0, 3);
    expect(generateSprayWallRoutes(holds, { totalCount: 25 })).toEqual([]);
  });
});
