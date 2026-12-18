import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  automaticCalibrationScale,
  FeedbackSample,
  proposeCalibrationAdjustments,
  selectCalibrationScale,
} from './route-feedback-calibration.utils';

function sample(partial: Partial<FeedbackSample>): FeedbackSample {
  return {
    topoId: 'topo-1',
    generatorVersion: 'v3',
    targetGrade: 16,
    perceivedGrade: 16,
    feasibility: null,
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
      }),
    );
    expect(proposeCalibrationAdjustments(soft)[0].gradeBias).toBeLessThan(0);
    const hard = Array.from({ length: 6 }, () =>
      sample({
        source: 'ascent',
        perceivedGrade: null,
        sendStyle: 'attempt',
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

describe('grade-only feedback', () => {
  it('uses indicated grade minus target grade, also for attempt', () => {
    const samples = Array.from({ length: 6 }, () =>
      sample({ perceivedGrade: 18, sendStyle: 'attempt' }),
    );
    const [proposal] = proposeCalibrationAdjustments(samples);
    expect(proposal.gradeBias).toBeCloseTo(2);
    expect(proposal.infeasibleShare).toBe(0);
  });

  it('counts grades from ascents logged later against the target grade', () => {
    const samples = Array.from({ length: 6 }, () =>
      sample({ source: 'ascent', perceivedGrade: 14, sendStyle: 'rp' }),
    );
    const [proposal] = proposeCalibrationAdjustments(samples);
    expect(proposal.gradeBias).toBeCloseTo(-2);
    expect(proposal.proposedScaleAdjustment).toBeGreaterThan(1);
  });
});

describe('stratification, effective samples and version selection', () => {
  it('stratifies by route kind and grade band with rollups', () => {
    const samples = [
      ...Array.from({ length: 6 }, (_, i) =>
        sample({
          perceivedGrade: 18,
          routeId: `b-${i}`,
          userId: `u-${i}`,
          isTraverse: false,
        }),
      ),
      ...Array.from({ length: 6 }, (_, i) =>
        sample({
          perceivedGrade: 14,
          routeId: `t-${i}`,
          userId: `u-${i}`,
          isTraverse: true,
        }),
      ),
    ];
    const proposals = proposeCalibrationAdjustments(samples);
    const boulderMid = proposals.find(
      (p) => p.routeKind === 'boulder' && p.gradeBand === 'mid',
    );
    const traverseMid = proposals.find(
      (p) => p.routeKind === 'traverse' && p.gradeBand === 'mid',
    );
    const all = proposals.find(
      (p) => p.routeKind === 'all' && p.gradeBand === 'all',
    );
    expect(boulderMid?.gradeBias).toBeCloseTo(2);
    expect(traverseMid?.gradeBias).toBeCloseTo(-2);
    expect(all?.samples).toBe(12);
  });

  it('repeated rows from one route and user do not dominate', () => {
    const repeated = Array.from({ length: 10 }, () =>
      sample({ perceivedGrade: 20, routeId: 'same', userId: 'same' }),
    );
    const [proposal] = proposeCalibrationAdjustments(repeated).filter(
      (p) => p.routeKind === 'all' && p.gradeBand === 'all',
    );
    expect(proposal.effectiveSamples).toBeLessThan(1);
    expect(proposal.actionable).toBe(false);
    expect(proposal.distinctRoutes).toBe(1);
  });

  it('current version wins over a larger old group; old is half-inherited', () => {
    const entries = [
      {
        generatorVersion: 'old',
        routeKind: 'all' as const,
        gradeBand: 'all' as const,
        scaleAdjustment: 0.9,
        effectiveSamples: 500,
        updatedAt: '2026-12-01',
      },
      {
        generatorVersion: 'unknown',
        routeKind: 'all' as const,
        gradeBand: 'all' as const,
        scaleAdjustment: 0.82,
        effectiveSamples: 999,
        updatedAt: '2026-12-17',
      },
    ];
    expect(
      selectCalibrationScale(entries, {
        generatorVersion: 'current',
        isTraverse: false,
        grade: 16,
      }),
    ).toBeCloseTo(0.95);

    const withCurrent = [
      ...entries,
      {
        generatorVersion: 'current',
        routeKind: 'boulder' as const,
        gradeBand: 'mid' as const,
        scaleAdjustment: 1.05,
        effectiveSamples: 6,
        updatedAt: '2026-12-18',
      },
    ];
    expect(
      selectCalibrationScale(withCurrent, {
        generatorVersion: 'current',
        isTraverse: false,
        grade: 16,
      }),
    ).toBe(1.05);
  });

  it('SQL RPC mirrors the TS calibration constants and target grade', () => {
    const sql = readFileSync(
      'supabase/migrations/20261218133000_generated_route_grade_feedback.sql',
      'utf8',
    );
    expect(sql).toContain("generated_metadata ->> 'target_grade'");
    expect(sql).toContain('count(distinct');
    expect(sql).toContain('route_kind');
    expect(sql).toContain('grade_band');
    expect(sql).toContain('effective_samples');
    // Shrinkage denominator and step clamp match the TS constants.
    expect(sql).toContain('+ 5)');
    expect(sql).toContain('least(0.03');
  });
});
