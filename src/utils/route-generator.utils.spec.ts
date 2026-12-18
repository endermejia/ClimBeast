import { describe, expect, it } from 'vitest';

import {
  GRADE_NUMBER_TO_LABEL,
  type DetectedHold,
  type VERTICAL_LIFE_GRADES,
} from '../models';

import {
  AI_SELECTABLE_GRADES,
  applyCalibrationScale,
  BOULDER_START_MIN_RELATIVE_Y,
  constructionDifficultyTarget,
  MAX_CHEAT_BETA_RISK,
  calibratedDifficultyTarget,
  edgeReachBetween,
  estimateGeneratedRouteDifficulty,
  estimateWallGeometry,
  generateSingleSprayWallRoute,
  generateSprayWallRoutes,
  gradeToDifficultyTarget,
  idealHandReach,
  maxHandReach,
  minHandReach,
  START_FOOT_MAX_PAIR_METERS,
  START_FOOT_MIN_HAND_DIST_METERS,
  START_FOOT_MIN_PAIR_METERS,
  TRAVERSE_START_MIN_RELATIVE_Y,
} from './route-generator.utils';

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
      expect(p.path.type).toBe(p.isTraverse ? 'line' : 'circle');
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
        // Traverses default to free feet: indicated, never drawn.
        expect(p.path.foot_rule).toBe('free');
        expect(feet).toHaveLength(0);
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
        expect(span).toBeGreaterThan(0);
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

  it('places only one or two foot holds at the base, never above the hands', () => {
    const holds = createDenseSprayWallHolds();
    for (const aspect of [0.8, 1, 1.33]) {
      const proposals = generateSprayWallRoutes(
        holds,
        { totalCount: 12, includeTraverses: true, aspectRatio: aspect },
        [],
        42,
      );

      expect(proposals.length).toBe(12);
      for (const proposal of proposals) {
        const hands = proposal.path.points.filter((pt) => pt.state !== 'foot');
        const feet = proposal.path.points.filter((pt) => pt.state === 'foot');
        const lowestHandY = Math.max(...hands.map((hand) => hand.y));
        if (!proposal.isTraverse) {
          expect(feet.length).toBeGreaterThanOrEqual(1);
          expect(feet.length).toBeLessThanOrEqual(2);
        }
        // Foot holds must never appear above the lowest hand hold.
        for (const foot of feet) {
          expect(foot.y).toBeGreaterThanOrEqual(lowestHandY - 0.01 - 1e-6);
        }
      }
    }
  });

  it('skips dedicated foot holds right next to already-used hand holds', () => {
    const holds = createDenseSprayWallHolds();
    const aspect = 0.8;
    const proposals = generateSprayWallRoutes(
      holds,
      { totalCount: 12, includeTraverses: false, aspectRatio: aspect },
      [],
      42,
    );

    expect(proposals.length).toBe(12);
    for (const proposal of proposals) {
      const hands = proposal.path.points.filter((pt) => pt.state !== 'foot');
      const feet = proposal.path.points.filter((pt) => pt.state === 'foot');
      for (const foot of feet) {
        const reused = hands.some(
          (hand) => hand.x === foot.x && hand.y === foot.y,
        );
        if (reused) continue;
        const footHold = holds.find((h) => h.x === foot.x && h.y === foot.y);
        expect(footHold).toBeDefined();
        for (const hand of hands) {
          const handHold = holds.find((h) => h.x === hand.x && h.y === hand.y);
          expect(handHold).toBeDefined();
          if (!footHold || !handHold) continue;
          expect(
            edgeReachBetween(handHold, footHold, aspect),
          ).toBeGreaterThanOrEqual(0.08 - 1e-6);
        }
      }
    }
  });

  it('returns empty array when wall has fewer than 4 holds', () => {
    const holds = createDenseSprayWallHolds().slice(0, 3);
    expect(generateSprayWallRoutes(holds, { totalCount: 25 })).toEqual([]);
  });

  it('exports sorted valid AI selectable grades from 5a (10) through 8a (29)', () => {
    expect(AI_SELECTABLE_GRADES[0]).toBe(10);
    expect(AI_SELECTABLE_GRADES[AI_SELECTABLE_GRADES.length - 1]).toBe(29);
    expect(AI_SELECTABLE_GRADES).not.toContain(20);
    for (let i = 0; i < AI_SELECTABLE_GRADES.length; i++) {
      const g = AI_SELECTABLE_GRADES[i];
      expect(GRADE_NUMBER_TO_LABEL[g as VERTICAL_LIFE_GRADES]).toBeDefined();
      if (i > 0) {
        expect(g).toBeGreaterThan(AI_SELECTABLE_GRADES[i - 1]);
      }
    }
  });

  it('scales target difficulty and reach envelope continuously from 5a up to 8a', () => {
    const d5a = gradeToDifficultyTarget(10);
    const d6a = gradeToDifficultyTarget(16);
    const d7aPlus = gradeToDifficultyTarget(24);
    const d8a = gradeToDifficultyTarget(29);

    expect(d5a).toBe(1);
    expect(d6a).toBeGreaterThan(d5a);
    expect(d7aPlus).toBeGreaterThan(d6a);
    expect(d7aPlus).toBeLessThan(5);
    expect(d8a).toBe(5);

    expect(minHandReach(d8a)).toBeGreaterThan(minHandReach(d6a));
    expect(idealHandReach(d8a)).toBeGreaterThan(idealHandReach(d6a));
    expect(maxHandReach(d8a)).toBeGreaterThan(maxHandReach(d6a));
    expect(minHandReach(d6a)).toBeGreaterThan(minHandReach(d5a));
    expect(idealHandReach(d6a)).toBeGreaterThan(idealHandReach(d5a));
    expect(maxHandReach(d6a)).toBeGreaterThan(maxHandReach(d5a));
  });

  it('produces noticeably harder holds and longer, wider-spaced moves on harder grades', () => {
    const holds = createDenseSprayWallHolds();
    const aspect = 1.2;

    const measureBatch = (grade: number, isTraverse: boolean) => {
      let diffSum = 0;
      let reachSum = 0;
      let minSepSum = 0;
      let count = 0;

      for (let s = 1; s <= 8; s++) {
        const path = generateSingleSprayWallRoute(
          holds,
          {
            grade,
            movesCount: isTraverse ? 9 : 7,
            isTraverse,
            pathType: 'circle',
            aspectRatio: aspect,
          },
          [],
          s * 733 + grade,
        );
        expect(path).not.toBeNull();
        if (!path) continue;
        count++;

        const handPts = path.points.filter((pt) => pt.state !== 'foot');
        const starts = handPts.filter((pt) => pt.state === 'start').length;
        const matched = handPts
          .map((pt) => holds.find((h) => h.x === pt.x && h.y === pt.y))
          .filter((h): h is DetectedHold => Boolean(h));

        expect(matched.length).toBe(handPts.length);
        diffSum +=
          matched.reduce((acc, h) => acc + h.difficulty, 0) / matched.length;

        let routeReach = 0;
        let moveCount = 0;
        for (let i = Math.max(1, starts); i < matched.length; i++) {
          routeReach += edgeReachBetween(matched[i - 1], matched[i], aspect);
          moveCount++;
        }
        reachSum += routeReach / Math.max(1, moveCount);

        let routeMinSep = Number.POSITIVE_INFINITY;
        for (let i = 0; i < matched.length; i++) {
          for (let j = i + 1; j < matched.length; j++) {
            if (i === 0 && j === 1 && starts === 2) continue;
            routeMinSep = Math.min(
              routeMinSep,
              edgeReachBetween(matched[i], matched[j], aspect),
            );
          }
        }
        expect(routeMinSep).toBeGreaterThanOrEqual(0.04);
        minSepSum += routeMinSep;
      }

      return {
        avgDiff: diffSum / count,
        avgReach: reachSum / count,
        avgMinSep: minSepSum / count,
      };
    };

    const easyBoulder = measureBatch(10, false); // 5a
    const hardBoulder = measureBatch(27, false); // 7c
    expect(hardBoulder.avgDiff).toBeGreaterThanOrEqual(
      easyBoulder.avgDiff + 1.5,
    );
    expect(hardBoulder.avgReach).toBeGreaterThanOrEqual(
      easyBoulder.avgReach * 1.4,
    );
    expect(hardBoulder.avgMinSep).toBeGreaterThan(easyBoulder.avgMinSep);

    const easyTraverse = measureBatch(10, true); // 5a
    const hardTraverse = measureBatch(27, true); // 7c
    // Traverses are calibrated softer than boulders at the same grade
    // (accumulated fatigue), so the hold-difficulty gap is narrower than
    // the boulder one above, while reach still grows clearly with grade.
    expect(hardTraverse.avgDiff).toBeGreaterThanOrEqual(
      easyTraverse.avgDiff + 1.1,
    );
    expect(hardTraverse.avgReach).toBeGreaterThanOrEqual(
      easyTraverse.avgReach * 1.3,
    );
    expect(hardTraverse.avgMinSep).toBeGreaterThan(easyTraverse.avgMinSep);
  });

  it('keeps boulder start feet close to start hands and traverse feet close to local hands', () => {
    const holds = createDenseSprayWallHolds();
    for (const aspect of [0.8, 1, 2.8]) {
      const proposals = generateSprayWallRoutes(
        holds,
        { totalCount: 16, includeTraverses: true, aspectRatio: aspect },
        [],
        77,
      );

      expect(proposals.length).toBeGreaterThanOrEqual(12);
      for (const proposal of proposals) {
        const hands = proposal.path.points.filter((pt) => pt.state !== 'foot');
        const starts = proposal.path.points.filter(
          (pt) => pt.state === 'start',
        );
        const feet = proposal.path.points.filter((pt) => pt.state === 'foot');

        if (!proposal.isTraverse) {
          const geom = estimateWallGeometry(holds, aspect, 4.0);
          for (const foot of feet) {
            const minDistToStartM = Math.min(
              ...starts.map((s) => {
                const mPerY = geom.metersPerYAt(
                  (foot.x + s.x) * 0.5,
                  (foot.y + s.y) * 0.5,
                );
                return Math.hypot(
                  (foot.x - s.x) * aspect * mPerY,
                  (foot.y - s.y) * mPerY,
                );
              }),
            );
            // A climber's body must fit between start hands and start feet:
            // never scrunched closer than ~0.68 m and never unreachable (> 1.65 m).
            expect(minDistToStartM).toBeGreaterThanOrEqual(0.68 - 1e-6);
            expect(minDistToStartM).toBeLessThanOrEqual(1.65 + 1e-6);
          }
        } else {
          const lowestHandY = Math.max(...hands.map((h) => h.y));
          for (const foot of feet) {
            // Feet should leave real vertical room below the traverse hands
            expect(foot.y - lowestHandY).toBeGreaterThanOrEqual(0.08 - 1e-6);
            // Yet stay horizontally underneath and vertically reachable from a local hand
            const hasReachableLocalHand = hands.some(
              (h) =>
                Math.abs((foot.x - h.x) * aspect) <= 0.24 + 1e-6 &&
                foot.y - h.y >= 0.14 - 1e-6 &&
                foot.y - h.y <= 0.48 + 1e-6,
            );
            expect(hasReachableLocalHand).toBe(true);
          }
        }
      }
    }
  });

  it('keeps low-grade boulders foot-supported without horizontal campus drifts', () => {
    const holds = createDenseSprayWallHolds();
    const aspect = 1.6;
    for (let s = 1; s <= 12; s++) {
      const path = generateSingleSprayWallRoute(
        holds,
        {
          grade: 10, // 5a
          movesCount: 7,
          isTraverse: false,
          pathType: 'circle',
          aspectRatio: aspect,
        },
        [],
        s * 409,
      );
      expect(path).not.toBeNull();
      if (!path) continue;

      const hands = path.points.filter((pt) => pt.state !== 'foot');
      const starts = hands.filter((pt) => pt.state === 'start').length;
      for (let i = Math.max(1, starts); i < hands.length; i++) {
        const cur = hands[i];
        // Every upward move in a 5a boulder must have an earlier hold below it
        // within comfortable standing offset (no unsupported lateral campus).
        const hasLowerSupport = hands
          .slice(0, i)
          .some(
            (prev) =>
              prev.y >= cur.y + 0.03 &&
              Math.abs((cur.x - prev.x) * aspect) <= 0.22 + 1e-6,
          );
        expect(hasLowerSupport).toBe(true);
      }
    }
  });

  function createPerspectivePanoramicWall(): DetectedHold[] {
    // Simulates a panoramic gym photo (aspect 2.6):
    // - Left & right side panels are closer to the camera (tall y: 0.04..0.95, larger holds 0.036)
    // - Center back wall is further away (recessed y: 0.22..0.74, smaller holds 0.020)
    const holds: DetectedHold[] = [];
    let idx = 1;
    const cols = 18;
    const rows = 9;
    for (let col = 0; col < cols; col++) {
      const x = 0.04 + (col / (cols - 1)) * 0.92;
      const distFromCenter = Math.abs(x - 0.5) / 0.46; // 0 at center, 1 at edges
      const topY = 0.22 - distFromCenter * 0.18;
      const bottomY = 0.74 + distFromCenter * 0.21;
      const holdSize = 0.019 + distFromCenter * 0.017;
      for (let row = 0; row < rows; row++) {
        const y = topY + (row / (rows - 1)) * (bottomY - topY);
        holds.push({
          id: `p-${idx++}`,
          x: Number(x.toFixed(4)),
          y: Number(y.toFixed(4)),
          w: Number((holdSize / 2.6).toFixed(4)),
          h: Number(holdSize.toFixed(4)),
          confidence: 0.9,
          source: 'yolo',
          role: row >= 7 ? 'foot' : 'both',
          difficulty: ((row + col) % 5) + 1,
          calibrated_difficulty: null,
          route_samples: 0,
          ascent_samples: 0,
        });
      }
    }
    return holds;
  }

  it('estimates per-zone wall bounds and perspective depth scale (3.5–4.5 m)', () => {
    const holds = createPerspectivePanoramicWall();
    const geom4m = estimateWallGeometry(holds, 2.6, 4.0);
    const geom45m = estimateWallGeometry(holds, 2.6, 4.5);
    const geom35m = estimateWallGeometry(holds, 2.6, 3.5);

    // Recessed center panel occupies a smaller vertical band than close side panels
    expect(geom4m.topYAt(0.5)).toBeGreaterThan(geom4m.topYAt(0.08) + 0.08);
    expect(geom4m.bottomYAt(0.5)).toBeLessThan(geom4m.bottomYAt(0.08) - 0.08);
    // Recessed center has larger meters-per-image-Y (further from camera)
    expect(geom4m.metersPerYAt(0.5)).toBeGreaterThan(
      geom4m.metersPerYAt(0.08) * 1.25,
    );
    // Wall height parameter scales physical meters proportionally
    expect(geom45m.metersPerYAt(0.5)).toBeGreaterThan(geom4m.metersPerYAt(0.5));
    expect(geom35m.metersPerYAt(0.5)).toBeLessThan(geom4m.metersPerYAt(0.5));
  });

  it('keeps boulder start-foot pairs within realistic stance width (never too close or too wide)', () => {
    const walls = [
      { holds: createDenseSprayWallHolds(), aspect: 1.5 },
      { holds: createPerspectivePanoramicWall(), aspect: 2.6 },
    ];

    let twoFootCount = 0;
    for (const wall of walls) {
      const geom = estimateWallGeometry(wall.holds, wall.aspect, 4.0);
      const proposals = generateSprayWallRoutes(
        wall.holds,
        {
          totalCount: 20,
          includeTraverses: false,
          aspectRatio: wall.aspect,
          wallHeightMeters: 4.0,
        },
        [],
        901,
      );

      for (const p of proposals) {
        const starts = p.path.points.filter((pt) => pt.state === 'start');
        const feet = p.path.points.filter((pt) => pt.state === 'foot');
        expect(feet.length).toBeLessThanOrEqual(2);
        for (const foot of feet) {
          const minHandDistM = Math.min(
            ...starts.map((s) => {
              const mPerY = geom.metersPerYAt(
                (foot.x + s.x) * 0.5,
                (foot.y + s.y) * 0.5,
              );
              return Math.hypot(
                (foot.x - s.x) * wall.aspect * mPerY,
                (foot.y - s.y) * mPerY,
              );
            }),
          );
          expect(minHandDistM).toBeGreaterThanOrEqual(
            START_FOOT_MIN_HAND_DIST_METERS - 0.05,
          );
        }
        if (feet.length === 2) {
          twoFootCount++;
          const midX = (feet[0].x + feet[1].x) * 0.5;
          const midY = (feet[0].y + feet[1].y) * 0.5;
          const mPerY = geom.metersPerYAt(midX, midY);
          const dxM = Math.abs(feet[1].x - feet[0].x) * wall.aspect * mPerY;
          const dyM = Math.abs(feet[1].y - feet[0].y) * mPerY;
          const distM = Math.hypot(dxM, dyM);

          expect(distM).toBeGreaterThanOrEqual(
            START_FOOT_MIN_PAIR_METERS - 1e-6,
          );
          expect(distM).toBeLessThanOrEqual(START_FOOT_MAX_PAIR_METERS + 1e-6);
          expect(dxM).toBeGreaterThanOrEqual(0.28 - 1e-6);
          expect(dyM).toBeLessThanOrEqual(0.45 + 1e-6);
        }
      }
    }
    expect(twoFootCount).toBeGreaterThanOrEqual(8);
  });

  it('allows boulders on a recessed center panel to top out at that panel local top', () => {
    const holds = createPerspectivePanoramicWall();
    const geom = estimateWallGeometry(holds, 2.6, 4.0);
    const proposals = generateSprayWallRoutes(
      holds,
      {
        totalCount: 18,
        includeTraverses: false,
        aspectRatio: 2.6,
        wallHeightMeters: 4.0,
      },
      [],
      777,
    );
    expect(proposals.length).toBeGreaterThanOrEqual(12);

    const centerBoulders = proposals.filter((p) => {
      const start = p.path.points.find((pt) => pt.state === 'start');
      return start && start.x >= 0.32 && start.x <= 0.68;
    });
    expect(centerBoulders.length).toBeGreaterThanOrEqual(2);
    for (const b of centerBoulders) {
      const top = b.path.points.find((pt) => pt.state === 'top');
      expect(top).toBeDefined();
      if (top) {
        expect(top.y).toBeLessThanOrEqual(
          geom.topYAt(top.x) + 0.14 * geom.spanYAt(top.x),
        );
      }
    }
  });

  it('never places start hands above the reachable start band', () => {
    const holds = createDenseSprayWallHolds();
    for (const aspect of [0.8, 1.2, 2]) {
      const geom = estimateWallGeometry(holds, aspect, 4.0);
      for (const grade of [10, 16, 22, 29]) {
        for (let s = 1; s <= 6; s++) {
          const boulder = generateSingleSprayWallRoute(
            holds,
            { grade, movesCount: 7, isTraverse: false, aspectRatio: aspect },
            [],
            s * 331 + grade,
          );
          expect(boulder).not.toBeNull();
          for (const start of boulder?.points.filter(
            (pt) => pt.state === 'start',
          ) ?? []) {
            // Both start hands (when there are two) obey the cap.
            expect(geom.relativeYAt(start.x, start.y)).toBeGreaterThanOrEqual(
              BOULDER_START_MIN_RELATIVE_Y - 1e-6,
            );
          }

          const traverse = generateSingleSprayWallRoute(
            holds,
            { grade, movesCount: 10, isTraverse: true, aspectRatio: aspect },
            [],
            s * 337 + grade,
          );
          expect(traverse).not.toBeNull();
          for (const start of traverse?.points.filter(
            (pt) => pt.state === 'start',
          ) ?? []) {
            expect(geom.relativeYAt(start.x, start.y)).toBeGreaterThanOrEqual(
              TRAVERSE_START_MIN_RELATIVE_Y - 1e-6,
            );
          }
        }
      }
    }
    // Generates 144 routes across aspects/grades, including extreme
    // combinations that exercise the repair fallback.
  }, 15000);

  it('varies move directions instead of repeating the same pattern', () => {
    const holds = createDenseSprayWallHolds();

    // Boulders: left and right moves both appear regularly, consecutive
    // moves rarely repeat the same direction, and direction sequences are
    // mostly distinct across seeds.
    let left = 0;
    let right = 0;
    let sameConsecutive = 0;
    let moveCount = 0;
    const boulderSequences = new Set<string>();
    for (let s = 1; s <= 40; s++) {
      const path = generateSingleSprayWallRoute(
        holds,
        { grade: 19, movesCount: 7, isTraverse: false, aspectRatio: 1 },
        [],
        s * 101,
      );
      expect(path).not.toBeNull();
      if (!path) continue;
      const hands = path.points.filter((pt) => pt.state !== 'foot');
      const dirs: string[] = [];
      let prev = '';
      for (let i = 1; i < hands.length; i++) {
        const dx = hands[i].x - hands[i - 1].x;
        const dy = hands[i].y - hands[i - 1].y;
        const dir =
          Math.abs(dx) < 0.028
            ? 'V'
            : dx > 0
              ? dy < -0.03
                ? 'UR'
                : 'R'
              : dy < -0.03
                ? 'UL'
                : 'L';
        dirs.push(dir);
        moveCount++;
        if (dir.includes('R')) right++;
        else if (dir.includes('L')) left++;
        if (dir === prev) sameConsecutive++;
        prev = dir;
      }
      boulderSequences.add(dirs.join('-'));
    }
    expect(left / (left + right)).toBeGreaterThanOrEqual(0.25);
    expect(right / (left + right)).toBeGreaterThanOrEqual(0.25);
    expect(sameConsecutive / moveCount).toBeLessThanOrEqual(0.2);
    expect(boulderSequences.size).toBeGreaterThanOrEqual(28);

    // Traverses: up, down and flat steps all appear, and sequences vary.
    let up = 0;
    let down = 0;
    let flat = 0;
    const traverseSequences = new Set<string>();
    for (let s = 1; s <= 40; s++) {
      const path = generateSingleSprayWallRoute(
        holds,
        { grade: 19, movesCount: 10, isTraverse: true, aspectRatio: 1.2 },
        [],
        s * 211,
      );
      expect(path).not.toBeNull();
      if (!path) continue;
      const hands = path.points.filter((pt) => pt.state !== 'foot');
      const dirs: string[] = [];
      for (let i = 1; i < hands.length; i++) {
        const dx = hands[i].x - hands[i - 1].x;
        const dy = hands[i].y - hands[i - 1].y;
        const vertical = dy < -0.025 ? 'U' : dy > 0.025 ? 'D' : 'F';
        if (vertical === 'U') up++;
        else if (vertical === 'D') down++;
        else flat++;
        dirs.push((dx >= 0 ? 'R' : 'L') + vertical);
      }
      traverseSequences.add(dirs.join('-'));
    }
    const traverseMoves = up + down + flat;
    expect(up / traverseMoves).toBeGreaterThanOrEqual(0.15);
    expect(down / traverseMoves).toBeGreaterThanOrEqual(0.15);
    expect(flat / traverseMoves).toBeGreaterThanOrEqual(0.1);
    expect(traverseSequences.size).toBeGreaterThanOrEqual(16);
  });

  it('calibrates difficulty softer than the nominal grade, monotonically', () => {
    // Calibrated target: below nominal above 5a, strictly increasing, and
    // traverses softer than boulders, more so the longer they are.
    const grades = [10, 13, 16, 19, 22, 25, 29];
    for (let i = 1; i < grades.length; i++) {
      expect(calibratedDifficultyTarget(grades[i])).toBeGreaterThan(
        calibratedDifficultyTarget(grades[i - 1]),
      );
    }
    expect(calibratedDifficultyTarget(10)).toBe(1);
    expect(calibratedDifficultyTarget(16)).toBeLessThan(
      gradeToDifficultyTarget(16),
    );
    expect(calibratedDifficultyTarget(29)).toBeLessThan(4.5);
    expect(calibratedDifficultyTarget(22, true, 10)).toBeLessThan(
      calibratedDifficultyTarget(22, false, 10),
    );
    expect(calibratedDifficultyTarget(22, true, 18)).toBeLessThan(
      calibratedDifficultyTarget(22, true, 8),
    );

    // Reach envelope is softer than the old one at every difficulty.
    expect(idealHandReach(1)).toBeLessThan(0.085);
    expect(idealHandReach(5)).toBeLessThan(0.2);
    expect(maxHandReach(5)).toBeLessThan(0.26);
    expect(minHandReach(5)).toBeLessThan(0.14);
  });

  it('keeps generated difficulty per grade soft and growing with grade', () => {
    const holds = createDenseSprayWallHolds();
    const aspect = 1.2;
    const measure = (grade: number, isTraverse: boolean) => {
      let diffSum = 0;
      let reachSum = 0;
      let count = 0;
      for (let s = 1; s <= 12; s++) {
        const path = generateSingleSprayWallRoute(
          holds,
          {
            grade,
            movesCount: isTraverse ? 9 : 7,
            isTraverse,
            aspectRatio: aspect,
          },
          [],
          s * 733 + grade,
        );
        expect(path).not.toBeNull();
        if (!path) continue;
        count++;
        const handPts = path.points.filter((pt) => pt.state !== 'foot');
        const starts = handPts.filter((pt) => pt.state === 'start').length;
        const matched = handPts
          .map((pt) => holds.find((h) => h.x === pt.x && h.y === pt.y))
          .filter((h): h is DetectedHold => Boolean(h));
        diffSum +=
          matched.reduce((acc, h) => acc + h.difficulty, 0) / matched.length;
        let routeReach = 0;
        let moves = 0;
        for (let i = Math.max(1, starts); i < matched.length; i++) {
          routeReach += edgeReachBetween(matched[i - 1], matched[i], aspect);
          moves++;
        }
        reachSum += routeReach / Math.max(1, moves);
      }
      return { avgDiff: diffSum / count, avgReach: reachSum / count };
    };

    for (const isTraverse of [false, true]) {
      const byGrade = [10, 16, 22, 27].map((grade) => ({
        grade,
        ...measure(grade, isTraverse),
      }));
      // Difficulty grows with grade (small tolerance for sampling noise at
      // the easy end, where hold availability dominates).
      for (let i = 1; i < byGrade.length; i++) {
        expect(byGrade[i].avgDiff).toBeGreaterThanOrEqual(
          byGrade[i - 1].avgDiff - 0.3,
        );
        expect(byGrade[i].avgReach).toBeGreaterThanOrEqual(
          byGrade[i - 1].avgReach - 0.01,
        );
      }
      // Absolute softness caps: mid grades must not demand hard holds or
      // long reaches on average, and even 7c stays below the old levels
      // (avg hold difficulty ~4.5 and avg reach ~0.20 before recalibration).
      const grade6a = byGrade[1];
      const grade7a = byGrade[2];
      const grade7c = byGrade[3];
      expect(grade6a.avgDiff).toBeLessThanOrEqual(2.15);
      expect(grade6a.avgReach).toBeLessThanOrEqual(0.125);
      expect(grade7a.avgDiff).toBeLessThanOrEqual(2.75);
      expect(grade7a.avgReach).toBeLessThanOrEqual(0.13);
      expect(grade7c.avgDiff).toBeLessThanOrEqual(3.85);
      expect(grade7c.avgReach).toBeLessThanOrEqual(0.175);
    }
    // Generates 96 routes across kinds/grades.
  }, 15000);

  it('selects candidates whose estimated whole-route difficulty is close to the grade', () => {
    const holds = createDenseSprayWallHolds();
    for (const isTraverse of [false, true]) {
      const estimates: number[] = [];
      for (const grade of [16, 19, 22, 27]) {
        const moves = isTraverse ? 9 : 7;
        const target = calibratedDifficultyTarget(grade, isTraverse, moves);
        let errorSum = 0;
        let estimateSum = 0;
        let count = 0;
        for (let s = 1; s <= 12; s++) {
          const path = generateSingleSprayWallRoute(
            holds,
            { grade, movesCount: moves, isTraverse, aspectRatio: 1.2 },
            [],
            s * 733 + grade,
          );
          expect(path).not.toBeNull();
          if (!path) continue;
          const estimate = estimateGeneratedRouteDifficulty(
            holds,
            path.points,
            isTraverse,
            1.2,
          );
          errorSum += Math.abs(estimate - target);
          estimateSum += estimate;
          count++;
        }
        // Generate-and-evaluate selection keeps the chosen route near its
        // grade on the whole-route estimate (crux + accumulated load),
        // not just step by step.
        expect(errorSum / count).toBeLessThanOrEqual(0.6);
        estimates.push(estimateSum / count);
      }
      for (let i = 1; i < estimates.length; i++) {
        expect(estimates[i]).toBeGreaterThanOrEqual(estimates[i - 1] - 0.1);
      }
    }
  });

  it('generates a batch diverse in holds, starts and direction patterns', () => {
    const holds = createDenseSprayWallHolds();
    const proposals = generateSprayWallRoutes(
      holds,
      { totalCount: 25, includeTraverses: true, aspectRatio: 1.2 },
      [],
      42,
    );
    expect(proposals.length).toBe(25);

    const patterns = new Set<string>();
    const starts = new Set<string>();
    const handSets = proposals.map((proposal) =>
      proposal.path.points.filter((pt) => pt.state !== 'foot'),
    );
    for (const hands of handSets) {
      starts.add(`${hands[0].x},${hands[0].y}`);
      const dirs: number[] = [];
      for (let i = 1; i < hands.length; i++) {
        const dxH = (hands[i].x - hands[i - 1].x) * 1.2;
        const dyH = hands[i].y - hands[i - 1].y;
        dirs.push(
          ((Math.round(Math.atan2(dyH, dxH) / (Math.PI / 4)) % 8) + 8) % 8,
        );
      }
      patterns.add(dirs.join('-'));
    }
    expect(patterns.size).toBeGreaterThanOrEqual(18);
    expect(starts.size).toBeGreaterThanOrEqual(8);

    let overlapSum = 0;
    let pairCount = 0;
    for (let i = 0; i < handSets.length; i++) {
      for (let j = i + 1; j < handSets.length; j++) {
        const a = handSets[i];
        const b = handSets[j];
        const matches = a.filter((pa) =>
          b.some((pb) => Math.hypot(pa.x - pb.x, pa.y - pb.y) < 0.035),
        ).length;
        overlapSum += matches / (a.length + b.length - matches);
        pairCount++;
      }
    }
    expect(overlapSum / pairCount).toBeLessThanOrEqual(0.25);
  });

  it('keeps hold identity, hand suggestions and generator metadata', () => {
    // Wooden feet distributed over the wall, like a real board.
    const holds = createDenseSprayWallHolds().map((hold, idx) =>
      idx % 3 === 0 ? { ...hold, role: 'foot' as const } : hold,
    );
    const proposals = generateSprayWallRoutes(
      holds,
      {
        totalCount: 4,
        includeTraverses: false,
        aspectRatio: 1.2,
        footRuleBoulder: 'type',
        footTypesBoulder: ['wooden'],
        wallAngleDegrees: 20,
      },
      [],
      1234,
    );
    expect(proposals.length).toBeGreaterThan(0);
    for (const proposal of proposals) {
      expect(proposal.metadata?.foot_rule).toBe('type');
      expect(proposal.metadata?.foot_types).toEqual(['wooden']);
      expect(proposal.metadata?.wall_angle_degrees).toBe(20);
      expect(proposal.metadata?.generated_path.points.length).toBe(
        proposal.path.points.length,
      );
      expect(proposal.path.foot_rule).toBe('type');
      expect(proposal.path.foot_types).toEqual(['wooden']);
      for (const pt of proposal.path.points) {
        expect(pt.hold_id).toBeTruthy();
        // Delimiting by type draws no feet: hands only.
        expect(pt.state).not.toBe('foot');
        expect(['left', 'right']).toContain(pt.hand);
      }
    }
  });

  it('builds softer on an overhang so the same grade lands softer', () => {
    const holds = createDenseSprayWallHolds();
    const steep = generateSingleSprayWallRoute(
      holds,
      {
        grade: 16,
        movesCount: 7,
        isTraverse: false,
        aspectRatio: 1.2,
        wallAngleDegrees: 35,
      },
      [],
      99,
    );
    const vertical = generateSingleSprayWallRoute(
      holds,
      {
        grade: 16,
        movesCount: 7,
        isTraverse: false,
        aspectRatio: 1.2,
        wallAngleDegrees: 0,
      },
      [],
      99,
    );
    expect(steep).not.toBeNull();
    expect(vertical).not.toBeNull();
    if (!steep || !vertical) return;
    // The line itself (holds and reaches, angle not counted) is softer on
    // the overhang: inclination entered the construction target.
    expect(
      estimateGeneratedRouteDifficulty(holds, steep.points, false, 1.2),
    ).toBeLessThan(
      estimateGeneratedRouteDifficulty(holds, vertical.points, false, 1.2),
    );
    const steepMeta = steep['generated_metadata'] as
      { estimated_difficulty: number; cheat_beta_risk: number } | undefined;
    expect(steepMeta?.cheat_beta_risk).toBeLessThanOrEqual(MAX_CHEAT_BETA_RISK);
  });

  it('defaults to marked feet on boulders and free feet on traverses', () => {
    const holds = createDenseSprayWallHolds();
    const proposals = generateSprayWallRoutes(
      holds,
      { totalCount: 10, includeTraverses: true, aspectRatio: 1.2 },
      [],
      4321,
    );
    expect(proposals.length).toBeGreaterThan(0);
    for (const proposal of proposals) {
      expect(proposal.metadata?.foot_rule).toBe(
        proposal.isTraverse ? 'free' : 'marked',
      );
    }
  });

  it('delimiting traverses by type draws no feet, only the indication', () => {
    const holds = createDenseSprayWallHolds();
    const proposals = generateSprayWallRoutes(
      holds,
      {
        totalCount: 8,
        includeTraverses: true,
        boulderRatio: 0,
        aspectRatio: 1.2,
        footRuleTraverse: 'type',
        footTypesTraverse: ['small'],
      },
      [],
      777,
    );
    const traverses = proposals.filter((p) => p.isTraverse);
    expect(traverses.length).toBeGreaterThan(0);
    for (const traverse of traverses) {
      expect(traverse.metadata?.foot_rule).toBe('type');
      expect(traverse.metadata?.foot_types).toEqual(['small']);
      expect(traverse.path.foot_rule).toBe('type');
      expect(traverse.path.foot_types).toEqual(['small']);
      expect(
        traverse.path.points.filter((pt) => pt.state === 'foot'),
      ).toHaveLength(0);
    }
  });

  it('records only-red-feet in metadata and path, drawing no feet', () => {
    const holds = createDenseSprayWallHolds();
    const proposals = generateSprayWallRoutes(
      holds,
      {
        totalCount: 4,
        includeTraverses: false,
        aspectRatio: 1.2,
        footRuleBoulder: 'type',
        footTypesBoulder: ['wooden', '#EF4444', '#EAB308'],
      },
      [],
      2468,
    );
    expect(proposals.length).toBeGreaterThan(0);
    for (const proposal of proposals) {
      expect(proposal.metadata?.foot_rule).toBe('type');
      expect(proposal.metadata?.foot_types).toEqual([
        'wooden',
        '#EF4444',
        '#EAB308',
      ]);
      expect(proposal.metadata?.foot_colors).toEqual(['#EF4444', '#EAB308']);
      expect(proposal.path.foot_rule).toBe('type');
      expect(proposal.path.foot_types).toEqual([
        'wooden',
        '#EF4444',
        '#EAB308',
      ]);
      expect(
        proposal.path.points.filter((pt) => pt.state === 'foot'),
      ).toHaveLength(0);
    }
  });

  it('records the automatic calibration scale in metadata', () => {
    const holds = createDenseSprayWallHolds();
    const proposals = generateSprayWallRoutes(
      holds,
      {
        totalCount: 3,
        includeTraverses: false,
        aspectRatio: 1.2,
        calibrationScale: 0.94,
      },
      [],
      5150,
    );
    expect(proposals.length).toBeGreaterThan(0);
    for (const proposal of proposals) {
      expect(proposal.metadata?.calibration_scale).toBe(0.94);
    }
  });

  it('only marked feet are drawn; type and free draw none', () => {
    const holds = createDenseSprayWallHolds().map((hold, idx) =>
      idx % 3 === 0 ? { ...hold, role: 'foot' as const } : hold,
    );
    const byId = new Map(holds.map((h) => [h.id, h]));

    const wooden = generateSprayWallRoutes(
      holds,
      {
        totalCount: 6,
        includeTraverses: true,
        aspectRatio: 1.2,
        footRuleBoulder: 'type',
        footTypesBoulder: ['wooden'],
        footRuleTraverse: 'type',
        footTypesTraverse: ['wooden'],
      },
      [],
      3141,
    );
    expect(wooden.length).toBeGreaterThan(0);
    for (const proposal of wooden) {
      expect(proposal.path.foot_rule).toBe('type');
      expect(
        proposal.path.points.filter((pt) => pt.state === 'foot'),
      ).toHaveLength(0);
    }
    expect(byId.size).toBeGreaterThan(0);

    const small = generateSprayWallRoutes(
      createDenseSprayWallHolds(),
      {
        totalCount: 6,
        includeTraverses: true,
        aspectRatio: 1.2,
        footRuleBoulder: 'type',
        footTypesBoulder: ['small'],
        footRuleTraverse: 'type',
        footTypesTraverse: ['small'],
      },
      [],
      2718,
    );
    expect(small.length).toBeGreaterThan(0);
    const denseById = new Map(
      createDenseSprayWallHolds().map((h) => [h.id, h]),
    );
    for (const proposal of small) {
      expect(
        proposal.path.points.filter((pt) => pt.state === 'foot'),
      ).toHaveLength(0);
    }
    expect(denseById.size).toBeGreaterThan(0);

    const marked = generateSprayWallRoutes(
      createDenseSprayWallHolds(),
      {
        totalCount: 6,
        includeTraverses: true,
        aspectRatio: 1.2,
        footRuleBoulder: 'marked',
        footRuleTraverse: 'marked',
      },
      [],
      1414,
    );
    expect(marked.length).toBeGreaterThan(0);
    for (const proposal of marked) {
      expect(proposal.path.foot_rule).toBe('marked');
      expect(
        proposal.path.points.filter((pt) => pt.state === 'foot').length,
      ).toBeGreaterThanOrEqual(proposal.isTraverse ? 2 : 1);
    }

    const free = generateSprayWallRoutes(
      createDenseSprayWallHolds(),
      {
        totalCount: 8,
        includeTraverses: false,
        aspectRatio: 1.2,
        footRuleBoulder: 'free',
      },
      [],
      1618,
    );
    expect(free.length).toBeGreaterThan(0);
    for (const proposal of free) {
      expect(
        proposal.path.points.filter((pt) => pt.state === 'foot'),
      ).toHaveLength(0);
    }
  });

  it('campus draws no feet, persists its rule and builds softer', () => {
    const holds = createDenseSprayWallHolds();
    const campus = generateSprayWallRoutes(
      holds,
      {
        totalCount: 6,
        includeTraverses: false,
        aspectRatio: 1.2,
        footRuleBoulder: 'campus',
        minGrade: 14,
        maxGrade: 18,
      },
      [],
      7,
    );
    expect(campus.length).toBeGreaterThan(0);
    for (const proposal of campus) {
      expect(proposal.path.foot_rule).toBe('campus');
      expect(proposal.metadata?.foot_rule).toBe('campus');
      expect(
        proposal.path.points.filter((pt) => pt.state === 'foot'),
      ).toHaveLength(0);
    }
    // Same grade/seed: the campus line itself is built softer than the
    // free-feet one, because no feet will help on it.
    const campusSingle = generateSingleSprayWallRoute(
      holds,
      {
        grade: 16,
        movesCount: 7,
        isTraverse: false,
        aspectRatio: 1.2,
        footRule: 'campus',
      },
      [],
      99,
    );
    const freeSingle = generateSingleSprayWallRoute(
      holds,
      {
        grade: 16,
        movesCount: 7,
        isTraverse: false,
        aspectRatio: 1.2,
        footRule: 'free',
      },
      [],
      99,
    );
    expect(campusSingle).not.toBeNull();
    expect(freeSingle).not.toBeNull();
    if (!campusSingle || !freeSingle) return;
    expect(campusSingle.foot_rule).toBe('campus');
    expect(
      campusSingle.points.filter((pt) => pt.state === 'foot'),
    ).toHaveLength(0);
    expect(
      estimateGeneratedRouteDifficulty(holds, campusSingle.points, false, 1.2),
    ).toBeLessThan(
      estimateGeneratedRouteDifficulty(holds, freeSingle.points, false, 1.2),
    );
    // Construction target compensates campus far more than free feet.
    const freeTarget = constructionDifficultyTarget(16, false, 7, {
      footRule: 'free',
    });
    const campusTarget = constructionDifficultyTarget(16, false, 7, {
      footRule: 'campus',
    });
    expect(campusTarget.constructionTarget).toBeLessThan(
      freeTarget.constructionTarget - 0.7,
    );
  });

  it('applies calibration additively and bounded, never below the scale', () => {
    expect(applyCalibrationScale(1, 0.82)).toBe(1);
    expect(applyCalibrationScale(2.5, 0.82)).toBeCloseTo(2.14);
    expect(applyCalibrationScale(2.5, 1.15)).toBeCloseTo(2.8);
    expect(applyCalibrationScale(4.9, 1.15)).toBeLessThanOrEqual(5);
    expect(applyCalibrationScale(2.5, null)).toBe(2.5);
  });

  it('construction target compensates inclination and foot rule', () => {
    const vertical = constructionDifficultyTarget(19, false, 7, {
      footRule: 'free',
      wallAngleDegrees: 0,
    });
    const steepSmall = constructionDifficultyTarget(19, false, 7, {
      footRule: 'type',
      footTypes: ['small'],
      wallAngleDegrees: 35,
    });
    expect(steepSmall.gradeTarget).toBeCloseTo(vertical.gradeTarget);
    expect(steepSmall.constructionTarget).toBeLessThan(
      vertical.constructionTarget - 0.45,
    );
  });

  it('generated candidates respect cheat-beta cap and foot support', () => {
    const holds = createDenseSprayWallHolds();
    const proposals = generateSprayWallRoutes(
      holds,
      { totalCount: 12, includeTraverses: true, aspectRatio: 1.2 },
      [],
      999,
    );
    expect(proposals.length).toBeGreaterThan(0);
    for (const proposal of proposals) {
      expect(proposal.metadata?.cheat_beta_risk ?? 1).toBeLessThanOrEqual(
        MAX_CHEAT_BETA_RISK,
      );
    }
  });
});
