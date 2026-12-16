import {
  DEFAULT_ROUTE_GENERATION_CONFIG,
  DetectedHold,
  GeneratedRouteProposal,
  GRADE_NUMBER_TO_LABEL,
  RouteGenerationConfig,
  TopoPath,
  TopoPoint,
  VERTICAL_LIFE_GRADES,
} from '../models';

import { calculateRouteMoves, getRouteColor } from './topo-styles.utils';
import { getEffectiveHoldDifficulty } from './yolo-holds.utils';

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function dist(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/** Maps a VERTICAL_LIFE_GRADES integer (10=5a .. 24=7c) onto 1..5 difficulty */
export function gradeToDifficultyTarget(grade: number): number {
  return clamp(1 + ((grade - 10) / 14) * 4, 1, 5);
}

function pickWeightedTop<T>(
  scored: { item: T; score: number }[],
  rng: () => number,
  topK = 4,
): T | null {
  if (scored.length === 0) return null;
  scored.sort((a, b) => b.score - a.score);
  const pool = scored.slice(0, Math.min(topK, scored.length));
  const minScore = pool[pool.length - 1].score;
  const weights = pool.map((p) => Math.max(0.05, p.score - minScore + 0.25));
  const total = weights.reduce((acc, w) => acc + w, 0);
  let r = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i].item;
  }
  return pool[0].item;
}

const VALID_GRADE_NUMBERS: number[] = Object.keys(GRADE_NUMBER_TO_LABEL)
  .map(Number)
  .filter((n) => Number.isFinite(n) && n > 0)
  .sort((a, b) => a - b);

function buildGradePlan(
  count: number,
  minGrade: number,
  maxGrade: number,
): number[] {
  if (count <= 0) return [];
  const lo = Math.min(minGrade, maxGrade);
  const hi = Math.max(minGrade, maxGrade);
  const validInRange = VALID_GRADE_NUMBERS.filter((g) => g >= lo && g <= hi);
  const pool =
    validInRange.length > 0 ? validInRange : [VERTICAL_LIFE_GRADES.G6a];
  const grades: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const idx = Math.min(pool.length - 1, Math.round(t * (pool.length - 1)));
    grades.push(pool[idx]);
  }
  return grades;
}

function pathSimilarity(a: TopoPoint[], b: TopoPoint[]): number {
  const handsA = a.filter((p) => p.state !== 'foot');
  const handsB = b.filter((p) => p.state !== 'foot');
  if (handsA.length === 0 || handsB.length === 0) return 0;
  let matches = 0;
  for (const pa of handsA) {
    if (handsB.some((pb) => dist(pa, pb) < 0.035)) {
      matches++;
    }
  }
  const union = handsA.length + handsB.length - matches;
  return union > 0 ? matches / union : 0;
}

