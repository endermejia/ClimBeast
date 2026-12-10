import { describe, expect, it } from 'vitest';

import {
  ClimbingKinds,
  ORDERED_GRADE_VALUES,
  RouteWithExtras,
  VERTICAL_LIFE_GRADES,
} from '../models';

import { climbedMatchesRoute, filterRoutes } from './route-filters';

describe('route-filters', () => {
  const fullRange: [number, number] = [0, ORDERED_GRADE_VALUES.length - 1];

  const makeRoute = (
    overrides: Partial<RouteWithExtras> = {},
  ): Partial<RouteWithExtras> => ({
    id: 1,
    name: 'Test Route',
    grade: VERTICAL_LIFE_GRADES.G6a,
    climbing_kind: ClimbingKinds.SPORT,
    climbed: false,
    own_ascent: null,
    ...overrides,
  });

  describe('climbedMatchesRoute', () => {
    it('returns true for all routes when showClimbed is true', () => {
      expect(climbedMatchesRoute(makeRoute({ climbed: true }), true)).toBe(
        true,
      );
      expect(climbedMatchesRoute(makeRoute({ climbed: false }), true)).toBe(
        true,
      );
    });

    it('excludes routes marked climbed when showClimbed is false', () => {
      expect(climbedMatchesRoute(makeRoute({ climbed: true }), false)).toBe(
        false,
      );
      expect(climbedMatchesRoute(makeRoute({ climbed: false }), false)).toBe(
        true,
      );
    });

    it('excludes routes with non-attempt own_ascent but keeps attempts when showClimbed is false', () => {
      expect(
        climbedMatchesRoute(
          makeRoute({
            climbed: false,
            own_ascent: {
              id: 1,
              type: 'rp',
            } as RouteWithExtras['own_ascent'],
          }),
          false,
        ),
      ).toBe(false);

      expect(
        climbedMatchesRoute(
          makeRoute({
            climbed: false,
            own_ascent: {
              id: 2,
              type: 'attempt',
            } as RouteWithExtras['own_ascent'],
          }),
          false,
        ),
      ).toBe(true);
    });
  });

  describe('filterRoutes', () => {
    it('filters out climbed routes when showClimbed is false and keeps them by default', () => {
      const routes = [
        makeRoute({ id: 1, name: 'Climbed', climbed: true }),
        makeRoute({ id: 2, name: 'Unclimbed', climbed: false }),
      ];

      expect(
        filterRoutes(routes, {
          query: '',
          gradeRange: fullRange,
          categories: [],
        }).map((r) => r.id),
      ).toEqual([1, 2]);

      expect(
        filterRoutes(routes, {
          query: '',
          gradeRange: fullRange,
          categories: [],
          showClimbed: false,
        }).map((r) => r.id),
      ).toEqual([2]);
    });
  });
});
