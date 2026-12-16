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
/**
 * A dedicated foot hold closer than this (edge-to-edge) to an already-used hand
 * hold is skipped: the hand hold itself can be reused as a foot later.
 */
const FOOT_HAND_CLEARANCE = 0.08;
/** Minimum center-to-center distance (image-height units) between any two hand holds. */
const MIN_HAND_CENTER_CLEARANCE = 0.038;

type BoulderFlowStyle =
  'diagonal-right' | 'diagonal-left' | 's-curve' | 'athletic-alternating';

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
  return clamp(aspect, 0.35, 5);
}

function difficultyIntensity(targetDifficulty: number): number {
  return clamp((targetDifficulty - 1) / 4, 0, 1);
}

/**
 * Preferred minimum hand move distance, edge-to-edge, in image-height units
 * for a given difficulty (1..5). Harder grades space holds noticeably further
 * apart instead of clumping short moves.
 */
export function minHandReach(targetDifficulty: number): number {
  const t = difficultyIntensity(targetDifficulty);
  return clamp(0.055 + t * 0.095, 0.055, 0.15);
}

/**
 * Ideal target hand move distance, edge-to-edge, in image-height units for a
 * given difficulty (1..5). Easy routes stay compact and comfortable; hard
 * routes demand noticeably longer, athletic or dynamic reaches.
 */
export function idealHandReach(targetDifficulty: number): number {
  const t = difficultyIntensity(targetDifficulty);
  return clamp(0.085 + t * 0.135, 0.085, 0.22);
}

/**
 * Maximum hand move distance, edge-to-edge, in image-height units for a given
 * difficulty (1..5). Harder grades unlock big powerful/dynamic spans.
 */
