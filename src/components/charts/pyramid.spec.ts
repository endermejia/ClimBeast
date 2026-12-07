import { describe, expect, it } from 'vitest';

import { AscentTypes, ClimbingKinds, VERTICAL_LIFE_GRADES } from '../../models';

import {
  buildAutomaticPyramid,
  PyramidAscentRow,
  PyramidProjectRow,
  PyramidRouteRef,
} from './pyramid';

function makeRoute(
  id: number,
  name: string,
  grade: number,
  kind: PyramidRouteRef['climbing_kind'] = ClimbingKinds.SPORT,
): PyramidRouteRef {
  return {
    id,
    name,
    slug: name.toLowerCase().replace(/\s+/g, '-'),
    grade,
    climbing_kind: kind,
    crag: { slug: 'crag', area: { slug: 'area' } },
  };
}

describe('buildAutomaticPyramid', () => {
  it('builds 4 levels (1, 2, 3, 5) with hardest project at peak and lower ascents marked completed', () => {
    const project8b = makeRoute(1, 'Proj 8b', VERTICAL_LIFE_GRADES.G8b);
    const ascent8aPlus = makeRoute(2, 'Send 8a+', VERTICAL_LIFE_GRADES.G8aPlus);
    const project8a = makeRoute(3, 'Proj 8a', VERTICAL_LIFE_GRADES.G8a);

    const ascents: PyramidAscentRow[] = [
      {
        route_id: 2,
        type: AscentTypes.RP,
        grade: VERTICAL_LIFE_GRADES.G8aPlus,
        date: '2026-05-10',
        route: ascent8aPlus,
      },
    ];
    const projects: PyramidProjectRow[] = [
      { route_id: 1, created_at: '2026-01-01', route: project8b },
      { route_id: 3, created_at: '2026-02-01', route: project8a },
    ];

    const levels = buildAutomaticPyramid(
      ascents,
      projects,
      ClimbingKinds.SPORT,
      true,
    );

    expect(levels.map((l) => l.slotsCount)).toEqual([1, 2, 3, 5]);
    expect(levels[0].slots[0].route?.id).toBe(1);
    expect(levels[0].slots[0].isCompleted).toBe(false);
    expect(levels[0].slots[0].expectedGradeLabel).toBe('8b');

    expect(levels[1].slots[0].route?.id).toBe(2);
    expect(levels[1].slots[0].isCompleted).toBe(true);
    expect(levels[1].slots[1].route).toBeNull();
    expect(levels[1].slots[1].expectedGradeLabel).toBe('8a+');

    expect(levels[2].slots[0].route?.id).toBe(3);
    expect(levels[2].slots[0].isCompleted).toBe(false);
    expect(levels[2].slots[0].expectedGradeLabel).toBe('8a');

    expect(levels[3].slots[0].expectedGradeLabel).toBe('7c+');
  });

  it('uses hardest ascent as peak when harder than hardest project', () => {
    const project8b = makeRoute(1, 'Proj 8b', VERTICAL_LIFE_GRADES.G8b);
    const ascent8bPlus = makeRoute(2, 'Send 8b+', VERTICAL_LIFE_GRADES.G8bPlus);

    const levels = buildAutomaticPyramid(
      [
        {
          route_id: 2,
          type: AscentTypes.RP,
          grade: VERTICAL_LIFE_GRADES.G8bPlus,
          date: '2026-06-01',
          route: ascent8bPlus,
        },
      ],
      [{ route_id: 1, created_at: '2026-01-01', route: project8b }],
      ClimbingKinds.SPORT,
      true,
    );

    expect(levels[0].slots[0].route?.id).toBe(2);
    expect(levels[0].slots[0].isCompleted).toBe(true);
    expect(levels[0].slots[0].expectedGradeLabel).toBe('8b+');

    expect(levels[1].slots[0].route?.id).toBe(1);
    expect(levels[1].slots[0].isCompleted).toBe(false);
    expect(levels[1].slots[0].expectedGradeLabel).toBe('8b');
  });

  it('ignores projects for past years (includeProjects = false)', () => {
    const project8b = makeRoute(1, 'Proj 8b', VERTICAL_LIFE_GRADES.G8b);
    const ascent7b = makeRoute(2, 'Send 7b', VERTICAL_LIFE_GRADES.G7b);

    const levels = buildAutomaticPyramid(
      [
        {
          route_id: 2,
          type: AscentTypes.OS,
          grade: VERTICAL_LIFE_GRADES.G7b,
          date: '2024-04-12',
          route: ascent7b,
        },
      ],
      [{ route_id: 1, created_at: '2026-01-01', route: project8b }],
      ClimbingKinds.SPORT,
      false,
    );

    expect(levels[0].slots[0].route?.id).toBe(2);
    expect(levels[0].slots[0].isCompleted).toBe(true);
    expect(levels[0].slots[0].expectedGradeLabel).toBe('7b');
  });

  it('skips reserved grade gap G20 when stepping down from 7a', () => {
    const ascent7a = makeRoute(1, 'Send 7a', VERTICAL_LIFE_GRADES.G7a);

    const levels = buildAutomaticPyramid(
      [
        {
          route_id: 1,
          type: AscentTypes.RP,
          grade: VERTICAL_LIFE_GRADES.G7a,
          date: '2026-03-01',
          route: ascent7a,
        },
      ],
      [],
      ClimbingKinds.SPORT,
      true,
    );

    expect(levels.map((l) => l.slots[0].expectedGradeLabel)).toEqual([
      '7a',
      '6c+',
      '6c',
      '6b+',
    ]);
  });
});
