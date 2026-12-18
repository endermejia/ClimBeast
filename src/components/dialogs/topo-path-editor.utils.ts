import {
  FootRule,
  TopoPath,
  TopoPoint,
  TopoRouteWithRoute,
} from '../../models';

export interface EditorPathEntry {
  points: TopoPoint[];
  color?: string;
  width?: number;
  type?: 'line' | 'circle';
  isTraverse?: boolean;
  /** Foot rule saved in the path JSON; only 'marked' draws foot points. */
  footRule?: FootRule | null;
  footTypes?: string[] | null;
  _ref: TopoRouteWithRoute;
}

export interface EditorPoint2D {
  x: number;
  y: number;
}

export interface ViewportBounds {
  areaWidth: number;
  areaHeight: number;
  contentWidth: number;
  contentHeight: number;
  scale: number;
  restingLeft?: number;
  restingTop?: number;
}

export interface RoutePathMeta {
  hasPath: boolean;
  isTraverse: boolean;
}

export interface PathUpdatePayload {
  routeId: string | number;
  path: TopoPath | null;
}

export interface ModifiedIndoorRoutesOptions {
  routesReordered: boolean;
  newRouteIds: ReadonlySet<string>;
  newlyLinkedRouteIds: ReadonlySet<string | number>;
}

/**
 * Clamps a normalized coordinate to the [0, 1] interval.
 * Non-finite inputs fall back to 0.
 */