function selectFootHolds(
  handHolds: DetectedHold[],
  allHolds: DetectedHold[],
  targetDifficulty: number,
  rng: () => number,
  isTraverse = false,
): DetectedHold[] {
  const usedIds = new Set(handHolds.map((h) => h.id));
  const highestHandY = Math.min(...handHolds.map((h) => h.y));
  const lowestHandY = Math.max(...handHolds.map((h) => h.y));
  const minHandX = Math.min(...handHolds.map((h) => h.x));
  const maxHandX = Math.max(...handHolds.map((h) => h.x));

  if (isTraverse) {
    // Divide the traverse horizontally into even buckets so feet are spread
    // across the start, middle, and end instead of bunching at the edges.
    const spanX = Math.max(0.15, maxHandX - minHandX);
    const bucketCount = Math.max(
      3,
      Math.min(
        8,
        Math.round(handHolds.length * (0.55 - (targetDifficulty - 1) * 0.05)),
      ),
    );
    const bucketW = spanX / bucketCount;
    const picked: DetectedHold[] = [];

    for (let b = 0; b < bucketCount; b++) {
      const bMinX = minHandX + b * bucketW - 0.03;
      const bMaxX = minHandX + (b + 1) * bucketW + 0.03;
      const bCenterX = minHandX + (b + 0.5) * bucketW;

      // Find the local hand hold(s) closest horizontally to this bucket
      const localHands = handHolds.filter(
        (h) => h.x >= bMinX - 0.08 && h.x <= bMaxX + 0.08,
      );
      const refHandY =
        localHands.length > 0
          ? localHands.reduce((s, h) => s + h.y, 0) / localHands.length
          : (highestHandY + lowestHandY) / 2;

      const bucketCandidates: { item: DetectedHold; score: number }[] = [];
      for (const hold of allHolds) {
        if (usedIds.has(hold.id)) continue;
        if (hold.x < bMinX || hold.x > bMaxX) continue;
        const dy = hold.y - refHandY;
        if (dy < 0.16 || dy > 0.48) continue;
        if (picked.some((p) => dist(p, hold) <= 0.06)) continue;

        const centerFit = 1 - Math.abs(hold.x - bCenterX) / (bucketW + 0.05);
        const verticalFit = 1 - Math.abs(dy - 0.3) / 0.28;
        const roleBonus = hold.role === 'foot' ? 0.5 : 0;
        const diffScore =
          1 - Math.abs(getEffectiveHoldDifficulty(hold) - targetDifficulty) / 4;

        bucketCandidates.push({
          item: hold,
          score:
            centerFit * 0.7 +
            verticalFit * 0.8 +
            roleBonus +
            diffScore * 0.3 +
            rng() * 0.12,
        });
      }

      const best = pickWeightedTop(bucketCandidates, rng, 2);
      if (best) {
        picked.push(best);
        usedIds.add(best.id);
      }
    }
    return picked;
  }

  const desiredFootCount = Math.max(
    2,
    Math.min(
      Math.round(handHolds.length * (0.65 - (targetDifficulty - 1) * 0.08)),
      6,
    ),
  );

  const candidates: { item: DetectedHold; score: number }[] = [];
  for (const hold of allHolds) {
    if (usedIds.has(hold.id)) continue;
    // Foot holds must sit below the top hands and within the route's horizontal corridor
    if (hold.y <= highestHandY + 0.12) continue;
    if (hold.x < minHandX - 0.18 || hold.x > maxHandX + 0.18) continue;

    let bestHandScore = -1;
    for (const hand of handHolds) {
      const dy = hold.y - hand.y;
      const dx = Math.abs(hold.x - hand.x);
      if (dy >= 0.1 && dy <= 0.42 && dx <= 0.2) {
        const proximity = 1 - Math.abs(dy - 0.22) / 0.24 - dx / 0.3;
        if (proximity > bestHandScore) bestHandScore = proximity;
      }
    }
    if (bestHandScore > 0) {
      const roleBonus = hold.role === 'foot' ? 0.6 : 0;
      const startFootBonus = hold.y >= lowestHandY + 0.06 ? 0.35 : 0;
      const diffScore =
        1 - Math.abs(getEffectiveHoldDifficulty(hold) - targetDifficulty) / 4;
      candidates.push({
        item: hold,
        score:
          bestHandScore +
          roleBonus +
          startFootBonus +
          diffScore * 0.3 +
          rng() * 0.12,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const picked: DetectedHold[] = [];
  for (const cand of candidates) {
    if (picked.every((p) => dist(p, cand.item) > 0.065)) {
      picked.push(cand.item);
      if (picked.length >= desiredFootCount) break;
    }
  }
  return picked;
}

function buildBoulderSequence(
  handHolds: DetectedHold[],
  allHolds: DetectedHold[],
  targetGrade: number,
  targetMoves: number,
  usageCount: Map<string, number>,
  rng: () => number,
): TopoPoint[] | null {
  if (handHolds.length < 3) return null;

  const targetDiff = gradeToDifficultyTarget(targetGrade);
  const minReach = 0.055;
  const maxReach = 0.17 + (targetDiff - 1) * 0.032;

  const sortedByY = [...handHolds].sort((a, b) => b.y - a.y);
  const lowerPool = sortedByY.filter((h) => h.y >= 0.52);
  const startPool =
    lowerPool.length >= 2
      ? lowerPool
      : sortedByY.slice(0, Math.max(2, Math.ceil(sortedByY.length * 0.4)));

  const startScored = startPool.map((h) => ({
    item: h,
    score:
      1 -
      Math.abs(getEffectiveHoldDifficulty(h) - Math.max(1, targetDiff - 0.4)) /
        4 -
      (usageCount.get(h.id) ?? 0) * 0.25 +
      (h.y >= 0.6 && h.y <= 0.85 ? 0.3 : 0) +
      rng() * 0.2,
  }));

  const firstStart = pickWeightedTop(startScored, rng, 6);
  if (!firstStart) return null;

  const sequence: DetectedHold[] = [firstStart];
  const usedIds = new Set<string>([firstStart.id]);

  // Optionally add a second start hold ~60% of the time if a close shoulder-width match exists
  let startCount = 1;
  if (rng() < 0.6 && targetMoves >= 4) {
    const partnerPool = handHolds
      .filter(
        (h) =>
          !usedIds.has(h.id) &&
          Math.abs(h.x - firstStart.x) >= 0.03 &&
          Math.abs(h.x - firstStart.x) <= 0.11 &&
          Math.abs(h.y - firstStart.y) <= 0.07 &&
          dist(firstStart, h) <= 0.12,
      )
      .map((h) => ({
        item: h,
        score:
          1 -
          Math.abs(getEffectiveHoldDifficulty(h) - targetDiff) / 4 -
          dist(firstStart, h) * 3 -
          (usageCount.get(h.id) ?? 0) * 0.2,
      }));
    const secondStart = pickWeightedTop(partnerPool, rng, 3);
    if (secondStart) {
      sequence.push(secondStart);
      usedIds.add(secondStart.id);
      startCount = 2;
    }
  }

  let prevDx = 0;
  const topTargetY = Math.min(...handHolds.map((h) => h.y)) + 0.05;

  while (sequence.length - startCount < targetMoves) {
    const cur = sequence[sequence.length - 1];
    const remaining = targetMoves - (sequence.length - startCount);
    const idealStepDy = Math.max(0.04, (cur.y - topTargetY) / remaining);

    const candidates: { item: DetectedHold; score: number }[] = [];
    for (const h of handHolds) {
      if (usedIds.has(h.id)) continue;
      const d = dist(cur, h);
      if (d < minReach || d > maxReach * 1.15) continue;

      const dy = cur.y - h.y; // positive = moving up
      if (dy < -0.025) continue;

      const dx = h.x - cur.x;
      const diffScore =
        1 - Math.abs(getEffectiveHoldDifficulty(h) - targetDiff) / 4;
      const flowScore = 1 - Math.abs(dy - idealStepDy) / (maxReach + 0.05);
      const reachFit = d <= maxReach ? 0.35 : -0.25;
      const alternation =
        prevDx !== 0 && dx * prevDx < 0 ? 0.2 : Math.abs(dx) < 0.02 ? -0.1 : 0;
      const topBonus = remaining === 1 && h.y <= 0.32 ? 0.6 : 0;
      const diversityPenalty = (usageCount.get(h.id) ?? 0) * 0.18;

      candidates.push({
        item: h,
        score:
          diffScore * 0.9 +
          flowScore * 0.7 +
          reachFit +
          alternation +
          topBonus -
          diversityPenalty +
          rng() * 0.18,
      });
    }

    const next = pickWeightedTop(candidates, rng, 4);
    if (!next) break;
    prevDx = next.x - cur.x;
    sequence.push(next);
    usedIds.add(next.id);
    if (next.y <= topTargetY + 0.04 && sequence.length >= 4) break;
  }

  if (sequence.length < 3) return null;

  const feet = selectFootHolds(sequence, allHolds, targetDiff, rng, false);
  const points: TopoPoint[] = sequence.map((h, idx) => ({
    x: h.x,
    y: h.y,
    state:
      idx < startCount
        ? 'start'
        : idx === sequence.length - 1
          ? 'top'
          : 'neutral',
  }));

  for (const f of feet) {
    points.push({ x: f.x, y: f.y, state: 'foot' });
  }
  return points;
}

function buildTraverseSequence(
  handHolds: DetectedHold[],
  allHolds: DetectedHold[],
  targetGrade: number,
  targetMoves: number,
  usageCount: Map<string, number>,
  rng: () => number,
): TopoPoint[] | null {
  if (handHolds.length < 5) return null;

  const targetDiff = gradeToDifficultyTarget(targetGrade);
  const minReach = 0.05;
  const maxReach = 0.16 + (targetDiff - 1) * 0.028;
  const dir = rng() < 0.5 ? 1 : -1; // +1 = left-to-right, -1 = right-to-left

  // Keep traverse hands high enough on the wall so a climber's body and feet
  // fit comfortably below them without scraping the floor.
  const upperBand = handHolds.filter((h) => h.y >= 0.16 && h.y <= 0.56);
  const relaxedBand = handHolds.filter((h) => h.y >= 0.16 && h.y <= 0.68);
  const usable =
    upperBand.length >= 5
      ? upperBand
      : relaxedBand.length >= 5
        ? relaxedBand
        : handHolds;

  // Traverse start must be reachable from the ground/mid-wall, never on the ceiling.
  const reachableStarts = usable.filter((h) => h.y >= 0.34 && h.y <= 0.62);
  const startCandidates =
    reachableStarts.length >= 2
      ? reachableStarts
      : usable.filter((h) => h.y >= 0.28);
  const sortedByX = [
    ...(startCandidates.length > 0 ? startCandidates : usable),
  ].sort((a, b) => (dir === 1 ? a.x - b.x : b.x - a.x));
  const startPool = sortedByX.slice(
    0,
    Math.max(3, Math.ceil(sortedByX.length * 0.25)),
  );
  const first = pickWeightedTop(
    startPool.map((h) => ({
      item: h,
      score:
        1 -
        Math.abs(getEffectiveHoldDifficulty(h) - targetDiff) / 4 -
        (usageCount.get(h.id) ?? 0) * 0.2 +
        rng() * 0.2,
    })),
    rng,
    5,
  );
  if (!first) return null;

  const sequence: DetectedHold[] = [first];
  const usedIds = new Set<string>([first.id]);
  let currentDir = dir;
  let bounced = false;
  let bounceOffsetY = 0;

  while (sequence.length - 1 < targetMoves) {
    const cur = sequence[sequence.length - 1];
    const remaining = targetMoves - (sequence.length - 1);

    // If we reach the far edge with moves still remaining, turn around and
    // shift slightly vertically so the return leg stays visually distinct.
    if (
      (currentDir === 1 && cur.x > 0.85) ||
      (currentDir === -1 && cur.x < 0.15)
    ) {
      currentDir = -currentDir;
      bounced = true;
      bounceOffsetY = cur.y > 0.36 ? -0.1 : 0.1;
    }

    const targetEndX = currentDir === 1 ? 0.92 : 0.08;
    const remainingX = Math.max(0.05, (targetEndX - cur.x) * currentDir);
    const idealStepDx = Math.min(
      maxReach * 0.85,
      Math.max(0.035, remainingX / Math.max(1, remaining)),
    );

    const candidates: { item: DetectedHold; score: number }[] = [];
    for (const h of usable) {
      if (usedIds.has(h.id)) continue;
      const d = dist(cur, h);
      if (d < minReach || d > maxReach * 1.15) continue;

      // Avoid finishing right on top of the start hold
      if (remaining === 1 && dist(h, first) < 0.2) continue;

      const lateral = (h.x - cur.x) * currentDir;
      const absDy = Math.abs(h.y - cur.y);
      if (lateral < 0.015 || absDy > 0.18) continue;

      const diffScore =
        1 - Math.abs(getEffectiveHoldDifficulty(h) - targetDiff) / 4;
      const stepFit = 1 - Math.abs(lateral - idealStepDx) / (maxReach + 0.05);
      const desiredY = bounced
        ? clamp(cur.y + bounceOffsetY, 0.16, 0.56)
        : cur.y;
      const verticalFit = 1 - Math.abs(h.y - desiredY) / 0.22;
      const diversityPenalty = (usageCount.get(h.id) ?? 0) * 0.15;

      candidates.push({
        item: h,
        score:
          diffScore * 0.85 +
          stepFit * 0.7 +
          verticalFit * 0.5 -
          diversityPenalty +
          rng() * 0.18,
      });
    }

    const next = pickWeightedTop(candidates, rng, 4);
    if (!next) {
      // If no forward hold exists before hitting the edge, try turning around once
      if (!bounced && remaining > 1) {
        currentDir = -currentDir;
        bounced = true;
        bounceOffsetY = cur.y > 0.36 ? -0.1 : 0.1;
        continue;
      }
      break;
    }
    sequence.push(next);
    usedIds.add(next.id);
  }

  if (sequence.length < 5) return null;
  const last = sequence[sequence.length - 1];
  if (dist(first, last) < 0.18) return null;

  const feet = selectFootHolds(sequence, allHolds, targetDiff, rng, true);
  const points: TopoPoint[] = sequence.map((h, idx) => ({
    x: h.x,
    y: h.y,
    state:
      idx === 0 ? 'start' : idx === sequence.length - 1 ? 'top' : 'neutral',
  }));
  for (const f of feet) {
    points.push({ x: f.x, y: f.y, state: 'foot' });
  }
  return points;
}

/**
 * Generates a batch of diverse boulders and traverses over the detected holds
 * of a spray wall, avoiding duplicates with existing routes.
 */
export function generateSprayWallRoutes(
  holds: DetectedHold[],
  partialConfig: Partial<RouteGenerationConfig> = {},
  existingPaths: TopoPath[] = [],
  seed?: number,
): GeneratedRouteProposal[] {
  const config: RouteGenerationConfig = {
    ...DEFAULT_ROUTE_GENERATION_CONFIG,
    ...partialConfig,
  };

  if (holds.length < 4 || config.totalCount <= 0) return [];

  const rng = createSeededRandom(seed ?? Date.now());
  const handHolds = holds.filter((h) => h.role !== 'foot');
  const usableHands = handHolds.length >= 4 ? handHolds : holds;

  const traverseCount = config.includeTraverses
    ? Math.max(
        0,
        Math.min(
          config.totalCount,
          Math.round(config.totalCount * (1 - config.boulderRatio)),
        ),
      )
    : 0;
  const boulderCount = config.totalCount - traverseCount;

  const boulderGrades = buildGradePlan(
    boulderCount,
    config.minGrade,
    config.maxGrade,
  );
  const traverseGrades = buildGradePlan(
    traverseCount,
    config.minGrade,
    config.maxGrade,
  );

  interface PlannedJob {
    isTraverse: boolean;
    grade: number;
  }

  const jobs: PlannedJob[] = [
    ...boulderGrades.map((grade) => ({ isTraverse: false, grade })),
    ...traverseGrades.map((grade) => ({ isTraverse: true, grade })),
  ];

  // Interleave boulders and traverses nicely
  jobs.sort((a, b) => a.grade - b.grade);

  const usageCount = new Map<string, number>();
  const acceptedPoints: TopoPoint[][] = existingPaths.map(
    (p) => p.points ?? [],
  );
  const proposals: GeneratedRouteProposal[] = [];

  let boulderIndex = 1;
  let traverseIndex = 1;

  for (const job of jobs) {
    let points: TopoPoint[] | null = null;
    const maxAttempts = 12;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const targetMoves = job.isTraverse
        ? Math.round(
            config.minTraverseMoves +
              rng() *
                Math.max(0, config.maxTraverseMoves - config.minTraverseMoves),
          )
        : Math.round(
            config.minBoulderMoves +
              rng() *
                Math.max(0, config.maxBoulderMoves - config.minBoulderMoves),
          );

      const candidate = job.isTraverse
        ? buildTraverseSequence(
            usableHands,
            holds,
            job.grade,
            targetMoves,
            usageCount,
            rng,
          )
        : buildBoulderSequence(
            usableHands,
            holds,
            job.grade,
            targetMoves,
            usageCount,
            rng,
          );

      if (!candidate) continue;

      const isDuplicate = acceptedPoints.some(
        (existing) => pathSimilarity(candidate, existing) > 0.7,
      );
      if (!isDuplicate) {
        points = candidate;
        break;
      }
    }

    if (!points) continue;

    acceptedPoints.push(points);
    const matchedHolds: DetectedHold[] = [];
    for (const pt of points) {
      const matched = holds.find((h) => dist(h, pt) < 0.005);
      if (matched) {
        matchedHolds.push(matched);
        if (pt.state !== 'foot') {
          usageCount.set(matched.id, (usageCount.get(matched.id) ?? 0) + 1);
        }
      }
    }

    const avgHoldDiameter =
      matchedHolds.length > 0
        ? matchedHolds.reduce((sum, h) => sum + (h.w + h.h) / 2, 0) /
          matchedHolds.length
        : 0.035;
    // TopoRouteRenderer computes circleR = width * 3500 in a 1000-wide viewBox,
    // so width = avgHoldDiameter / 7 matches the detected hold radius 1:1.
    const pathWidth = Number(
      clamp(avgHoldDiameter / 7, 0.003, 0.012).toFixed(4),
    );

    const movesCount = calculateRouteMoves({ points });
    const color = getRouteColor(job.grade);
    const gradeLabel =
      GRADE_NUMBER_TO_LABEL[job.grade as VERTICAL_LIFE_GRADES] ??
      String(job.grade);
    const name = job.isTraverse
      ? `Travesía #${traverseIndex++} (${gradeLabel})`
      : `Bloque #${boulderIndex++} (${gradeLabel})`;

    proposals.push({
      id: `proposal-${proposals.length + 1}`,
      selected: true,
      name,
      grade: job.grade,
      isTraverse: job.isTraverse,
      movesCount,
      color,
      path: {
        points,
        type: 'circle',
        width: pathWidth,
        isTraverse: job.isTraverse,
        color,
      },
    });
  }

  return proposals;
}

export interface SingleRouteGenerationOptions {
  grade: number;
  movesCount: number;
  isTraverse: boolean;
  pathType: 'circle' | 'line';
}

/**
 * Generates a single spray-wall route path matching the requested grade,
 * approximate move count, traverse mode, and path type (circle or line).
 */
export function generateSingleSprayWallRoute(
  holds: DetectedHold[],
  options: SingleRouteGenerationOptions,
  existingPaths: TopoPath[] = [],
  seed?: number,
): TopoPath | null {
  if (holds.length < 4) return null;

  const rng = createSeededRandom(
    seed ?? Math.floor(Math.random() * 1_000_000) ^ (holds.length * 1337),
  );
  const handHolds = holds.filter((h) => h.role !== 'foot');
  if (handHolds.length < 3) return null;

  const existingPointSets: TopoPoint[][] = existingPaths
    .map((p) => p.points ?? [])
    .filter((pts) => pts.length >= 3);
  const usageCount = new Map<string, number>();
  const targetMoves = clamp(
    Math.round(options.movesCount),
    options.isTraverse ? 5 : 3,
    25,
  );

  let points: TopoPoint[] | null = null;
  for (let attempt = 0; attempt < 24; attempt++) {
    const candidate = options.isTraverse
      ? buildTraverseSequence(
          handHolds,
          holds,
          options.grade,
          targetMoves,
          usageCount,
          rng,
        )
      : buildBoulderSequence(
          handHolds,
          holds,
          options.grade,
          targetMoves,
          usageCount,
          rng,
        );
    if (!candidate) continue;

    const isDuplicate = existingPointSets.some(
      (prev) => pathSimilarity(prev, candidate) > 0.72,
    );
    if (!isDuplicate) {
      points = candidate;
      break;
    }
    if (!points) {
      points = candidate;
    }
  }

  if (!points) return null;

  const finalPoints =
    options.pathType === 'line'
      ? points.filter((p) => p.state !== 'foot')
      : points;

  const matchedHolds = finalPoints
    .map((pt) => holds.find((h) => dist(h, pt) < 0.005))
    .filter((h): h is DetectedHold => Boolean(h));

  const avgHoldDiameter =
    matchedHolds.length > 0
      ? matchedHolds.reduce((sum, h) => sum + (h.w + h.h) / 2, 0) /
        matchedHolds.length
      : 0.035;

  const pathWidth =
    options.pathType === 'line'
      ? 0.005
      : Number(clamp(avgHoldDiameter / 7, 0.003, 0.012).toFixed(4));

  return {
    points: finalPoints,
    type: options.pathType,
    width: pathWidth,
    isTraverse: options.isTraverse,
    color: getRouteColor(options.grade),
  };
}
