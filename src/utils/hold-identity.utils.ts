import { DetectedHold, PointState, TopoPath, TopoPoint } from '../models';

export interface HoldMatch {
  hold: DetectedHold;
  /** 0..1, higher is a more confident identification. */
  confidence: number;
  /** True when the point falls inside the hold bounding box. */
  insideBox: boolean;
}

export interface HoldMatchOptions {
  /** Image width/height ratio, to measure distances without distortion. */
  aspectRatio?: number;
  /**
   * Maximum normalized distance (image-height units) from the hold center
   * for a point outside every box to still count as that hold.
   */
  maxCenterDistance?: number;
}

const DEFAULT_MAX_CENTER_DISTANCE = 0.045;

function roleCompatible(
  state: PointState | undefined,
  hold: DetectedHold,
): boolean {
  if (state === 'foot') return hold.role === 'foot' || hold.role === 'both';
  return hold.role === 'hand' || hold.role === 'both';
}

/**
 * Finds the identified hold a point most likely sits on, considering whether
 * the point falls inside the hold box, distance to its center, hold size and
 * role compatibility (a foot point prefers foot holds). Returns null when
 * nothing is close enough: a free point must never be invented into a hold.
 */
export function matchHoldForPoint(
  point: { x: number; y: number; state?: PointState },
  holds: readonly DetectedHold[],
  options: HoldMatchOptions = {},
): HoldMatch | null {
  const aspect =
    options.aspectRatio && options.aspectRatio > 0 ? options.aspectRatio : 1;
  const maxDist = options.maxCenterDistance ?? DEFAULT_MAX_CENTER_DISTANCE;
  let best: HoldMatch | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const hold of holds) {
    const dxH = (point.x - hold.x) * aspect;
    const dy = point.y - hold.y;
    const centerDist = Math.hypot(dxH, dy);
    const halfW = Math.max(0.002, (hold.w || 0) / 2);
    const halfH = Math.max(0.002, (hold.h || 0) / 2);
    const insideBox =
      Math.abs(point.x - hold.x) <= halfW &&
      Math.abs(point.y - hold.y) <= halfH;
    if (!insideBox && centerDist > maxDist) continue;

    const size = Math.sqrt(Math.max(0.0001, hold.w * aspect * hold.h));
    let score = -centerDist * 22;
    if (insideBox) score += 1.6;
    // Prefer the smaller, more specific hold when boxes overlap.
    score -= size * 2.5;
    if (roleCompatible(point.state, hold)) score += 0.9;
    else score -= 1.4;
    score += Math.min(0.3, (hold.confidence || 0) * 0.3);

    if (score > bestScore) {
      bestScore = score;
      const confidence = insideBox
        ? Math.min(0.98, 0.82 + (roleCompatible(point.state, hold) ? 0.1 : 0))
        : Math.max(0.35, 0.8 - (centerDist / Math.max(0.01, maxDist)) * 0.45);
      best = { hold, confidence, insideBox };
    }
  }
  return best;
}

/**
 * Snaps a point onto its matched hold center and adopts the hold identity.
 * When nothing matches, the point stays where it was with hold_id null so it
 * is distinguishable as a free point.
 */
export function snapPointToHold(
  point: TopoPoint,
  holds: readonly DetectedHold[],
  options: HoldMatchOptions = {},
): { point: TopoPoint; match: HoldMatch | null } {
  const match = matchHoldForPoint(point, holds, options);
  if (!match) {
    return { point: { ...point, hold_id: null }, match: null };
  }
  return {
    point: {
      ...point,
      x: match.hold.x,
      y: match.hold.y,
      hold_id: match.hold.id,
    },
    match,
  };
}

/**
 * Recognizes hold identities for points that do not have one yet (paths saved
 * before hold_id existed). Only clear matches are adopted; ambiguous or far
 * points keep no identity. Points that already carry a hold_id are untouched.
 */
export function recognizePathHolds(
  points: readonly TopoPoint[],
  holds: readonly DetectedHold[],
  options: HoldMatchOptions = {},
): TopoPoint[] {
  if (holds.length === 0) return points.map((pt) => ({ ...pt }));
  return points.map((pt) => {
    if (pt.hold_id) return { ...pt };
    const match = matchHoldForPoint(pt, holds, options);
    if (!match || match.confidence < 0.62) return { ...pt };
    return { ...pt, hold_id: match.hold.id };
  });
}

export type RouteEditKind =
  'substituted' | 'inserted' | 'removed' | 'state_changed' | 'free_point';

export interface RouteEdit {
  kind: RouteEditKind;
  generatedHoldId: string | null;
  finalHoldId: string | null;
  generatedState?: PointState;
  finalState?: PointState;
}