export function clampNormalized(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Returns a new TopoPoint with x and y clamped to [0, 1].
 */
export function clampPoint(point: TopoPoint): TopoPoint {
  const clamped: TopoPoint = {
    x: clampNormalized(point.x),
    y: clampNormalized(point.y),
  };
  if (point.state !== undefined) {
    clamped.state = point.state;
  }
  if (point.hold_id !== undefined) {
    clamped.hold_id = point.hold_id;
  }
  if (point.hand !== undefined) {
    clamped.hand = point.hand;
  }
  if (point.foot !== undefined) {
    clamped.foot = point.foot;
  }
  return clamped;
}

/**
 * Converts client coordinates relative to a bounding rectangle into a clamped
 * normalized [0, 1] TopoPoint with default 'neutral' state.
 */
export function normalizeClientPoint(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): TopoPoint {
  const x = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
  const y = rect.height > 0 ? (clientY - rect.top) / rect.height : 0;
  return {
    x: clampNormalized(x),
    y: clampNormalized(y),
    state: 'neutral',
  };
}

/**
 * Computes the initial fit scale to display content inside a viewport area
 * without exceeding `maxScale`.
 */
export function computeFitScale(
  areaWidth: number,
  areaHeight: number,
  contentWidth: number,
  contentHeight: number,
  maxScale = 1,
): number {
  if (
    areaWidth <= 0 ||
    areaHeight <= 0 ||
    contentWidth <= 0 ||
    contentHeight <= 0
  ) {
    return maxScale;
  }
  return Math.min(
    areaWidth / contentWidth,
    areaHeight / contentHeight,
    maxScale,
  );
}

/**
 * Returns the bounding-box center of a list of points, or null if empty.
 */
export function computePathCentroid(
  points: readonly TopoPoint[],
): EditorPoint2D | null {
  if (points.length === 0) return null;
  let minX = points[0].x;
  let maxX = points[0].x;
  let minY = points[0].y;
  let maxY = points[0].y;

  for (let i = 1; i < points.length; i++) {
    const pt = points[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  return {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
  };
}

/**
 * Computes constrained canvas translation so a normalized point is centered
 * inside the viewport area at the current scale.
 */
export function computeCenteredTranslation(
  point: EditorPoint2D,
  bounds: ViewportBounds,
): EditorPoint2D {
  const restingLeft = bounds.restingLeft ?? 0;
  const restingTop = bounds.restingTop ?? 0;
  const scaledW = bounds.contentWidth * bounds.scale;
  const scaledH = bounds.contentHeight * bounds.scale;

  let targetX =
    bounds.areaWidth / 2 -
    restingLeft -
    point.x * bounds.contentWidth * bounds.scale;
  let targetY =
    bounds.areaHeight / 2 -
    restingTop -
    point.y * bounds.contentHeight * bounds.scale;

  if (scaledW > bounds.areaWidth) {
    const minX = -restingLeft - (scaledW - bounds.areaWidth);
    const maxX = -restingLeft;
    targetX = Math.max(minX, Math.min(targetX, maxX));
  } else {
    targetX = (bounds.areaWidth - scaledW) / 2 - restingLeft;
  }

  if (scaledH > bounds.areaHeight) {
    const minY = -restingTop - (scaledH - bounds.areaHeight);
    const maxY = -restingTop;
    targetY = Math.max(minY, Math.min(targetY, maxY));
  } else {
    targetY = (bounds.areaHeight - scaledH) / 2 - restingTop;
  }

  return { x: targetX || 0, y: targetY || 0 };
}

export interface RouteZoomViewportResult {
  scale: number;
  x: number;
  y: number;
}

/**
 * Computes a zoom scale and constrained translation so that all `points`
 * (plus visual padding for hold circles, state pills, and top toolbar) fit
 * comfortably centered inside the editor viewport.
 */
export function computeRouteZoomViewport(
  points: readonly TopoPoint[],
  bounds: Omit<ViewportBounds, 'scale'>,
): RouteZoomViewportResult | null {
  if (
    points.length === 0 ||
    bounds.areaWidth <= 0 ||
    bounds.areaHeight <= 0 ||
    bounds.contentWidth <= 0 ||
    bounds.contentHeight <= 0
  ) {
    return null;
  }

  let minX = points[0].x;
  let maxX = points[0].x;
  let minY = points[0].y;
  let maxY = points[0].y;

  for (let i = 1; i < points.length; i++) {
    const pt = points[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const fitScale = computeFitScale(
    bounds.areaWidth,
    bounds.areaHeight,
    bounds.contentWidth,
    bounds.contentHeight,
  );

  // Add normalized breathing room for circles and START/TOP/FOOT pills.
  const boxW = Math.max(0.14, maxX - minX + 0.14) * bounds.contentWidth;
  const boxH = Math.max(0.16, maxY - minY + 0.16) * bounds.contentHeight;

  // Reserve a bit more vertical headroom so the floating toolbar never clips holds.
  const targetScale = Math.min(
    (bounds.areaWidth * 0.88) / boxW,
    (bounds.areaHeight * 0.78) / boxH,
  );
  const maxAllowedScale = Math.min(10, Math.max(fitScale * 4.5, 1));
  const scale = Math.max(fitScale, Math.min(targetScale, maxAllowedScale));

  const center: EditorPoint2D = {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
  };
  const translation = computeCenteredTranslation(center, {
    ...bounds,
    scale,
  });

  return {
    scale,
    x: translation.x,
    y: translation.y,
  };
}

/**
 * Squared Euclidean distance between two 2D points.
 */
export function distanceSquared(a: EditorPoint2D, b: EditorPoint2D): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

/**
 * Squared shortest distance from a point to a line segment [segStart, segEnd].
 */
export function pointToSegmentDistanceSquared(
  point: EditorPoint2D,
  segStart: EditorPoint2D,
  segEnd: EditorPoint2D,
): number {
  const dx = segEnd.x - segStart.x;
  const dy = segEnd.y - segStart.y;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    return distanceSquared(point, segStart);
  }

  const t = Math.max(
    0,
    Math.min(
      1,
      ((point.x - segStart.x) * dx + (point.y - segStart.y) * dy) / lenSq,
    ),
  );
  const projX = segStart.x + t * dx;
  const projY = segStart.y + t * dy;
  return distanceSquared(point, { x: projX, y: projY });
}

/**
 * Finds the index of the nearest point to `target` within `maxDistance` (inclusive).
 * Returns -1 when the list is empty or no point lies within `maxDistance`.
 */
export function findNearestPointIndex(
  points: readonly TopoPoint[],
  target: EditorPoint2D,
  maxDistance = Number.POSITIVE_INFINITY,
): number {
  if (points.length === 0 || maxDistance < 0) return -1;
  const maxDistSq = maxDistance * maxDistance;
  let bestIdx = -1;
  let bestDistSq = maxDistSq;

  for (let i = 0; i < points.length; i++) {
    const dSq = distanceSquared(points[i], target);
    if (dSq <= bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }

  return bestIdx;
}

/**
 * Finds the starting index `i` of the polyline segment `(points[i], points[i+1])`
 * closest to `target` within `maxDistance` (inclusive).
 * Returns -1 when fewer than 2 points exist or no segment lies within `maxDistance`.
 */
export function findNearestSegmentIndex(
  points: readonly TopoPoint[],
  target: EditorPoint2D,
  maxDistance = Number.POSITIVE_INFINITY,
): number {
  if (points.length < 2 || maxDistance < 0) return -1;
  const maxDistSq = maxDistance * maxDistance;
  let bestIdx = -1;
  let bestDistSq = maxDistSq;

  for (let i = 0; i < points.length - 1; i++) {
    const dSq = pointToSegmentDistanceSquared(target, points[i], points[i + 1]);
    if (dSq <= bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }

  return bestIdx;
}

/**
 * Immutably inserts a clamped point after `segmentIndex` (between `points[segmentIndex]`
 * and `points[segmentIndex + 1]`). Out-of-bounds indices clamp cleanly to [0, points.length].
 */
export function insertPointAtSegment(
  points: readonly TopoPoint[],
  point: TopoPoint,
  segmentIndex: number,
): TopoPoint[] {
  const insertPos = Math.max(0, Math.min(points.length, segmentIndex + 1));
  const clamped = clampPoint(point);
  return [
    ...points.slice(0, insertPos).map(cloneTopoPoint),
    clamped,
    ...points.slice(insertPos).map(cloneTopoPoint),
  ];
}

/**
 * Formats normalized non-foot points into an SVG `polyline` points attribute string.
 * Foot holds (`state === 'foot'`) are excluded so lines never connect foot holds.
 */
export function formatSvgPoints(
  points: readonly TopoPoint[],
  width = 1,
  height = 1,
): string {
  return points
    .filter((p) => p.state !== 'foot')
    .map((p) => `${p.x * width},${p.y * height}`)
    .join(' ');
}

/**
 * Parses numeric string route IDs back into numbers while keeping non-numeric
 * string IDs (e.g. indoor UUIDs) intact.
 */
export function parseRouteId(routeId: string | number): string | number {
  if (typeof routeId === 'number') return routeId;
  if (routeId.trim() === '') return routeId;
  const parsed = Number(routeId);
  return Number.isNaN(parsed) ? routeId : parsed;
}

/**
 * Deep-clones a single TopoPoint.
 */
export function cloneTopoPoint(point: TopoPoint): TopoPoint {
  const cloned: TopoPoint = { x: point.x, y: point.y };
  if (point.state !== undefined) cloned.state = point.state;
  if (point.hold_id !== undefined) cloned.hold_id = point.hold_id;
  if (point.hand !== undefined) cloned.hand = point.hand;
  if (point.foot !== undefined) cloned.foot = point.foot;
  if (point.color !== undefined) cloned.color = point.color;
  return cloned;
}

/**
 * Deep-clones a TopoPath, returning null for null/undefined inputs.
 */
export function cloneTopoPath(
  path: TopoPath | null | undefined,
): TopoPath | null {
  if (!path) return null;
  return {
    ...path,
    points: path.points.map(cloneTopoPoint),
  };
}

/**
 * Deep-clones an editor paths map (points and entry metadata), preserving `_ref`.
 */
export function clonePathsMap(
  pathsMap: ReadonlyMap<string | number, EditorPathEntry>,
): Map<string | number, EditorPathEntry> {
  const cloned = new Map<string | number, EditorPathEntry>();
  for (const [key, entry] of pathsMap) {
    cloned.set(key, {
      ...entry,
      points: entry.points.map(cloneTopoPoint),
      footTypes: entry.footTypes ? [...entry.footTypes] : entry.footTypes,
    });
  }
  return cloned;
}

/**
 * Produces a canonical JSON string for dirty-checking and path equality comparisons.
 * Empty or nullish paths serialize to `''`.
 */
export function serializeTopoPath(path: TopoPath | null | undefined): string {
  if (!path || !path.points || path.points.length === 0) return '';
  return JSON.stringify({
    pts: path.points.map((pt) => ({
      x: pt.x,
      y: pt.y,
      s: pt.state,
      h: pt.hold_id ?? null,
    })),
    type: path.type || 'line',
    t: !!path.isTraverse,
    fr: path.foot_rule ?? null,
    ft: path.foot_types ?? null,
  });
}

/**
 * Compares two TopoPaths semantically based on their serialized points, type,
 * and traverse flag.
 */
export function areTopoPathsEqual(
  a: TopoPath | null | undefined,
  b: TopoPath | null | undefined,
): boolean {
  return serializeTopoPath(a) === serializeTopoPath(b);
}

/**
 * Builds the sidebar route-path metadata map (whether a route has points and is a traverse).
 */
export function buildRoutePathsMeta(
  pathsMap: ReadonlyMap<string | number, EditorPathEntry>,
): Map<string | number, RoutePathMeta> {
  const meta = new Map<string | number, RoutePathMeta>();
  for (const [id, entry] of pathsMap) {
    meta.set(id, {
      hasPath: (entry.points?.length ?? 0) > 0,
      isTraverse: !!entry.isTraverse,
    });
  }
  return meta;
}

/**
 * Serializes editor state into the `pathsToUpdate` array expected by persistence
 * and dialog completion results.
 */
export function buildPathsToUpdate(
  topoRoutes: readonly TopoRouteWithRoute[],
  pathsMap: ReadonlyMap<string | number, EditorPathEntry>,
  lineWidth: number,
  isIndoor: boolean,
): PathUpdatePayload[] {
  return topoRoutes.map((tr) => {
    const path = pathsMap.get(tr.route_id);
    const hasPoints = !!path?.points && path.points.length > 0;
    return {
      routeId: tr.route_id,
      path: hasPoints
        ? ({
            // Only marked feet are saved as foot points; other rules are
            // an indication on the route, never drawn feet.
            points: path.points
              .filter(
                (pt) =>
                  !path.footRule ||
                  path.footRule === 'marked' ||
                  pt.state !== 'foot',
              )
              .map(cloneTopoPoint),
            color: isIndoor
              ? (path._ref?.route?.color ?? path.color)
              : undefined,
            width: lineWidth,
            type: path.type || 'line',
            isTraverse: path.isTraverse || false,
            ...(path.footRule ? { foot_rule: path.footRule } : {}),
            ...(path.footRule === 'type'
              ? { foot_types: [...(path.footTypes ?? [])] }
              : {}),
          } as TopoPath)
        : null,
    };
  });
}

/**
 * Filters indoor topo routes to only those that need to be upserted:
 * reordered, newly created, newly linked, or whose serialized path changed.
 */
export function filterModifiedIndoorRoutes(
  topoRoutes: readonly TopoRouteWithRoute[],
  pathsToUpdate: readonly PathUpdatePayload[],
  initialPathsSerialized: ReadonlyMap<string, string>,
  options: ModifiedIndoorRoutesOptions,
): TopoRouteWithRoute[] {
  const pathById = new Map(
    pathsToUpdate.map((p) => [String(p.routeId), p.path]),
  );

  return topoRoutes.filter((tr) => {
    if (options.routesReordered) return true;
    if (options.newRouteIds.has(String(tr.route_id))) return true;
    if (options.newlyLinkedRouteIds.has(tr.route_id)) return true;

    const path = pathById.get(String(tr.route_id));
    const currentSerialized = serializeTopoPath(
      path && path.points && path.points.length > 0 ? path : null,
    );
    const initialSerialized =
      initialPathsSerialized.get(String(tr.route_id)) ?? '';
    return currentSerialized !== initialSerialized;
  });
}

/**
 * Finds the most probable insertion index for a new point `(x, y)` in an
 * existing sequence of path points using cheapest-insertion (minimum total
 * path-length increase) over non-foot step points.
 */
export function findBestPointInsertionIndex(
  existingPoints: readonly TopoPoint[],
  x: number,
  y: number,
  aspectRatio = 1,
): number {
  const stepIndices: number[] = [];
  for (let i = 0; i < existingPoints.length; i++) {
    if (existingPoints[i].state !== 'foot') {
      stepIndices.push(i);
    }
  }
  if (stepIndices.length < 2) {
    return existingPoints.length;
  }

  const aspect = aspectRatio > 0 ? aspectRatio : 1;
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.hypot((a.x - b.x) * aspect, a.y - b.y);
  const candidate = { x, y };

  const lastStep = existingPoints[stepIndices[stepIndices.length - 1]];
  let bestCost = dist(lastStep, candidate);
  let bestIndex = existingPoints.length;

  const firstStep = existingPoints[stepIndices[0]];
  const prependCost = dist(firstStep, candidate);
  if (prependCost < bestCost) {
    bestCost = prependCost;
    bestIndex = stepIndices[0];
  }

  for (let k = 0; k < stepIndices.length - 1; k++) {
    const aIdx = stepIndices[k];
    const bIdx = stepIndices[k + 1];
    const a = existingPoints[aIdx];
    const b = existingPoints[bIdx];
    const detour = dist(a, candidate) + dist(candidate, b) - dist(a, b);
    if (detour < bestCost) {
      bestCost = detour;
      bestIndex = aIdx + 1;
    }
  }

  return bestIndex;
}
