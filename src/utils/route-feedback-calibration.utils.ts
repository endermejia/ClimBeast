import { CalibrationScaleEntry, RouteFeasibility, SendStyle } from '../models';

export type { CalibrationScaleEntry };

/**
 * Calibration aggregation, mirrored by the SQL RPC
 * refresh_indoor_generator_calibration (same constants and formulas; a
 * parity test guards the migration text). Samples are stratified by
 * generator version, route kind (boulder/traverse) and grade band, with
 * rollups, and shrunk towards neutral until enough effective samples from
 * distinct routes and users exist. Nobody reviews the adjustment: it is
 * applied automatically in small clamped steps.
 */

export type CalibrationRouteKind = 'boulder' | 'traverse' | 'all';
export type CalibrationGradeBand = 'easy' | 'mid' | 'hard' | 'all';

export interface FeedbackSample {
  topoId: string | null;
  generatorVersion: string | null;
  /** Grade the generator labelled the route with (metadata target grade). */
  targetGrade: number;
  /** Grade the tester perceived, null when they did not say. */
  perceivedGrade: number | null;
  /** Legacy votes only; new grade-only feedback leaves it null. */
  feasibility?: RouteFeasibility | null;
  /** Generated-to-final edit ratio 0..1; heavily edited routes weigh less. */
  editRatio: number;
  /** Where the signal came from: a validation vote or a plain ascent. */
  source?: 'feedback' | 'ascent';
  /** Result style (attempt = not sent). */
  sendStyle?: SendStyle | null;
  /** Attempts recorded on the ascent, when known. */
  attempts?: number | null;
  /** For effective-sample accounting: repeated rows must not dominate. */
  routeId?: string | null;
  userId?: string | null;
  isTraverse?: boolean;
}

export interface CalibrationProposal {
  topoId: string | null;
  generatorVersion: string | null;
  routeKind: CalibrationRouteKind;
  gradeBand: CalibrationGradeBand;
  /** Raw sample rows in the stratum. */
  samples: number;
  /** Weight after capping repeats per route/user. */
  effectiveSamples: number;
  distinctRoutes: number;
  distinctUsers: number;
  /** Weighted mean perceived minus target grade, in grade steps. */
  gradeBias: number;
  /** Share of legacy votes saying the route does not go as generated. */
  infeasibleShare: number;
  /**
   * Scale adjustment for this stratum, shrunk towards 1 by effective
   * samples, applied automatically once actionable.
   */
  proposedScaleAdjustment: number;
  /** False until enough effective, distinct samples exist. */
  actionable: boolean;
}

export const CALIBRATION_MIN_EFFECTIVE_SAMPLES = 5;
export const CALIBRATION_MIN_DISTINCT_ROUTES = 3;
export const CALIBRATION_SHRINKAGE_SAMPLES = 5;
export const CALIBRATION_MAX_STEP = 0.03;
export const CALIBRATION_SCALE_MIN = 0.82;
export const CALIBRATION_SCALE_MAX = 1.15;

export function calibrationGradeBand(
  targetGrade: number,
): Exclude<CalibrationGradeBand, 'all'> {
  if (targetGrade <= 15) return 'easy';
  if (targetGrade <= 21) return 'mid';
  return 'hard';
}

function sampleWeight(sample: FeedbackSample): number {
  // A route the setters reworked a lot says little about the generator.
  const editWeight = Math.max(0.1, 1 - Math.min(1, sample.editRatio) * 0.85);
  // A plain ascent is a weaker signal than an explicit validation vote.
  return editWeight * (sample.source === 'ascent' ? 0.7 : 1);
}

/**
 * Grade bias of one sample in grade steps. Explicit perceived grade wins;
 * otherwise the result style speaks: an onsight suggests the route was soft
 * for its grade, repeated attempts or no send suggest it was hard.
 */
