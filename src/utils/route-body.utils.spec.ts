import { describe, expect, it } from 'vitest';

import { DetectedHold, TopoPoint } from '../models';

import {
  applyFootRuleToPoints,
  assignHands,
  detectCheatBeta,
  footRuleDifficultyDelta,
  planFootSequence,
  wallAngleDifficultyDelta,
} from './route-body.utils';

function hold(id: string, x: number, y: number, difficulty = 2): DetectedHold {
  return {
    id,
    x,
    y,
    w: 0.05,
    h: 0.05,
    confidence: 0.9,
    source: 'manual',
    role: 'both',
    difficulty,
  };
}

describe('assignHands', () => {
  it('alternates hands on a normal upward sequence', () => {
    const sequence = [
      hold('a', 0.4, 0.8),
      hold('b', 0.55, 0.78),
      hold('c', 0.42, 0.6),
      hold('d', 0.56, 0.42),
      hold('e', 0.48, 0.2),
    ];
    const result = assignHands(sequence, 2);
    expect(result.feasible).toBe(true);
    expect(result.hands).toHaveLength(5);
    expect(result.sameHandMoves).toBe(0);
  });

  it('pays a cross when matching on hard holds is worse', () => {
    const sequence = [
      hold('a', 0.3, 0.8, 5),
      hold('b', 0.7, 0.8, 5),
      hold('c', 0.75, 0.6, 5),
      hold('d', 0.8, 0.4, 5),
    ];
    const result = assignHands(sequence, 2);
    expect(result.crosses + result.sameHandMoves).toBeGreaterThan(0);
  });
});

describe('planFootSequence', () => {
  const sequence = [
    hold('a', 0.45, 0.75),
    hold('b', 0.55, 0.55),
    hold('c', 0.5, 0.3),
  ];

  it('finds support with free feet', () => {
    const all = [...sequence, hold('f1', 0.48, 0.9), hold('f2', 0.52, 0.72)];
    const result = planFootSequence(sequence, all, [], 'free', 1);
    expect(result.unsupportedMoves).toBe(0);
  });

  it('reports unsupported moves when wooden feet do not fit', () => {
    const wooden = [{ ...hold('far', 0.02, 0.95), role: 'foot' as const }];
    const result = planFootSequence(
      sequence,
      [...sequence, ...wooden],
      wooden,
      'type',
      1,
      1,
      ['wooden'],
    );
    expect(result.unsupportedMoves).toBeGreaterThan(0);
    expect(result.feasible).toBe(false);
  });
});

describe('wall angle', () => {
  it('makes overhangs harder and slabs slightly easier', () => {
    expect(wallAngleDifficultyDelta(30)).toBeGreaterThan(0.3);
    expect(wallAngleDifficultyDelta(-10)).toBeLessThan(0);
    expect(wallAngleDifficultyDelta(0)).toBe(0);
    expect(wallAngleDifficultyDelta(null)).toBe(0);
  });
});

describe('detectCheatBeta', () => {
  it('flags a jug sitting on the line between hard holds', () => {
    const sequence = [hold('a', 0.4, 0.8, 4), hold('b', 0.6, 0.5, 4)];
    const jug = hold('jug', 0.5, 0.65, 1);
    const result = detectCheatBeta(sequence, [...sequence, jug]);
    expect(result.risk).toBeGreaterThan(0.3);
    expect(result.cheatHoldIds).toContain('jug');
  });

  it('ignores holds far from the line', () => {
    const sequence = [hold('a', 0.4, 0.8, 4), hold('b', 0.6, 0.5, 4)];
    const far = hold('far', 0.05, 0.65, 1);
    expect(detectCheatBeta(sequence, [...sequence, far]).risk).toBe(0);
  });
});