export interface RouteEditSummary {
  edits: RouteEdit[];
  kept: number;
  substituted: number;
  inserted: number;
  removed: number;
  stateChanged: number;
  freePoints: number;
  /** 0 when untouched, approaching 1 when heavily reworked. */
  editRatio: number;
}

function pointKey(pt: TopoPoint): string {
  return pt.hold_id
    ? `hold:${pt.hold_id}`
    : `free:${pt.x.toFixed(3)},${pt.y.toFixed(3)}`;
}

/**
 * Diffs the generated path against the final chosen path by hold identity,
 * never by pixels: moving a point a few pixels inside the same hold is not
 * an edit. Uses an LCS alignment over hold ids so insertions and removals
 * are told apart from substitutions.
 */
export function diffRoutePointsByHold(
  generated: readonly TopoPoint[],
  final: readonly TopoPoint[],
): RouteEditSummary {
  const gen = generated.filter((pt) => pt.state !== 'foot');
  const fin = final.filter((pt) => pt.state !== 'foot');
  const n = gen.length;
  const m = fin.length;
  const lcs: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0),
  );
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] =
        pointKey(gen[i]) === pointKey(fin[j])
          ? lcs[i + 1][j + 1] + 1
          : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const edits: RouteEdit[] = [];
  let kept = 0;
  let i = 0;
  let j = 0;
  const removedQueue: TopoPoint[] = [];
  const insertedQueue: TopoPoint[] = [];
  while (i < n && j < m) {
    if (pointKey(gen[i]) === pointKey(fin[j])) {
      kept++;
      if ((gen[i].state ?? 'neutral') !== (fin[j].state ?? 'neutral')) {
        edits.push({
          kind: 'state_changed',
          generatedHoldId: gen[i].hold_id ?? null,
          finalHoldId: fin[j].hold_id ?? null,
          generatedState: gen[i].state,
          finalState: fin[j].state,
        });
      }
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      removedQueue.push(gen[i]);
      i++;
    } else {
      insertedQueue.push(fin[j]);
      j++;
    }
  }
  while (i < n) removedQueue.push(gen[i++]);
  while (j < m) insertedQueue.push(fin[j++]);

  // Pair removals with insertions in order: those are substitutions.
  const pairs = Math.min(removedQueue.length, insertedQueue.length);
  for (let k = 0; k < pairs; k++) {
    edits.push({
      kind: 'substituted',
      generatedHoldId: removedQueue[k].hold_id ?? null,
      finalHoldId: insertedQueue[k].hold_id ?? null,
      generatedState: removedQueue[k].state,
      finalState: insertedQueue[k].state,
    });
  }
  for (let k = pairs; k < removedQueue.length; k++) {
    edits.push({
      kind: 'removed',
      generatedHoldId: removedQueue[k].hold_id ?? null,
      finalHoldId: null,
      generatedState: removedQueue[k].state,
    });
  }
  let freePoints = 0;
  for (let k = pairs; k < insertedQueue.length; k++) {
    const pt = insertedQueue[k];
    if (!pt.hold_id) freePoints++;
    edits.push({
      kind: pt.hold_id ? 'inserted' : 'free_point',
      generatedHoldId: null,
      finalHoldId: pt.hold_id ?? null,
      finalState: pt.state,
    });
  }
  freePoints +=
    fin.filter((pt) => !pt.hold_id).length > 0 && pairs > 0
      ? insertedQueue.slice(0, pairs).filter((pt) => !pt.hold_id).length
      : 0;

  const substituted = edits.filter((e) => e.kind === 'substituted').length;
  const inserted = edits.filter(
    (e) => e.kind === 'inserted' || e.kind === 'free_point',
  ).length;
  const removed = edits.filter((e) => e.kind === 'removed').length;
  const stateChanged = edits.filter((e) => e.kind === 'state_changed').length;
  const denom = Math.max(1, Math.max(n, m));
  const editRatio = Math.min(
    1,
    (substituted + inserted + removed + stateChanged * 0.5) / denom,
  );
  return {
    edits,
    kept,
    substituted,
    inserted,
    removed,
    stateChanged,
    freePoints,
    editRatio,
  };
}

/** Compact numeric summary stored with the generated-route metadata. */
export function summarizeRouteEdits(
  generated: TopoPath | null | undefined,
  final: TopoPath | null | undefined,
): Record<string, number> {
  if (!generated?.points || !final?.points) return {};
  const d = diffRoutePointsByHold(generated.points, final.points);
  return {
    kept: d.kept,
    substituted: d.substituted,
    inserted: d.inserted,
    removed: d.removed,
    state_changed: d.stateChanged,
    free_points: d.freePoints,
    edit_ratio: Number(d.editRatio.toFixed(3)),
  };
}
