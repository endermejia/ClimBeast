import { describe, expect, it } from 'vitest';

import type { GeneratedRouteMetadata, TopoPath } from '../models';

import {
  footRuleHintChips,
  resolveFootRule,
  visiblePathPoints,
} from './foot-rule.utils';

const points = [
  { x: 0.4, y: 0.8, state: 'start' as const },
  { x: 0.45, y: 0.9, state: 'foot' as const },
  { x: 0.5, y: 0.2, state: 'top' as const },
];

function metadata(
  footRule: GeneratedRouteMetadata['foot_rule'],
  footTypes: string[] | null = null,
): GeneratedRouteMetadata {
  return {
    generator_version: 'test',
    target_grade: 16,
    estimated_difficulty: 2.5,
    cheat_beta_risk: 0,
    foot_rule: footRule,
    foot_types: footTypes,
    foot_colors: null,
    wall_angle_degrees: null,
    calibration_scale: null,
    generated_path: { points: [] },
  };
}

describe('resolveFootRule', () => {
  it('prefers the rule stored in the path over generated metadata', () => {
    const path: TopoPath = {
      points,
      foot_rule: 'campus',
      foot_types: null,
    };
    expect(resolveFootRule(path, metadata('type', ['small']))).toEqual({
      rule: 'campus',
      footTypes: [],
    });
  });

  it('falls back to generated metadata for older generated routes', () => {
    expect(
      resolveFootRule({ points }, metadata('type', ['wooden', '#3B82F6'])),
    ).toEqual({ rule: 'type', footTypes: ['wooden', '#3B82F6'] });
  });

  it('returns null when the route carries no rule', () => {
    expect(resolveFootRule({ points })).toBeNull();
    expect(resolveFootRule(null, null)).toBeNull();
  });
});

describe('visiblePathPoints', () => {
  it('hides stored feet for type, free and campus (existing data)', () => {
    for (const rule of ['type', 'free', 'campus'] as const) {
      const path: TopoPath = { points, foot_rule: rule };
      expect(visiblePathPoints(path).map((pt) => pt.state)).toEqual([
        'start',
        'top',
      ]);
    }
    // Same through metadata alone, as saved before this semantics.
    expect(
      visiblePathPoints({ points }, metadata('type', ['small'])),
    ).toHaveLength(2);
  });

  it('keeps feet for marked and for routes without a known rule', () => {
    expect(visiblePathPoints({ points, foot_rule: 'marked' })).toHaveLength(3);
    expect(visiblePathPoints({ points })).toHaveLength(3);
  });
});

describe('footRuleHintChips', () => {
  it('indicates free feet and campus, nothing for marked', () => {
    expect(footRuleHintChips({ rule: 'free', footTypes: [] })).toEqual([
      { labelKey: 'autoRoutes.footRule.free' },
    ]);
    expect(footRuleHintChips({ rule: 'campus', footTypes: [] })).toEqual([
      { labelKey: 'autoRoutes.footRule.campus' },
    ]);
    expect(footRuleHintChips({ rule: 'marked', footTypes: [] })).toEqual([]);
    expect(footRuleHintChips(null)).toEqual([]);
  });

  it('lists short labels with colour dots when delimiting by type', () => {
    expect(
      footRuleHintChips({
        rule: 'type',
        footTypes: ['wooden', '#3B82F6', 'small'],
      }),
    ).toEqual([
      { labelKey: 'autoRoutes.footRule.wooden' },
      { labelKey: 'autoRoutes.footOnly.blue', color: '#3B82F6' },
      { labelKey: 'autoRoutes.footRule.small' },
    ]);
  });
});
