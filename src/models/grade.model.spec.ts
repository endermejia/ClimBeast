import { describe, expect, it } from 'vitest';

import { isGradeRangeActive, ORDERED_GRADE_VALUES } from './grade.model';

describe('grade.model - isGradeRangeActive', () => {
  const fullMax = ORDERED_GRADE_VALUES.length - 1;

  it('returns false when the tuple spans the entire grade range', () => {
    expect(isGradeRangeActive([0, fullMax])).toBe(false);
    expect(isGradeRangeActive([0, fullMax - 1], fullMax - 1)).toBe(false);
  });

  it('returns true when lower or upper bound narrows the range', () => {
    expect(isGradeRangeActive([1, fullMax])).toBe(true);
    expect(isGradeRangeActive([0, fullMax - 1])).toBe(true);
    expect(isGradeRangeActive([4, 12])).toBe(true);
    expect(isGradeRangeActive([0, fullMax - 2], fullMax - 1)).toBe(true);
  });
});
