import { describe, expect, it } from 'vitest';

import { DetectedHold } from '../models';

import {
  angleAtPoint,
  assignHands,
  detectCheatBeta,
  footRuleDifficultyDelta,
  holdTypeMovePenalty,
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

  it('reports unsupported moves with marked feet that do not fit', () => {
    const marked = [hold('far', 0.02, 0.95)];
    const result = planFootSequence(
      sequence,
      sequence,
      marked,
      'marked_feet',
      1,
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

  it('reads the panel angle where the point falls', () => {
    const panels = [{ x: 0, y: 0, w: 0.5, h: 1, angle_degrees: 25 }];
    expect(angleAtPoint({ x: 0.2, y: 0.5 }, panels, 5)).toBe(25);
    expect(angleAtPoint({ x: 0.8, y: 0.5 }, panels, 5)).toBe(5);
  });
});

describe('hold type penalty', () => {
  it('penalizes slopers on steep panels only when informed', () => {
    const sloper = { ...hold('s', 0.5, 0.5), hold_type: 'sloper' as const };
    expect(holdTypeMovePenalty(sloper, 0, 30)).toBeGreaterThan(0);
    expect(holdTypeMovePenalty(hold('x', 0.5, 0.5), 0, 30)).toBe(0);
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
  it('orders free < hand holds only < marked feet', () => {
    expect(footRuleDifficultyDelta('free')).toBeLessThan(
      footRuleDifficultyDelta('hand_holds_only'),
    );
    expect(footRuleDifficultyDelta('hand_holds_only')).toBeLessThan(
      footRuleDifficultyDelta('marked_feet'),
    );
  });
});
