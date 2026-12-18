import {
  GRADE_COLORS,
  VERTICAL_LIFE_GRADES,
  GRADE_NUMBER_TO_LABEL,
  GradeLabel,
  PointState,
  TopoPath,
  TopoPoint,
  colorForGrade,
} from '../models';

export const POINT_STATE_COLORS: Record<
  Exclude<PointState, 'neutral'>,
  string
> = {
  start: '#22C55E',
  top: '#EF4444',
  match: '#3B82F6',
  foot: '#EAB308',
};

export function getPointStateColor(
  state?: PointState,
  defaultColor = '#FFFFFF',
): string {
  if (!state || state === 'neutral') {
    return defaultColor;
  }
  return POINT_STATE_COLORS[state] ?? defaultColor;
}

export function getPointStateBadge(state?: PointState): string {
  switch (state) {
    case 'start':
      return 'S';
    case 'top':
      return 'T';
    case 'match':
      return 'M';
    case 'foot':
      return 'F';
    default:
      return '';
  }
}

export function getPointStateLabel(state?: PointState): string {
  switch (state) {
    case 'start':
      return 'START';
    case 'top':
      return 'TOP';
    case 'match':
      return 'MATCH';
    case 'foot':
      return 'FOOT';
    default:
      return '';
  }
}

export interface TopoPointPillGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
  textX: number;
  textY: number;
  fontSize: number;
}

export const TOPO_POINT_PILL_HEIGHT_FACTOR = 2.1;
export const TOPO_POINT_PILL_OFFSET_FACTOR = 0.45;
export const TOPO_POINT_PILL_FONT_FACTOR = 1.5;
export const TOPO_POINT_PILL_TEXT_Y_FACTOR = 0.32;

export function getTopoPointPillWidthMultiplier(state?: PointState): number {
  switch (state) {
    case 'match':
      return 5.8;
    case 'start':
      return 5.5;
    case 'foot':
      return 5.0;
    default:
      return 4.2;
  }
}

export function computeTopoPointPillRect(
  cx: number,
  cy: number,
  anchorRadius: number,
  strokeWidth: number,
  state?: PointState,
  position: 'below' | 'above' = 'below',
): TopoPointPillGeometry {
  const width = strokeWidth * getTopoPointPillWidthMultiplier(state);
  const height = strokeWidth * TOPO_POINT_PILL_HEIGHT_FACTOR;
  const offset = anchorRadius + height * TOPO_POINT_PILL_OFFSET_FACTOR;
  const pillY = position === 'above' ? cy - offset : cy + offset;
  return {
    x: cx - width / 2,
    y: pillY - height / 2,
    width,
    height,
    rx: height / 2,
    textX: cx,
    textY: pillY + height * TOPO_POINT_PILL_TEXT_Y_FACTOR,
    fontSize: strokeWidth * TOPO_POINT_PILL_FONT_FACTOR,
  };
}

export function cyclePointState(currentState?: PointState): PointState {
  switch (currentState) {
    case 'start':
      return 'top';
    case 'top':
      return 'match';
    case 'match':
      return 'foot';
    case 'foot':
      return 'neutral';
    case 'neutral':
    default:
      return 'start';
  }
}

export function getRouteColor(
  grade: string | number | null | undefined,
): string {
  if (
    grade === null ||
    grade === undefined ||
    grade === 0 ||
    grade === '0' ||
    grade === '?'
  ) {
    return GRADE_COLORS[5];
  }

  const label = GRADE_NUMBER_TO_LABEL[grade as VERTICAL_LIFE_GRADES] ?? grade;
  return colorForGrade(label as GradeLabel) || GRADE_COLORS[5];
}

export function isRouteClimbed(
  route?: { own_ascent?: { type?: string | null } | null } | null,
): boolean {
  return !!route?.own_ascent && route.own_ascent.type !== 'attempt';
}

export function getRouteStyleProperties(
  isSelected: boolean,
  isHovered: boolean,
  grade: string | number | null | undefined,
  customColor?: string | null,
  hasSelection = false,
  isClimbed = false,
): { stroke: string; opacity: number; isDashed: boolean } {
  const isZero =
    grade === null ||
    grade === undefined ||
    grade === 0 ||
    grade === '0' ||
    grade === '?';

  const normalizedCustomColor = customColor?.trim().toLowerCase();
  const isGradePaletteColor =
    !!normalizedCustomColor &&
    GRADE_COLORS.some((c) => c.toLowerCase() === normalizedCustomColor);

  const isValidCustomColor =
    !!customColor &&
    !isGradePaletteColor &&
    normalizedCustomColor !== '#000000' &&
    normalizedCustomColor !== '#000' &&
    normalizedCustomColor !== 'black';

  const finalColor = isZero
    ? GRADE_COLORS[5]
    : isValidCustomColor
      ? customColor
      : getRouteColor(grade);

  // Opacity:
  // If a route is selected:
  //   Selected or hovered route = 1
  //   Other routes = 0.5 (climbed = 0.38)
  // If no route is selected:
  //   Hovered = 1, Default = 0.9 (climbed = 0.65)
  const opacity = hasSelection
    ? isSelected || isHovered
      ? 1
      : isClimbed
        ? 0.38
        : 0.5
    : isHovered
      ? 1
      : isClimbed
        ? 0.65
        : 0.9;

  // Dash: Selected/Hovered = Solid, Default = Dashed
  const isDashed = !isSelected && !isHovered;

  return {
    stroke: finalColor,
    opacity,
    isDashed,
  };
}