describe('foot rule delta', () => {
  it('orders free < marked < wooden < small, mixed types add a little', () => {
    expect(footRuleDifficultyDelta('free')).toBeLessThan(
      footRuleDifficultyDelta('marked'),
    );
    expect(footRuleDifficultyDelta('marked')).toBeLessThan(
      footRuleDifficultyDelta('type', ['wooden']),
    );
    expect(footRuleDifficultyDelta('type', ['wooden'])).toBeLessThan(
      footRuleDifficultyDelta('type', ['small']),
    );
    expect(
      footRuleDifficultyDelta('type', ['wooden', '#EF4444', 'small']),
    ).toBeGreaterThan(footRuleDifficultyDelta('type', ['small']));
    // Campus (no feet) is by far the hardest rule.
    expect(footRuleDifficultyDelta('campus')).toBeGreaterThan(
      footRuleDifficultyDelta('type', ['small']) + 0.5,
    );
  });

  it('campus plans no feet and demands no foot support', () => {
    const sequence = [
      hold('a', 0.4, 0.8),
      hold('b', 0.6, 0.5),
      hold('c', 0.5, 0.2),
    ];
    const plan = planFootSequence(sequence, sequence, [], 'campus', 1, 1, []);
    expect(plan.steps).toEqual([]);
    expect(plan.unsupportedMoves).toBe(0);
    expect(plan.feasible).toBe(true);
  });
});

describe('applyFootRuleToPoints', () => {
  const hands: TopoPoint[] = [
    { x: 0.45, y: 0.75, hold_id: 'a', state: 'start' },
    { x: 0.55, y: 0.5, hold_id: 'b', state: 'neutral' },
    { x: 0.5, y: 0.25, hold_id: 'c', state: 'top' },
  ];
  const feet: TopoPoint[] = [
    { x: 0.48, y: 0.9, hold_id: 'f1', state: 'foot' },
    { x: 0.52, y: 0.68, hold_id: 'f2', state: 'foot' },
  ];
  const holds = [
    hold('a', 0.45, 0.75),
    hold('b', 0.55, 0.5),
    hold('c', 0.5, 0.25),
    { ...hold('f1', 0.48, 0.9), role: 'foot' as const },
    hold('f2', 0.52, 0.68),
  ];

  it('free feet make foot points disappear and keep hands untouched', () => {
    const result = applyFootRuleToPoints([...hands, ...feet], 'free', holds);
    expect(result.points).toEqual(hands);
    expect(result.removedFeet).toHaveLength(2);
  });

  it('delimiting again restores remembered feet', () => {
    const free = applyFootRuleToPoints([...hands, ...feet], 'free', holds);
    const back = applyFootRuleToPoints(free.points, 'marked', holds, {
      rememberedFeet: free.removedFeet,
    });
    expect(back.points.filter((pt) => pt.state === 'foot')).toHaveLength(2);
    expect(back.points.slice(0, 3)).toEqual(hands);
  });

  it('delimiting by type/colour draws no feet, whatever the types', () => {
    for (const footTypes of [['#EAB308', '#EF4444'], ['wooden'], ['small']]) {
      const result = applyFootRuleToPoints([...hands, ...feet], 'type', holds, {
        footTypes,
      });
      expect(result.points).toEqual(hands);
      expect(result.removedFeet).toHaveLength(2);
    }
  });

  it('campus draws no feet and marked restores them afterwards', () => {
    const campus = applyFootRuleToPoints([...hands, ...feet], 'campus', holds);
    expect(campus.points).toEqual(hands);
    const back = applyFootRuleToPoints(campus.points, 'marked', holds, {
      rememberedFeet: campus.removedFeet,
    });
    expect(back.points.filter((pt) => pt.state === 'foot')).toHaveLength(2);
  });

  it('plans feet from identified holds when none are marked', () => {
    const result = applyFootRuleToPoints(hands, 'marked', holds);
    expect(
      result.points.filter((pt) => pt.state === 'foot').length,
    ).toBeGreaterThan(0);
    expect(result.points.slice(0, 3)).toEqual(hands);
  });
});
