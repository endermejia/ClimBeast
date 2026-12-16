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

const DEFAULT_ASPECT_RATIO = 1;
/** Distance from the topmost hold (in image-height units) still considered "top". */
const TOP_BAND_TOLERANCE = 0.09;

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

function resolveAspectRatio(aspect?: number): number {
  if (!aspect || !Number.isFinite(aspect) || aspect <= 0) {
    return DEFAULT_ASPECT_RATIO;
  }
  return clamp(aspect, 0.35, 3);
}

/**
 * Maximum hand move distance, edge-to-edge, in image-height units for a given
 * difficulty (1..5). Harder grades allow slightly longer/dynamic reaches.
 */
export function maxHandReach(targetDifficulty: number): number {
  return clamp(0.125 + (targetDifficulty - 1) * 0.017, 0.125, 0.18);
}

interface HoldReach {
  /** Signed horizontal delta in image-height units (positive = right). */
  dxH: number;
  /** Signed vertical delta in image-height units (positive = down). */
  dyH: number;
  centerDist: number;
  edgeDist: number;
}

function holdRadiusAlong(
  hold: DetectedHold,
  aspect: number,
  ux: number,
  uy: number,
): number {
  const rx = Math.max(0.003, (hold.w || 0) * aspect * 0.5);
  const ry = Math.max(0.003, (hold.h || 0) * 0.5);
  return Math.hypot(rx * ux, ry * uy);
}

/**
 * Measures the distance between two holds in aspect-corrected image-height
 * units. `edgeDist` subtracts the hold radii along the connecting direction so
 * larger holds effectively reach further.
 */
function measureReach(
  from: DetectedHold,
  to: DetectedHold,
  aspect: number,
): HoldReach {
  const dxH = (to.x - from.x) * aspect;
  const dyH = to.y - from.y;
  const centerDist = Math.hypot(dxH, dyH);
  if (centerDist < 1e-6) {
    return { dxH: 0, dyH: 0, centerDist: 0, edgeDist: 0 };
  }
  const ux = dxH / centerDist;
  const uy = dyH / centerDist;
  const radii =
    holdRadiusAlong(from, aspect, ux, uy) + holdRadiusAlong(to, aspect, ux, uy);
  return {
    dxH,
    dyH,
    centerDist,
    edgeDist: Math.max(0, centerDist - radii),
  };
}

