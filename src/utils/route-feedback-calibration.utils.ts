import { RouteFeasibility, SendStyle } from '../models';

export interface FeedbackSample {
  topoId: string | null;
  generatorVersion: string | null;
  /** Grade the generator labelled the route with. */
  targetGrade: number;
  /** Grade the tester perceived, null when they did not say. */
  perceivedGrade: number | null;
  feasibility: RouteFeasibility;
  /** Generated-to-final edit ratio 0..1; heavily edited routes weigh less. */
  editRatio: number;
  /** Where the signal came from: a validation vote or a plain ascent. */
  source?: 'feedback' | 'ascent';
  /** Send style when the sample is an ascent (attempt = not sent). */
  sendStyle?: SendStyle | 'attempt' | null;
  /** Attempts recorded on the ascent, when known. */
  attempts?: number | null;
}

export interface CalibrationProposal {
  topoId: string | null;
  generatorVersion: string | null;
  samples: number;
  /** Weighted mean perceived minus target grade, in grade steps. */
  gradeBias: number;
  /** Share of votes saying the route does not go as generated. */
  infeasibleShare: number;
  /**
   * Multiplicative adjustment to the difficulty scale for this
   * wall/version, applied automatically once actionable.
   */
  proposedScaleAdjustment: number;
  /** False until enough independent votes exist to trust the proposal. */
  actionable: boolean;
}

const MIN_ACTIONABLE_SAMPLES = 5;

function sampleWeight(sample: FeedbackSample): number {
  // A route the setters reworked a lot says little about the generator.
  const editWeight = Math.max(0.1, 1 - Math.min(1, sample.editRatio) * 0.85);
  // A plain ascent is a weaker signal than an explicit validation vote.
  return editWeight * (sample.source === 'ascent' ? 0.7 : 1);
}

/**
 * Grade bias of one sample in grade steps. Explicit perceived grade wins;
 * otherwise the send style speaks: an onsight suggests the route was soft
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

/**
 * Aggregates validation feedback and ascents by wall and generator version
 * into a scale adjustment. Positive gradeBias means routes feel harder than
 * labelled, so the generator should aim softer (adjustment below 1).
 */
export function proposeCalibrationAdjustments(
  samples: readonly FeedbackSample[],
): CalibrationProposal[] {
  const groups = new Map<string, FeedbackSample[]>();
  for (const sample of samples) {
    const key = `${sample.topoId ?? 'unknown'}|${sample.generatorVersion ?? 'unknown'}`;
    const list = groups.get(key) ?? [];
    list.push(sample);
    groups.set(key, list);
  }

  const proposals: CalibrationProposal[] = [];
  for (const list of groups.values()) {
    let weightSum = 0;
    let biasSum = 0;
    let infeasibleWeight = 0;
    for (const sample of list) {
      const weight = sampleWeight(sample);
      weightSum += weight;
      const bias = sampleGradeBias(sample);
      if (bias !== null) biasSum += bias * weight;
      if (
        sample.feasibility === 'not_feasible' ||
        sample.feasibility === 'one_move_fails'
      ) {
        infeasibleWeight += weight;
      }
    }
    const gradeBias = weightSum > 0 ? biasSum / weightSum : 0;
    const infeasibleShare = weightSum > 0 ? infeasibleWeight / weightSum : 0;
    // One grade step of bias maps to roughly a 7% scale change, and a high
    // infeasible share also pushes the generator softer. Clamped so a
    // single wall can never swing the scale wildly.
    const raw =
      1 - gradeBias * 0.07 - Math.max(0, infeasibleShare - 0.25) * 0.12;
    proposals.push({
      topoId: list[0].topoId,
      generatorVersion: list[0].generatorVersion,
      samples: list.length,
      gradeBias: Number(gradeBias.toFixed(3)),
      infeasibleShare: Number(infeasibleShare.toFixed(3)),
      proposedScaleAdjustment: Number(
        Math.max(0.82, Math.min(1.15, raw)).toFixed(3),
      ),
      actionable: list.length >= MIN_ACTIONABLE_SAMPLES,
    });
  }
  return proposals.sort((a, b) => b.samples - a.samples);
}

/**
 * The adjustment actually applied, automatically and without admin review:
 * nothing until enough samples exist, then small clamped steps from the
 * previous value so one batch of votes can never swing the scale.
 */
export function automaticCalibrationScale(
  proposal: CalibrationProposal,
  previousScale: number | null | undefined,
): number {
  const previous = Math.max(0.82, Math.min(1.15, previousScale ?? 1));
  if (!proposal.actionable) return previous;
  const step = Math.max(
    -0.03,
    Math.min(0.03, proposal.proposedScaleAdjustment - previous),
  );
  return Number((previous + step).toFixed(3));
}
