import { describe, expect, it } from 'vitest';

import {
  FeedbackSample,
  proposeCalibrationAdjustments,
} from './route-feedback-calibration.utils';

function sample(partial: Partial<FeedbackSample>): FeedbackSample {
  return {
    topoId: 'topo-1',
    generatorVersion: 'v3',
    targetGrade: 16,
    perceivedGrade: 16,
    feasibility: 'as_is',
    editRatio: 0,
    ...partial,
  };
}

describe('proposeCalibrationAdjustments', () => {
  it('proposes aiming softer when routes feel harder than labelled', () => {
    const samples = Array.from({ length: 6 }, () =>
      sample({ perceivedGrade: 18 }),
    );
    const [proposal] = proposeCalibrationAdjustments(samples);
    expect(proposal.gradeBias).toBeCloseTo(2);
    expect(proposal.proposedScaleAdjustment).toBeLessThan(1);
    expect(proposal.actionable).toBe(true);
  });

  it('is not actionable with too few votes', () => {
    const [proposal] = proposeCalibrationAdjustments([sample({})]);
    expect(proposal.actionable).toBe(false);
  });

  it('weighs heavily edited routes less', () => {
    const samples = [
      sample({ perceivedGrade: 16 }),
      sample({ perceivedGrade: 20, editRatio: 1 }),
    ];
    const [proposal] = proposeCalibrationAdjustments(samples);
    expect(proposal.gradeBias).toBeLessThan(1);
  });

  it('counts infeasible votes', () => {
    const samples = Array.from({ length: 5 }, () =>
      sample({ feasibility: 'not_feasible', perceivedGrade: null }),
    );
    const [proposal] = proposeCalibrationAdjustments(samples);
    expect(proposal.infeasibleShare).toBe(1);
    expect(proposal.proposedScaleAdjustment).toBeLessThan(1);
  });
});