export function maxHandReach(targetDifficulty: number): number {
  const t = difficultyIntensity(targetDifficulty);
  return clamp(0.145 + t * 0.145, 0.145, 0.29);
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

/** Maps a VERTICAL_LIFE_GRADES integer (10=5a .. 29=8a) onto 1..5 difficulty. */
export function gradeToDifficultyTarget(grade: number): number {
  return clamp(1 + ((grade - 10) / 19) * 4, 1, 5);
}

/**
 * Strong non-linear hold-difficulty fit in [-3.5, 1].
 * Rewards holds near `desiredDiff` and heavily penalizes big mismatches (e.g.
 * jugs on 7b+ or tiny crimps on 5a) while remaining smooth for sparse walls.
 */
function scoreHoldDifficulty(holdDiff: number, desiredDiff: number): number {
  const absDelta = Math.abs(holdDiff - desiredDiff);
  const base = 1 - Math.pow(absDelta / 2.2, 1.55);
  const mismatchPenalty =
    absDelta > 1.4 ? -Math.pow(absDelta - 1.4, 1.6) * 0.9 : 0;
  return clamp(base + mismatchPenalty, -3.5, 1);
}

/**
 * Scores a move's edge-to-edge distance against the grade's reach envelope.
 * Penalizes cramped moves below `minReach`, peaks at `idealReach`, and keeps
 * big dynamic moves near `maxReach` attractive on harder grades.
 */
function scoreMoveReach(
  edgeDist: number,
  minReach: number,
  idealReach: number,
  maxReach: number,
  intensity: number,
): number {
  if (edgeDist < minReach) {
    const deficit = 1 - edgeDist / Math.max(0.01, minReach);
    return -1.85 * Math.pow(deficit, 1.15);
  }
  if (edgeDist <= idealReach) {
    const span = Math.max(0.015, idealReach - minReach);
    const t = (edgeDist - minReach) / span;
    return 0.15 + 0.85 * t;
  }
  const upperSpan = Math.max(0.02, maxReach - idealReach);
  const over = clamp((edgeDist - idealReach) / upperSpan, 0, 1.4);
  const stretchBonus = 0.25 + intensity * 0.4;
  return clamp(1 - over * (1 - stretchBonus), -0.5, 1);
}

function pickWeightedTop<T>(
  scored: { item: T; score: number }[],
  rng: () => number,
  topK = 3,
  temperature = 0.36,
): T | null {
  if (scored.length === 0) return null;
  scored.sort((a, b) => b.score - a.score);
  const pool = scored.slice(0, Math.min(topK, scored.length));
  const bestScore = pool[0].score;
  const safeTemp = Math.max(0.08, temperature);
  const weights = pool.map((p) =>
    Math.exp(clamp((p.score - bestScore) / safeTemp, -12, 0)),
  );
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

/** Selectable French grades (5a..8a) used by AI route-generation dialogs. */
export const AI_SELECTABLE_GRADES: readonly number[] =
  VALID_GRADE_NUMBERS.filter((n) => n >= 10 && n <= 29);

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
  startCount = 1,
): DetectedHold[] {
  if (handHolds.length === 0) return [];
  const intensity = difficultyIntensity(targetDifficulty);
  const safeStartCount = clamp(startCount, 1, handHolds.length);
  // Hand holds (including holds already used by the hands earlier in the
  // route) can also be valid foot holds later on. Start and top markers stay
  // reserved so the route's start and end remain visually distinct.
  const reservedIds = new Set<string>();
  for (let i = 0; i < safeStartCount; i++) {
    reservedIds.add(handHolds[i].id);
  }
  reservedIds.add(handHolds[handHolds.length - 1].id);

  const handIds = new Set(handHolds.map((h) => h.id));
  const isNearUsedHand = (hold: DetectedHold): boolean =>
    handHolds.some(
      (hand) =>
        hand.id !== hold.id &&
        measureReach(hand, hold, aspect).edgeDist < FOOT_HAND_CLEARANCE,
    );
  const usedIds = new Set<string>();
  const handXsH = handHolds.map((h) => h.x * aspect);
  const lowestHandY = Math.max(...handHolds.map((h) => h.y));
  const minHandXH = Math.min(...handXsH);
  const maxHandXH = Math.max(...handXsH);

  if (isTraverse) {
    // Divide the traverse horizontally into even buckets so feet are spread
    // across the start, middle, and end instead of bunching at the edges.
    // Every foot must stay within realistic reach of the local hand hold(s)
    // above it, never stranded far below at the floor or off to the side.
    const spanH = Math.max(0.12, maxHandXH - minHandXH);
    const footDensity = 0.62 - intensity * 0.28;
    const bucketCount = Math.max(
      3,
      Math.min(8, Math.round(handHolds.length * footDensity)),
    );
    const bucketWH = spanH / bucketCount;
    const picked: DetectedHold[] = [];

    const collectBucketCandidates = (
      bMinXH: number,
      bMaxXH: number,
      bCenterXH: number,
      minGlobalDy: number,
      minLocalDy: number,
      maxLocalDy: number,
      maxLocalDxH: number,
    ): { item: DetectedHold; score: number }[] => {
      const bucketCandidates: { item: DetectedHold; score: number }[] = [];
      for (const hold of allHolds) {
        if (usedIds.has(hold.id) || reservedIds.has(hold.id)) continue;
        if (!handIds.has(hold.id) && isNearUsedHand(hold)) continue;
        const xH = hold.x * aspect;
        if (xH < bMinXH || xH > bMaxXH) continue;
        // Traverse feet must sit clearly below the entire hand line so there is
        // comfortable vertical room for the climber's torso and legs.
        const globalDy = hold.y - lowestHandY;
        if (globalDy < minGlobalDy || globalDy > 0.42) continue;
        if (
          picked.some((p) => measureReach(p, hold, aspect).centerDist <= 0.06)
        ) {
          continue;
        }

        // Measure stance relative to the closest hand hold positioned above
        // this foot: horizontally close underneath, vertically ~0.28 below.
        let bestLocalProximity = -Infinity;
        for (const hand of handHolds) {
          const localDy = hold.y - hand.y;
          if (localDy < minLocalDy || localDy > maxLocalDy) continue;
          const localDxH = Math.abs((hold.x - hand.x) * aspect);
          if (localDxH > maxLocalDxH) continue;
          const verticalFit = 1 - Math.abs(localDy - 0.28) / 0.18;
          const horizontalFit = 1 - localDxH / Math.max(0.1, maxLocalDxH);
          const proximity = verticalFit * 0.95 + horizontalFit * 0.7;
          if (proximity > bestLocalProximity) bestLocalProximity = proximity;
        }
        if (bestLocalProximity === -Infinity) continue;

        const centerFit = 1 - Math.abs(xH - bCenterXH) / (bucketWH + 0.05);
        const roleBonus = hold.role === 'foot' ? 0.45 : 0;
        const reuseBonus = handIds.has(hold.id) ? 0.3 : 0;
        const diffScore = scoreHoldDifficulty(
          getEffectiveHoldDifficulty(hold),
          targetDifficulty,
        );

        bucketCandidates.push({
          item: hold,
          score:
            bestLocalProximity * 1.4 +
            centerFit * 0.65 +
            roleBonus +
            reuseBonus +
            diffScore * 0.45 +
            rng() * 0.08,
        });
      }
      return bucketCandidates;
    };

    for (let b = 0; b < bucketCount; b++) {
      const bMinXH = minHandXH + b * bucketWH - 0.04;
      const bMaxXH = minHandXH + (b + 1) * bucketWH + 0.04;
      const bCenterXH = minHandXH + (b + 0.5) * bucketWH;

      let bucketCandidates = collectBucketCandidates(
        bMinXH,
        bMaxXH,
        bCenterXH,
        0.12,
        0.18,
        0.42,
        0.18,
      );
      if (bucketCandidates.length === 0) {
        bucketCandidates = collectBucketCandidates(
          bMinXH,
          bMaxXH,
          bCenterXH,
          0.08,
          0.14,
          0.48,
          0.24,
        );
      }

      const best = pickWeightedTop(bucketCandidates, rng, 2, 0.25);
      if (best) {
        picked.push(best);
        usedIds.add(best.id);
      }
    }
    return picked;
  }

  // Boulder foot holds belong directly beneath/beside the start hand hold(s),
  // below every hand hold so they never cover the climbing line or float far
  // away under upper moves of a diagonal boulder.
  const startHands = handHolds.slice(0, safeStartCount);
  const footDesiredDiff = clamp(targetDifficulty - 0.2, 1, 5);

  const collectStartFootCandidates = (
    anchorHands: DetectedHold[],
    maxDxH: number,
    maxDy: number,
    maxCenterDist: number,
  ): { item: DetectedHold; score: number }[] => {
    const result: { item: DetectedHold; score: number }[] = [];
    for (const hold of allHolds) {
      if (usedIds.has(hold.id) || reservedIds.has(hold.id)) continue;
      if (!handIds.has(hold.id) && isNearUsedHand(hold)) continue;
      if (hold.y < lowestHandY - 0.01) continue;

      let bestStartScore = -Infinity;
      for (const hand of anchorHands) {
        const dy = hold.y - hand.y;
        const dxH = Math.abs((hold.x - hand.x) * aspect);
        if (dy < -0.01 || dy > maxDy || dxH > maxDxH) continue;
        const reach = measureReach(hand, hold, aspect);
        if (reach.centerDist > maxCenterDist) continue;
        const proximity =
          1 -
          Math.abs(dy - 0.14) / Math.max(0.14, maxDy) -
          (dxH / Math.max(0.1, maxDxH)) * 0.6 -
          (reach.centerDist / Math.max(0.2, maxCenterDist)) * 0.35;
        if (proximity > bestStartScore) bestStartScore = proximity;
      }
      if (bestStartScore === -Infinity) continue;

      const roleBonus = hold.role === 'foot' ? 0.5 : 0;
      const reuseBonus = handIds.has(hold.id) ? 0.25 : 0;
      const diffScore = scoreHoldDifficulty(
        getEffectiveHoldDifficulty(hold),
        footDesiredDiff,
      );
      result.push({
        item: hold,
        score:
          bestStartScore * 2.1 +
          roleBonus +
          reuseBonus +
          diffScore * 0.42 +
          rng() * 0.08,
      });
    }
    return result;
  };

  let candidates = collectStartFootCandidates(startHands, 0.17, 0.26, 0.29);
  if (candidates.length === 0) {
    candidates = collectStartFootCandidates(startHands, 0.23, 0.34, 0.38);
  }
  if (candidates.length === 0 && handHolds.length > safeStartCount) {
    candidates = collectStartFootCandidates(
      handHolds.slice(0, Math.min(2, handHolds.length)),
      0.23,
      0.34,
      0.38,
    );
  }

  candidates.sort((a, b) => b.score - a.score);
  const picked: DetectedHold[] = [];
  // Easy grades favor two comfortable start feet; harder grades more often
  // force a single technical foothold at the base.
  const twoFeetChance = clamp(0.75 - intensity * 0.45, 0.25, 0.8);
  const maxStartFeet = rng() < twoFeetChance ? 2 : 1;
  for (const cand of candidates) {
    if (
      picked.every((p) => measureReach(p, cand.item, aspect).centerDist > 0.06)
    ) {
      picked.push(cand.item);
      if (picked.length >= maxStartFeet) break;
    }
  }
  return picked;
}

interface SequenceCandidateResult {
  points: TopoPoint[];
  quality: number;
}

/**
 * Evaluates a completed hand-hold sequence as a whole route so the generator
 * can rank several candidates and keep the one with the best grade fidelity,
 * hold separation, and climbing flow.
 */
function scoreCompleteSequence(
  sequence: DetectedHold[],
  startCount: number,
  targetDiff: number,
  targetMoves: number,
  isTraverse: boolean,
  aspect: number,
): number {
  if (sequence.length < 2) return -100;
  const intensity = difficultyIntensity(targetDiff);
  const minReach = minHandReach(targetDiff);
  const idealReach = idealHandReach(targetDiff);
  const maxReach = maxHandReach(targetDiff);

  const diffs = sequence.map((h) => getEffectiveHoldDifficulty(h));
  const avgDiff = diffs.reduce((acc, d) => acc + d, 0) / diffs.length;
  const avgDiffScore = scoreHoldDifficulty(avgDiff, targetDiff);

  // Penalize routes that smuggle easy jugs into hard grades or crimps into easy grades.
  let mismatchCount = 0;
  for (const d of diffs) {
    if (intensity >= 0.55 && d <= targetDiff - 1.8) mismatchCount++;
    if (intensity <= 0.35 && d >= targetDiff + 1.8) mismatchCount++;
  }
  const mismatchPenalty = (mismatchCount / diffs.length) * 3.0;

  // Compute consecutive move metrics (skipping the 2nd start hold pairing).
  const firstMoveIdx = Math.max(1, startCount);
  const moveEdgeDists: number[] = [];
  let crampedMoves = 0;
  let lateralMoves = 0;
  let consecutiveVertical = 0;
  let prevVertical = false;
  let backtrackingMoves = 0;

  for (let i = firstMoveIdx; i < sequence.length; i++) {
    const from = sequence[i - 1];
    const to = sequence[i];
    const reach = measureReach(from, to, aspect);
    moveEdgeDists.push(reach.edgeDist);
    if (reach.edgeDist < minReach * 0.92) crampedMoves++;

    const isVertical = Math.abs(reach.dxH) < 0.032;
    if (!isVertical) {
      lateralMoves++;
      prevVertical = false;
    } else {
      if (prevVertical) consecutiveVertical++;
      prevVertical = true;
    }

    if (i >= firstMoveIdx + 1) {
      const prevPrev = sequence[i - 2];
      const backDist = measureReach(prevPrev, to, aspect).edgeDist;
      if (backDist < minReach * 0.8) {
        backtrackingMoves++;
      }
    }
  }

  const moveCount = Math.max(1, moveEdgeDists.length);
  const avgEdgeDist = moveEdgeDists.reduce((acc, d) => acc + d, 0) / moveCount;
  const avgReachScore = scoreMoveReach(
    avgEdgeDist,
    minReach,
    idealReach,
    maxReach,
    intensity,
  );
  const crampedPenalty = (crampedMoves / moveCount) * 2.4;

  // Check global spacing across all non-start-pair hand holds (anti-clumping).
  const minClearanceTarget = minReach * 0.8;
  let closePairs = 0;
  for (let i = 0; i < sequence.length; i++) {
    for (let j = i + 1; j < sequence.length; j++) {
      if (i === 0 && j === 1 && startCount === 2) continue;
      const eDist = measureReach(sequence[i], sequence[j], aspect).edgeDist;
      if (eDist < minClearanceTarget) {
        closePairs++;
      }
    }
  }
  const clumpPenalty = closePairs * 0.7;

  // Reward having a genuine crux (hard hold + big move) on mid/hard problems.
  const maxHoldDiff = Math.max(...diffs);
  const maxMoveEdge = moveEdgeDists.length > 0 ? Math.max(...moveEdgeDists) : 0;
  const cruxHoldBonus =
    intensity >= 0.45 && maxHoldDiff >= Math.min(5, targetDiff + 0.15)
      ? 0.55 * intensity
      : 0;
  const cruxMoveBonus =
    intensity >= 0.45 && maxMoveEdge >= idealReach * 1.05
      ? 0.55 * intensity
      : 0;

  // Move count proximity
  const actualMoves = sequence.length - startCount;
  const moveDelta = Math.abs(actualMoves - targetMoves);
  const moveCountFit = 1 - Math.min(1.5, moveDelta / Math.max(2, targetMoves));

  // Flow & horizontal variety
  const xsH = sequence.map((h) => h.x * aspect);
  const spanH = Math.max(...xsH) - Math.min(...xsH);
  const spanBonus = isTraverse
    ? clamp(spanH / 0.5, 0, 1) * 0.6
    : clamp(spanH / 0.32, 0, 1) * 0.65;
  const lateralRatio = lateralMoves / moveCount;
  const flowScore =
    lateralRatio * 0.7 - consecutiveVertical * 0.55 - backtrackingMoves * 0.5;

  // In boulders (where only 1-2 base footholds are marked), climbing upward
  // relies on reusing earlier hand holds as feet. Penalize moves that drift
  // horizontally past any lower hold in the sequence (forcing campus/barn-door
  // moves), especially on lower grades.
  let unsupportedPenalty = 0;
  if (!isTraverse) {
    const maxSupportDxH = 0.18 + intensity * 0.14;
    let unsupportedMoves = 0;
    for (let i = firstMoveIdx; i < sequence.length; i++) {
      const hold = sequence[i];
      let minLowerDxH = Number.POSITIVE_INFINITY;
      for (let j = 0; j < i; j++) {
        const prev = sequence[j];
        if (prev.y >= hold.y + 0.03) {
          const dxH = Math.abs((hold.x - prev.x) * aspect);
          if (dxH < minLowerDxH) minLowerDxH = dxH;
        }
      }
      if (minLowerDxH > maxSupportDxH) {
        unsupportedMoves++;
      }
    }
    const perMoveWeight = 2.6 - intensity * 1.0;
    unsupportedPenalty = unsupportedMoves * perMoveWeight;
  }

  return (
    avgDiffScore * 2.6 -
    mismatchPenalty +
    avgReachScore * 2.2 -
    crampedPenalty -
    clumpPenalty +
    cruxHoldBonus +
    cruxMoveBonus +
    moveCountFit * 0.8 +
    spanBonus +
    flowScore -
    unsupportedPenalty
  );
}

function pickBoulderFlowStyle(
  rng: () => number,
  intensity: number,
): BoulderFlowStyle {
  const r = rng();
  // On easy grades, keep boulders inside a well-supported climbing corridor
  // (alternating left/right or gentle S-curve) instead of long one-way
  // horizontal drifts that leave the climber without feet underneath.
  if (intensity < 0.35) {
    return r < 0.65 ? 'athletic-alternating' : 's-curve';
  }
  if (r < 0.25) return 'diagonal-right';
  if (r < 0.5) return 'diagonal-left';
  if (r < 0.78) return 's-curve';
  return 'athletic-alternating';
}

function buildBoulderSequence(
  handHolds: DetectedHold[],
  allHolds: DetectedHold[],
  targetGrade: number,
  targetMoves: number,
  usageCount: Map<string, number>,
  rng: () => number,
  aspect = DEFAULT_ASPECT_RATIO,
): SequenceCandidateResult | null {
  if (handHolds.length < 3) return null;

  const targetDiff = gradeToDifficultyTarget(targetGrade);
  const intensity = difficultyIntensity(targetDiff);
  const minReach = minHandReach(targetDiff);
  const idealReach = idealHandReach(targetDiff);
  const maxReach = maxHandReach(targetDiff);
  const seqClearance = minReach * 0.85;

  const topY = Math.min(...handHolds.map((h) => h.y));
  const topBandY = topY + TOP_BAND_TOLERANCE;
  const topTargetY = topY + 0.05;
  const minCompletedDepth = Math.min(3, targetMoves);
  const minDesiredBeforeTop = Math.min(
    Math.max(minCompletedDepth, targetMoves - 1),
    Math.max(minCompletedDepth, handHolds.length - 2),
  );
  // A small buffer lets routes that wander sideways still top out instead of
  // stopping half-way up the wall.
  const maxSteps = targetMoves + 3;

  const avgVerticalRadius =
    handHolds.reduce(
      (sum, h) => sum + Math.max(0.003, Math.min(0.05, (h.h || 0) * 0.5)),
      0,
    ) / handHolds.length;
  const maxCenterStepY = maxReach + avgVerticalRadius * 2 + 0.005;

  // Precompute minimum hops to reach the top band via a single reverse BFS.
  // Checking reachability in the inner candidate loop becomes O(1) instead of
  // running a fresh BFS per candidate hold.
  const computeMinHopsToTop = (reachLimit: number): Map<string, number> => {
    const hops = new Map<string, number>();
    let frontier: DetectedHold[] = [];
    for (const h of handHolds) {
      if (h.y <= topBandY) {
        hops.set(h.id, 0);
        frontier.push(h);
      }
    }
    let distHops = 0;
    while (frontier.length > 0 && distHops < maxSteps) {
      distHops++;
      const nextFrontier: DetectedHold[] = [];
      for (const to of frontier) {
        for (const from of handHolds) {
          if (hops.has(from.id)) continue;
          if (from.y - to.y < -0.045) continue;
          const reach = measureReach(from, to, aspect);
          if (reach.edgeDist > reachLimit) continue;
          hops.set(from.id, distHops);
          nextFrontier.push(from);
        }
      }
      frontier = nextFrontier;
    }
    return hops;
  };

  const minHopsStrict = computeMinHopsToTop(maxReach);
  let minHopsFallback: Map<string, number> | null = null;
  const getMinHopsMap = (reachLimit: number): Map<string, number> => {
    if (reachLimit <= maxReach + 1e-6) return minHopsStrict;
    if (!minHopsFallback) {
      minHopsFallback = computeMinHopsToTop(reachLimit);
    }
    return minHopsFallback;
  };

  const flowStyle = pickBoulderFlowStyle(rng, intensity);
  const initialFlowDir =
    flowStyle === 'diagonal-right'
      ? 1
      : flowStyle === 'diagonal-left'
        ? -1
        : rng() < 0.5
          ? 1
          : -1;

  const sortedByY = [...handHolds].sort((a, b) => b.y - a.y);
  const lowerPool = sortedByY.filter((h) => h.y >= 0.52);
  const startPool =
    lowerPool.length >= 2
      ? lowerPool
      : sortedByY.slice(0, Math.max(2, Math.ceil(sortedByY.length * 0.4)));

  // Starts too high on the wall cannot reach the top within the move budget.
  const reachableStartPool = startPool.filter((h) => {
    const hops = minHopsStrict.get(h.id);
    return (
      h.y - topBandY <= maxSteps * maxCenterStepY + 1e-6 &&
      hops !== undefined &&
      hops <= maxSteps
    );
  });
  const effectiveStartPool =
    reachableStartPool.length > 0 ? reachableStartPool : startPool;

  const startTargetDiff = clamp(targetDiff - (0.35 - intensity * 0.2), 1, 5);
  const startScored = effectiveStartPool.map((h) => {
    // Prefer starting with room on the wall in the chosen flow direction
    let roomBonus = 0;
    if (flowStyle === 'diagonal-right') {
      roomBonus = h.x <= 0.65 ? 0.35 : -0.3;
    } else if (flowStyle === 'diagonal-left') {
      roomBonus = h.x >= 0.35 ? 0.35 : -0.3;
    } else {
      roomBonus = h.x >= 0.2 && h.x <= 0.8 ? 0.25 : 0;
    }
    return {
      item: h,
      score:
        scoreHoldDifficulty(getEffectiveHoldDifficulty(h), startTargetDiff) *
          1.7 -
        (usageCount.get(h.id) ?? 0) * 0.3 +
        (h.y >= 0.6 && h.y <= 0.86 ? 0.35 : 0) +
        roomBonus +
        rng() * 0.28,
    };
  });
  const firstStart = pickWeightedTop(startScored, rng, 5, 0.45);
  if (!firstStart) return null;

  const sequence: DetectedHold[] = [firstStart];
  const usedIds = new Set<string>([firstStart.id]);

  // Optionally add a second start hold, like a real two-hand sit/standing start.
  let startCount = 1;
  let lastDxH = 0;
  if (rng() < 0.62 && targetMoves >= 4) {
    const partnerPool = handHolds
      .filter((h) => {
        if (h.id === firstStart.id) return false;
        // Keep raw spread <= 0.115 so two-hand starts are always realistic
        if (dist(firstStart, h) > 0.115) return false;
        const reach = measureReach(firstStart, h, aspect);
        if (reach.centerDist < MIN_HAND_CENTER_CLEARANCE) return false;
        if (reach.edgeDist < 0.015 || reach.edgeDist > maxReach) return false;
        if (Math.abs(reach.dxH) < 0.025 || Math.abs(reach.dxH) > 0.11) {
          return false;
        }
        return Math.abs(reach.dyH) <= 0.06;
      })
      .map((h) => {
        const reach = measureReach(firstStart, h, aspect);
        const idealStartSpan = 0.055 + intensity * 0.035;
        const spanFit = 1 - Math.abs(reach.centerDist - idealStartSpan) / 0.06;
        return {
          item: h,
          score:
            scoreHoldDifficulty(
              getEffectiveHoldDifficulty(h),
              startTargetDiff,
            ) *
              1.5 +
            spanFit * 0.5 -
            (usageCount.get(h.id) ?? 0) * 0.25 +
            rng() * 0.14,
        };
      });
    const partner = pickWeightedTop(partnerPool, rng, 3, 0.3);
    if (partner) {
      sequence.push(partner);
      usedIds.add(partner.id);
      startCount = 2;
      lastDxH = (partner.x - firstStart.x) * aspect;
    }
  }

  let flowDir = initialFlowDir;
  let sCurveFlipped = false;
  const startCenterXH =
    sequence.reduce((sum, h) => sum + h.x * aspect, 0) / sequence.length;
  const maxCorridorHalfW = 0.17 + intensity * 0.23;
  const maxFootSupportDxH = 0.18 + intensity * 0.14;

  while (sequence.length - startCount < maxSteps) {
    const movesDone = sequence.length - startCount;
    const cur = sequence[sequence.length - 1];
    if (movesDone >= minCompletedDepth && cur.y <= topBandY) {
      break;
    }
    const stepsLeft = maxSteps - movesDone;
    const remainingIdeal = Math.max(1, targetMoves - movesDone);
    const idealStepDy = Math.max(0.02, (cur.y - topTargetY) / remainingIdeal);
    const progress = movesDone / Math.max(1, targetMoves);
    const isCruxZone = progress >= 0.3 && progress <= 0.78;

    // Flip direction mid-route on S-curves or if approaching a wall edge
    if (flowStyle === 's-curve' && !sCurveFlipped && progress >= 0.45) {
      flowDir = -flowDir;
      sCurveFlipped = true;
    } else if (
      (flowDir === 1 && cur.x > 0.82) ||
      (flowDir === -1 && cur.x < 0.18)
    ) {
      flowDir = -flowDir;
    }

    const desiredStepDiff = isCruxZone
      ? clamp(targetDiff + 0.4 * intensity, 1, 5)
      : targetDiff;
    const stepIdealReach = clamp(
      Math.max(
        idealReach * (isCruxZone ? 1 + 0.14 * intensity : 1),
        idealStepDy * 1.05,
      ),
      minReach,
      maxReach * 0.96,
    );
    const stepMinReach = isCruxZone
      ? clamp(minReach * (1 + 0.1 * intensity), minReach, stepIdealReach * 0.9)
      : minReach;

    const collectCandidates = (
      reachLimit: number,
      enforceTopReachable: boolean,
    ): { item: DetectedHold; score: number }[] => {
      const result: { item: DetectedHold; score: number }[] = [];
      const prevHold =
        sequence.length >= 2 ? sequence[sequence.length - 2] : null;
      const hopsMap = enforceTopReachable ? getMinHopsMap(reachLimit) : null;

      for (const hold of handHolds) {
        if (usedIds.has(hold.id)) continue;
        const reach = measureReach(cur, hold, aspect);
        if (reach.centerDist < MIN_HAND_CENTER_CLEARANCE) continue;
        if (reach.edgeDist > reachLimit) continue;

        // Avoid placing any hold right on top of an earlier hold in the route
        let minSeqCenterDist = reach.centerDist;
        let minSeqEdgeDist = reach.edgeDist;
        for (let i = 0; i < sequence.length - 1; i++) {
          const prevReach = measureReach(sequence[i], hold, aspect);
          if (prevReach.centerDist < minSeqCenterDist) {
            minSeqCenterDist = prevReach.centerDist;
          }
          if (prevReach.edgeDist < minSeqEdgeDist) {
            minSeqEdgeDist = prevReach.edgeDist;
          }
        }
        if (minSeqCenterDist < MIN_HAND_CENTER_CLEARANCE) continue;

        const dyUp = cur.y - hold.y;
        // On easy grades, require steady upward progress so boulders never turn
        // into horizontal campus traverses without feet underneath.
        const minAllowedDyUp = intensity < 0.35 ? 0.015 : -0.045;
        if (dyUp < minAllowedDyUp) continue;
        if (dyUp < -0.015 && Math.abs(reach.dxH) < 0.06) continue;

        if (enforceTopReachable && hopsMap) {
          if (
            stepsLeft > 1 &&
            hold.y - topBandY > (stepsLeft - 1) * maxCenterStepY + 1e-6
          ) {
            continue;
          }
          const minHopsFromHold = hopsMap.get(hold.id);
          if (
            stepsLeft > 1 &&
            (minHopsFromHold === undefined || minHopsFromHold > stepsLeft - 1)
          ) {
            continue;
          }
          if (stepsLeft <= 1 && hold.y > topBandY) continue;
        }

        const holdDiff = getEffectiveHoldDifficulty(hold);
        const stepTargetDiff =
          hold.y <= topBandY
            ? clamp(targetDiff - (0.2 - intensity * 0.15), 1, 5)
            : desiredStepDiff;
        const diffScore = scoreHoldDifficulty(holdDiff, stepTargetDiff);
        const reachScore = scoreMoveReach(
          reach.edgeDist,
          stepMinReach,
          stepIdealReach,
          reachLimit,
          intensity,
        );

        // Global spacing penalty if hold crowds an earlier hold in the sequence
        const clumpPenalty =
          minSeqEdgeDist < seqClearance
            ? -1.55 * (1 - minSeqEdgeDist / Math.max(0.01, seqClearance))
            : 0;

        // Prevent pointless bouncing right back over the previous hand
        let backtrackPenalty = 0;
        if (prevHold) {
          const distToPrev = measureReach(prevHold, hold, aspect).edgeDist;
          if (distToPrev < stepMinReach * 0.85) {
            backtrackPenalty =
              -1.15 * (1 - distToPrev / Math.max(0.01, stepMinReach * 0.85));
          }
        }

        const progressFit =
          1 - Math.min(1, Math.abs(dyUp - idealStepDy) / (reachLimit + 0.07));

        // Climbing choreography: flow & natural left/right lateral movement
        const dxH = reach.dxH;
        const absDxH = Math.abs(dxH);
        const verticalish = absDxH < 0.032;
        const stackedPenalty = verticalish
          ? Math.abs(lastDxH) < 0.032
            ? -1.65
            : -0.75
          : absDxH >= 0.045 + intensity * 0.03
            ? 0.35
            : 0.12;

        let flowBonus = 0;
        if (flowStyle === 'athletic-alternating') {
          if (Math.abs(lastDxH) >= 0.025) {
            const flipped = Math.sign(dxH) !== Math.sign(lastDxH);
            flowBonus = flipped && absDxH >= 0.045 ? 0.55 : -0.1;
          } else {
            flowBonus = absDxH >= 0.05 ? 0.3 : 0;
          }
          // Subtle overall drift so alternating moves still carve across the wall
          if (dxH * flowDir > 0.03) flowBonus += 0.15;
        } else {
          // Diagonal or S-curve: reward moving in flowDir, with occasional counter-step/cross
          const alongFlow = dxH * flowDir;
          if (alongFlow >= 0.035) {
            flowBonus = 0.52;
          } else if (alongFlow <= -0.045 && dyUp >= 0.05) {
            // Clean upward counter-step / hand alternation
            flowBonus = 0.2;
          } else if (alongFlow < -0.02 && dyUp < 0.03) {
            flowBonus = -0.35;
          }
        }

        const columnRevisits = sequence.filter(
          (prev) => Math.abs((prev.x - hold.x) * aspect) < 0.035,
        ).length;
        const columnPenalty = Math.min(0.65, columnRevisits * 0.14);

        // Foot-support check: ensure there is at least one earlier hold below
        // this move that the climber can stand on without barn-dooring/campusing.
        let minLowerSupportDxH = Number.POSITIVE_INFINITY;
        for (const prev of sequence) {
          if (prev.y >= hold.y + 0.03) {
            const dH = Math.abs((hold.x - prev.x) * aspect);
            if (dH < minLowerSupportDxH) minLowerSupportDxH = dH;
          }
        }
        const footSupportPenalty =
          minLowerSupportDxH > maxFootSupportDxH
            ? -(3.2 - intensity * 1.2) *
              Math.min(1.5, (minLowerSupportDxH - maxFootSupportDxH) / 0.1)
            : 0;

        // Keep boulders from drifting endlessly to one side of their base feet.
        const corridorOffset = Math.abs(hold.x * aspect - startCenterXH);
        const corridorPenalty =
          corridorOffset > maxCorridorHalfW
            ? -(2.4 - intensity * 0.9) *
              Math.min(1.5, (corridorOffset - maxCorridorHalfW) / 0.12)
            : 0;

        // Avoid consecutive same-direction horizontal drift with little upward gain.
        const consecutiveSideDriftPenalty =
          dxH * lastDxH > 0 && Math.abs(dxH) >= 0.06 && dyUp < 0.045
            ? -(1.1 - intensity * 0.45)
            : 0;

        // Top-out timing: avoid ending way too early on tiny 3-move shortcuts,
        // and finish cleanly when near targetMoves.
        let topScore = 0;
        if (hold.y <= topBandY) {
          if (movesDone + 1 < minDesiredBeforeTop) {
            topScore = -0.95;
          } else if (movesDone + 1 >= targetMoves - 1) {
            topScore = reach.edgeDist >= stepMinReach * 0.8 ? 0.75 : 0.25;
          } else {
            topScore = 0.25;
          }
        }
        const urgencyBonus = stepsLeft <= 2 && hold.y <= topBandY ? 0.9 : 0;
        const behindSchedule =
          hold.y > topBandY &&
          cur.y - topTargetY > Math.max(1, stepsLeft) * 0.045;
        const urgency =
          behindSchedule && dyUp < 0.025
            ? -Math.min(0.65, (0.025 - dyUp) * 9)
            : 0;

        const diversityPenalty = (usageCount.get(hold.id) ?? 0) * 0.2;
        const irregularity = rng() * 0.24;

        result.push({
          item: hold,
          score:
            diffScore * 1.9 +
            reachScore * 1.55 +
            progressFit * 0.95 +
            clumpPenalty +
            backtrackPenalty +
            stackedPenalty +
            flowBonus +
            footSupportPenalty +
            corridorPenalty +
            consecutiveSideDriftPenalty -
            columnPenalty +
            topScore +
            urgencyBonus +
            urgency -
            diversityPenalty +
            irregularity,
        });
      }
      return result;
    };

    let candidates = collectCandidates(maxReach, true);
    // Graceful fallback on very sparse walls where gaps exceed strict maxReach
    if (candidates.length === 0) {
      candidates = collectCandidates(maxReach * 1.38, true);
    }
    if (candidates.length === 0) {
      candidates = collectCandidates(maxReach * 1.38, false);
    }

    const next = pickWeightedTop(candidates, rng, 3, 0.36);
    if (!next) break;
    sequence.push(next);
    usedIds.add(next.id);
    lastDxH = (next.x - cur.x) * aspect;
  }

  if (sequence.length < minCompletedDepth) return null;

  const quality = scoreCompleteSequence(
    sequence,
    startCount,
    targetDiff,
    targetMoves,
    false,
    aspect,
  );

  const feet = selectFootHolds(
    sequence,
    allHolds,
    targetDiff,
    rng,
    false,
    aspect,
    startCount,
  );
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
  for (const foot of feet) {
    points.push({ x: foot.x, y: foot.y, state: 'foot' });
  }
  return { points, quality };
}

function buildTraverseSequence(
  handHolds: DetectedHold[],
  allHolds: DetectedHold[],
  targetGrade: number,
  targetMoves: number,
  usageCount: Map<string, number>,
  rng: () => number,
  aspect = DEFAULT_ASPECT_RATIO,
): SequenceCandidateResult | null {
  if (handHolds.length < 5) return null;

  const targetDiff = gradeToDifficultyTarget(targetGrade);
  const intensity = difficultyIntensity(targetDiff);
  const minReach = minHandReach(targetDiff);
  const idealReach = idealHandReach(targetDiff);
  const maxReach = maxHandReach(targetDiff);
  const seqClearance = minReach * 0.8;
  const dir = rng() < 0.5 ? 1 : -1; // +1 = left-to-right, -1 = right-to-left

  // Keep traverse hands high enough on the wall so a climber's body and feet
  // fit comfortably below them without scraping the floor. Traverses move
  // left/right with a directional preference, but can also go up and down.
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
  const startFraction = aspect > 1.8 ? 0.45 : 0.28;
  const startPool = sortedByX.slice(
    0,
    Math.max(3, Math.ceil(sortedByX.length * startFraction)),
  );
  const first = pickWeightedTop(
    startPool.map((h) => ({
      item: h,
      score:
        scoreHoldDifficulty(getEffectiveHoldDifficulty(h), targetDiff) * 1.6 -
        (usageCount.get(h.id) ?? 0) * 0.25 +
        rng() * 0.24,
    })),
    rng,
    5,
    0.4,
  );
  if (!first) return null;

  const sequence: DetectedHold[] = [first];
  const usedIds = new Set<string>([first.id]);
  let currentDir = dir;
  let bounced = false;
  let bounceOffsetY = 0;

  while (sequence.length - 1 < targetMoves) {
    const cur = sequence[sequence.length - 1];
    const movesDone = sequence.length - 1;
    const remaining = targetMoves - movesDone;
    const progress = movesDone / Math.max(1, targetMoves);
    const isCruxZone = progress >= 0.32 && progress <= 0.76;

    // If we reach the far edge with moves still remaining, turn around and
    // shift vertically so the return leg stays cleanly separated.
    if (
      (currentDir === 1 && cur.x > 0.85) ||
      (currentDir === -1 && cur.x < 0.15)
    ) {
      currentDir = -currentDir;
      bounced = true;
      bounceOffsetY = cur.y > 0.36 ? -0.12 : 0.12;
    }

    const targetEndX = currentDir === 1 ? 0.92 : 0.08;
    const remainingX = Math.max(
      0.06 * aspect,
      (targetEndX - cur.x) * currentDir * aspect,
    );
    const desiredStepDiff = isCruxZone
      ? clamp(targetDiff + 0.35 * intensity, 1, 5)
      : targetDiff;
    const stepIdealReach = clamp(
      idealReach * (isCruxZone ? 1 + 0.12 * intensity : 1),
      minReach,
      maxReach * 0.96,
    );
    const idealStepDx = clamp(
      Math.max(stepIdealReach * 0.82, remainingX / Math.max(1, remaining)),
      minReach * 0.75,
      maxReach * 0.92,
    );
    const maxVerticalDelta = 0.12 + intensity * 0.07;

    const collectCandidates = (
      reachLimit: number,
    ): { item: DetectedHold; score: number }[] => {
      const result: { item: DetectedHold; score: number }[] = [];
      for (const h of usable) {
        if (usedIds.has(h.id)) continue;
        const reach = measureReach(cur, h, aspect);
        if (reach.centerDist < MIN_HAND_CENTER_CLEARANCE) continue;
        if (reach.edgeDist > reachLimit) continue;

        // Avoid finishing right on top of the start hold
        if (remaining === 1 && dist(h, first) < 0.2) continue;

        let minSeqCenterDist = reach.centerDist;
        let minSeqEdgeDist = reach.edgeDist;
        for (let i = 0; i < sequence.length - 1; i++) {
          const prevReach = measureReach(sequence[i], h, aspect);
          if (prevReach.centerDist < minSeqCenterDist) {
            minSeqCenterDist = prevReach.centerDist;
          }
          if (prevReach.edgeDist < minSeqEdgeDist) {
            minSeqEdgeDist = prevReach.edgeDist;
          }
        }
        if (minSeqCenterDist < MIN_HAND_CENTER_CLEARANCE) continue;

        const lateral = reach.dxH * currentDir;
        const dyUp = cur.y - h.y; // positive = moving up
        if (lateral < -0.04) continue;
        if (Math.abs(dyUp) > maxVerticalDelta) continue;
        if (Math.abs(lateral) < 0.02 && Math.abs(dyUp) < 0.025) continue;

        const diffScore = scoreHoldDifficulty(
          getEffectiveHoldDifficulty(h),
          desiredStepDiff,
        );
        const reachScore = scoreMoveReach(
          reach.edgeDist,
          minReach,
          stepIdealReach,
          reachLimit,
          intensity,
        );
        const clumpPenalty =
          minSeqEdgeDist < seqClearance
            ? -1.4 * (1 - minSeqEdgeDist / Math.max(0.01, seqClearance))
            : 0;

        const forwardFit =
          1 - Math.abs(lateral - idealStepDx) / (reachLimit + 0.05);
        const directionBias = clamp(lateral / (reachLimit * 0.75), -1, 1);
        const desiredY = bounced
          ? clamp(cur.y + bounceOffsetY, 0.16, 0.56)
          : cur.y;
        const verticalFit = 1 - Math.abs(h.y - desiredY) / 0.2;
        const verticalVariety = Math.min(0.24, Math.abs(dyUp) * 1.8);
        const upwardBias =
          h.y > 0.16 && dyUp > 0.02
            ? Math.min(0.26, dyUp * 2.1)
            : dyUp < -0.02 && bounced && bounceOffsetY > 0
              ? 0.2
              : 0;
        const diversityPenalty = (usageCount.get(h.id) ?? 0) * 0.18;

        result.push({
          item: h,
          score:
            diffScore * 1.85 +
            reachScore * 1.45 +
            clumpPenalty +
            forwardFit * 0.65 +
            directionBias * 0.5 +
            verticalFit * 0.25 +
            verticalVariety +
            upwardBias -
            diversityPenalty +
            rng() * 0.22,
        });
      }
      return result;
    };

    let candidates = collectCandidates(maxReach);
    if (candidates.length === 0) {
      candidates = collectCandidates(maxReach * 1.35);
    }

    const next = pickWeightedTop(candidates, rng, 3, 0.36);
    if (!next) {
      // If no forward hold exists before hitting the edge, try turning around once
      if (!bounced && remaining > 1) {
        currentDir = -currentDir;
        bounced = true;
        bounceOffsetY = cur.y > 0.36 ? -0.12 : 0.12;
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

  const quality = scoreCompleteSequence(
    sequence,
    1,
    targetDiff,
    targetMoves,
    true,
    aspect,
  );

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
  return { points, quality };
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
    let bestCandidate: SequenceCandidateResult | null = null;
    let validFound = 0;
    const maxAttempts = 14;
    const targetCandidates = 4;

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
        (existing) => pathSimilarity(candidate.points, existing) > 0.7,
      );
      if (isDuplicate) continue;

      validFound++;
      if (!bestCandidate || candidate.quality > bestCandidate.quality) {
        bestCandidate = candidate;
      }
      if (validFound >= targetCandidates) break;
    }

    if (!bestCandidate) continue;
    const points = bestCandidate.points;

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
        type: job.isTraverse ? 'line' : 'circle',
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
  pathType?: 'circle' | 'line';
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

  let bestUnique: SequenceCandidateResult | null = null;
  let bestFallback: SequenceCandidateResult | null = null;
  let uniqueFound = 0;
  const maxAttempts = 28;
  const targetUniqueCandidates = 8;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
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

    if (!bestFallback || candidate.quality > bestFallback.quality) {
      bestFallback = candidate;
    }

    const isDuplicate = existingPointSets.some(
      (prev) => pathSimilarity(prev, candidate.points) > 0.72,
    );
    if (!isDuplicate) {
      uniqueFound++;
      if (!bestUnique || candidate.quality > bestUnique.quality) {
        bestUnique = candidate;
      }
      if (uniqueFound >= targetUniqueCandidates) break;
    }
  }

  const chosen = bestUnique ?? bestFallback;
  if (!chosen) return null;
  const points = chosen.points;

  const matchedHolds = points
    .map((pt) => holds.find((h) => dist(h, pt) < 0.005))
    .filter((h): h is DetectedHold => Boolean(h));

  const avgHoldDiameter =
    matchedHolds.length > 0
      ? matchedHolds.reduce((sum, h) => sum + (h.w + h.h) / 2, 0) /
        matchedHolds.length
      : 0.035;

  const pathWidth = Number(clamp(avgHoldDiameter / 7, 0.003, 0.012).toFixed(4));

  return {
    points,
    type: options.isTraverse ? 'line' : 'circle',
    width: pathWidth,
    isTraverse: options.isTraverse,
    color: getRouteColor(options.grade),
  };
}
