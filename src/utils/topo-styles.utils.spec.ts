import { describe, it, expect } from 'vitest';

import {
  calculateRouteMoves,
  computeCircleToCircleSegments,
  computeRouteRenderMetrics,
  computeTopoPathVisuals,
  computeTopoPointPillRect,
  cyclePointState,
  getPointStateBadge,
  getPointStateColor,
  getPointStateLabel,
  getPointsString,
  getRouteStyleProperties,
  getTopoPointPillWidthMultiplier,
  gradeAnchorPoint,
  hasPath,
  isRouteClimbed,
} from './topo-styles.utils';

describe('topo-styles.utils', () => {
  describe('getPointStateColor', () => {
    it('returns default color for undefined or neutral', () => {
      expect(getPointStateColor(undefined, '#fff')).toBe('#fff');
      expect(getPointStateColor('neutral', '#123')).toBe('#123');
    });

    it('returns specific colors for start, top, match, foot', () => {
      expect(getPointStateColor('start')).toBe('#22C55E');
      expect(getPointStateColor('top')).toBe('#EF4444');
      expect(getPointStateColor('match')).toBe('#3B82F6');
      expect(getPointStateColor('foot')).toBe('#EAB308');
    });
  });

  describe('getPointStateBadge', () => {
    it('returns S, T, M, F for corresponding states', () => {
      expect(getPointStateBadge('start')).toBe('S');
      expect(getPointStateBadge('top')).toBe('T');
      expect(getPointStateBadge('match')).toBe('M');
      expect(getPointStateBadge('foot')).toBe('F');
    });

    it('returns empty string for neutral or undefined', () => {
      expect(getPointStateBadge('neutral')).toBe('');
      expect(getPointStateBadge(undefined)).toBe('');
    });
  });

  describe('getPointStateLabel', () => {
    it('returns START, TOP, MATCH, FOOT for corresponding states', () => {
      expect(getPointStateLabel('start')).toBe('START');
      expect(getPointStateLabel('top')).toBe('TOP');
      expect(getPointStateLabel('match')).toBe('MATCH');
      expect(getPointStateLabel('foot')).toBe('FOOT');
    });

    it('returns empty string for neutral or undefined', () => {
      expect(getPointStateLabel('neutral')).toBe('');
      expect(getPointStateLabel(undefined)).toBe('');
    });
  });

  describe('cyclePointState', () => {
    it('cycles from neutral/undefined -> start -> top -> match -> foot -> neutral', () => {
      expect(cyclePointState(undefined)).toBe('start');
      expect(cyclePointState('neutral')).toBe('start');
      expect(cyclePointState('start')).toBe('top');
      expect(cyclePointState('top')).toBe('match');
      expect(cyclePointState('match')).toBe('foot');
      expect(cyclePointState('foot')).toBe('neutral');
    });
  });

  describe('getPointsString', () => {
    it('converts normalized points to SVG coordinate string and excludes foot holds', () => {
      const points = [
        { x: 0.1, y: 0.2, state: 'start' },
        { x: 0.3, y: 0.9, state: 'foot' },
        { x: 0.5, y: 0.8, state: 'top' },
      ];
      expect(getPointsString(points, 1000, 500)).toBe('100,100 500,400');
    });
  });

  describe('computeCircleToCircleSegments', () => {
    it('connects consecutive non-foot holds from circle edge to circle edge and skips foot holds', () => {
      const points = [
        { x: 0.1, y: 0.5, state: 'start' }, // (100, 500)
        { x: 0.2, y: 0.9, state: 'foot' }, // excluded
        { x: 0.5, y: 0.5, state: 'top' }, // (500, 500)
      ];
      const segments = computeCircleToCircleSegments(points, 1000, 1000, 20);
      expect(segments).toEqual([{ x1: 120, y1: 500, x2: 480, y2: 500 }]);
    });

    it('skips segments when adjacent circles already touch or overlap', () => {
      const points = [
        { x: 0.1, y: 0.5, state: 'start' }, // (100, 500)
        { x: 0.13, y: 0.5, state: 'neutral' }, // (130, 500), dist 30 <= 2*20
        { x: 0.5, y: 0.5, state: 'top' }, // (500, 500)
      ];
      const segments = computeCircleToCircleSegments(points, 1000, 1000, 20);
      expect(segments).toEqual([{ x1: 150, y1: 500, x2: 480, y2: 500 }]);
    });
  });

  describe('computeTopoPathVisuals', () => {
    const points = [
      { x: 0.1, y: 0.8, state: 'start' },
      { x: 0.2, y: 0.9, state: 'foot' },
      { x: 0.5, y: 0.5, state: 'neutral' },
      { x: 0.8, y: 0.2, state: 'top' },
    ];

    it('enables hold circles and circle-to-circle connectors for indoor traverses', () => {
      const visuals = computeTopoPathVisuals(points, {
        type: 'circle',
        isTraverse: true,
        isIndoor: true,
        scaleX: 1000,
        scaleY: 1000,
        circleRadius: 20,
      });
      expect(visuals.showHoldCircles).toBe(true);
      expect(visuals.traverseNumbers).toEqual([1, null, 2, 3]);
      expect(visuals.lastLinePointIndex).toBe(3);
      expect(visuals.lastLinePoint).toEqual(points[3]);
      expect(visuals.circleSegments).toHaveLength(2);
    });

    it('disables connectors for indoor boulders and disables hold circles for outdoor lines', () => {
      const indoorBoulder = computeTopoPathVisuals(points, {
        type: 'line',
        isTraverse: false,
        isIndoor: true,
        scaleX: 1000,
        scaleY: 1000,
        circleRadius: 20,
      });
      expect(indoorBoulder.showHoldCircles).toBe(true);
      expect(indoorBoulder.circleSegments).toEqual([]);

      const outdoorLine = computeTopoPathVisuals(points, {
        type: 'line',
        isTraverse: false,
        isIndoor: false,
        scaleX: 1000,
        scaleY: 1000,
        circleRadius: 20,
      });
      expect(outdoorLine.showHoldCircles).toBe(false);
      expect(outdoorLine.circleSegments).toEqual([]);
    });
  });

  describe('hasPath', () => {
    it('returns true when path has points', () => {
      const map = new Map([[1, { points: [{ x: 0, y: 0 }] }]]);
      expect(hasPath(1, map)).toBe(true);
    });

    it('returns false when path has no points or does not exist', () => {
      const map = new Map([[1, { points: [] }]]);
      expect(hasPath(1, map)).toBe(false);
      expect(hasPath(2, map)).toBe(false);
    });
  });

  describe('calculateRouteMoves', () => {
    it('returns 0 for undefined, null, or empty points', () => {
      expect(calculateRouteMoves(undefined)).toBe(0);
      expect(calculateRouteMoves(null)).toBe(0);
      expect(calculateRouteMoves({ points: [] })).toBe(0);
    });

    it('counts start and foot points as 0 moves', () => {
      expect(
        calculateRouteMoves({
          points: [
            { x: 0.1, y: 0.1, state: 'start' },
            { x: 0.2, y: 0.2, state: 'foot' },
          ],
        }),
      ).toBe(0);
    });

    it('counts match points as 2 moves', () => {
      expect(
        calculateRouteMoves({
          points: [{ x: 0.1, y: 0.1, state: 'match' }],
        }),
      ).toBe(2);
    });

    it('counts neutral, top, or undefined states as 1 move each', () => {
      expect(
        calculateRouteMoves({
          points: [
            { x: 0.1, y: 0.1, state: 'neutral' },
            { x: 0.2, y: 0.2, state: 'top' },
            { x: 0.3, y: 0.3 },
          ],
        }),
      ).toBe(3);
    });

    it('correctly calculates mixed point states', () => {
      // 2 start (0 each) + 1 foot (0) + 2 neutral (1 each) + 1 match (2) + 1 top (1) = 5 moves
      expect(
        calculateRouteMoves({
          points: [
            { x: 0.1, y: 0.1, state: 'start' },
            { x: 0.15, y: 0.15, state: 'start' },
            { x: 0.12, y: 0.3, state: 'foot' },
            { x: 0.3, y: 0.4, state: 'neutral' },
            { x: 0.4, y: 0.5, state: 'match' },
            { x: 0.5, y: 0.6 },
            { x: 0.6, y: 0.8, state: 'top' },
          ],
        }),
      ).toBe(5);
    });
  });

  describe('getRouteStyleProperties', () => {
    it('returns solid line and opacity 1 when selected', () => {
      const style = getRouteStyleProperties(true, false, '6a', null, true);
      expect(style.opacity).toBe(1);
      expect(style.isDashed).toBe(false);
    });

    it('returns reduced opacity (0.5) for unselected routes when selection is active', () => {
      const style = getRouteStyleProperties(false, false, '6a', null, true);
      expect(style.opacity).toBe(0.5);
      expect(style.isDashed).toBe(true);
    });

    it('returns default opacity 0.9 when no selection is active', () => {
      const style = getRouteStyleProperties(false, false, '6a', null, false);
      expect(style.opacity).toBe(0.9);
      expect(style.isDashed).toBe(true);
    });

    it('returns opacity 1 for hovered route even when unselected', () => {
      const style = getRouteStyleProperties(false, true, '6a', null, true);
      expect(style.opacity).toBe(1);
      expect(style.isDashed).toBe(false);
    });

    it('attenuates unselected climbed routes when no selection is active', () => {
      const style = getRouteStyleProperties(
        false,
        false,
        '6a',
        null,
        false,
        true,
      );
      expect(style.opacity).toBe(0.65);
      expect(style.isDashed).toBe(true);
    });

    it('further attenuates unselected climbed routes when another route is selected', () => {
      const style = getRouteStyleProperties(
        false,
        false,
        '6a',
        null,
        true,
        true,
      );
      expect(style.opacity).toBe(0.38);
      expect(style.isDashed).toBe(true);
    });

    it('keeps opacity 1 for selected or hovered climbed routes', () => {
      expect(
        getRouteStyleProperties(true, false, '6a', null, true, true).opacity,
      ).toBe(1);
      expect(
        getRouteStyleProperties(false, true, '6a', null, false, true).opacity,
      ).toBe(1);
    });

    it('uses project purple for grade 0 and updates to grade color even when customColor holds stale project purple', () => {
      const projectStyle = getRouteStyleProperties(
        false,
        false,
        0,
        '#cda4de',
        false,
      );
      expect(projectStyle.stroke).toBe('#cda4de');

      const gradedFromProject = getRouteStyleProperties(
        false,
        false,
        '7a',
        '#cda4de',
        false,
      );
      expect(gradedFromProject.stroke).toBe('var(--tui-status-warning)');

      const uppercaseStalePurple = getRouteStyleProperties(
        false,
        false,
        '6a',
        '#CDA4DE',
        false,
      );
      expect(uppercaseStalePurple.stroke).toBe('var(--tui-status-info)');

      const staleGradeCssVar = getRouteStyleProperties(
        false,
        false,
        '8a',
        'var(--tui-status-info)',
        false,
      );
      expect(staleGradeCssVar.stroke).toBe('var(--tui-status-negative)');
    });

    it('preserves valid custom hold colors (e.g. indoor routes) when route has a non-project grade', () => {
      const indoorRed = getRouteStyleProperties(
        false,
        false,
        '6a',
        '#EF4444',
        false,
      );
      expect(indoorRed.stroke).toBe('#EF4444');

      const indoorPurple = getRouteStyleProperties(
        false,
        false,
        '6a',
        '#A855F7',
        false,
      );
      expect(indoorPurple.stroke).toBe('#A855F7');
    });
  });

  describe('isRouteClimbed', () => {
    it('returns true for non-attempt own_ascent types', () => {
      expect(isRouteClimbed({ own_ascent: { type: 'rp' } })).toBe(true);
      expect(isRouteClimbed({ own_ascent: { type: 'os' } })).toBe(true);
      expect(isRouteClimbed({ own_ascent: { type: 'f' } })).toBe(true);
    });

    it('returns false for attempts or missing own_ascent', () => {
      expect(isRouteClimbed({ own_ascent: { type: 'attempt' } })).toBe(false);
      expect(isRouteClimbed({ own_ascent: null })).toBe(false);
      expect(isRouteClimbed({})).toBe(false);
      expect(isRouteClimbed(null)).toBe(false);
    });
  });

  describe('getTopoPointPillWidthMultiplier', () => {
    it('returns state-specific width multipliers', () => {
      expect(getTopoPointPillWidthMultiplier('match')).toBe(5.8);
      expect(getTopoPointPillWidthMultiplier('start')).toBe(5.5);
      expect(getTopoPointPillWidthMultiplier('foot')).toBe(5.0);
      expect(getTopoPointPillWidthMultiplier('top')).toBe(4.2);
      expect(getTopoPointPillWidthMultiplier('neutral')).toBe(4.2);
      expect(getTopoPointPillWidthMultiplier(undefined)).toBe(4.2);
    });
  });

  describe('computeTopoPointPillRect', () => {
    it('computes pill geometry positioned below anchor by default', () => {
      const rect = computeTopoPointPillRect(100, 200, 10, 5, 'start');
      // width = 5 * 5.5 = 27.5, height = 5 * 2.1 = 10.5
      // pillY = 200 + 10 + 10.5 * 0.45 = 214.725
      expect(rect.width).toBeCloseTo(27.5);
      expect(rect.height).toBeCloseTo(10.5);
      expect(rect.rx).toBeCloseTo(5.25);
      expect(rect.x).toBeCloseTo(100 - 27.5 / 2);
      expect(rect.y).toBeCloseTo(214.725 - 10.5 / 2);
      expect(rect.textX).toBe(100);
      expect(rect.textY).toBeCloseTo(214.725 + 10.5 * 0.32);
      expect(rect.fontSize).toBeCloseTo(7.5);
    });

    it('computes pill geometry positioned above anchor when position is above', () => {
      const rect = computeTopoPointPillRect(50, 80, 6, 4, 'top', 'above');
      // width = 4 * 4.2 = 16.8, height = 4 * 2.1 = 8.4
      // pillY = 80 - 6 - 8.4 * 0.45 = 70.22
      expect(rect.width).toBeCloseTo(16.8);
      expect(rect.height).toBeCloseTo(8.4);
      expect(rect.x).toBeCloseTo(50 - 16.8 / 2);
      expect(rect.y).toBeCloseTo(70.22 - 8.4 / 2);
      expect(rect.textX).toBe(50);
      expect(rect.textY).toBeCloseTo(70.22 + 8.4 * 0.32);
      expect(rect.fontSize).toBeCloseTo(6);
    });
  });

  describe('computeRouteRenderMetrics', () => {
    it('scales proportionally between viewer (1000) and editor (custom image width)', () => {
      const viewer = computeRouteRenderMetrics(0.0006, true, 1000);
      const editor = computeRouteRenderMetrics(0.0006, true, 4000);

      expect(editor.strokeW).toBeCloseTo(viewer.strokeW * 4);
      expect(editor.haloW).toBeCloseTo(viewer.haloW * 4);
      expect(editor.hitW).toBeCloseTo(viewer.hitW * 4);
      expect(editor.markerBorderW).toBeCloseTo(viewer.markerBorderW * 4);

      const viewerDash = Number(viewer.lineDash.split(',')[0]);
      const editorDash = Number(editor.lineDash.split(',')[0]);
      expect(editorDash).toBeCloseTo(viewerDash * 4);

      const viewerCircleDash = Number(viewer.circleDash.split(',')[0]);
      const editorCircleDash = Number(editor.circleDash.split(',')[0]);
      expect(editorCircleDash).toBeCloseTo(viewerCircleDash * 4);
    });

    it('keeps halo and dashes tight for thin panoramic lines (0.3 - 0.5)', () => {
      const metrics = computeRouteRenderMetrics(0.0004, true, 1000);

      expect(metrics.strokeW).toBeCloseTo(0.4);
      expect(metrics.haloW).toBeCloseTo(0.4 + 0.4 * 0.85);
      expect(metrics.lineDash).toBe('1.2, 1.2');
      expect(metrics.circleDash).toBe('1.2, 1.2');
      expect(metrics.hitW).toBeCloseTo(2.5);
      expect(metrics.markerBorderW).toBeCloseTo(0.25);
    });

    it('returns none for dasharrays when not dashed', () => {
      const metrics = computeRouteRenderMetrics(0.0015, false, 2000);

      expect(metrics.lineDash).toBe('none');
      expect(metrics.circleDash).toBe('none');
      expect(metrics.strokeW).toBeCloseTo(3);
      expect(metrics.haloW).toBeCloseTo(3 + 3 * 0.55);
    });
  });

  describe('gradeAnchorPoint', () => {
    it('anchors to the lowest start hold when there are two starts', () => {
      const higher = { x: 0.4, y: 0.72, state: 'start' as const };
      const lower = { x: 0.55, y: 0.85, state: 'start' as const };
      const points = [
        higher,
        lower,
        { x: 0.5, y: 0.5 },
        { x: 0.5, y: 0.2, state: 'top' as const },
      ];

      expect(gradeAnchorPoint(points)).toBe(lower);
      // Path order does not matter, only height on the image.
      expect(gradeAnchorPoint([lower, higher])).toBe(lower);
    });

    it('anchors to the only start hold', () => {
      const start = { x: 0.4, y: 0.8, state: 'start' as const };

      expect(gradeAnchorPoint([start, { x: 0.5, y: 0.9 }])).toBe(start);
    });

    it('keeps the earliest start in path order on a height tie', () => {
      const first = { x: 0.4, y: 0.8, state: 'start' as const };
      const second = { x: 0.6, y: 0.8, state: 'start' as const };

      expect(gradeAnchorPoint([first, second])).toBe(first);
    });

    it('falls back to the first hand point without a marked start', () => {
      const hand = { x: 0.4, y: 0.8 };
      const points = [{ x: 0.3, y: 0.9, state: 'foot' as const }, hand];

      expect(gradeAnchorPoint(points)).toBe(hand);
      expect(
        gradeAnchorPoint([{ x: 0.3, y: 0.9, state: 'foot' as const }]),
      ).toEqual({ x: 0.3, y: 0.9, state: 'foot' });
      expect(gradeAnchorPoint([])).toBeUndefined();
      expect(gradeAnchorPoint(undefined)).toBeUndefined();
    });
  });
});