export function getRouteStrokeWidth(
  isSelected: boolean,
  isHovered: boolean,
  baseWidth = 5,
  viewMode: 'editor' | 'viewer' = 'editor',
  customWidth?: number,
): number {
  const width = customWidth || baseWidth;
  const factor = width / 1000;

  if (viewMode === 'viewer') {
    if (isSelected) return factor * 1.6;
    if (isHovered) return factor * 1.4;
    return factor;
  }

  // In editor mode, we return the factor to be multiplied by the image width
  return isSelected ? factor * 1.6 : factor;
}

/**
 * Convert a list of normalized points (0-1) to an SVG points string
 * with optional scale factors.
 */
export function getPointsString(
  points: readonly { x: number; y: number; state?: string }[],
  scaleX = 1,
  scaleY = 1,
): string {
  return points
    .filter((p) => p.state !== 'foot')
    .map((p) => `${p.x * scaleX},${p.y * scaleY}`)
    .join(' ');
}

/**
 * Point the grade indicator of an indoor route is anchored to: the start
 * hold that sits lowest on the image. Coordinates are normalized with y
 * growing downwards, so the lowest start is the one with the greatest y.
 * Ties keep the earliest start in path order, so the anchor is stable.
 * Routes without a marked start (legacy data) fall back to the first
 * hand point, then to the first point of any kind.
 */
export function gradeAnchorPoint(
  points: readonly TopoPoint[] | null | undefined,
): TopoPoint | undefined {
  if (!points || points.length === 0) return undefined;
  let lowestStart: TopoPoint | undefined;
  for (const pt of points) {
    if (pt.state !== 'start') continue;
    if (!lowestStart || pt.y > lowestStart.y) lowestStart = pt;
  }
  if (lowestStart) return lowestStart;
  return points.find((pt) => pt.state !== 'foot') ?? points[0];
}

export interface CircleToCircleSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * Computes line segments connecting consecutive non-foot points from the
 * perimeter of one hold circle to the perimeter of the next, so the connecting
 * line never crosses over the hold photo inside the circle.
 */
export function computeCircleToCircleSegments(
  points: readonly { x: number; y: number; state?: string }[],
  scaleX: number,
  scaleY: number,
  circleRadius: number,
): CircleToCircleSegment[] {
  const handPoints = points.filter((p) => p.state !== 'foot');
  if (handPoints.length < 2) return [];

  const r = Math.max(0, circleRadius);
  const segments: CircleToCircleSegment[] = [];

  for (let i = 0; i < handPoints.length - 1; i++) {
    const ax = handPoints[i].x * scaleX;
    const ay = handPoints[i].y * scaleY;
    const bx = handPoints[i + 1].x * scaleX;
    const by = handPoints[i + 1].y * scaleY;
    const dx = bx - ax;
    const dy = by - ay;
    const dist = Math.hypot(dx, dy);
    if (dist <= r * 2 + 1e-3) continue;

    const ux = dx / dist;
    const uy = dy / dist;
    segments.push({
      x1: ax + ux * r,
      y1: ay + uy * r,
      x2: bx - ux * r,
      y2: by - uy * r,
    });
  }

  return segments;
}

export interface TopoPathVisuals<
  TPoint extends { x: number; y: number; state?: string },
> {
  traverseNumbers: (number | null)[];
  lastLinePointIndex: number;
  lastLinePoint: TPoint | null;
  showHoldCircles: boolean;
  circleSegments: CircleToCircleSegment[];
}

/**
 * Computes shared rendering metadata for a topo route path across both the
 * viewer (`TopoRouteRendererComponent`) and editor (`TopoPathEditorSvgComponent`):
 * traverse hold numbering (excluding foot holds), last non-foot point, hold
 * circle visibility, and circle-to-circle connectors for indoor traverses.
 */
export function computeTopoPathVisuals<
  TPoint extends { x: number; y: number; state?: string },
>(
  points: readonly TPoint[],
  options: {
    type?: 'line' | 'circle' | string;
    isTraverse?: boolean;
    isIndoor: boolean;
    scaleX: number;
    scaleY: number;
    circleRadius: number;
  },
): TopoPathVisuals<TPoint> {
  let moveIdx = 1;
  const traverseNumbers = points.map((pt) =>
    pt.state === 'foot' ? null : moveIdx++,
  );

  let lastLinePointIndex = -1;
  for (let i = points.length - 1; i >= 0; i--) {
    if (points[i].state !== 'foot') {
      lastLinePointIndex = i;
      break;
    }
  }
  const lastLinePoint =
    lastLinePointIndex >= 0 ? points[lastLinePointIndex] : null;
  const showHoldCircles = options.type === 'circle' || options.isIndoor;
  const circleSegments =
    options.isIndoor && Boolean(options.isTraverse)
      ? computeCircleToCircleSegments(
          points,
          options.scaleX,
          options.scaleY,
          options.circleRadius,
        )
      : [];

  return {
    traverseNumbers,
    lastLinePointIndex,
    lastLinePoint,
    showHoldCircles,
    circleSegments,
  };
}