/** Edge-to-edge distance between two holds in image-height units. */
export function edgeReachBetween(
  from: DetectedHold,
  to: DetectedHold,
  aspectRatio?: number,
): number {
  return measureReach(from, to, resolveAspectRatio(aspectRatio)).edgeDist;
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
  aspect = DEFAULT_ASPECT_RATIO,
): DetectedHold[] {
  if (handHolds.length === 0) return [];
  // Hand holds (including holds already used by the hands earlier in the
  // route) can also be valid foot holds later on. Only the start/top markers
  // stay reserved so the route's start and end remain visually distinct.
  const reservedIds = new Set<string>();
  if (handHolds.length > 0) {
    reservedIds.add(handHolds[0].id);
    reservedIds.add(handHolds[handHolds.length - 1].id);
  }
  const usedIds = new Set<string>();
  const handXsH = handHolds.map((h) => h.x * aspect);
  const highestHandY = Math.min(...handHolds.map((h) => h.y));
  const lowestHandY = Math.max(...handHolds.map((h) => h.y));
  const minHandXH = Math.min(...handXsH);
  const maxHandXH = Math.max(...handXsH);

  if (isTraverse) {
    // Divide the traverse horizontally into even buckets so feet are spread
    // across the start, middle, and end instead of bunching at the edges.
    const spanH = Math.max(0.12, maxHandXH - minHandXH);
    const bucketCount = Math.max(
      3,
      Math.min(
        8,
        Math.round(handHolds.length * (0.55 - (targetDifficulty - 1) * 0.05)),
      ),
    );
    const bucketWH = spanH / bucketCount;
    const picked: DetectedHold[] = [];

    for (let b = 0; b < bucketCount; b++) {
      const bMinXH = minHandXH + b * bucketWH - 0.04;
      const bMaxXH = minHandXH + (b + 1) * bucketWH + 0.04;
      const bCenterXH = minHandXH + (b + 0.5) * bucketWH;

      const localHands = handHolds.filter((h) => {
        const xH = h.x * aspect;
        return xH >= bMinXH - 0.08 && xH <= bMaxXH + 0.08;
      });
      const refHandY =
        localHands.length > 0
          ? localHands.reduce((s, h) => s + h.y, 0) / localHands.length
          : (highestHandY + lowestHandY) / 2;

      const bucketCandidates: { item: DetectedHold; score: number }[] = [];
      for (const hold of allHolds) {
        if (usedIds.has(hold.id) || reservedIds.has(hold.id)) continue;
        const xH = hold.x * aspect;
        if (xH < bMinXH || xH > bMaxXH) continue;
        const dy = hold.y - refHandY;
        if (dy < 0.1 || dy > 0.4) continue;
        if (
          picked.some((p) => measureReach(p, hold, aspect).centerDist <= 0.055)
        ) {
          continue;
        }

        const centerFit = 1 - Math.abs(xH - bCenterXH) / (bucketWH + 0.05);
        const verticalFit = 1 - Math.abs(dy - 0.22) / 0.26;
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

  const marginH = 0.16;
  const candidates: { item: DetectedHold; score: number }[] = [];
  for (const hold of allHolds) {
    if (usedIds.has(hold.id) || reservedIds.has(hold.id)) continue;
    // Foot holds must sit below the top hands and within the route's horizontal corridor
    if (hold.y <= highestHandY + 0.08) continue;
    const xH = hold.x * aspect;
    if (xH < minHandXH - marginH || xH > maxHandXH + marginH) continue;

    let bestHandScore = -1;
    for (const hand of handHolds) {
      const dy = hold.y - hand.y;
      const dxH = Math.abs((hold.x - hand.x) * aspect);
      if (dy >= 0.06 && dy <= 0.32 && dxH <= 0.16) {
        const proximity = 1 - Math.abs(dy - 0.15) / 0.18 - dxH / 0.24;
        if (proximity > bestHandScore) bestHandScore = proximity;
      }
    }
    if (bestHandScore > 0) {
      const roleBonus = hold.role === 'foot' ? 0.6 : 0;
      const startFootBonus = hold.y >= lowestHandY + 0.05 ? 0.35 : 0;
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
    if (
      picked.every((p) => measureReach(p, cand.item, aspect).centerDist > 0.055)
    ) {
      picked.push(cand.item);
      if (picked.length >= desiredFootCount) break;
    }
  }
  return picked;
}

type HandSide = 'left' | 'right';

interface BoulderBeamState {
  sequence: DetectedHold[];
  leftHold: DetectedHold;
  rightHold: DetectedHold;
  startCount: number;
  lastMover: HandSide | null;
  /** Horizontal direction (in aspect-corrected units) the route progresses. */
  driftDir: 1 | -1;
  lastDxH: number;
  lastDyUp: number;
  depth: number;
  score: number;
  usedIds: Set<string>;
}

function buildBoulderSequence(
  handHolds: DetectedHold[],
  allHolds: DetectedHold[],
  targetGrade: number,
  targetMoves: number,
  usageCount: Map<string, number>,
  rng: () => number,
  aspect = DEFAULT_ASPECT_RATIO,
): TopoPoint[] | null {
  if (handHolds.length < 3) return null;

  const targetDiff = gradeToDifficultyTarget(targetGrade);
  const maxReach = maxHandReach(targetDiff);
  const minCenterDistance = 0.02;
  const topY = Math.min(...handHolds.map((h) => h.y));
  const topBandY = topY + TOP_BAND_TOLERANCE;
  const topTargetY = topY + 0.035;
  const minCompletedDepth = Math.min(3, targetMoves);

  const handXsH = handHolds.map((h) => h.x * aspect);
  const minHoldXH = Math.min(...handXsH);
  const maxHoldXH = Math.max(...handXsH);
  const holdSpanH = Math.max(0.1, maxHoldXH - minHoldXH);
  // Aim for a clearly diagonal/zigzag route across roughly a quarter of the
  // image width instead of a narrow vertical stack.
  const desiredSpanH = clamp(
    Math.min(
      aspect * 0.3,
      holdSpanH * 0.75,
      maxReach * Math.max(2, targetMoves - 2) * 0.65,
    ),
    0.12,
    0.45,
  );
  const idealLateralStep = clamp(
    desiredSpanH / Math.max(3, targetMoves),
    0.03,
    0.075,
  );
  const minLateralStep = Math.max(0.02, idealLateralStep * 0.55);
  const targetOwnShiftH = clamp(
    desiredSpanH / Math.max(3, targetMoves),
    0.02,
    0.06,
  );
  const idealHandSeparationH = clamp(0.055 + targetDiff * 0.004, 0.045, 0.075);
  const minHandSeparationH = Math.min(0.028, idealHandSeparationH * 0.5);

  const avgVerticalRadius =
    handHolds.reduce(
      (sum, h) => sum + Math.max(0.003, Math.min(0.05, (h.h || 0) * 0.5)),
      0,
    ) / handHolds.length;
  const maxCenterStepY = maxReach + avgVerticalRadius * 2 + 0.005;

  const sortedByY = [...handHolds].sort((a, b) => b.y - a.y);
  const lowerPool = sortedByY.filter((h) => h.y >= 0.52);
  const startPool =
    lowerPool.length >= 2
      ? lowerPool
      : sortedByY.slice(0, Math.max(2, Math.ceil(sortedByY.length * 0.4)));

  // Prefer starts low enough that the top band is reachable within targetMoves.
  const reachableStartPool = startPool.filter(
    (h) => h.y - topBandY <= targetMoves * maxCenterStepY + 1e-6,
  );
  const effectiveStartPool =
    reachableStartPool.length > 0 ? reachableStartPool : startPool;

  const startScored = effectiveStartPool.map((h) => ({
    item: h,
    score:
      1 -
      Math.abs(getEffectiveHoldDifficulty(h) - Math.max(1, targetDiff - 0.4)) /
        4 -
      (usageCount.get(h.id) ?? 0) * 0.25 +
      (h.y >= 0.6 && h.y <= 0.85 ? 0.3 : 0) +
      rng() * 0.2,
  }));
  const startCandidates = [...startScored]
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
  if (startCandidates.length === 0) return null;

  const initialStates: BoulderBeamState[] = [];
  for (const startCandidate of startCandidates) {
    const firstStart = startCandidate.item;
    const firstXH = firstStart.x * aspect;
    const leftRoom = firstXH - minHoldXH;
    const rightRoom = maxHoldXH - firstXH;
    const driftDir: 1 | -1 =
      leftRoom > rightRoom + 0.02
        ? -1
        : rightRoom > leftRoom + 0.02
          ? 1
          : rng() < 0.5
            ? 1
            : -1;
    let partner: DetectedHold | null = null;
    if (rng() < 0.65 && targetMoves >= 4) {
      const partnerPool = handHolds
        .filter((h) => {
          if (h.id === firstStart.id) return false;
          const reach = measureReach(firstStart, h, aspect);
          if (reach.centerDist < minCenterDistance) return false;
          const forwardDx = reach.dxH * driftDir;
          if (forwardDx < 0.02 || forwardDx > 0.085) {
            return false;
          }
          if (Math.abs(reach.dyH) > 0.055) return false;
          return reach.centerDist <= 0.1;
        })
        .map((h) => {
          const reach = measureReach(firstStart, h, aspect);
          return {
            item: h,
            score:
              1 -
              Math.abs(getEffectiveHoldDifficulty(h) - targetDiff) / 4 -
              reach.centerDist * 3 -
              (usageCount.get(h.id) ?? 0) * 0.2 +
              rng() * 0.05,
          };
        });
      partner = pickWeightedTop(partnerPool, rng, 3);
    }

    if (partner) {
      const partnerIsLeft = partner.x < firstStart.x;
      const leftHold = partnerIsLeft ? partner : firstStart;
      const rightHold = partnerIsLeft ? firstStart : partner;
      initialStates.push({
        sequence: [firstStart, partner],
        leftHold,
        rightHold,
        startCount: 2,
        lastMover: partnerIsLeft ? 'left' : 'right',
        driftDir,
        lastDxH: (partner.x - firstStart.x) * aspect,
        lastDyUp: firstStart.y - partner.y,
        depth: 0,
        score: startCandidate.score,
        usedIds: new Set([firstStart.id, partner.id]),
      });
    } else {
      initialStates.push({
        sequence: [firstStart],
        leftHold: firstStart,
        rightHold: firstStart,
        startCount: 1,
        lastMover: null,
        driftDir,
        lastDxH: 0,
        lastDyUp: 0,
        depth: 0,
        score: startCandidate.score,
        usedIds: new Set([firstStart.id]),
      });
    }
  }

  const horizontalSpan = (sequence: DetectedHold[]): number => {
    const xs = sequence.map((h) => h.x * aspect);
    return Math.max(...xs) - Math.min(...xs);
  };

  const spanScore = (state: BoulderBeamState): number => {
    const span = horizontalSpan(state.sequence);
    return Math.min(desiredSpanH, span) * 2.4 + Math.min(0.5, span) * 0.5;
  };

  const stateRank = (state: BoulderBeamState): number => {
    const last = state.sequence[state.sequence.length - 1];
    return state.score + spanScore(state) + (1 - last.y) * 0.1;
  };

  const completionRank = (state: BoulderBeamState): number => {
    const depthPenalty = Math.abs(state.depth - targetMoves) * 0.1;
    return state.score + spanScore(state) - depthPenalty;
  };

  const toPoints = (state: BoulderBeamState): TopoPoint[] => {
    const seq = state.sequence;
    return seq.map((h, idx) => ({
      x: h.x,
      y: h.y,
      state:
        idx < state.startCount
          ? 'start'
          : idx === seq.length - 1
            ? 'top'
            : 'neutral',
    }));
  };

  const finishWithFeet = (state: BoulderBeamState): TopoPoint[] => {
    const points = toPoints(state);
    const feet = selectFootHolds(
      state.sequence,
      allHolds,
      targetDiff,
      rng,
      false,
      aspect,
    );
    for (const foot of feet) {
      points.push({ x: foot.x, y: foot.y, state: 'foot' });
    }
    return points;
  };

  const beamWidth = 12;
  const branchFactor = 4;
  // Allow a small top-out buffer so a route that had to spend extra moves on
  // lateral progression still finishes in the top band instead of stopping
  // half-way up the wall.
  const maxSteps = targetMoves + 2;
  let beam = initialStates;
  const completed: BoulderBeamState[] = [];
  let bestPartial: BoulderBeamState | null = null;

  for (let step = 0; step < maxSteps && beam.length > 0; step++) {
    const nextStates: BoulderBeamState[] = [];

    for (const state of beam) {
      if (state.depth >= maxSteps) continue;
      const curHold = state.sequence[state.sequence.length - 1];
      const remainingBefore = Math.max(1, targetMoves - state.depth);
      const idealStepDy = Math.max(
        0.015,
        (curHold.y - topTargetY) / remainingBefore,
      );

      const movingSides: HandSide[] =
        state.lastMover === 'left'
          ? ['right']
          : state.lastMover === 'right'
            ? ['left']
            : state.leftHold.id === state.rightHold.id
              ? ['left']
              : ['left', 'right'];

      for (const side of movingSides) {
        const supportHold = side === 'left' ? state.rightHold : state.leftHold;
        const oldSameHold = side === 'left' ? state.leftHold : state.rightHold;
        const hasDistinctHands = state.leftHold.id !== state.rightHold.id;
        const sideSign = side === 'right' ? 1 : -1;
        const maxAllowedY = Math.min(supportHold.y, curHold.y) + 0.015;
        const scored: {
          item: DetectedHold;
          score: number;
        }[] = [];

        for (const hold of handHolds) {
          if (state.usedIds.has(hold.id)) continue;
          const reach = measureReach(supportHold, hold, aspect);
          if (reach.centerDist < minCenterDistance) continue;
          if (reach.edgeDist > maxReach) continue;
          if (hold.y > maxAllowedY) continue;

          const remainingAfter = remainingBefore - 1;
          const stepsLeft = maxSteps - state.depth - 1;
          const needY = hold.y - topBandY;
          if (stepsLeft > 0 && needY > stepsLeft * maxCenterStepY + 1e-6) {
            continue;
          }

          const diffScore =
            1 - Math.abs(getEffectiveHoldDifficulty(hold) - targetDiff) / 4;
          const dyUpPath = curHold.y - hold.y;
          const progressFit =
            1 - Math.abs(dyUpPath - idealStepDy) / (maxReach + 0.05);
          const reachEase = 1 - Math.min(1, reach.edgeDist / maxReach);
          const dxPathH = (hold.x - curHold.x) * aspect;
          const holdXH = hold.x * aspect;
          const ownShiftH = (hold.x - oldSameHold.x) * aspect * state.driftDir;
          const ownShiftFit = clamp(
            ownShiftH > 0
              ? ownShiftH >= targetOwnShiftH
                ? 0.9
                : 0.3 + (ownShiftH / targetOwnShiftH) * 0.6
              : -0.65 + ownShiftH / (targetOwnShiftH + 0.06),
            -1,
            1,
          );
          // Each hand works on its own side of the other hand while the pair
          // slowly travels sideways, creating a natural climbing weave instead
          // of a vertical stack or a rigid ladder.
          const separationH = (hold.x - supportHold.x) * aspect * sideSign;
          const separationFit = hasDistinctHands
            ? clamp(
                separationH >= minHandSeparationH
                  ? 0.8 -
                      (Math.abs(separationH - idealHandSeparationH) /
                        (idealHandSeparationH + 0.07)) *
                        0.6
                  : -0.7 + separationH / (idealHandSeparationH + 0.07),
                -1,
                1,
              )
            : 0;
          const verticalish = Math.abs(dxPathH) < minLateralStep * 0.7;
          const nearVerticalPenalty = verticalish ? -0.42 : 0;
          // Avoid repeatedly returning to the same narrow vertical column.
          const columnRevisits = state.sequence.filter(
            (prev) => Math.abs(prev.x * aspect - holdXH) < 0.018,
          ).length;
          const columnPenalty = Math.min(1, columnRevisits * 0.28);
          const sameDir = state.lastDxH * dxPathH > 0;
          const regularStepPenalty =
            state.depth > 0 &&
            sameDir &&
            Math.abs(Math.abs(dxPathH) - Math.abs(state.lastDxH)) < 0.01 &&
            Math.abs(dyUpPath - state.lastDyUp) < 0.014
              ? -0.28
              : 0;
          const topBonus = remainingAfter === 0 && hold.y <= topBandY ? 0.9 : 0;
          const diversityPenalty = (usageCount.get(hold.id) ?? 0) * 0.18;
          const irregularityBonus = rng() * 0.24;

          scored.push({
            item: hold,
            score:
              diffScore * 0.75 +
              progressFit * 0.7 +
              reachEase * 0.28 +
              ownShiftFit * 1.15 +
              separationFit * 0.85 +
              nearVerticalPenalty +
              regularStepPenalty +
              topBonus -
              columnPenalty -
              diversityPenalty +
              irregularityBonus,
          });
        }

        // Rank all moves together so the route can mix diagonal, lateral and
        // short vertical moves naturally instead of repeating one rigid pattern.
        scored.sort((a, b) => b.score - a.score);
        const selected = scored.slice(0, branchFactor);

        for (const choice of selected) {
          const nextUsed = new Set(state.usedIds);
          nextUsed.add(choice.item.id);
          const startsOnSameHold = state.leftHold.id === state.rightHold.id;
          const candidateIsRight = choice.item.x >= state.leftHold.x;
          const nextLeft = startsOnSameHold
            ? candidateIsRight
              ? state.leftHold
              : choice.item
            : side === 'left'
              ? choice.item
              : state.leftHold;
          const nextRight = startsOnSameHold
            ? candidateIsRight
              ? choice.item
              : state.leftHold
            : side === 'right'
              ? choice.item
              : state.rightHold;
          const nextState: BoulderBeamState = {
            sequence: [...state.sequence, choice.item],
            leftHold: nextLeft,
            rightHold: nextRight,
            startCount: state.startCount,
            lastMover: startsOnSameHold
              ? candidateIsRight
                ? 'right'
                : 'left'
              : side,
            driftDir: state.driftDir,
            lastDxH: (choice.item.x - curHold.x) * aspect,
            lastDyUp: curHold.y - choice.item.y,
            depth: state.depth + 1,
            score: state.score + choice.score,
            usedIds: nextUsed,
          };

          if (
            nextState.depth >= minCompletedDepth &&
            choice.item.y <= topBandY
          ) {
            completed.push(nextState);
          } else {
            nextStates.push(nextState);
            if (
              nextState.depth >= minCompletedDepth &&
              (!bestPartial || stateRank(nextState) > stateRank(bestPartial))
            ) {
              bestPartial = nextState;
            }
          }
        }
      }
    }

    const deduped = new Map<string, BoulderBeamState>();
    for (const nextState of nextStates) {
      const key = `${nextState.depth}|${nextState.leftHold.id}|${nextState.rightHold.id}`;
      const existing = deduped.get(key);
      if (!existing || nextState.score > existing.score) {
        deduped.set(key, nextState);
      }
    }
    beam = [...deduped.values()]
      .sort((a, b) => stateRank(b) - stateRank(a))
      .slice(0, beamWidth);
  }

  if (completed.length > 0) {
    completed.sort((a, b) => completionRank(b) - completionRank(a));
    return finishWithFeet(completed[0]);
  }

  if (bestPartial) {
    return finishWithFeet(bestPartial);
  }

  return null;
}

function buildTraverseSequence(
  handHolds: DetectedHold[],
  allHolds: DetectedHold[],
  targetGrade: number,
  targetMoves: number,
  usageCount: Map<string, number>,
  rng: () => number,
  aspect = DEFAULT_ASPECT_RATIO,
): TopoPoint[] | null {
  if (handHolds.length < 5) return null;

  const targetDiff = gradeToDifficultyTarget(targetGrade);
  const maxReach = maxHandReach(targetDiff);
  const minCenterDistance = 0.02;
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
    const remainingX = Math.max(
      0.05 * aspect,
      (targetEndX - cur.x) * currentDir * aspect,
    );
    const idealStepDx = Math.min(
      maxReach * 0.85,
      Math.max(0.03 * aspect, remainingX / Math.max(1, remaining)),
    );

    const candidates: { item: DetectedHold; score: number }[] = [];
    for (const h of usable) {
      if (usedIds.has(h.id)) continue;
      const reach = measureReach(cur, h, aspect);
      if (reach.centerDist < minCenterDistance) continue;
      if (reach.edgeDist > maxReach) continue;

      // Avoid finishing right on top of the start hold
      if (remaining === 1 && dist(h, first) < 0.2) continue;

      const lateral = reach.dxH * currentDir;
      const absDy = Math.abs(reach.dyH);
      if (lateral < 0.015) continue;
      if (absDy > 0.15) continue;

      const diffScore =
        1 - Math.abs(getEffectiveHoldDifficulty(h) - targetDiff) / 4;
      const stepFit = 1 - Math.abs(lateral - idealStepDx) / (maxReach + 0.04);
      const desiredY = bounced
        ? clamp(cur.y + bounceOffsetY, 0.16, 0.56)
        : cur.y;
      const verticalFit = 1 - Math.abs(h.y - desiredY) / 0.2;
      const reachEase = 1 - Math.min(1, reach.edgeDist / maxReach);
      const diversityPenalty = (usageCount.get(h.id) ?? 0) * 0.15;

      candidates.push({
        item: h,
        score:
          diffScore * 0.85 +
          stepFit * 0.7 +
          verticalFit * 0.5 +
          reachEase * 0.25 -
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

  const feet = selectFootHolds(
    sequence,
    allHolds,
    targetDiff,
    rng,
    true,
    aspect,
  );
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
  const aspect = resolveAspectRatio(config.aspectRatio);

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
            aspect,
          )
        : buildBoulderSequence(
            usableHands,
            holds,
            job.grade,
            targetMoves,
            usageCount,
            rng,
            aspect,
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
  /** Topo image width/height ratio for realistic reach. */
  aspectRatio?: number;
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

  const aspect = resolveAspectRatio(options.aspectRatio);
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
          aspect,
        )
      : buildBoulderSequence(
          handHolds,
          holds,
          options.grade,
          targetMoves,
          usageCount,
          rng,
          aspect,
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