export function sampleGradeBias(sample: FeedbackSample): number | null {
  if (sample.perceivedGrade !== null) {
    return sample.perceivedGrade - sample.targetGrade;
  }
  switch (sample.sendStyle) {
    case 'os':
      return -0.6;
    case 'f':
      return -0.3;
    case 'attempt':
      return 0.8;
    case 'rp': {
      const attempts = sample.attempts ?? 0;
      return attempts >= 5 ? 0.5 : attempts >= 3 ? 0.25 : 0;
    }
    default:
      return null;
  }
}

interface WeightedSample {
  sample: FeedbackSample;
  weight: number;
  bias: number | null;
  infeasible: boolean;
}

/**
 * Caps repeated rows: samples from the same route and user share one unit
 * of weight between them, and a single route's total weight grows only
 * with the square root of its sample count, so five ascents of one route
 * never equal five validated routes.
 */
function effectiveWeights(
  samples: readonly FeedbackSample[],
): WeightedSample[] {
  const routeUserCounts = new Map<string, number>();
  const routeCounts = new Map<string, number>();
  samples.forEach((sample, idx) => {
    const routeKey = sample.routeId ?? `row-${idx}`;
    const userKey = sample.userId ?? `row-${idx}`;
    routeUserCounts.set(
      `${routeKey}|${userKey}`,
      (routeUserCounts.get(`${routeKey}|${userKey}`) ?? 0) + 1,
    );
    routeCounts.set(routeKey, (routeCounts.get(routeKey) ?? 0) + 1);
  });
  return samples.map((sample, idx) => {
    const routeKey = sample.routeId ?? `row-${idx}`;
    const userKey = sample.userId ?? `row-${idx}`;
    const sameRouteUser = routeUserCounts.get(`${routeKey}|${userKey}`) ?? 1;
    const sameRoute = routeCounts.get(routeKey) ?? 1;
    return {
      sample,
      weight: sampleWeight(sample) / sameRouteUser / Math.sqrt(sameRoute),
      bias: sampleGradeBias(sample),
      infeasible:
        sample.feasibility === 'not_feasible' ||
        sample.feasibility === 'one_move_fails',
    };
  });
}

function strataOf(sample: FeedbackSample): {
  routeKind: CalibrationRouteKind;
  gradeBand: CalibrationGradeBand;
}[] {
  const kind: CalibrationRouteKind = sample.isTraverse ? 'traverse' : 'boulder';
  const band = calibrationGradeBand(sample.targetGrade);
  return [
    { routeKind: kind, gradeBand: band },
    { routeKind: kind, gradeBand: 'all' },
    { routeKind: 'all', gradeBand: band },
    { routeKind: 'all', gradeBand: 'all' },
  ];
}

/**
 * Aggregates validation feedback and later ascents into stratified scale
 * adjustments. Positive gradeBias means routes feel harder than labelled,
 * so the generator should aim softer (adjustment below 1).
 */