/**
 * Check whether a route has a non-empty path in the given paths map.
 */
export function hasPath(
  routeId: string | number,
  pathsMap: Map<string | number, { points: { x: number; y: number }[] }>,
): boolean {
  const pathData = pathsMap.get(routeId);
  return !!pathData && pathData.points.length > 0;
}

/**
 * Calculates the number of moves for a route's path.
 * - Points with state 'start' or 'foot' count as 0 moves.
 * - Points with state 'match' count as 2 moves.
 * - Any other points (neutral, top, or unspecified) count as 1 move.
 */
export function calculateRouteMoves(path?: TopoPath | null): number {
  if (!path?.points || path.points.length === 0) return 0;
  return path.points.reduce((acc, pt) => {
    if (pt.state === 'start' || pt.state === 'foot') return acc;
    if (pt.state === 'match') return acc + 2;
    return acc + 1;
  }, 0);
}

export interface RouteRenderMetrics {
  strokeW: number;
  haloW: number;
  climbedGlowW: number;
  lineDash: string;
  circleDash: string;
  hitW: number;
  markerBorderW: number;
}

/**
 * Computes proportional SVG stroke, halo, dasharray, hit-area, and marker
 * border widths for both the topo viewer (viewBoxWidth = 1000) and the path
 * editor (viewBoxWidth = image width). Keeps thin panoramic routes crisp with
 * proportional dashes and tight hit areas.
 */
export function computeRouteRenderMetrics(
  strokeWidthFactor: number,
  isDashed: boolean,
  viewBoxWidth = 1000,
): RouteRenderMetrics {
  const scale = viewBoxWidth / 1000;
  const strokeW = strokeWidthFactor * viewBoxWidth;
  const haloDelta = Math.min(
    (isDashed ? 2.5 : 1.5) * scale,
    strokeW * (isDashed ? 0.85 : 0.55),
  );
  const haloW = strokeW + haloDelta;
  const climbedGlowW = haloW + Math.min(3.5 * scale, strokeW * 0.7);
  const dashLen = Math.max(1.2 * scale, Math.min(10 * scale, strokeW * 2.5));
  const circleDashLen = Math.max(
    1.2 * scale,
    Math.min(6 * scale, strokeW * 1.8),
  );
  const hitW = Math.max(2.5 * scale, Math.min(25 * scale, strokeW * 4));
  const markerBorderW = Math.min(
    1 * scale,
    Math.max(0.25 * scale, strokeW * 0.45),
  );

  return {
    strokeW,
    haloW,
    climbedGlowW,
    lineDash: isDashed ? `${dashLen}, ${dashLen}` : 'none',
    circleDash: isDashed ? `${circleDashLen}, ${circleDashLen}` : 'none',
    hitW,
    markerBorderW,
  };
}

export interface PolylineCandidate<T> {
  points: readonly { x: number; y: number }[] | undefined;
  isCircle?: boolean;
  hitW: number;
  value: T;
}

/**
 * Resolves the geometrically closest polyline candidate to a mouse click inside
 * an SVG so neighboring lines on dense panoramic topos never steal clicks.
 */
export function findNearestPolylineItem<T>(
  event: Event,
  candidates: readonly PolylineCandidate<T>[],
  viewBoxWidth: number,
  viewBoxHeight: number,
): T | null {
  if (typeof MouseEvent === 'undefined' || !(event instanceof MouseEvent)) {
    return null;
  }
  const target = event.currentTarget as SVGElement | null;
  const svg = target?.ownerSVGElement;
  if (!svg) return null;

  const rect = svg.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const vx = ((event.clientX - rect.left) / rect.width) * viewBoxWidth;
  const vy = ((event.clientY - rect.top) / rect.height) * viewBoxHeight;
  const minDistFloor = 2.5 * (viewBoxWidth / 1000);

  let best: T | null = null;
  let bestDistSq = Infinity;

  for (const item of candidates) {
    const pts = item.points;
    if (!pts || pts.length < 2 || item.isCircle) continue;

    const maxDist = Math.max(item.hitW * 0.75, minDistFloor);
    const maxDistSq = maxDist * maxDist;

    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i].x * viewBoxWidth;
      const ay = pts[i].y * viewBoxHeight;
      const bx = pts[i + 1].x * viewBoxWidth;
      const by = pts[i + 1].y * viewBoxHeight;

      const dSq = pointToSegmentDistSq(vx, vy, ax, ay, bx, by);
      if (dSq <= maxDistSq && dSq < bestDistSq) {
        bestDistSq = dSq;
        best = item.value;
      }
    }
  }

  return best;
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    const ex = px - ax;
    const ey = py - ay;
    return ex * ex + ey * ey;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  const ex = px - projX;
  const ey = py - projY;
  return ex * ex + ey * ey;
}
