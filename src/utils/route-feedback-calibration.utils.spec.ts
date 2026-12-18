import { describe, expect, it } from 'vitest';

import {
  automaticCalibrationScale,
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

describe('ascent samples and automatic adjustment', () => {
  it('reads onsights as soft and unsent attempts as hard', () => {
    const soft = Array.from({ length: 6 }, () =>
      sample({
        source: 'ascent',
        perceivedGrade: null,
        sendStyle: 'os',
        feasibility: 'as_is',
      }),
    );
    expect(proposeCalibrationAdjustments(soft)[0].gradeBias).toBeLessThan(0);
    const hard = Array.from({ length: 6 }, () =>
      sample({
        source: 'ascent',
        perceivedGrade: null,
        sendStyle: 'attempt',
        feasibility: 'as_is',
      }),
    );
    expect(proposeCalibrationAdjustments(hard)[0].gradeBias).toBeGreaterThan(0);
  });

  it('applies only small automatic steps once actionable', () => {
    const samples = Array.from({ length: 6 }, () =>
      sample({ perceivedGrade: 20 }),
    );
    const [proposal] = proposeCalibrationAdjustments(samples);
    expect(automaticCalibrationScale(proposal, 1)).toBe(0.97);
    const [few] = proposeCalibrationAdjustments([sample({})]);
    expect(automaticCalibrationScale(few, 1)).toBe(1);
  });
});