export function proposeCalibrationAdjustments(
  samples: readonly FeedbackSample[],
): CalibrationProposal[] {
  const groups = new Map<string, WeightedSample[]>();
  const meta = new Map<
    string,
    {
      topoId: string | null;
      generatorVersion: string | null;
      routeKind: CalibrationRouteKind;
      gradeBand: CalibrationGradeBand;
    }
  >();
  for (const weighted of effectiveWeights(samples)) {
    const { sample } = weighted;
    for (const stratum of strataOf(sample)) {
      const key = [
        sample.topoId ?? 'unknown',
        sample.generatorVersion ?? 'unknown',
        stratum.routeKind,
        stratum.gradeBand,
      ].join('|');
      const list = groups.get(key) ?? [];
      list.push(weighted);
      groups.set(key, list);
      meta.set(key, {
        topoId: sample.topoId,
        generatorVersion: sample.generatorVersion,
        ...stratum,
      });
    }
  }

  const proposals: CalibrationProposal[] = [];
  for (const [key, list] of groups) {
    const info = meta.get(key);
    if (!info) continue;
    let weightSum = 0;
    let biasWeightSum = 0;
    let biasSum = 0;
    let infeasibleWeight = 0;
    const routes = new Set<string>();
    const users = new Set<string>();
    for (const { sample, weight, bias, infeasible } of list) {
      weightSum += weight;
      if (bias !== null) {
        biasSum += bias * weight;
        biasWeightSum += weight;
      }
      if (infeasible) infeasibleWeight += weight;
      if (sample.routeId) routes.add(sample.routeId);
      if (sample.userId) users.add(sample.userId);
    }
    const gradeBias = biasWeightSum > 0 ? biasSum / biasWeightSum : 0;
    const infeasibleShare = weightSum > 0 ? infeasibleWeight / weightSum : 0;
    // One grade step of bias maps to roughly a 7% scale change, and a high
    // legacy infeasible share also pushes the generator softer.
    const raw =
      1 - gradeBias * 0.07 - Math.max(0, infeasibleShare - 0.25) * 0.12;
    // Shrinkage: thin strata stay near neutral however loud their bias is.
    const shrink = weightSum / (weightSum + CALIBRATION_SHRINKAGE_SAMPLES);
    const shrunk = 1 + (raw - 1) * shrink;
    proposals.push({
      ...info,
      samples: list.length,
      effectiveSamples: Number(weightSum.toFixed(3)),
      distinctRoutes: routes.size,
      distinctUsers: users.size,
      gradeBias: Number(gradeBias.toFixed(3)),
      infeasibleShare: Number(infeasibleShare.toFixed(3)),
      proposedScaleAdjustment: Number(
        Math.max(
          CALIBRATION_SCALE_MIN,
          Math.min(CALIBRATION_SCALE_MAX, shrunk),
        ).toFixed(3),
      ),
      actionable:
        weightSum >= CALIBRATION_MIN_EFFECTIVE_SAMPLES &&
        (routes.size === 0 || routes.size >= CALIBRATION_MIN_DISTINCT_ROUTES),
    });
  }
  return proposals.sort((a, b) => b.effectiveSamples - a.effectiveSamples);
}

/**
 * The adjustment actually applied, automatically and without admin review:
 * nothing until the stratum is actionable, then small clamped steps from
 * the previous value so one batch of votes can never swing the scale.
 */
export function automaticCalibrationScale(
  proposal: CalibrationProposal,
  previousScale: number | null | undefined,
): number {
  const previous = Math.max(
    CALIBRATION_SCALE_MIN,
    Math.min(CALIBRATION_SCALE_MAX, previousScale ?? 1),
  );
  if (!proposal.actionable) return previous;
  const step = Math.max(
    -CALIBRATION_MAX_STEP,
    Math.min(CALIBRATION_MAX_STEP, proposal.proposedScaleAdjustment - previous),
  );
  return Number((previous + step).toFixed(3));
}

/**
 * Picks the calibration scale for one generation request from stored rows.
 * The current generator version wins, most specific stratum first; a
 * previous version is inherited only partially (half its deviation from
 * neutral) and unknown-version rows never drive the current generator, so
 * old data cannot outvote the current version by sheer volume.
 */
export function selectCalibrationScale(
  entries: readonly CalibrationScaleEntry[],
  request: {
    generatorVersion: string;
    isTraverse: boolean;
    grade: number;
  },
): number | null {
  const kind: CalibrationRouteKind = request.isTraverse
    ? 'traverse'
    : 'boulder';
  const band = calibrationGradeBand(request.grade);
  const preference: [CalibrationRouteKind, CalibrationGradeBand][] = [
    [kind, band],
    [kind, 'all'],
    ['all', band],
    ['all', 'all'],
  ];
  for (const [routeKind, gradeBand] of preference) {
    const entry = entries.find(
      (e) =>
        e.generatorVersion === request.generatorVersion &&
        e.routeKind === routeKind &&
        e.gradeBand === gradeBand,
    );
    if (entry) return entry.scaleAdjustment;
  }
  const previous = entries
    .filter(
      (e) =>
        e.generatorVersion !== request.generatorVersion &&
        e.generatorVersion !== 'unknown' &&
        e.routeKind === 'all' &&
        e.gradeBand === 'all',
    )
    .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))[0];
  if (!previous) return null;
  return Number((1 + (previous.scaleAdjustment - 1) * 0.5).toFixed(3));
}
