import {
  CalibrationScaleEntry,
  DEFAULT_ROUTE_GENERATION_CONFIG,
  DetectedHold,
  defaultFootRule,
  footColorsFromTypes,
  FootRule,
  FootType,
  GENERATOR_VERSION,
  GeneratedRouteMetadata,
  GeneratedRouteProposal,
  GRADE_NUMBER_TO_LABEL,
  RouteGenerationConfig,
  TopoPath,
  TopoPoint,
  VERTICAL_LIFE_GRADES,
} from '../models';

import {
  annotatePointsWithBody,
  assignHands,
  detectCheatBeta,
  footHoldFitsRule,
  footRuleDifficultyDelta,
  planFootSequence,
  wallAngleDifficultyDelta,
} from './route-body.utils';
import { selectCalibrationScale } from './route-feedback-calibration.utils';
import { calculateRouteMoves, getRouteColor } from './topo-styles.utils';
import { getEffectiveHoldDifficulty } from './yolo-holds.utils';

const DEFAULT_ASPECT_RATIO = 1;
/** Standard bouldering wall height in meters (typical gym range: 3.5–4.5 m). */
export const DEFAULT_WALL_HEIGHT_METERS = 4.0;
const MIN_WALL_HEIGHT_METERS = 3.0;
const MAX_WALL_HEIGHT_METERS = 5.5;
/** Holds typically occupy ~88% of a panel's physical height (pad + top lip margin). */
const HOLD_TO_WALL_HEIGHT_FILL = 0.88;
/** Distance from the local wall top (in local wall-height units) still considered "top". */
const TOP_BAND_TOLERANCE = 0.09;
/**
 * A dedicated foot hold closer than this (edge-to-edge, canonical 4m units)
 * to an already-used hand hold is skipped: the hand hold itself can be reused.
 */
const FOOT_HAND_CLEARANCE = 0.08;
/** Minimum center-to-center distance (canonical 4m units) between any two hand holds. */
const MIN_HAND_CENTER_CLEARANCE = 0.038;
/** Hard cap: candidates with a likely easier unmarked beta are rejected. */
export const MAX_CHEAT_BETA_RISK = 0.92;
/**
 * Hard cap on moves without viable foot support under the foot rule: none
 * on easy grades, at most one on harder grades where a single campus-like
 * move can be part of the route.
 */
export function maxUnsupportedMoves(targetDifficulty: number): number {
  return targetDifficulty <= 2 ? 0 : 1;
}

/** Physical stance bounds (in meters) for boulder start feet. */
export const START_FOOT_MIN_HAND_DIST_METERS = 0.72;
export const START_FOOT_MIN_PAIR_METERS = 0.42;
export const START_FOOT_IDEAL_PAIR_METERS = 0.68;
export const START_FOOT_MAX_PAIR_METERS = 1.05;
const START_FOOT_MIN_DX_METERS = 0.28;
const START_FOOT_MAX_DY_METERS = 0.45;

/**
 * Start-hand height caps, in local wall-relative Y (0 = top, 1 = bottom).
 * Boulder starts must sit in the lower, standing/sit-start reachable band:
 * relY >= 0.60 keeps both start hands at or below ~40% of the wall height
 * (~1.6 m on a 4 m wall) instead of drifting up to mid-wall. Traverse starts
 * may sit a little higher (standing reach, ~52% of the wall) but never in
 * the upper half. On sparse/cropped walls with no holds inside the band the
 * pool widens in small steps and finally falls back to the lowest holds
 * available, so a route is still generated from the lowest possible start.
 */
export const BOULDER_START_MIN_RELATIVE_Y = 0.6;
export const BOULDER_START_MAX_RELATIVE_Y = 0.88;
export const TRAVERSE_START_MIN_RELATIVE_Y = 0.48;
export const TRAVERSE_START_MAX_RELATIVE_Y = 0.64;

type BoulderFlowStyle =
  | 'diagonal-right'
  | 'diagonal-left'
  | 's-curve'
  | 'athletic-alternating'
  | 'meandering';

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function dist(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function resolveAspectRatio(aspect?: number): number {
  if (!aspect || !Number.isFinite(aspect) || aspect <= 0) {
    return DEFAULT_ASPECT_RATIO;
  }
  return clamp(aspect, 0.35, 5);
}

function resolveWallHeightMeters(wallHeightMeters?: number): number {
  if (
    !wallHeightMeters ||
    !Number.isFinite(wallHeightMeters) ||
    wallHeightMeters <= 0
  ) {
    return DEFAULT_WALL_HEIGHT_METERS;
  }
  return clamp(
    wallHeightMeters,
    MIN_WALL_HEIGHT_METERS,
    MAX_WALL_HEIGHT_METERS,
  );
}

function quantile(sortedAsc: number[], q: number): number {
  if (sortedAsc.length === 0) return 0;
  if (sortedAsc.length === 1) return sortedAsc[0];
  const idx = clamp(q, 0, 1) * (sortedAsc.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const frac = idx - lo;
  return sortedAsc[lo] * (1 - frac) + sortedAsc[hi] * frac;
}

function holdVisualSize(hold: DetectedHold, aspect: number): number {
  const wH = Math.max(0.004, (hold.w || 0) * aspect);
  const hH = Math.max(0.004, hold.h || 0);
  return Math.sqrt(wH * hH);
}

export interface WallZoneMetrics {
  centerX: number;
  topY: number;
  bottomY: number;
  spanY: number;
  metersPerY: number;
  medianHoldSize: number;
}

/**
 * Per-zone perspective & height model of a climbing wall photo.
 * Delimits local top/bottom panel edges and estimates real-world meters per
 * normalized image-height unit across horizontal zones (and gentle vertical
 * foreshortening), calibrated to a standard 3.5–4.5 m bouldering wall.
 */
export interface WallGeometry {
  wallHeightMeters: number;
  aspect: number;
  zones: WallZoneMetrics[];
  topYAt(x: number): number;
  bottomYAt(x: number): number;
  spanYAt(x: number): number;
  relativeYAt(x: number, y: number): number;
  metersPerYAt(x: number, y?: number): number;
  scaleFactorAt(x: number, y?: number): number;
}

function smoothSeries(values: number[]): number[] {
  if (values.length <= 2) return [...values];
  return values.map((v, i) => {
    const prev = values[Math.max(0, i - 1)];
    const next = values[Math.min(values.length - 1, i + 1)];
    return prev * 0.25 + v * 0.5 + next * 0.25;
  });
}

function interpolateZoneField(
  zones: WallZoneMetrics[],
  x: number,
  getter: (z: WallZoneMetrics) => number,
): number {
  if (zones.length === 0) return 0;
  if (zones.length === 1 || x <= zones[0].centerX) return getter(zones[0]);
  const last = zones[zones.length - 1];
  if (x >= last.centerX) return getter(last);
  for (let i = 0; i < zones.length - 1; i++) {
    const a = zones[i];
    const b = zones[i + 1];
    if (x >= a.centerX && x <= b.centerX) {
      const span = Math.max(1e-6, b.centerX - a.centerX);
      const t = (x - a.centerX) / span;
      return getter(a) * (1 - t) + getter(b) * t;
    }
  }
  return getter(last);
}

/**
 * Estimates per-zone wall height, vertical bounds, and perspective depth scale
 * (meters per normalized image-height unit) directly from the detected holds.
 */
export function estimateWallGeometry(
  holds: DetectedHold[],
  aspectRatio?: number,
  wallHeightMeters?: number,
): WallGeometry {
  const aspect = resolveAspectRatio(aspectRatio);
  const heightM = resolveWallHeightMeters(wallHeightMeters);

  if (holds.length < 4) {
    const fallbackZone: WallZoneMetrics = {
      centerX: 0.5,
      topY: 0.05,
      bottomY: 0.95,
      spanY: 0.9,
      metersPerY: heightM,
      medianHoldSize: 0.03,
    };
    return {
      wallHeightMeters: heightM,
      aspect,
      zones: [fallbackZone],
      topYAt: () => fallbackZone.topY,
      bottomYAt: () => fallbackZone.bottomY,
      spanYAt: () => fallbackZone.spanY,
      relativeYAt: (_x, y) =>
        clamp((y - fallbackZone.topY) / fallbackZone.spanY, 0, 1),
      metersPerYAt: () => heightM,
      scaleFactorAt: () => heightM / DEFAULT_WALL_HEIGHT_METERS,
    };
  }

  const allYs = holds.map((h) => h.y).sort((a, b) => a - b);
  const allXs = holds.map((h) => h.x).sort((a, b) => a - b);
  const allSizes = holds
    .map((h) => holdVisualSize(h, aspect))
    .sort((a, b) => a - b);

  const globalTopY = quantile(allYs, 0.02);
  const globalBottomY = quantile(allYs, 0.98);
  const globalSpanY = clamp(globalBottomY - globalTopY, 0.28, 1.0);
  const globalWallSpanY = clamp(
    globalSpanY / HOLD_TO_WALL_HEIGHT_FILL,
    0.28,
    1.0,
  );
  const globalMetersPerY = heightM / globalWallSpanY;
  const globalMedianSize = Math.max(0.008, quantile(allSizes, 0.5));

  const minX = allXs[0];
  const maxX = allXs[allXs.length - 1];
  const xRange = Math.max(0.15, maxX - minX);
  const targetZoneCount =
    holds.length < 14
      ? 1
      : clamp(
          Math.round(aspect * 3),
          3,
          Math.min(9, Math.floor(holds.length / 5)),
        );

  const rawZones: WallZoneMetrics[] = [];
  const halfWindow = (xRange / Math.max(1, targetZoneCount)) * 0.85;

  for (let i = 0; i < targetZoneCount; i++) {
    const centerX =
      targetZoneCount === 1
        ? (minX + maxX) * 0.5
        : minX + ((i + 0.5) / targetZoneCount) * xRange;
    const localHolds = holds.filter(
      (h) => Math.abs(h.x - centerX) <= halfWindow,
    );

    if (localHolds.length < 4) {
      rawZones.push({
        centerX,
        topY: globalTopY,
        bottomY: globalBottomY,
        spanY: globalSpanY,
        metersPerY: globalMetersPerY,
        medianHoldSize: globalMedianSize,
      });
      continue;
    }

    const localYs = localHolds.map((h) => h.y).sort((a, b) => a - b);
    const localSizes = localHolds
      .map((h) => holdVisualSize(h, aspect))
      .sort((a, b) => a - b);

    const topY = quantile(localYs, 0.03);
    const bottomY = quantile(localYs, 0.97);
    const spanY = clamp(bottomY - topY, 0.25, 1.0);
    const wallSpanY = clamp(spanY / HOLD_TO_WALL_HEIGHT_FILL, 0.28, 1.0);
    const spanMetersPerY = heightM / wallSpanY;

    const medianHoldSize = Math.max(0.008, quantile(localSizes, 0.5));
    // Perspective depth cue: smaller holds in a zone indicate greater camera distance.
    const sizeDepthRatio = clamp(globalMedianSize / medianHoldSize, 0.72, 1.45);
    const sizeAdjustedMetersPerY = globalMetersPerY * sizeDepthRatio;

    // Blend vertical wall-span cue (dominant) with hold-size depth cue (especially
    // valuable when close side panels are cropped at the top/bottom frame edges).
    const blendedMetersPerY = clamp(
      spanMetersPerY * 0.65 + sizeAdjustedMetersPerY * 0.35,
      globalMetersPerY * 0.65,
      globalMetersPerY * 1.65,
    );

    rawZones.push({
      centerX,
      topY,
      bottomY,
      spanY,
      metersPerY: blendedMetersPerY,
      medianHoldSize,
    });
  }

  const smoothTop = smoothSeries(rawZones.map((z) => z.topY));
  const smoothBottom = smoothSeries(rawZones.map((z) => z.bottomY));
  const smoothMeters = smoothSeries(rawZones.map((z) => z.metersPerY));
  const zones: WallZoneMetrics[] = rawZones.map((z, i) => ({
    ...z,
    topY: smoothTop[i],
    bottomY: smoothBottom[i],
    spanY: clamp(smoothBottom[i] - smoothTop[i], 0.25, 1.0),
    metersPerY: smoothMeters[i],
  }));

  // Gentle vertical perspective foreshortening (camera tilted upward from floor):
  // compare median hold size in the upper third vs lower third of the wall.
  let verticalPerspectiveSlope = 0;
  if (holds.length >= 16) {
    const upperThird = holds
      .filter((h) => h.y <= globalTopY + globalSpanY * 0.35)
      .map((h) => holdVisualSize(h, aspect))
      .sort((a, b) => a - b);
    const lowerThird = holds
      .filter((h) => h.y >= globalTopY + globalSpanY * 0.65)
      .map((h) => holdVisualSize(h, aspect))
      .sort((a, b) => a - b);
    if (upperThird.length >= 4 && lowerThird.length >= 4) {
      const upperMed = quantile(upperThird, 0.5);
      const lowerMed = quantile(lowerThird, 0.5);
      if (upperMed > 0.005 && lowerMed > 0.005) {
        // Positive slope means upper holds look smaller (further from camera).
        const ratio = clamp(lowerMed / upperMed, 0.85, 1.3);
        verticalPerspectiveSlope = clamp(ratio - 1, -0.12, 0.22);
      }
    }
  }

  const topYAt = (x: number): number =>
    interpolateZoneField(zones, x, (z) => z.topY);
  const bottomYAt = (x: number): number =>
    interpolateZoneField(zones, x, (z) => z.bottomY);
  const spanYAt = (x: number): number =>
    clamp(bottomYAt(x) - topYAt(x), 0.25, 1.0);
  const relativeYAt = (x: number, y: number): number =>
    clamp((y - topYAt(x)) / spanYAt(x), 0, 1);
  const metersPerYAt = (x: number, y?: number): number => {
    const base = interpolateZoneField(zones, x, (z) => z.metersPerY);
    if (y === undefined || Math.abs(verticalPerspectiveSlope) < 0.02) {
      return base;
    }
    const relY = relativeYAt(x, y); // 0 = top, 1 = bottom
    const vFactor = clamp(
      1 + (0.5 - relY) * verticalPerspectiveSlope,
      0.88,
      1.18,
    );
    return base * vFactor;
  };
  const scaleFactorAt = (x: number, y?: number): number =>
    metersPerYAt(x, y) / DEFAULT_WALL_HEIGHT_METERS;

  return {
    wallHeightMeters: heightM,
    aspect,
    zones,
    topYAt,
    bottomYAt,
    spanYAt,
    relativeYAt,
    metersPerYAt,
    scaleFactorAt,
  };
}

function difficultyIntensity(targetDifficulty: number): number {
  return clamp((targetDifficulty - 1) / 4, 0, 1);
}

/**
 * Preferred minimum hand move distance, edge-to-edge, in image-height units
 * for a given difficulty (1..5). Harder grades space holds noticeably further
 * apart instead of clumping short moves.
 */
export function minHandReach(targetDifficulty: number): number {
  const t = difficultyIntensity(targetDifficulty);
  // Recalibrated softer: the old envelope (0.055..0.15) forced wide spacing
  // on almost every move, which made each grade climb about a grade harder.
  return clamp(0.045 + t * 0.075, 0.045, 0.12);
}

/**
 * Ideal target hand move distance, edge-to-edge, in image-height units for a
 * given difficulty (1..5). Easy routes stay compact and comfortable; hard
 * routes demand noticeably longer, athletic or dynamic reaches.
 */
export function idealHandReach(targetDifficulty: number): number {
  const t = difficultyIntensity(targetDifficulty);
  // Recalibrated softer (was 0.085..0.22, i.e. up to ~0.88 m edge-to-edge).
  return clamp(0.072 + t * 0.105, 0.072, 0.177);
}

/**
 * Maximum hand move distance, edge-to-edge, in image-height units for a given
 * difficulty (1..5). Harder grades unlock big powerful/dynamic spans.
 */
export function maxHandReach(targetDifficulty: number): number {
  const t = difficultyIntensity(targetDifficulty);
  // Recalibrated softer (was 0.145..0.29): big spans stay available on hard
  // grades, but no longer define the whole route.
  return clamp(0.125 + t * 0.115, 0.125, 0.24);
}

interface HoldReach {
  /** Signed horizontal delta in canonical 4m wall-height units (positive = right). */
  dxH: number;
  /** Signed vertical delta in canonical 4m wall-height units (positive = down). */
  dyH: number;
  centerDist: number;
  edgeDist: number;
  /** Signed horizontal delta in real meters (positive = right). */
  dxM: number;
  /** Signed vertical delta in real meters (positive = down). */
  dyM: number;
  /** Center-to-center distance in real meters. */
  centerDistM: number;
  /** Edge-to-edge distance in real meters. */
  edgeDistM: number;
}

function holdRadiusAlong(
  hold: DetectedHold,
  aspect: number,
  ux: number,
  uy: number,
): number {
  const rx = Math.max(0.003, (hold.w || 0) * aspect * 0.5);
  const ry = Math.max(0.003, (hold.h || 0) * 0.5);
  return Math.hypot(rx * ux, ry * uy);
}

/**
 * Measures the distance between two holds in aspect- and perspective-corrected
 * canonical wall-height units (1.0 = 4.0 m) as well as physical meters.
 * `edgeDist` subtracts the hold radii along the connecting direction so larger
 * holds effectively reach further.
 */
const reachCache = new WeakMap<
  WallGeometry,
  WeakMap<DetectedHold, WeakMap<DetectedHold, Map<number, HoldReach>>>
>();

function measureReach(
  from: DetectedHold,
  to: DetectedHold,
  aspect: number,
  geometry?: WallGeometry,
): HoldReach {
  // The builders and local repair re-measure the same hold pairs many
  // times per candidate; geometry objects are per-generation, so caching
  // on them is safe and bounded by the generation call.
  if (geometry) {
    let byFrom = reachCache.get(geometry);
    if (!byFrom) {
      byFrom = new WeakMap();
      reachCache.set(geometry, byFrom);
    }
    let byTo = byFrom.get(from);
    if (!byTo) {
      byTo = new WeakMap();
      byFrom.set(from, byTo);
    }
    let byAspect = byTo.get(to);
    if (!byAspect) {
      byAspect = new Map();
      byTo.set(to, byAspect);
    }
    const cached = byAspect.get(aspect);
    if (cached) return cached;
    const measured = measureReachUncached(from, to, aspect, geometry);
    byAspect.set(aspect, measured);
    return measured;
  }
  return measureReachUncached(from, to, aspect, geometry);
}

function measureReachUncached(
  from: DetectedHold,
  to: DetectedHold,
  aspect: number,
  geometry?: WallGeometry,
): HoldReach {
  const rawDxH = (to.x - from.x) * aspect;
  const rawDyH = to.y - from.y;
  const rawCenterDist = Math.hypot(rawDxH, rawDyH);
  if (rawCenterDist < 1e-6) {
    return {
      dxH: 0,
      dyH: 0,
      centerDist: 0,
      edgeDist: 0,
      dxM: 0,
      dyM: 0,
      centerDistM: 0,
      edgeDistM: 0,
    };
  }
  const ux = rawDxH / rawCenterDist;
  const uy = rawDyH / rawCenterDist;
  const radii =
    holdRadiusAlong(from, aspect, ux, uy) + holdRadiusAlong(to, aspect, ux, uy);
  const rawEdgeDist = Math.max(0, rawCenterDist - radii);

  const midX = (from.x + to.x) * 0.5;
  const midY = (from.y + to.y) * 0.5;
  const metersPerY = geometry
    ? geometry.metersPerYAt(midX, midY)
    : DEFAULT_WALL_HEIGHT_METERS;
  const scale = metersPerY / DEFAULT_WALL_HEIGHT_METERS;

  return {
    dxH: rawDxH * scale,
    dyH: rawDyH * scale,
    centerDist: rawCenterDist * scale,
    edgeDist: rawEdgeDist * scale,
    dxM: rawDxH * metersPerY,
    dyM: rawDyH * metersPerY,
    centerDistM: rawCenterDist * metersPerY,
    edgeDistM: rawEdgeDist * metersPerY,
  };
}

/** Edge-to-edge distance between two holds in canonical wall-height units. */
export function edgeReachBetween(
  from: DetectedHold,
  to: DetectedHold,
  aspectRatio?: number,
  geometry?: WallGeometry,
): number {
  return measureReach(from, to, resolveAspectRatio(aspectRatio), geometry)
    .edgeDist;
}

/** Maps a VERTICAL_LIFE_GRADES integer (10=5a .. 29=8a) onto 1..5 difficulty. */
export function gradeToDifficultyTarget(grade: number): number {
  return clamp(1 + ((grade - 10) / 19) * 4, 1, 5);
}

/**
 * Difficulty the generator actually aims at for a grade. Generated boulders
 * and traverses were climbing roughly a grade harder than labelled because
 * every move was held to the nominal target (hold difficulty, reach and a
 * long crux zone all at once). The calibrated target compresses the nominal
 * scale towards the easy end — 5a stays 1, 6a drops from ~2.3 to ~2.0, 7a
 * from ~3.9 to ~3.4 and 8a from 5 to ~4.3 — while staying strictly
 * monotonic in grade. Traverses are softened further, and more so the more
 * moves they have, because accumulated fatigue is part of their difficulty:
 * a long traverse must not demand boulder-grade moves from start to finish.
 */
export function calibratedDifficultyTarget(
  grade: number,
  isTraverse = false,
  targetMoves = 0,
): number {
  const nominal = gradeToDifficultyTarget(grade);
  let calibrated = 1 + (nominal - 1) * 0.82;
  if (isTraverse) {
    const fatigue = clamp((targetMoves - 8) * 0.035, 0, 0.35);
    calibrated -= 0.12 + fatigue;
  }
  return clamp(calibrated, 1, 5);
}

/**
 * Applies the automatic calibration scale as a bounded additive shift on
 * the 1..5 difficulty scale instead of multiplying the target: multiplying
 * pushed easy grades below the scale floor (5a at scale 0.82 aimed at 0.82,
 * which no route can estimate) and moved hard grades far more than easy
 * ones for the same feedback.
 */
export function applyCalibrationScale(
  targetDifficulty: number,
  calibrationScale: number | null | undefined,
): number {
  const scale = clamp(calibrationScale ?? 1, 0.82, 1.15);
  const shift = clamp((scale - 1) * 2, -0.36, 0.3);
  return clamp(targetDifficulty + shift, 1, 5);
}

/**
 * Difficulty the builders aim at while constructing the sequence. Wall
 * inclination and the foot rule make the same line harder, so they are
 * subtracted from the construction target up front — holds and reaches are
 * chosen softer on an overhang or with small feet — instead of only
 * inflating the final estimate and hoping candidate selection compensates.
 * The estimated difficulty of the finished route (which includes those
 * deltas) is still compared against the uncompensated grade target.
 */
export function constructionDifficultyTarget(
  grade: number,
  isTraverse: boolean,
  targetMoves: number,
  body: GenerationBodyOptions = {},
): { gradeTarget: number; constructionTarget: number } {
  const gradeTarget = applyCalibrationScale(
    calibratedDifficultyTarget(grade, isTraverse, targetMoves),
    body.calibrationScale,
  );
  const environmentDelta =
    wallAngleDifficultyDelta(body.wallAngleDegrees) * 0.45 +
    footRuleDifficultyDelta(
      body.footRule ?? defaultFootRule(isTraverse),
      body.footTypes ?? [],
    ) *
      0.5;
  return {
    gradeTarget,
    constructionTarget: clamp(gradeTarget - environmentDelta, 1, 5),
  };
}

/**
 * Character of one generated route, drawn before building it. Two routes at
 * the same grade can legitimately differ: a short, sharp crux with easy
 * climbing around it, or a sustained route whose difficulty is spread out;
 * the crux can sit early or late; and a direction bias leans the movement
 * (left/right on boulders, up/down steps on traverses) without scripting it.
 */
interface RouteProfile {
  cruxCenter: number;
  cruxWidth: number;
  sustained: boolean;
  directionBias: number;
}

function drawRouteProfile(rng: () => number): RouteProfile {
  const sustained = rng() < 0.35;
  return {
    cruxCenter: 0.3 + rng() * 0.45,
    cruxWidth: sustained ? 0.28 + rng() * 0.14 : 0.11 + rng() * 0.08,
    sustained,
    directionBias: rng() * 2 - 1,
  };
}

function cruxWindowAt(progress: number, profile: RouteProfile): number {
  return Math.exp(
    -Math.pow((progress - profile.cruxCenter) / profile.cruxWidth, 2),
  );
}

/**
 * Desired hold difficulty for one step of a route. Instead of demanding the
 * full target difficulty on every move (plus extra through a long crux
 * zone), most moves sit comfortably below target and only the profile's
 * crux window approaches it: short-crux routes get a lower base and a
 * sharper peak, sustained routes a higher base and a gentler peak, so both
 * land near the same overall grade. Traverse steps also ease off towards
 * the end to account for fatigue.
 */
function stepDesiredDifficulty(
  targetDiff: number,
  progress: number,
  profile: RouteProfile,
  intensity: number,
  isTraverse: boolean,
): number {
  const cruxWindow = cruxWindowAt(progress, profile);
  const baseOffset = profile.sustained
    ? 0.38 - intensity * 0.1
    : 0.68 - intensity * 0.15;
  const base = targetDiff - baseOffset;
  const cruxBoost =
    (profile.sustained ? 0.32 : 0.62) * (0.75 + intensity * 0.35) * cruxWindow;
  const fatigueEase = isTraverse ? 0.35 * progress * progress : 0;
  return clamp(base + cruxBoost - fatigueEase, 1, 5);
}

/** Reach multiplier for one step: only the crux window stretches out. */
function stepReachFactor(
  progress: number,
  profile: RouteProfile,
  intensity: number,
  isTraverse: boolean,
): number {
  const cruxWindow = cruxWindowAt(progress, profile);
  const fatigueEase = isTraverse ? 0.12 * progress : 0;
  const stretch = profile.sustained ? 0.1 : 0.2;
  return 0.88 + (stretch + intensity * 0.12) * cruxWindow - fatigueEase;
}

interface MoveVector {
  ux: number;
  uy: number;
}

function moveVectors(
  sequence: DetectedHold[],
  startCount: number,
  aspect: number,
  geometry?: WallGeometry,
): MoveVector[] {
  const vectors: MoveVector[] = [];
  for (let i = Math.max(1, startCount); i < sequence.length; i++) {
    const reach = measureReach(sequence[i - 1], sequence[i], aspect, geometry);
    const len = Math.hypot(reach.dxH, reach.dyH);
    if (len < 1e-6) continue;
    vectors.push({ ux: reach.dxH / len, uy: reach.dyH / len });
  }
  return vectors;
}

/**
 * Scores how much a candidate move varies the route's movement directions.
 * Repeating (nearly) the same vector as the previous move, or filling the
 * route with moves in one compass sector, is penalised; a clear change of
 * angle is rewarded. This is what stops generated routes from reading as
 * the same diagonal/vertical pattern over and over. Traverses necessarily
 * keep travelling sideways, so their penalty is scaled down and vertical
 * up/down alternation is what gets rewarded there instead.
 */
function directionDiversityScore(
  sequence: DetectedHold[],
  startCount: number,
  candidate: HoldReach,
  aspect: number,
  isTraverse: boolean,
  geometry?: WallGeometry,
): number {
  const len = Math.hypot(candidate.dxH, candidate.dyH);
  if (len < 1e-6) return 0;
  const ux = candidate.dxH / len;
  const uy = candidate.dyH / len;
  const previous = moveVectors(sequence, startCount, aspect, geometry);
  if (previous.length === 0) return 0;

  const scale = isTraverse ? 0.45 : 1;
  let score = 0;

  const last = previous[previous.length - 1];
  const lastCos = ux * last.ux + uy * last.uy;
  if (lastCos > 0.92) {
    score -= 0.9 * scale;
  } else if (lastCos > 0.78) {
    score -= 0.45 * scale;
  } else if (lastCos > -0.35 && lastCos < 0.65) {
    score += 0.28 * scale;
  }

  // Route-level repetition: many earlier moves in (nearly) this direction,
  // or many moves in the same compass sector, make the route feel scripted.
  let similar = 0;
  let sameSector = 0;
  const sector = Math.round(Math.atan2(uy, ux) / (Math.PI / 4));
  for (const v of previous) {
    if (ux * v.ux + uy * v.uy > 0.85) similar++;
    if (Math.round(Math.atan2(v.uy, v.ux) / (Math.PI / 4)) === sector) {
      sameSector++;
    }
  }
  score -= Math.min(0.9, similar * 0.22) * scale;
  if (sameSector >= 2) score -= Math.min(0.7, (sameSector - 1) * 0.25) * scale;

  if (isTraverse) {
    // Reward alternating up/down steps instead of a flat sideways shuffle.
    const lastDy = last.uy;
    if (Math.abs(uy) >= 0.3 && Math.abs(lastDy) >= 0.3) {
      score += Math.sign(uy) !== Math.sign(lastDy) ? 0.35 : -0.3;
    }
  }
  return score;
}

/**
 * Strong non-linear hold-difficulty fit in [-3.5, 1].
 * Rewards holds near `desiredDiff` and heavily penalizes big mismatches (e.g.
 * jugs on 7b+ or tiny crimps on 5a) while remaining smooth for sparse walls.
 */
function scoreHoldDifficulty(holdDiff: number, desiredDiff: number): number {
  // Asymmetric: a hold harder than desired hurts the grade far more than a
  // hold easier than desired, so overshooting is penalised extra. This is
  // what keeps single hard holds out of easy routes.
  const delta = holdDiff - desiredDiff;
  const absDelta = delta > 0 ? delta * 1.35 : -delta;
  const base = 1 - Math.pow(absDelta / 2.2, 1.55);
  const mismatchPenalty =
    absDelta > 1.4 ? -Math.pow(absDelta - 1.4, 1.6) * 0.9 : 0;
  return clamp(base + mismatchPenalty, -3.5, 1);
}

/**
 * Scores a move's edge-to-edge distance against the grade's reach envelope.
 * Penalizes cramped moves below `minReach`, peaks at `idealReach`, and keeps
 * big dynamic moves near `maxReach` attractive on harder grades.
 */
function scoreMoveReach(
  edgeDist: number,
  minReach: number,
  idealReach: number,
  maxReach: number,
  intensity: number,
): number {
  if (edgeDist < minReach) {
    const deficit = 1 - edgeDist / Math.max(0.01, minReach);
    return -1.85 * Math.pow(deficit, 1.15);
  }
  if (edgeDist <= idealReach) {
    const span = Math.max(0.015, idealReach - minReach);
    const t = (edgeDist - minReach) / span;
    return 0.15 + 0.85 * t;
  }
  const upperSpan = Math.max(0.02, maxReach - idealReach);
  const over = clamp((edgeDist - idealReach) / upperSpan, 0, 1.4);
  const stretchBonus = 0.25 + intensity * 0.4;
  return clamp(1 - over * (1 - stretchBonus), -0.5, 1);
}

function pickWeightedTop<T>(
  scored: { item: T; score: number }[],
  rng: () => number,
  topK = 3,
  temperature = 0.36,
): T | null {
  if (scored.length === 0) return null;
  scored.sort((a, b) => b.score - a.score);
  const pool = scored.slice(0, Math.min(topK, scored.length));
  const bestScore = pool[0].score;
  const safeTemp = Math.max(0.08, temperature);
  const weights = pool.map((p) =>
    Math.exp(clamp((p.score - bestScore) / safeTemp, -12, 0)),
  );
  const total = weights.reduce((acc, w) => acc + w, 0);
  let r = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i].item;
  }
  return pool[0].item;
}

const VALID_GRADE_NUMBERS: number[] = Object.keys(GRADE_NUMBER_TO_LABEL)
  .map(Number)
  .filter((n) => Number.isFinite(n) && n > 0)
  .sort((a, b) => a - b);

/** Selectable French grades (5a..8a) used by AI route-generation dialogs. */
export const AI_SELECTABLE_GRADES: readonly number[] =
  VALID_GRADE_NUMBERS.filter((n) => n >= 10 && n <= 29);

function buildGradePlan(
  count: number,
  minGrade: number,
  maxGrade: number,
): number[] {
  if (count <= 0) return [];
  const lo = Math.min(minGrade, maxGrade);
  const hi = Math.max(minGrade, maxGrade);
  const validInRange = VALID_GRADE_NUMBERS.filter((g) => g >= lo && g <= hi);
  const pool =
    validInRange.length > 0 ? validInRange : [VERTICAL_LIFE_GRADES.G6a];
  const grades: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const idx = Math.min(pool.length - 1, Math.round(t * (pool.length - 1)));
    grades.push(pool[idx]);
  }
  return grades;
}

function pathSimilarity(a: TopoPoint[], b: TopoPoint[]): number {
  const handsA = a.filter((p) => p.state !== 'foot');
  const handsB = b.filter((p) => p.state !== 'foot');
  if (handsA.length === 0 || handsB.length === 0) return 0;
  let matches = 0;
  for (const pa of handsA) {
    if (handsB.some((pb) => dist(pa, pb) < 0.035)) {
      matches++;
    }
  }
  const union = handsA.length + handsB.length - matches;
  return union > 0 ? matches / union : 0;
}

function selectFootHolds(
  handHolds: DetectedHold[],
  allHolds: DetectedHold[],
  targetDifficulty: number,
  rng: () => number,
  isTraverse = false,
  aspect = DEFAULT_ASPECT_RATIO,
  startCount = 1,
  geometry?: WallGeometry,
  body: GenerationBodyOptions = {},
): DetectedHold[] {
  if (handHolds.length === 0) return [];
  const footRule = body.footRule ?? defaultFootRule(isTraverse);
  // Free feet on a boulder means no marked feet at all. Traverses keep
  // marking feet with the foot colour only, as decided for that kind.
  if (!isTraverse && footRule === 'free') return [];
  const fitsFootRule = (hold: DetectedHold): boolean =>
    footHoldFitsRule(hold, footRule, body.footTypes ?? []);
  const intensity = difficultyIntensity(targetDifficulty);
  const safeStartCount = clamp(startCount, 1, handHolds.length);
  // Hand holds (including holds already used by the hands earlier in the
  // route) can also be valid foot holds later on. Start and top markers stay
  // reserved so the route's start and end remain visually distinct.
  const reservedIds = new Set<string>();
  for (let i = 0; i < safeStartCount; i++) {
    reservedIds.add(handHolds[i].id);
  }
  reservedIds.add(handHolds[handHolds.length - 1].id);

  const handIds = new Set(handHolds.map((h) => h.id));
  const isNearUsedHand = (hold: DetectedHold): boolean =>
    handHolds.some((hand) => {
      if (hand.id === hold.id) return false;
      const scaled = measureReach(hand, hold, aspect, geometry).edgeDist;
      const raw = measureReach(hand, hold, aspect).edgeDist;
      return Math.min(scaled, raw) < FOOT_HAND_CLEARANCE;
    });
  const usedIds = new Set<string>();
  const handXsH = handHolds.map((h) => h.x * aspect);
  const lowestHandY = Math.max(...handHolds.map((h) => h.y));
  const minHandXH = Math.min(...handXsH);
  const maxHandXH = Math.max(...handXsH);

  if (isTraverse) {
    // Divide the traverse horizontally into even buckets so feet are spread
    // across the start, middle, and end instead of bunching at the edges.
    // Every foot must stay within realistic physical reach (in meters) of the
    // local hand hold(s) above it, adjusted for perspective/depth.
    const spanH = Math.max(0.12, maxHandXH - minHandXH);
    // More marked feet than before, especially on traverses where fatigue
    // makes sparse feet a hidden difficulty multiplier.
    const footDensity = 0.8 - intensity * 0.22;
    const bucketCount = Math.max(
      3,
      Math.min(8, Math.round(handHolds.length * footDensity)),
    );
    const bucketWH = spanH / bucketCount;
    const picked: DetectedHold[] = [];

    const collectBucketCandidates = (
      bMinXH: number,
      bMaxXH: number,
      bCenterXH: number,
      minGlobalDyM: number,
      minLocalDyM: number,
      maxLocalDyM: number,
      maxLocalDxM: number,
    ): { item: DetectedHold; score: number }[] => {
      const bucketCandidates: { item: DetectedHold; score: number }[] = [];
      for (const hold of allHolds) {
        if (usedIds.has(hold.id) || reservedIds.has(hold.id)) continue;
        if (!fitsFootRule(hold)) continue;
        if (!handIds.has(hold.id) && isNearUsedHand(hold)) continue;
        const xH = hold.x * aspect;
        if (xH < bMinXH || xH > bMaxXH) continue;
        const localMetersPerY = geometry
          ? geometry.metersPerYAt(hold.x, hold.y)
          : DEFAULT_WALL_HEIGHT_METERS;
        // Traverse feet must sit clearly below the hand line so there is
        // comfortable vertical room for the climber's torso and legs.
        const globalDyM = (hold.y - lowestHandY) * localMetersPerY;
        if (globalDyM < minGlobalDyM || globalDyM > 1.75) continue;
        if (
          picked.some(
            (p) => measureReach(p, hold, aspect, geometry).centerDistM <= 0.3,
          )
        ) {
          continue;
        }

        // Measure stance relative to the closest hand hold positioned above
        // this foot: horizontally close underneath, vertically ~1.10 m below.
        let bestLocalProximity = -Infinity;
        for (const hand of handHolds) {
          const reach = measureReach(hand, hold, aspect, geometry);
          const localDyM = reach.dyM;
          if (localDyM < minLocalDyM || localDyM > maxLocalDyM) continue;
          const localDxM = Math.abs(reach.dxM);
          if (localDxM > maxLocalDxM) continue;
          const verticalFit = 1 - Math.abs(localDyM - 1.1) / 0.72;
          const horizontalFit = 1 - localDxM / Math.max(0.4, maxLocalDxM);
          const proximity = verticalFit * 0.95 + horizontalFit * 0.7;
          if (proximity > bestLocalProximity) bestLocalProximity = proximity;
        }
        if (bestLocalProximity === -Infinity) continue;

        const centerFit = 1 - Math.abs(xH - bCenterXH) / (bucketWH + 0.05);
        const roleBonus = hold.role === 'foot' ? 0.45 : 0;
        const reuseBonus = handIds.has(hold.id) ? 0.3 : 0;
        const diffScore = scoreHoldDifficulty(
          getEffectiveHoldDifficulty(hold),
          clamp(targetDifficulty - 0.7, 1, 5),
        );

        bucketCandidates.push({
          item: hold,
          score:
            bestLocalProximity * 1.4 +
            centerFit * 0.65 +
            roleBonus +
            reuseBonus +
            diffScore * 0.45 +
            rng() * 0.08,
        });
      }
      return bucketCandidates;
    };

    for (let b = 0; b < bucketCount; b++) {
      const bMinXH = minHandXH + b * bucketWH - 0.04;
      const bMaxXH = minHandXH + (b + 1) * bucketWH + 0.04;
      const bCenterXH = minHandXH + (b + 0.5) * bucketWH;

      let bucketCandidates = collectBucketCandidates(
        bMinXH,
        bMaxXH,
        bCenterXH,
        0.48,
        0.72,
        1.68,
        0.75,
      );
      if (bucketCandidates.length === 0) {
        bucketCandidates = collectBucketCandidates(
          bMinXH,
          bMaxXH,
          bCenterXH,
          0.32,
          0.56,
          1.92,
          1.0,
        );
      }

      const best = pickWeightedTop(bucketCandidates, rng, 2, 0.25);
      if (best) {
        picked.push(best);
        usedIds.add(best.id);
      }
    }
    return picked;
  }

  // Boulder start feet must leave enough physical room for a climber's body
  // between the start hand(s) and start feet (>= ~0.72 m). When the start hand
  // is high enough off the floor, feet sit well below it (~0.95 m drop). When
  // the start hand is very low (sit-start), feet drop near the bottom edge
  // and/or shift out to the side so the climber can start laterally.
  const startHands = handHolds.slice(0, safeStartCount);
  const startCenterX =
    startHands.reduce((sum, h) => sum + h.x, 0) / startHands.length;
  const lowestStartHand = startHands.reduce((lowest, h) =>
    h.y > lowest.y ? h : lowest,
  );
  const localBottomY = geometry ? geometry.bottomYAt(lowestStartHand.x) : 0.95;
  const localMetersPerY = geometry
    ? geometry.metersPerYAt(lowestStartHand.x, lowestStartHand.y)
    : DEFAULT_WALL_HEIGHT_METERS;
  const availableDropM = Math.max(
    0,
    (localBottomY - lowestStartHand.y) * localMetersPerY,
  );
  const isLowStart = availableDropM < 0.85;
  const footDesiredDiff = clamp(targetDifficulty - 0.7, 1, 5);

  const collectStartFootCandidates = (
    anchorHands: DetectedHold[],
    minHandDistM: number,
    minDyM: number,
    maxDxM: number,
    maxDyM: number,
    maxCenterDistM: number,
  ): { item: DetectedHold; score: number }[] => {
    const result: { item: DetectedHold; score: number }[] = [];
    for (const hold of allHolds) {
      if (usedIds.has(hold.id) || reservedIds.has(hold.id)) continue;
      if (!fitsFootRule(hold)) continue;
      if (!handIds.has(hold.id) && isNearUsedHand(hold)) continue;
      if (hold.y < lowestHandY - 0.01) continue;

      // Never scrunch a start foot right next to ANY start hand: a climber's
      // body must physically fit between hands and feet.
      let minDistToStartM = Number.POSITIVE_INFINITY;
      let bestStartScore = -Infinity;
      for (const hand of anchorHands) {
        const reach = measureReach(hand, hold, aspect, geometry);
        if (reach.centerDistM < minDistToStartM) {
          minDistToStartM = reach.centerDistM;
        }
        const dyM = reach.dyM;
        const dxM = Math.abs(reach.dxM);
        if (dyM < -0.02 || dyM > maxDyM || dxM > maxDxM) continue;
        if (reach.centerDistM > maxCenterDistM) continue;

        // Require either sufficient vertical drop or a genuine sideways start
        // stance so the climber's torso/legs fit comfortably.
        const hasVerticalRoom = dyM >= minDyM;
        const hasSidewaysRoom = dxM >= 0.62 && dyM >= (isLowStart ? 0.0 : 0.25);
        if (!hasVerticalRoom && !hasSidewaysRoom) continue;

        let proximity: number;
        if (isLowStart) {
          // Very low start: reward holds near the floor and/or laterally offset
          // (~0.70–0.95 m total distance) for a realistic sit/sideways start.
          const footRelY = geometry
            ? geometry.relativeYAt(hold.x, hold.y)
            : hold.y;
          const lowFloorBonus =
            footRelY >= 0.82 ? 0.45 : footRelY >= 0.74 ? 0.2 : -0.2;
          const distFit = 1 - Math.abs(reach.centerDistM - 0.92) / 0.55;
          const lateralFit = 1 - Math.abs(dxM - 0.72) / Math.max(0.5, maxDxM);
          proximity = distFit * 0.85 + lateralFit * 0.45 + lowFloorBonus;
        } else {
          // Normal start: ideal ~0.95 m drop below the start hand (~1.00 m total).
          const verticalFit = 1 - Math.abs(dyM - 0.95) / Math.max(0.55, maxDyM);
          const distFit = 1 - Math.abs(reach.centerDistM - 1.02) / 0.58;
          const horizontalPenalty = (dxM / Math.max(0.5, maxDxM)) * 0.35;
          proximity = verticalFit * 0.85 + distFit * 0.55 - horizontalPenalty;
        }
        if (proximity > bestStartScore) bestStartScore = proximity;
      }
      if (minDistToStartM < minHandDistM) continue;
      if (bestStartScore === -Infinity) continue;

      const roleBonus = hold.role === 'foot' ? 0.5 : 0;
      const reuseBonus = handIds.has(hold.id) ? 0.25 : 0;
      const diffScore = scoreHoldDifficulty(
        getEffectiveHoldDifficulty(hold),
        footDesiredDiff,
      );
      result.push({
        item: hold,
        score:
          bestStartScore * 2.1 +
          roleBonus +
          reuseBonus +
          diffScore * 0.42 +
          rng() * 0.08,
      });
    }
    return result;
  };

  let candidates = isLowStart
    ? collectStartFootCandidates(
        startHands,
        START_FOOT_MIN_HAND_DIST_METERS,
        0.12,
        1.15,
        1.15,
        1.45,
      )
    : collectStartFootCandidates(startHands, 0.76, 0.58, 0.75, 1.4, 1.5);
  if (candidates.length === 0) {
    candidates = isLowStart
      ? collectStartFootCandidates(startHands, 0.68, 0.0, 1.25, 1.3, 1.55)
      : collectStartFootCandidates(
          startHands,
          START_FOOT_MIN_HAND_DIST_METERS,
          0.42,
          1.08,
          1.55,
          1.62,
        );
  }
  if (candidates.length === 0 && handHolds.length > safeStartCount) {
    candidates = collectStartFootCandidates(
      handHolds.slice(0, Math.min(2, handHolds.length)),
      0.68,
      isLowStart ? 0.0 : 0.38,
      1.18,
      1.55,
      1.62,
    );
  }

  candidates.sort((a, b) => b.score - a.score);
  if (candidates.length === 0) return [];

  // Two start feet are the norm at every grade; a single technical
  // foothold is the exception, not a coin flip on harder grades.
  const twoFeetChance = clamp(0.9 - intensity * 0.35, 0.45, 0.92);
  const wantTwoFeet = rng() < twoFeetChance && candidates.length >= 2;
  if (!wantTwoFeet) {
    return [candidates[0].item];
  }

  // Jointly score valid pairs of start feet so the two feet are always spaced
  // within [START_FOOT_MIN_PAIR_METERS, START_FOOT_MAX_PAIR_METERS], with real
  // horizontal spread (not stacked) and similar height, preferring a balanced
  // left/right stance around the start hand(s).
  const topPool = candidates.slice(0, Math.min(16, candidates.length));
  let bestPair: [DetectedHold, DetectedHold] | null = null;
  let bestPairScore = -Infinity;

  for (let i = 0; i < topPool.length; i++) {
    for (let j = i + 1; j < topPool.length; j++) {
      const a = topPool[i];
      const b = topPool[j];
      const pairReach = measureReach(a.item, b.item, aspect, geometry);
      if (
        pairReach.centerDistM < START_FOOT_MIN_PAIR_METERS ||
        pairReach.centerDistM > START_FOOT_MAX_PAIR_METERS
      ) {
        continue;
      }
      if (Math.abs(pairReach.dxM) < START_FOOT_MIN_DX_METERS) continue;
      if (Math.abs(pairReach.dyM) > START_FOOT_MAX_DY_METERS) continue;

      const spanHalfRange =
        (START_FOOT_MAX_PAIR_METERS - START_FOOT_MIN_PAIR_METERS) * 0.5;
      const distFit =
        1 -
        Math.abs(pairReach.centerDistM - START_FOOT_IDEAL_PAIR_METERS) /
          Math.max(0.2, spanHalfRange);
      const heightBalance =
        1 - Math.abs(pairReach.dyM) / START_FOOT_MAX_DY_METERS;
      const straddlesStart =
        (a.item.x - startCenterX) * (b.item.x - startCenterX) <= 0 ? 0.55 : 0;

      const pairScore =
        a.score +
        b.score +
        distFit * 1.45 +
        heightBalance * 0.5 +
        straddlesStart;
      if (pairScore > bestPairScore) {
        bestPairScore = pairScore;
        bestPair = [a.item, b.item];
      }
    }
  }

  return bestPair ?? [candidates[0].item];
}

export interface GenerationBodyOptions {
  footRule?: FootRule;
  /** Selected types/colours when footRule is 'type' (several allowed). */
  footTypes?: FootType[] | null;
  wallAngleDegrees?: number | null;
  /** Automatic calibration scale from feedback and ascents (1 = neutral). */
  calibrationScale?: number | null;
}

interface SequenceCandidateResult {
  cheatBetaRisk: number;
  unsupportedMoves: number;
  points: TopoPoint[];
  quality: number;
  /** Whole-route difficulty estimate on the 1..5 hold-difficulty scale. */
  estimatedDifficulty: number;
  /** Calibrated target this candidate was generated for. */
  targetDifficulty: number;
  /** Compass sector (0..7) of each hand move, for batch diversity. */
  directionPattern: number[];
  hardConstraintsOk: boolean;
}

/**
 * Estimates the difficulty of a complete route on the same 1..5 scale as
 * hold difficulty, combining the crux (hardest moves), the average move
 * (hold difficulty + reach) and accumulated load/fatigue. This is the
 * generate-and-evaluate yardstick: candidates are chosen by how close this
 * estimate lands to the calibrated grade target, instead of assuming that
 * aiming every step at the grade automatically produces a route at grade.
 */
function estimateSequenceDifficulty(
  sequence: DetectedHold[],
  startCount: number,
  isTraverse: boolean,
  aspect: number,
  geometry?: WallGeometry,
  body: GenerationBodyOptions = {},
): number {
  if (sequence.length < 2) return 1;
  const stepDiffs: number[] = [];
  for (let i = Math.max(1, startCount); i < sequence.length; i++) {
    const reach = measureReach(sequence[i - 1], sequence[i], aspect, geometry);
    const reachDiff = clamp(1 + (reach.edgeDist - 0.045) / 0.038, 1, 5);
    const holdDiff = getEffectiveHoldDifficulty(sequence[i]);
    stepDiffs.push(
      0.62 * holdDiff +
        0.38 * reachDiff +
        wallAngleDifficultyDelta(body.wallAngleDegrees) * 0.55,
    );
  }
  if (stepDiffs.length === 0) return 1;
  const sortedDesc = [...stepDiffs].sort((a, b) => b - a);
  const crux =
    sortedDesc.slice(0, 2).reduce((acc, d) => acc + d, 0) /
    Math.min(2, sortedDesc.length);
  const avgStep = stepDiffs.reduce((acc, d) => acc + d, 0) / stepDiffs.length;
  const accumulatedLoad =
    stepDiffs.reduce((acc, d) => acc + Math.max(0, d - 2.2), 0) /
    Math.sqrt(stepDiffs.length);
  const fatigueComponent = clamp(1 + accumulatedLoad * 0.55, 1, 5);
  const traverseLengthLoad = isTraverse
    ? clamp((stepDiffs.length - 8) * 0.02, 0, 0.2)
    : 0;
  return clamp(
    0.42 * crux +
      0.38 * avgStep +
      0.2 * fatigueComponent +
      traverseLengthLoad +
      footRuleDifficultyDelta(body.footRule, body.footTypes ?? []),
    1,
    5,
  );
}

/**
 * Public wrapper around the whole-route difficulty estimate, for a route
 * path over detected holds. Returns a value on the 1..5 scale comparable
 * to `calibratedDifficultyTarget(grade, isTraverse, moves)`.
 */
export function estimateGeneratedRouteDifficulty(
  holds: DetectedHold[],
  points: TopoPoint[],
  isTraverse: boolean,
  aspectRatio?: number,
): number {
  const aspect = resolveAspectRatio(aspectRatio);
  const geometry = estimateWallGeometry(holds, aspect);
  const handPoints = points.filter((pt) => pt.state !== 'foot');
  const byId = new Map(holds.map((h) => [h.id, h]));
  const sequence = handPoints
    .map(
      (pt) =>
        (pt.hold_id ? byId.get(pt.hold_id) : undefined) ??
        holds.find((h) => dist(h, pt) < 0.005),
    )
    .filter((h): h is DetectedHold => Boolean(h));
  const startCount = Math.max(
    1,
    handPoints.filter((pt) => pt.state === 'start').length,
  );
  return estimateSequenceDifficulty(
    sequence,
    startCount,
    isTraverse,
    aspect,
    geometry,
  );
}

function directionPatternOf(
  sequence: DetectedHold[],
  startCount: number,
  aspect: number,
  geometry?: WallGeometry,
): number[] {
  const pattern: number[] = [];
  for (let i = Math.max(1, startCount); i < sequence.length; i++) {
    const reach = measureReach(sequence[i - 1], sequence[i], aspect, geometry);
    const sector =
      ((Math.round(Math.atan2(reach.dyH, reach.dxH) / (Math.PI / 4)) % 8) + 8) %
      8;
    pattern.push(sector);
  }
  return pattern;
}

function directionPatternFromPoints(
  points: TopoPoint[],
  aspect: number,
): number[] {
  const hands = points.filter((pt) => pt.state !== 'foot');
  const pattern: number[] = [];
  for (let i = 1; i < hands.length; i++) {
    const dxH = (hands[i].x - hands[i - 1].x) * aspect;
    const dyH = hands[i].y - hands[i - 1].y;
    const sector =
      ((Math.round(Math.atan2(dyH, dxH) / (Math.PI / 4)) % 8) + 8) % 8;
    pattern.push(sector);
  }
  return pattern;
}

/** Cosine similarity of two direction-sector histograms, in [0, 1]. */
function directionPatternSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const hist = (pattern: number[]): number[] => {
    const counts = new Array<number>(8).fill(0);
    for (const sector of pattern) counts[sector]++;
    return counts.map((c) => c / pattern.length);
  };
  const ha = hist(a);
  const hb = hist(b);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < 8; i++) {
    dot += ha[i] * hb[i];
    normA += ha[i] * ha[i];
    normB += hb[i] * hb[i];
  }
  return normA > 0 && normB > 0 ? dot / Math.sqrt(normA * normB) : 0;
}

/**
 * Hard constraints, kept separate from scoring: a candidate that breaks one
 * is discarded outright, however good its other qualities are. Covers a
 * reachable low start, feasible reach between consecutive hands, a viable
 * finish (top band on boulders, separated end on traverses) and viable
 * feet. `startMinRelY` is the start band actually in use, so sparse walls
 * that had to widen the band are judged against that band, not the ideal.
 */
function passesHardConstraints(
  sequence: DetectedHold[],
  startCount: number,
  feet: DetectedHold[],
  isTraverse: boolean,
  startMinRelY: number,
  maxReach: number,
  aspect: number,
  geometry?: WallGeometry,
  body: GenerationBodyOptions = {},
): boolean {
  const relY = (h: DetectedHold): number =>
    geometry ? geometry.relativeYAt(h.x, h.y) : h.y;
  if (sequence.length < (isTraverse ? 5 : 3)) return false;
  if (new Set(sequence.map((h) => h.id)).size !== sequence.length) {
    return false;
  }
  for (let i = 0; i < startCount; i++) {
    if (relY(sequence[i]) < startMinRelY - 1e-6) return false;
    if (relY(sequence[i]) > 0.95) return false;
  }
  for (let i = Math.max(1, startCount); i < sequence.length; i++) {
    const reach = measureReach(sequence[i - 1], sequence[i], aspect, geometry);
    if (reach.centerDist < MIN_HAND_CENTER_CLEARANCE) return false;
    // The builders may use their relaxed-reach fallback on sparse walls,
    // but never beyond it.
    if (reach.edgeDist > maxReach * 1.4) return false;
  }
  const lowestHandY = Math.max(...sequence.map((h) => h.y));
  if (feet.some((f) => f.y < lowestHandY - 0.01)) return false;
  if (isTraverse) {
    if (feet.length < 2) return false;
    const footRule = body.footRule ?? defaultFootRule(true);
    if (
      feet.some((f) => !footHoldFitsRule(f, footRule, body.footTypes ?? []))
    ) {
      return false;
    }
    if (sequence.some((h) => relY(h) > 0.7)) return false;
    if (dist(sequence[0], sequence[sequence.length - 1]) < 0.18) {
      return false;
    }
  } else {
    const footRule = body.footRule ?? defaultFootRule(false);
    if (footRule === 'free') {
      // Free feet on a boulder: no marked feet may be emitted.
      if (feet.length !== 0) return false;
    } else if (feet.length < 1 || feet.length > 2) {
      return false;
    }
    if (
      feet.some((f) => !footHoldFitsRule(f, footRule, body.footTypes ?? []))
    ) {
      return false;
    }
    if (relY(sequence[sequence.length - 1]) > 0.13) return false;
  }
  return true;
}

/**
 * Selection score for one candidate among several generated for the same
 * request: route quality, minus how far its estimated whole-route
 * difficulty lands from the calibrated target, minus overlap in holds and
 * direction pattern with routes already chosen.
 */
function candidateSelectionScore(
  candidate: SequenceCandidateResult,
  acceptedPoints: TopoPoint[][],
  acceptedPatterns: number[][],
): number {
  const gradeError = Math.abs(
    candidate.estimatedDifficulty - candidate.targetDifficulty,
  );
  const maxHoldOverlap = Math.max(
    0,
    ...acceptedPoints.map((existing) =>
      pathSimilarity(candidate.points, existing),
    ),
  );
  const maxPatternSimilarity = Math.max(
    0,
    ...acceptedPatterns.map((pattern) =>
      directionPatternSimilarity(candidate.directionPattern, pattern),
    ),
  );
  return (
    candidate.quality -
    gradeError * 4 -
    maxHoldOverlap * 1.8 -
    Math.max(0, maxPatternSimilarity - 0.55) * 2.2
  );
}

/**
 * Evaluates a completed hand-hold sequence as a whole route so the generator
 * can rank several candidates and keep the one with the best grade fidelity,
 * hold separation, and climbing flow.
 */
function scoreCompleteSequence(
  sequence: DetectedHold[],
  startCount: number,
  targetDiff: number,
  targetMoves: number,
  isTraverse: boolean,
  aspect: number,
  geometry?: WallGeometry,
): number {
  if (sequence.length < 2) return -100;
  const intensity = difficultyIntensity(targetDiff);
  const minReach = minHandReach(targetDiff);
  const idealReach = idealHandReach(targetDiff);
  const maxReach = maxHandReach(targetDiff);

  const diffs = sequence.map((h) => getEffectiveHoldDifficulty(h));
  const avgDiff = diffs.reduce((acc, d) => acc + d, 0) / diffs.length;
  // A route at grade should average below its (calibrated) target: the grade
  // is set by the crux, not by every hold being at maximal difficulty.
  const avgDiffScore = scoreHoldDifficulty(avgDiff, targetDiff - 0.35);

  // Penalize routes that smuggle easy jugs into hard grades, and — at every
  // grade — holds far harder than the label, which create disproportionate
  // spikes (a single crimp does not belong on a 6a just because the rest is
  // easy). Several above-target holds are penalised as sustained hardness.
  let mismatchCount = 0;
  let spikeCount = 0;
  for (const d of diffs) {
    if (intensity >= 0.55 && d <= targetDiff - 1.8) mismatchCount++;
    if (d >= targetDiff + 1.2) mismatchCount++;
    if (d >= targetDiff + 0.55) spikeCount++;
  }
  const mismatchPenalty =
    (mismatchCount / diffs.length) * 3.0 +
    Math.max(0, spikeCount - 2) * (0.45 + (1 - intensity) * 0.55);

  // Compute consecutive move metrics (skipping the 2nd start hold pairing).
  const firstMoveIdx = Math.max(1, startCount);
  const moveEdgeDists: number[] = [];
  let crampedMoves = 0;
  let lateralMoves = 0;
  let consecutiveVertical = 0;
  let prevVertical = false;
  let backtrackingMoves = 0;

  for (let i = firstMoveIdx; i < sequence.length; i++) {
    const from = sequence[i - 1];
    const to = sequence[i];
    const reach = measureReach(from, to, aspect, geometry);
    moveEdgeDists.push(reach.edgeDist);
    if (reach.edgeDist < minReach * 0.92) crampedMoves++;

    const isVertical = Math.abs(reach.dxH) < 0.032;
    if (!isVertical) {
      lateralMoves++;
      prevVertical = false;
    } else {
      if (prevVertical) consecutiveVertical++;
      prevVertical = true;
    }

    if (i >= firstMoveIdx + 1) {
      const prevPrev = sequence[i - 2];
      const backDist = measureReach(prevPrev, to, aspect, geometry).edgeDist;
      if (backDist < minReach * 0.8) {
        backtrackingMoves++;
      }
    }
  }

  const moveCount = Math.max(1, moveEdgeDists.length);
  const avgEdgeDist = moveEdgeDists.reduce((acc, d) => acc + d, 0) / moveCount;
  const avgReachScore = scoreMoveReach(
    avgEdgeDist,
    minReach,
    idealReach,
    maxReach,
    intensity,
  );
  const crampedPenalty = (crampedMoves / moveCount) * 2.4;

  // Check global spacing across all non-start-pair hand holds (anti-clumping).
  const minClearanceTarget = minReach * 0.8;
  let closePairs = 0;
  for (let i = 0; i < sequence.length; i++) {
    for (let j = i + 1; j < sequence.length; j++) {
      if (i === 0 && j === 1 && startCount === 2) continue;
      const eDist = measureReach(
        sequence[i],
        sequence[j],
        aspect,
        geometry,
      ).edgeDist;
      if (eDist < minClearanceTarget) {
        closePairs++;
      }
    }
  }
  const clumpPenalty = closePairs * 0.7;

  // Reward having a genuine but proportionate crux on mid/hard problems: a
  // hold/move near the target, not far beyond it.
  const maxHoldDiff = Math.max(...diffs);
  const maxMoveEdge = moveEdgeDists.length > 0 ? Math.max(...moveEdgeDists) : 0;
  const cruxHoldBonus =
    intensity >= 0.45 &&
    maxHoldDiff >= targetDiff - 0.25 &&
    maxHoldDiff <= targetDiff + 0.85
      ? 0.4 * intensity
      : 0;
  const cruxMoveBonus =
    intensity >= 0.45 &&
    maxMoveEdge >= idealReach * 0.98 &&
    maxMoveEdge <= maxReach * 0.92
      ? 0.4 * intensity
      : 0;

  // Direction variety across the whole route: penalise consecutive moves
  // that repeat (nearly) the same vector, reward clear angle changes.
  const vectors = moveVectors(sequence, startCount, aspect, geometry);
  let repeatedDirections = 0;
  let variedDirections = 0;
  for (let i = 1; i < vectors.length; i++) {
    const cos =
      vectors[i].ux * vectors[i - 1].ux + vectors[i].uy * vectors[i - 1].uy;
    if (cos > 0.85) repeatedDirections++;
    else if (cos < 0.65) variedDirections++;
  }
  const directionScore =
    (variedDirections * 0.22 - repeatedDirections * 0.5) *
    (isTraverse ? 0.45 : 1);

  // Move count proximity
  const actualMoves = sequence.length - startCount;
  const moveDelta = Math.abs(actualMoves - targetMoves);
  const moveCountFit = 1 - Math.min(1.5, moveDelta / Math.max(2, targetMoves));

  // Flow & horizontal variety
  const xsH = sequence.map((h) => h.x * aspect);
  const spanH = Math.max(...xsH) - Math.min(...xsH);
  const spanBonus = isTraverse
    ? clamp(spanH / 0.5, 0, 1) * 0.6
    : clamp(spanH / 0.32, 0, 1) * 1.1 -
      // A boulder that barely travels sideways reads as a ladder, however
      // varied its individual moves are.
      Math.max(0, 0.2 - spanH) * 10;
  const lateralRatio = lateralMoves / moveCount;
  const flowScore =
    lateralRatio * 0.7 - consecutiveVertical * 0.55 - backtrackingMoves * 0.5;

  // In boulders (where only 1-2 base footholds are marked), climbing upward
  // relies on reusing earlier hand holds as feet. Penalize moves that drift
  // horizontally past any lower hold in the sequence (forcing campus/barn-door
  // moves), especially on lower grades.
  let unsupportedPenalty = 0;
  if (!isTraverse) {
    const maxSupportDxH = 0.18 + intensity * 0.14;
    let unsupportedMoves = 0;
    for (let i = firstMoveIdx; i < sequence.length; i++) {
      const hold = sequence[i];
      let minLowerDxH = Number.POSITIVE_INFINITY;
      for (let j = 0; j < i; j++) {
        const prev = sequence[j];
        if (prev.y >= hold.y + 0.03) {
          const dxH = Math.abs(measureReach(prev, hold, aspect, geometry).dxH);
          if (dxH < minLowerDxH) minLowerDxH = dxH;
        }
      }
      if (minLowerDxH > maxSupportDxH) {
        unsupportedMoves++;
      }
    }
    const perMoveWeight = 2.6 - intensity * 1.0;
    unsupportedPenalty = unsupportedMoves * perMoveWeight;
  }

  return (
    avgDiffScore * 2.6 -
    mismatchPenalty +
    avgReachScore * 2.2 -
    crampedPenalty -
    clumpPenalty +
    cruxHoldBonus +
    cruxMoveBonus +
    directionScore +
    moveCountFit * 0.8 +
    spanBonus +
    flowScore -
    unsupportedPenalty
  );
}

function pickBoulderFlowStyle(
  rng: () => number,
  intensity: number,
): BoulderFlowStyle {
  const r = rng();
  // On easy grades, keep boulders inside a well-supported climbing corridor
  // (alternating left/right, gentle S-curve or meandering) instead of long
  // one-way horizontal drifts that leave the climber without feet underneath.
  // Styles are drawn near-uniformly so consecutive generated routes do not
  // all follow the same choreography.
  if (intensity < 0.35) {
    if (r < 0.4) return 'athletic-alternating';
    if (r < 0.7) return 's-curve';
    return 'meandering';
  }
  if (r < 0.2) return 'diagonal-right';
  if (r < 0.4) return 'diagonal-left';
  if (r < 0.62) return 's-curve';
  if (r < 0.82) return 'athletic-alternating';
  return 'meandering';
}

function buildBoulderSequence(
  handHolds: DetectedHold[],
  allHolds: DetectedHold[],
  targetGrade: number,
  targetMoves: number,
  usageCount: Map<string, number>,
  rng: () => number,
  aspect = DEFAULT_ASPECT_RATIO,
  geometry?: WallGeometry,
  body: GenerationBodyOptions = {},
): SequenceCandidateResult | null {
  if (handHolds.length < 3) return null;

  const { gradeTarget: gradeTargetDiff, constructionTarget: targetDiff } =
    constructionDifficultyTarget(targetGrade, false, targetMoves, body);
  const profile = drawRouteProfile(rng);
  // Character (flow, direction variety) follows the grade; only hold
  // difficulty and reach soften with the construction target.
  const intensity = difficultyIntensity(gradeTargetDiff);
  const minReach = minHandReach(targetDiff);
  const idealReach = idealHandReach(targetDiff);
  const maxReach = maxHandReach(targetDiff);
  const seqClearance = minReach * 0.85;

  const globalTopY = Math.min(...handHolds.map((h) => h.y));
  const topBandYAt = (x: number): number =>
    geometry
      ? geometry.topYAt(x) + TOP_BAND_TOLERANCE * geometry.spanYAt(x)
      : globalTopY + TOP_BAND_TOLERANCE;
  const topTargetYAt = (x: number): number =>
    geometry
      ? geometry.topYAt(x) + 0.05 * geometry.spanYAt(x)
      : globalTopY + 0.05;
  const isInTopBand = (h: DetectedHold): boolean => h.y <= topBandYAt(h.x);
  const minCompletedDepth = Math.min(3, targetMoves);
  const minDesiredBeforeTop = Math.min(
    Math.max(minCompletedDepth, targetMoves - 1),
    Math.max(minCompletedDepth, handHolds.length - 2),
  );
  // A small buffer lets routes that wander sideways still top out instead of
  // stopping half-way up the wall.
  const maxSteps = targetMoves + 3;

  const avgVerticalRadius =
    handHolds.reduce(
      (sum, h) => sum + Math.max(0.003, Math.min(0.05, (h.h || 0) * 0.5)),
      0,
    ) / handHolds.length;
  const maxCenterStepY = maxReach + avgVerticalRadius * 2 + 0.005;

  // Precompute minimum hops to reach the local top band via a single reverse BFS.
  // Checking reachability in the inner candidate loop becomes O(1) instead of
  // running a fresh BFS per candidate hold.
  const computeMinHopsToTop = (reachLimit: number): Map<string, number> => {
    const hops = new Map<string, number>();
    let frontier: DetectedHold[] = [];
    for (const h of handHolds) {
      if (isInTopBand(h)) {
        hops.set(h.id, 0);
        frontier.push(h);
      }
    }
    let distHops = 0;
    while (frontier.length > 0 && distHops < maxSteps) {
      distHops++;
      const nextFrontier: DetectedHold[] = [];
      for (const to of frontier) {
        for (const from of handHolds) {
          if (hops.has(from.id)) continue;
          const reach = measureReach(from, to, aspect, geometry);
          if (-reach.dyH < -0.045) continue;
          if (reach.edgeDist > reachLimit) continue;
          hops.set(from.id, distHops);
          nextFrontier.push(from);
        }
      }
      frontier = nextFrontier;
    }
    return hops;
  };

  const minHopsStrict = computeMinHopsToTop(maxReach);
  let minHopsFallback: Map<string, number> | null = null;
  const getMinHopsMap = (reachLimit: number): Map<string, number> => {
    if (reachLimit <= maxReach + 1e-6) return minHopsStrict;
    if (!minHopsFallback) {
      minHopsFallback = computeMinHopsToTop(reachLimit);
    }
    return minHopsFallback;
  };

  const flowStyle = pickBoulderFlowStyle(rng, intensity);
  const initialFlowDir =
    flowStyle === 'diagonal-right'
      ? 1
      : flowStyle === 'diagonal-left'
        ? -1
        : rng() < 0.5
          ? 1
          : -1;

  const sortedByY = [...handHolds].sort((a, b) => b.y - a.y);
  const relY = (h: DetectedHold): number =>
    geometry ? geometry.relativeYAt(h.x, h.y) : h.y;
  // Start hands belong in the low, reachable band (see
  // BOULDER_START_MIN_RELATIVE_Y). Only when a sparse/cropped wall has too
  // few holds there does the band widen, in small steps, and as a last
  // resort the lowest holds on the wall are used — never a high start just
  // because it scored well.
  const startBandTiers: [number, number][] = [
    [BOULDER_START_MIN_RELATIVE_Y, BOULDER_START_MAX_RELATIVE_Y],
    [0.56, 0.92],
    [0.5, 0.95],
  ];
  let startPool: DetectedHold[] = [];
  for (const [minRelY, maxRelY] of startBandTiers) {
    startPool = sortedByY.filter(
      (h) => relY(h) >= minRelY && relY(h) <= maxRelY,
    );
    if (startPool.length >= 2) break;
  }
  if (startPool.length < 2) {
    startPool = sortedByY.slice(
      0,
      Math.max(2, Math.ceil(sortedByY.length * 0.4)),
    );
  }
  const startBandMinRelY = Math.min(...startPool.map((h) => relY(h)));

  // Starts too low on the wall cannot reach the local top within the move budget.
  const reachableStartPool = startPool.filter((h) => {
    const hops = minHopsStrict.get(h.id);
    const localScale = geometry ? geometry.scaleFactorAt(h.x, h.y) : 1;
    const distToTopCanonical = (h.y - topBandYAt(h.x)) * localScale;
    return (
      distToTopCanonical <= maxSteps * maxCenterStepY + 1e-6 &&
      hops !== undefined &&
      hops <= maxSteps
    );
  });
  // If no low start reaches the top inside the move budget, keep the low
  // band anyway and prefer the starts needing the fewest hops (the candidate
  // loop's relaxed-reach fallback then closes the remaining gap) instead of
  // escaping to a high start.
  const effectiveStartPool =
    reachableStartPool.length > 0
      ? reachableStartPool
      : [...startPool]
          .sort(
            (a, b) =>
              (minHopsStrict.get(a.id) ?? Number.POSITIVE_INFINITY) -
              (minHopsStrict.get(b.id) ?? Number.POSITIVE_INFINITY),
          )
          .slice(0, Math.max(2, Math.ceil(startPool.length / 2)));

  // Start holds are for establishing on the wall, not the crux.
  const startTargetDiff = clamp(targetDiff - 0.6, 1, 5);
  const startScored = effectiveStartPool.map((h) => {
    // Prefer starting with room on the wall in the chosen flow direction
    let roomBonus = 0;
    if (flowStyle === 'diagonal-right') {
      roomBonus = h.x <= 0.65 ? 0.35 : -0.3;
    } else if (flowStyle === 'diagonal-left') {
      roomBonus = h.x >= 0.35 ? 0.35 : -0.3;
    } else {
      roomBonus = h.x >= 0.2 && h.x <= 0.8 ? 0.25 : 0;
    }
    const hRelY = relY(h);
    return {
      item: h,
      score:
        scoreHoldDifficulty(getEffectiveHoldDifficulty(h), startTargetDiff) *
          1.7 -
        (usageCount.get(h.id) ?? 0) * 0.45 +
        (hRelY >= 0.64 && hRelY <= 0.8 ? 0.4 : hRelY > 0.84 ? -0.35 : 0) +
        roomBonus +
        (rng() - 0.5) * 0.7,
    };
  });
  const firstStart = pickWeightedTop(startScored, rng, 8, 0.6);
  if (!firstStart) return null;

  const sequence: DetectedHold[] = [firstStart];
  const usedIds = new Set<string>([firstStart.id]);

  // Optionally add a second start hold, like a real two-hand sit/standing start.
  let startCount = 1;
  let lastDxH = 0;
  if (rng() < 0.62 && targetMoves >= 4) {
    const partnerPool = handHolds
      .filter((h) => {
        if (h.id === firstStart.id) return false;
        // The second start hand obeys the same height cap as the first
        // (relative to the band actually in use on sparse walls).
        if (relY(h) < Math.max(startBandMinRelY, relY(firstStart) - 0.04)) {
          return false;
        }
        if (relY(h) > BOULDER_START_MAX_RELATIVE_Y + 0.04) return false;
        // Keep raw spread <= 0.115 so two-hand starts are always realistic
        if (dist(firstStart, h) > 0.115) return false;
        const reach = measureReach(firstStart, h, aspect, geometry);
        if (reach.centerDist < MIN_HAND_CENTER_CLEARANCE) return false;
        if (reach.edgeDist < 0.015 || reach.edgeDist > maxReach) return false;
        if (Math.abs(reach.dxH) < 0.025 || Math.abs(reach.dxH) > 0.13) {
          return false;
        }
        return Math.abs(reach.dyH) <= 0.075;
      })
      .map((h) => {
        const reach = measureReach(firstStart, h, aspect, geometry);
        const idealStartSpan = 0.055 + intensity * 0.035;
        const spanFit = 1 - Math.abs(reach.centerDist - idealStartSpan) / 0.06;
        return {
          item: h,
          score:
            scoreHoldDifficulty(
              getEffectiveHoldDifficulty(h),
              startTargetDiff,
            ) *
              1.5 +
            spanFit * 0.5 -
            (usageCount.get(h.id) ?? 0) * 0.4 +
            (rng() - 0.5) * 0.5,
        };
      });
    const partner = pickWeightedTop(partnerPool, rng, 5, 0.5);
    if (partner) {
      sequence.push(partner);
      usedIds.add(partner.id);
      startCount = 2;
      lastDxH = measureReach(firstStart, partner, aspect, geometry).dxH;
    }
  }

  let flowDir = initialFlowDir;
  let sCurveFlipped = false;
  // S-curves turn at a per-route point instead of always halfway.
  const sCurveFlipProgress = 0.35 + rng() * 0.3;
  const startCenterX =
    sequence.reduce((sum, h) => sum + h.x, 0) / sequence.length;
  const maxCorridorHalfW = 0.17 + intensity * 0.23;
  const maxFootSupportDxH = 0.18 + intensity * 0.14;

  while (sequence.length - startCount < maxSteps) {
    const movesDone = sequence.length - startCount;
    const cur = sequence[sequence.length - 1];
    if (movesDone >= minCompletedDepth && isInTopBand(cur)) {
      break;
    }
    const stepsLeft = maxSteps - movesDone;
    const remainingIdeal = Math.max(1, targetMoves - movesDone);
    const curScale = geometry ? geometry.scaleFactorAt(cur.x, cur.y) : 1;
    const curTopTargetY = topTargetYAt(cur.x);
    const idealStepDy = Math.max(
      0.02,
      ((cur.y - curTopTargetY) * curScale) / remainingIdeal,
    );
    const progress = movesDone / Math.max(1, targetMoves);

    // Flip direction mid-route on S-curves, wander on meandering routes, or
    // turn when approaching a wall edge.
    if (
      flowStyle === 's-curve' &&
      !sCurveFlipped &&
      progress >= sCurveFlipProgress
    ) {
      flowDir = -flowDir;
      sCurveFlipped = true;
    } else if (flowStyle === 'meandering' && movesDone > 0 && rng() < 0.35) {
      flowDir = -flowDir;
    } else if (
      (flowDir === 1 && cur.x > 0.82) ||
      (flowDir === -1 && cur.x < 0.18)
    ) {
      flowDir = -flowDir;
    }

    const desiredStepDiff = stepDesiredDifficulty(
      targetDiff,
      progress,
      profile,
      intensity,
      false,
    );
    const stepIdealReach = clamp(
      Math.max(
        idealReach * stepReachFactor(progress, profile, intensity, false),
        idealStepDy * 1.05,
      ),
      minReach,
      maxReach * 0.96,
    );
    const stepMinReach = minReach;

    const collectCandidates = (
      reachLimit: number,
      enforceTopReachable: boolean,
    ): { item: DetectedHold; score: number }[] => {
      const result: { item: DetectedHold; score: number }[] = [];
      const prevHold =
        sequence.length >= 2 ? sequence[sequence.length - 2] : null;
      const hopsMap = enforceTopReachable ? getMinHopsMap(reachLimit) : null;

      for (const hold of handHolds) {
        if (usedIds.has(hold.id)) continue;
        const reach = measureReach(cur, hold, aspect, geometry);
        if (reach.centerDist < MIN_HAND_CENTER_CLEARANCE) continue;
        if (reach.edgeDist > reachLimit) continue;

        // Avoid placing any hold right on top of an earlier hold in the route
        let minSeqCenterDist = reach.centerDist;
        let minSeqEdgeDist = reach.edgeDist;
        for (let i = 0; i < sequence.length - 1; i++) {
          const prevReach = measureReach(sequence[i], hold, aspect, geometry);
          if (prevReach.centerDist < minSeqCenterDist) {
            minSeqCenterDist = prevReach.centerDist;
          }
          if (prevReach.edgeDist < minSeqEdgeDist) {
            minSeqEdgeDist = prevReach.edgeDist;
          }
        }
        if (minSeqCenterDist < MIN_HAND_CENTER_CLEARANCE) continue;

        const dyUp = -reach.dyH;
        // On easy grades, require steady upward progress so boulders never turn
        // into horizontal campus traverses without feet underneath.
        const minAllowedDyUp = intensity < 0.35 ? 0.015 : -0.045;
        if (dyUp < minAllowedDyUp) continue;
        if (dyUp < -0.015 && Math.abs(reach.dxH) < 0.06) continue;

        const holdInTopBand = isInTopBand(hold);
        if (enforceTopReachable && hopsMap) {
          const holdScale = geometry
            ? geometry.scaleFactorAt(hold.x, hold.y)
            : 1;
          const holdDistToTop = (hold.y - topBandYAt(hold.x)) * holdScale;
          if (
            stepsLeft > 1 &&
            holdDistToTop > (stepsLeft - 1) * maxCenterStepY + 1e-6
          ) {
            continue;
          }
          const minHopsFromHold = hopsMap.get(hold.id);
          if (
            stepsLeft > 1 &&
            (minHopsFromHold === undefined || minHopsFromHold > stepsLeft - 1)
          ) {
            continue;
          }
          if (stepsLeft <= 1 && !holdInTopBand) continue;
        }

        const holdDiff = getEffectiveHoldDifficulty(hold);
        const stepTargetDiff = holdInTopBand
          ? clamp(targetDiff - 0.65, 1, 5)
          : desiredStepDiff;
        const diffScore = scoreHoldDifficulty(holdDiff, stepTargetDiff);
        const reachScore = scoreMoveReach(
          reach.edgeDist,
          stepMinReach,
          stepIdealReach,
          reachLimit,
          intensity,
        );

        // Global spacing penalty if hold crowds an earlier hold in the sequence
        const clumpPenalty =
          minSeqEdgeDist < seqClearance
            ? -1.55 * (1 - minSeqEdgeDist / Math.max(0.01, seqClearance))
            : 0;

        // Prevent pointless bouncing right back over the previous hand
        let backtrackPenalty = 0;
        if (prevHold) {
          const distToPrev = measureReach(
            prevHold,
            hold,
            aspect,
            geometry,
          ).edgeDist;
          if (distToPrev < stepMinReach * 0.85) {
            backtrackPenalty =
              -1.15 * (1 - distToPrev / Math.max(0.01, stepMinReach * 0.85));
          }
        }

        const progressFit =
          1 - Math.min(1, Math.abs(dyUp - idealStepDy) / (reachLimit + 0.07));

        // Climbing choreography: flow & natural left/right lateral movement
        const dxH = reach.dxH;
        const absDxH = Math.abs(dxH);
        const verticalish = absDxH < 0.032;
        const stackedPenalty = verticalish
          ? Math.abs(lastDxH) < 0.032
            ? -1.65
            : -0.75
          : absDxH >= 0.045 + intensity * 0.03
            ? 0.35
            : 0.12;

        let flowBonus = 0;
        if (flowStyle === 'athletic-alternating') {
          if (Math.abs(lastDxH) >= 0.025) {
            const flipped = Math.sign(dxH) !== Math.sign(lastDxH);
            flowBonus = flipped && absDxH >= 0.045 ? 0.35 : -0.1;
          } else {
            flowBonus = absDxH >= 0.05 ? 0.3 : 0;
          }
          // Subtle overall drift so alternating moves still carve across the wall
          if (dxH * flowDir > 0.03) flowBonus += 0.15;
        } else {
          // Diagonal or S-curve: reward moving in flowDir, with occasional counter-step/cross
          const alongFlow = dxH * flowDir;
          if (alongFlow >= 0.035) {
            flowBonus = 0.32;
          } else if (alongFlow <= -0.045 && dyUp >= 0.05) {
            // Clean upward counter-step / hand alternation
            flowBonus = 0.2;
          } else if (alongFlow < -0.02 && dyUp < 0.03) {
            flowBonus = -0.35;
          }
        }

        // Reward expanding the route's horizontal span while it is still
        // narrow, so boulders travel across the wall instead of oscillating
        // in one column (direction variety alone can still do that).
        const seqXsH = sequence.map((prev) => prev.x * aspect);
        const currentSpanH = Math.max(...seqXsH) - Math.min(...seqXsH);
        const candidateXH = hold.x * aspect;
        const spanExpansion = Math.max(
          0,
          Math.min(...seqXsH) - candidateXH,
          candidateXH - Math.max(...seqXsH),
        );
        const spanExpansionBonus =
          currentSpanH < 0.22 ? Math.min(0.65, spanExpansion * 4.5) : 0;

        const columnRevisits = sequence.filter(
          (prev) => Math.abs((prev.x - hold.x) * aspect) < 0.035,
        ).length;
        const columnPenalty = Math.min(0.65, columnRevisits * 0.14);

        // Foot-support check: ensure there is at least one earlier hold below
        // this move that the climber can stand on without barn-dooring/campusing.
        let minLowerSupportDxH = Number.POSITIVE_INFINITY;
        for (const prev of sequence) {
          if (prev.y >= hold.y + 0.03) {
            const dH = Math.abs(measureReach(prev, hold, aspect, geometry).dxH);
            if (dH < minLowerSupportDxH) minLowerSupportDxH = dH;
          }
        }
        const footSupportPenalty =
          minLowerSupportDxH > maxFootSupportDxH
            ? -(3.2 - intensity * 1.2) *
              Math.min(1.5, (minLowerSupportDxH - maxFootSupportDxH) / 0.1)
            : 0;

        // Keep boulders from drifting endlessly to one side of their base feet.
        const holdScaleForCorridor = geometry
          ? geometry.scaleFactorAt((hold.x + startCenterX) * 0.5, hold.y)
          : 1;
        const corridorOffset =
          Math.abs(hold.x - startCenterX) * aspect * holdScaleForCorridor;
        const corridorPenalty =
          corridorOffset > maxCorridorHalfW
            ? -(2.4 - intensity * 0.9) *
              Math.min(1.5, (corridorOffset - maxCorridorHalfW) / 0.12)
            : 0;

        // Avoid consecutive same-direction horizontal drift with little upward gain.
        const consecutiveSideDriftPenalty =
          dxH * lastDxH > 0 && Math.abs(dxH) >= 0.06 && dyUp < 0.045
            ? -(1.1 - intensity * 0.45)
            : 0;

        // Top-out timing: avoid ending way too early on tiny 3-move shortcuts,
        // and finish cleanly when near targetMoves.
        let topScore = 0;
        if (holdInTopBand) {
          if (movesDone + 1 < minDesiredBeforeTop) {
            topScore = -0.95;
          } else if (movesDone + 1 >= targetMoves - 1) {
            topScore = reach.edgeDist >= stepMinReach * 0.8 ? 0.75 : 0.25;
          } else {
            topScore = 0.25;
          }
        }
        const urgencyBonus = stepsLeft <= 2 && holdInTopBand ? 0.9 : 0;
        const behindSchedule =
          !holdInTopBand &&
          (cur.y - curTopTargetY) * curScale > Math.max(1, stepsLeft) * 0.045;
        const urgency =
          behindSchedule && dyUp < 0.025
            ? -Math.min(0.65, (0.025 - dyUp) * 9)
            : 0;

        const diversityPenalty = (usageCount.get(hold.id) ?? 0) * 0.35;
        const directionScore = directionDiversityScore(
          sequence,
          startCount,
          reach,
          aspect,
          false,
          geometry,
        );
        // The route profile's lean: a gentle preference, not a script.
        const profileBiasScore =
          profile.directionBias * clamp(reach.dxH / 0.08, -1, 1) * 0.22;
        // Centered, meaningful noise: with the old rng() * 0.24 the top
        // scored candidate won almost every time, so routes repeated.
        const irregularity = (rng() - 0.5) * (0.5 + intensity * 0.45);

        result.push({
          item: hold,
          score:
            // Hold-difficulty fit matters most on easy grades, where one
            // hard hold ruins the grade; hard grades have more slack.
            diffScore * (3.2 - intensity * 1.1) +
            reachScore * 1.55 +
            progressFit * 0.95 +
            clumpPenalty +
            backtrackPenalty +
            stackedPenalty +
            flowBonus +
            directionScore +
            profileBiasScore +
            spanExpansionBonus +
            footSupportPenalty +
            corridorPenalty +
            consecutiveSideDriftPenalty -
            columnPenalty +
            topScore +
            urgencyBonus +
            urgency -
            diversityPenalty +
            irregularity,
        });
      }
      return result;
    };

    let candidates = collectCandidates(maxReach, true);
    // Graceful fallback on very sparse walls where gaps exceed strict maxReach
    if (candidates.length === 0) {
      candidates = collectCandidates(maxReach * 1.38, true);
    }
    if (candidates.length === 0) {
      candidates = collectCandidates(maxReach * 1.38, false);
    }

    const next = pickWeightedTop(candidates, rng, 6, 0.38 + intensity * 0.25);
    if (!next) break;
    sequence.push(next);
    usedIds.add(next.id);
    lastDxH = measureReach(cur, next, aspect, geometry).dxH;
  }

  if (sequence.length < minCompletedDepth) return null;

  const repairCtx: RepairContext = {
    handHolds,
    allHolds,
    startCount,
    targetMoves,
    isTraverse: false,
    aspect,
    geometry,
    body,
    constructionTarget: targetDiff,
    gradeTarget: gradeTargetDiff,
    startBandMinRelY,
    maxReach,
    rng,
  };
  const repaired = repairCandidate(
    evaluateSequence(sequence, repairCtx),
    repairCtx,
  );
  return {
    points: repaired.finalized.points,
    quality: repaired.finalized.quality,
    estimatedDifficulty: repaired.finalized.estimatedDifficulty,
    cheatBetaRisk: repaired.finalized.cheatBetaRisk,
    unsupportedMoves: repaired.finalized.unsupportedMoves,
    targetDifficulty: gradeTargetDiff,
    directionPattern: directionPatternOf(
      repaired.sequence,
      startCount,
      aspect,
      geometry,
    ),
    hardConstraintsOk: repaired.hardConstraintsOk,
  };
}

interface FinalizedCandidate {
  points: TopoPoint[];
  quality: number;
  estimatedDifficulty: number;
  cheatBetaRisk: number;
  unsupportedMoves: number;
  feasible: boolean;
}

/**
 * Turns a hand sequence plus marked feet into candidate points carrying hold
 * identity and hand/foot suggestions, and evaluates the light body model:
 * hand assignment, foot support under the foot rule, cheat-beta risk. The
 * estimated difficulty already includes inclination, foot rule and hold
 * and foot rule, and is softened by cheat-beta risk because an easier
 * unmarked beta is what climbers will actually use.
 */
function finalizeCandidate(
  sequence: DetectedHold[],
  startCount: number,
  feet: DetectedHold[],
  allHolds: DetectedHold[],
  quality: number,
  isTraverse: boolean,
  aspect: number,
  geometry: WallGeometry | undefined,
  body: GenerationBodyOptions,
  targetDifficulty = 3,
): FinalizedCandidate {
  const hands = assignHands(sequence, startCount, aspect);
  const footPlan = planFootSequence(
    sequence,
    allHolds,
    feet,
    body.footRule ?? defaultFootRule(isTraverse),
    startCount,
    aspect,
    body.footTypes ?? [],
  );
  const cheat = detectCheatBeta(sequence, allHolds, aspect);
  const rawPoints: TopoPoint[] = sequence.map((h, idx) => ({
    x: h.x,
    y: h.y,
    hold_id: h.id,
    state:
      idx < startCount
        ? 'start'
        : idx === sequence.length - 1
          ? 'top'
          : 'neutral',
  }));
  const footColors =
    body.footRule === 'type' ? footColorsFromTypes(body.footTypes) : [];
  let footPaintIndex = 0;
  const nextFootColor = (): string | undefined =>
    footColors.length > 0
      ? footColors[footPaintIndex++ % footColors.length]
      : undefined;
  for (const foot of feet) {
    rawPoints.push({
      x: foot.x,
      y: foot.y,
      hold_id: foot.id,
      state: 'foot',
      ...(nextFootColor()
        ? { color: footColors[(footPaintIndex - 1) % footColors.length] }
        : {}),
    });
  }
  if (isTraverse && feet.length === 0) {
    // Every traverse marks its feet with the foot colour only. Bucket feet
    // normally do this; if none were picked, mark the planned placements
    // that sit clearly below the hand line.
    const lowestHandY = Math.max(...sequence.map((h) => h.y));
    const markedFootIds = new Set<string>();
    for (const step of footPlan.steps) {
      if (markedFootIds.has(step.hold.id)) continue;
      if (step.hold.y - lowestHandY < 0.08) continue;
      markedFootIds.add(step.hold.id);
      rawPoints.push({
        x: step.hold.x,
        y: step.hold.y,
        hold_id: step.hold.id,
        state: 'foot',
        ...(nextFootColor()
          ? { color: footColors[(footPaintIndex - 1) % footColors.length] }
          : {}),
      });
    }
  }
  const points = annotatePointsWithBody(rawPoints, hands.hands, footPlan.steps);
  const estimated = estimateSequenceDifficulty(
    sequence,
    startCount,
    isTraverse,
    aspect,
    geometry,
    body,
  );
  const bodyPenalty =
    hands.sameHandMoves * 0.25 +
    hands.crosses * 0.15 +
    footPlan.unsupportedMoves * 0.9 +
    cheat.risk * 1.0;
  return {
    points,
    quality: quality - bodyPenalty,
    estimatedDifficulty: clamp(estimated - cheat.risk * 0.45, 1, 5),
    cheatBetaRisk: cheat.risk,
    unsupportedMoves: footPlan.unsupportedMoves,
    feasible:
      hands.feasible &&
      footPlan.unsupportedMoves <= maxUnsupportedMoves(targetDifficulty) &&
      cheat.risk <= MAX_CHEAT_BETA_RISK,
  };
}

interface CandidateEvaluation {
  sequence: DetectedHold[];
  feet: DetectedHold[];
  finalized: FinalizedCandidate;
  hardConstraintsOk: boolean;
  /** Selection objective: quality minus grade error, hard caps enforced. */
  objective: number;
}

interface RepairContext {
  handHolds: DetectedHold[];
  allHolds: DetectedHold[];
  startCount: number;
  targetMoves: number;
  isTraverse: boolean;
  aspect: number;
  geometry?: WallGeometry;
  body: GenerationBodyOptions;
  constructionTarget: number;
  gradeTarget: number;
  startBandMinRelY: number;
  maxReach: number;
  rng: () => number;
}

function evaluateSequence(
  sequence: DetectedHold[],
  ctx: RepairContext,
  feetOverride?: DetectedHold[],
): CandidateEvaluation {
  const quality = scoreCompleteSequence(
    sequence,
    ctx.startCount,
    ctx.constructionTarget,
    ctx.targetMoves,
    ctx.isTraverse,
    ctx.aspect,
    ctx.geometry,
  );
  const feet =
    feetOverride ??
    selectFootHolds(
      sequence,
      ctx.allHolds,
      ctx.constructionTarget,
      ctx.rng,
      ctx.isTraverse,
      ctx.aspect,
      ctx.startCount,
      ctx.geometry,
      ctx.body,
    );
  const finalized = finalizeCandidate(
    sequence,
    ctx.startCount,
    feet,
    ctx.allHolds,
    quality,
    ctx.isTraverse,
    ctx.aspect,
    ctx.geometry,
    ctx.body,
    ctx.constructionTarget,
  );
  // Boulder foot support corridor: every move needs an earlier hold below
  // it within standing offset, or the climber campuses sideways.
  const supportCorridorOk =
    ctx.isTraverse ||
    sequence.every((hold, i) => {
      if (i < Math.max(1, ctx.startCount)) return true;
      const maxSupportDxH =
        0.18 + difficultyIntensity(ctx.constructionTarget) * 0.14;
      return sequence
        .slice(0, i)
        .some(
          (prev) =>
            prev.y >= hold.y + 0.03 &&
            Math.abs(measureReach(prev, hold, ctx.aspect, ctx.geometry).dxH) <=
              maxSupportDxH,
        );
    });
  const hardConstraintsOk =
    finalized.feasible &&
    supportCorridorOk &&
    passesHardConstraints(
      sequence,
      ctx.startCount,
      feet,
      ctx.isTraverse,
      ctx.startBandMinRelY,
      ctx.maxReach,
      ctx.aspect,
      ctx.geometry,
      ctx.body,
    );
  const vectors = moveVectors(
    sequence,
    ctx.startCount,
    ctx.aspect,
    ctx.geometry,
  );
  let repeatedDirections = 0;
  for (let i = 1; i < vectors.length; i++) {
    if (
      vectors[i].ux * vectors[i - 1].ux + vectors[i].uy * vectors[i - 1].uy >
      0.85
    ) {
      repeatedDirections++;
    }
  }
  const objective =
    finalized.quality -
    repeatedDirections * 1.2 -
    Math.abs(finalized.estimatedDifficulty - ctx.gradeTarget) * 4 -
    finalized.unsupportedMoves * 2 -
    Math.max(0, finalized.cheatBetaRisk - MAX_CHEAT_BETA_RISK) * 4 -
    (hardConstraintsOk ? 0 : 10);
  return { sequence, feet, finalized, hardConstraintsOk, objective };
}

/**
 * Local repair of a generated sequence: try replacing, inserting or
 * deleting a single hand hold (start and top stay fixed), replan the feet
 * for each variant, and keep a change only when the whole-route objective
 * improves without breaking the hard constraints or the cheat-beta /
 * unsupported-move caps. This fixes the odd step a greedy builder leaves
 * behind without rewriting the generator as a search.
 */
function repairCandidate(
  initial: CandidateEvaluation,
  ctx: RepairContext,
): CandidateEvaluation {
  let current = initial;
  // Repair is for candidates that break a hard constraint or cap (odd
  // step, cheat beta, unsupported move). A clean candidate is left exactly
  // as generated; grade closeness is handled by candidate selection.
  if (initial.hardConstraintsOk) {
    return initial;
  }
  // Cheap pre-ranking of variants; the full objective decides acceptance.
  const preliminaryScore = (sequence: DetectedHold[]): number => {
    const diffs = sequence.map((h) => getEffectiveHoldDifficulty(h));
    const avgDiff = diffs.reduce((acc, d) => acc + d, 0) / diffs.length;
    const maxDiff = Math.max(...diffs);
    const vectors = moveVectors(
      sequence,
      ctx.startCount,
      ctx.aspect,
      ctx.geometry,
    );
    let repeated = 0;
    for (let i = 1; i < vectors.length; i++) {
      if (
        vectors[i].ux * vectors[i - 1].ux + vectors[i].uy * vectors[i - 1].uy >
        0.85
      ) {
        repeated++;
      }
    }
    return (
      -repeated * 1.2 +
      -Math.abs(
        estimateSequenceDifficulty(
          sequence,
          ctx.startCount,
          ctx.isTraverse,
          ctx.aspect,
          ctx.geometry,
          ctx.body,
        ) - ctx.gradeTarget,
      ) *
        4 -
      Math.abs(avgDiff - (ctx.constructionTarget - 0.35)) -
      Math.max(0, maxDiff - (ctx.constructionTarget + 0.55)) * 1.5
    );
  };

  for (let pass = 0; pass < (initial.hardConstraintsOk ? 1 : 2); pass++) {
    const sequence = current.sequence;
    const usedIds = new Set(sequence.map((h) => h.id));
    const variants: DetectedHold[][] = [];
    const seen = new Set<string>([sequence.map((h) => h.id).join(',')]);
    const addVariant = (variant: DetectedHold[]): void => {
      const key = variant.map((h) => h.id).join(',');
      if (seen.has(key)) return;
      seen.add(key);
      variants.push(variant);
    };
    const nearbyHands = (
      x: number,
      y: number,
      radius: number,
      limit: number,
    ): DetectedHold[] =>
      ctx.handHolds
        .filter((h) => !usedIds.has(h.id))
        .map((h) => ({ hold: h, d: Math.hypot(h.x - x, h.y - y) }))
        .filter((c) => c.d <= radius)
        .sort((a, b) => a.d - b.d)
        .slice(0, limit)
        .map((c) => c.hold);

    // Focus on the oddest steps: hardest holds and longest moves.
    const oddness = sequence.map((hold, i) => {
      if (i < ctx.startCount || i >= sequence.length - 1) return -Infinity;
      const reach = measureReach(
        sequence[i - 1],
        hold,
        ctx.aspect,
        ctx.geometry,
      );
      const nextReach = measureReach(
        hold,
        sequence[i + 1],
        ctx.aspect,
        ctx.geometry,
      );
      return (
        getEffectiveHoldDifficulty(hold) +
        Math.max(reach.edgeDist, nextReach.edgeDist) * 6
      );
    });
    const focusIndices = oddness
      .map((score, i) => ({ score, i }))
      .filter((c) => Number.isFinite(c.score))
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map((c) => c.i);
    // Replace one middle hold with a nearby alternative.
    for (const i of focusIndices) {
      for (const alt of nearbyHands(sequence[i].x, sequence[i].y, 0.18, 6)) {
        addVariant([...sequence.slice(0, i), alt, ...sequence.slice(i + 1)]);
      }
      // Delete a middle hold when the route stays long enough.
      const minLength = ctx.isTraverse ? 5 : ctx.startCount + 3;
      if (sequence.length - 1 >= minLength) {
        addVariant([...sequence.slice(0, i), ...sequence.slice(i + 1)]);
      }
    }
    // Insert a hold between consecutive hands to soften a long move.
    if (sequence.length < ctx.startCount + ctx.targetMoves + 2) {
      const gaps = sequence
        .slice(0, -1)
        .map((hold, i) => ({
          i,
          edge: measureReach(hold, sequence[i + 1], ctx.aspect, ctx.geometry)
            .edgeDist,
        }))
        .filter((g) => g.i >= ctx.startCount - 1)
        .sort((a, b) => b.edge - a.edge)
        .slice(0, 1);
      for (const { i } of gaps) {
        const midX = (sequence[i].x + sequence[i + 1].x) / 2;
        const midY = (sequence[i].y + sequence[i + 1].y) / 2;
        for (const alt of nearbyHands(midX, midY, 0.14, 5)) {
          addVariant([
            ...sequence.slice(0, i + 1),
            alt,
            ...sequence.slice(i + 1),
          ]);
        }
      }
    }

    const shortlist = variants
      .map((variant) => ({ variant, score: preliminaryScore(variant) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    let best: CandidateEvaluation | null = null;
    for (const { variant } of shortlist) {
      const evaluated = evaluateSequence(variant, ctx);
      if (!evaluated.hardConstraintsOk && current.hardConstraintsOk) continue;
      if (
        evaluated.objective > current.objective + 0.01 &&
        (!best || evaluated.objective > best.objective)
      ) {
        best = evaluated;
      }
    }
    if (!best) break;
    current = best;
  }
  return current;
}

function buildMetadata(
  candidate: SequenceCandidateResult,
  path: TopoPath,
  targetGrade: number,
  body: GenerationBodyOptions,
): GeneratedRouteMetadata {
  return {
    generator_version: GENERATOR_VERSION,
    target_grade: targetGrade,
    foot_rule: body.footRule ?? defaultFootRule(path.isTraverse ?? false),
    foot_types: body.footRule === 'type' ? [...(body.footTypes ?? [])] : null,
    foot_colors:
      body.footRule === 'type' ? footColorsFromTypes(body.footTypes) : null,
    wall_angle_degrees: body.wallAngleDegrees ?? null,
    estimated_difficulty: Number(candidate.estimatedDifficulty.toFixed(3)),
    cheat_beta_risk: Number(candidate.cheatBetaRisk.toFixed(3)),
    calibration_scale: body.calibrationScale ?? null,
    generated_path: JSON.parse(JSON.stringify(path)) as TopoPath,
  };
}

function buildTraverseSequence(
  handHolds: DetectedHold[],
  allHolds: DetectedHold[],
  targetGrade: number,
  targetMoves: number,
  usageCount: Map<string, number>,
  rng: () => number,
  aspect = DEFAULT_ASPECT_RATIO,
  geometry?: WallGeometry,
  body: GenerationBodyOptions = {},
): SequenceCandidateResult | null {
  if (handHolds.length < 5) return null;

  // Traverses get the fatigue-aware calibrated target (see
  // calibratedDifficultyTarget): same grade, softer moves than a boulder.
  const { gradeTarget: gradeTargetDiff, constructionTarget: targetDiff } =
    constructionDifficultyTarget(targetGrade, true, targetMoves, body);
  const profile = drawRouteProfile(rng);
  // Character (flow, direction variety) follows the grade; only hold
  // difficulty and reach soften with the construction target.
  const intensity = difficultyIntensity(gradeTargetDiff);
  const minReach = minHandReach(targetDiff);
  const idealReach = idealHandReach(targetDiff);
  const maxReach = maxHandReach(targetDiff);
  const seqClearance = minReach * 0.8;
  const dir = rng() < 0.5 ? 1 : -1; // +1 = left-to-right, -1 = right-to-left

  const relY = (h: DetectedHold): number =>
    geometry ? geometry.relativeYAt(h.x, h.y) : h.y;

  // Keep traverse hands high enough on the local wall so a climber's body and
  // feet fit comfortably below them without scraping the floor.
  const upperBand = handHolds.filter((h) => relY(h) >= 0.2 && relY(h) <= 0.58);
  const relaxedBand = handHolds.filter(
    (h) => relY(h) >= 0.18 && relY(h) <= 0.68,
  );
  const usable =
    upperBand.length >= 5
      ? upperBand
      : relaxedBand.length >= 5
        ? relaxedBand
        : handHolds;

  // Traverse start must be reachable standing on the ground: lower half of
  // the wall only (see TRAVERSE_START_MIN_RELATIVE_Y), widening in small
  // steps on sparse/cropped walls and finally using the lowest holds.
  const startBandTiers: [number, number][] = [
    [TRAVERSE_START_MIN_RELATIVE_Y, TRAVERSE_START_MAX_RELATIVE_Y],
    [0.44, 0.68],
    [0.38, 0.72],
  ];
  let startCandidates: DetectedHold[] = [];
  let startBandMinRelY = TRAVERSE_START_MIN_RELATIVE_Y;
  for (const [minRelY, maxRelY] of startBandTiers) {
    startCandidates = usable.filter(
      (h) => relY(h) >= minRelY && relY(h) <= maxRelY,
    );
    startBandMinRelY = minRelY;
    if (startCandidates.length >= 2) break;
  }
  if (startCandidates.length < 2) {
    startCandidates = [...usable]
      .sort((a, b) => relY(b) - relY(a))
      .slice(0, Math.max(2, Math.ceil(usable.length * 0.4)));
    startBandMinRelY = Math.min(...startCandidates.map((h) => relY(h)));
  }
  const sortedByX = [
    ...(startCandidates.length > 0 ? startCandidates : usable),
  ].sort((a, b) => (dir === 1 ? a.x - b.x : b.x - a.x));
  const startFraction = aspect > 1.8 ? 0.45 : 0.28;
  const startPool = sortedByX.slice(
    0,
    Math.max(3, Math.ceil(sortedByX.length * startFraction)),
  );
  const first = pickWeightedTop(
    startPool.map((h) => ({
      item: h,
      score:
        scoreHoldDifficulty(
          getEffectiveHoldDifficulty(h),
          clamp(targetDiff - 0.6, 1, 5),
        ) *
          1.6 -
        (usageCount.get(h.id) ?? 0) * 0.45 +
        (relY(h) >= 0.5 && relY(h) <= 0.6 ? 0.35 : 0) +
        (rng() - 0.5) * 0.7,
    })),
    rng,
    8,
    0.6,
  );
  if (!first) return null;

  const sequence: DetectedHold[] = [first];
  const usedIds = new Set<string>([first.id]);
  let currentDir = dir;
  let bounced = false;
  let bounceOffsetY = 0;

  while (sequence.length - 1 < targetMoves) {
    const cur = sequence[sequence.length - 1];
    const movesDone = sequence.length - 1;
    const remaining = targetMoves - movesDone;
    const progress = movesDone / Math.max(1, targetMoves);

    // If we reach the far edge with moves still remaining, turn around and
    // shift vertically so the return leg stays cleanly separated.
    if (
      (currentDir === 1 && cur.x > 0.85) ||
      (currentDir === -1 && cur.x < 0.15)
    ) {
      currentDir = -currentDir;
      bounced = true;
      bounceOffsetY = cur.y > 0.36 ? -0.12 : 0.12;
    }

    const targetEndX = currentDir === 1 ? 0.92 : 0.08;
    const remainingX = Math.max(
      0.06 * aspect,
      (targetEndX - cur.x) * currentDir * aspect,
    );
    const desiredStepDiff = stepDesiredDifficulty(
      targetDiff,
      progress,
      profile,
      intensity,
      true,
    );
    const stepIdealReach = clamp(
      idealReach * stepReachFactor(progress, profile, intensity, true),
      minReach,
      maxReach * 0.96,
    );
    const idealStepDx = clamp(
      Math.max(stepIdealReach * 0.82, remainingX / Math.max(1, remaining)),
      minReach * 0.75,
      maxReach * 0.92,
    );
    const maxVerticalDelta = 0.12 + intensity * 0.07;

    const collectCandidates = (
      reachLimit: number,
    ): { item: DetectedHold; score: number }[] => {
      const result: { item: DetectedHold; score: number }[] = [];
      for (const h of usable) {
        if (usedIds.has(h.id)) continue;
        const reach = measureReach(cur, h, aspect, geometry);
        if (reach.centerDist < MIN_HAND_CENTER_CLEARANCE) continue;
        if (reach.edgeDist > reachLimit) continue;

        // Avoid finishing right on top of the start hold
        if (remaining === 1 && dist(h, first) < 0.2) continue;

        let minSeqCenterDist = reach.centerDist;
        let minSeqEdgeDist = reach.edgeDist;
        for (let i = 0; i < sequence.length - 1; i++) {
          const prevReach = measureReach(sequence[i], h, aspect, geometry);
          if (prevReach.centerDist < minSeqCenterDist) {
            minSeqCenterDist = prevReach.centerDist;
          }
          if (prevReach.edgeDist < minSeqEdgeDist) {
            minSeqEdgeDist = prevReach.edgeDist;
          }
        }
        if (minSeqCenterDist < MIN_HAND_CENTER_CLEARANCE) continue;

        const lateral = reach.dxH * currentDir;
        const dyUp = -reach.dyH; // positive = moving up
        if (lateral < -0.04) continue;
        if (Math.abs(dyUp) > maxVerticalDelta) continue;
        if (Math.abs(lateral) < 0.02 && Math.abs(dyUp) < 0.025) continue;

        const diffScore = scoreHoldDifficulty(
          getEffectiveHoldDifficulty(h),
          desiredStepDiff,
        );
        const reachScore = scoreMoveReach(
          reach.edgeDist,
          minReach,
          stepIdealReach,
          reachLimit,
          intensity,
        );
        const clumpPenalty =
          minSeqEdgeDist < seqClearance
            ? -1.4 * (1 - minSeqEdgeDist / Math.max(0.01, seqClearance))
            : 0;

        const forwardFit =
          1 - Math.abs(lateral - idealStepDx) / (reachLimit + 0.05);
        const directionBias = clamp(lateral / (reachLimit * 0.75), -1, 1);
        const desiredY = bounced
          ? clamp(cur.y + bounceOffsetY, 0.16, 0.56)
          : cur.y;
        const verticalFit = 1 - Math.abs(h.y - desiredY) / 0.2;
        const verticalVariety = Math.min(0.38, Math.abs(dyUp) * 2.6);
        // No constant upward bias: traverses used to creep up in the same
        // diagonal every time. Only the bounce-back leg keeps a direction.
        const upwardBias =
          dyUp < -0.02 && bounced && bounceOffsetY > 0 ? 0.2 : 0;
        const diversityPenalty = (usageCount.get(h.id) ?? 0) * 0.35;
        const directionScore = directionDiversityScore(
          sequence,
          1,
          reach,
          aspect,
          true,
          geometry,
        );
        const profileBiasScore =
          profile.directionBias * clamp(dyUp / 0.06, -1, 1) * 0.22;

        result.push({
          item: h,
          score:
            diffScore * (3.1 - intensity * 1.1) +
            reachScore * 1.45 +
            clumpPenalty +
            forwardFit * 0.55 +
            directionBias * 0.35 +
            verticalFit * 0.12 +
            verticalVariety +
            upwardBias +
            directionScore +
            profileBiasScore -
            diversityPenalty +
            (rng() - 0.5) * (0.5 + intensity * 0.45),
        });
      }
      return result;
    };

    let candidates = collectCandidates(maxReach);
    if (candidates.length === 0) {
      candidates = collectCandidates(maxReach * 1.35);
    }

    const next = pickWeightedTop(candidates, rng, 6, 0.38 + intensity * 0.25);
    if (!next) {
      // If no forward hold exists before hitting the edge, try turning around once
      if (!bounced && remaining > 1) {
        currentDir = -currentDir;
        bounced = true;
        bounceOffsetY = cur.y > 0.36 ? -0.12 : 0.12;
        continue;
      }
      break;
    }
    sequence.push(next);
    usedIds.add(next.id);
  }

  if (sequence.length < 5) return null;
  const last = sequence[sequence.length - 1];
  if (dist(first, last) < 0.18) return null;

  const repairCtx: RepairContext = {
    handHolds,
    allHolds,
    startCount: 1,
    targetMoves,
    isTraverse: true,
    aspect,
    geometry,
    body,
    constructionTarget: targetDiff,
    gradeTarget: gradeTargetDiff,
    startBandMinRelY,
    maxReach,
    rng,
  };
  const repaired = repairCandidate(
    evaluateSequence(sequence, repairCtx),
    repairCtx,
  );
  return {
    points: repaired.finalized.points,
    quality: repaired.finalized.quality,
    estimatedDifficulty: repaired.finalized.estimatedDifficulty,
    cheatBetaRisk: repaired.finalized.cheatBetaRisk,
    unsupportedMoves: repaired.finalized.unsupportedMoves,
    targetDifficulty: gradeTargetDiff,
    directionPattern: directionPatternOf(
      repaired.sequence,
      1,
      aspect,
      geometry,
    ),
    hardConstraintsOk: true,
  };
}

/**
 * Generates a batch of diverse boulders and traverses over the detected holds
 * of a spray wall, avoiding duplicates with existing routes.
 */
export function generateSprayWallRoutes(
  holds: DetectedHold[],
  partialConfig: Partial<RouteGenerationConfig> = {},
  existingPaths: TopoPath[] = [],
  seed?: number,
): GeneratedRouteProposal[] {
  const config: RouteGenerationConfig = {
    ...DEFAULT_ROUTE_GENERATION_CONFIG,
    ...partialConfig,
  };
  const aspect = resolveAspectRatio(config.aspectRatio);
  const geometry = estimateWallGeometry(holds, aspect, config.wallHeightMeters);
  const bodyFor = (
    isTraverse: boolean,
    grade: number,
  ): GenerationBodyOptions => ({
    footRule: isTraverse ? config.footRuleTraverse : config.footRuleBoulder,
    footTypes: isTraverse ? config.footTypesTraverse : config.footTypesBoulder,
    wallAngleDegrees: config.wallAngleDegrees,
    calibrationScale: config.calibrationScales?.length
      ? selectCalibrationScale(config.calibrationScales, {
          generatorVersion: GENERATOR_VERSION,
          isTraverse,
          grade,
        })
      : config.calibrationScale,
  });

  if (holds.length < 4 || config.totalCount <= 0) return [];

  const rng = createSeededRandom(seed ?? Date.now());
  const handHolds = holds.filter((h) => h.role !== 'foot');
  const usableHands = handHolds.length >= 4 ? handHolds : holds;

  const traverseCount = config.includeTraverses
    ? Math.max(
        0,
        Math.min(
          config.totalCount,
          Math.round(config.totalCount * (1 - config.boulderRatio)),
        ),
      )
    : 0;
  const boulderCount = config.totalCount - traverseCount;

  const boulderGrades = buildGradePlan(
    boulderCount,
    config.minGrade,
    config.maxGrade,
  );
  const traverseGrades = buildGradePlan(
    traverseCount,
    config.minGrade,
    config.maxGrade,
  );

  interface PlannedJob {
    isTraverse: boolean;
    grade: number;
  }

  const jobs: PlannedJob[] = [
    ...boulderGrades.map((grade) => ({ isTraverse: false, grade })),
    ...traverseGrades.map((grade) => ({ isTraverse: true, grade })),
  ];

  // Interleave boulders and traverses nicely
  jobs.sort((a, b) => a.grade - b.grade);

  const usageCount = new Map<string, number>();
  const acceptedPoints: TopoPoint[][] = existingPaths.map(
    (p) => p.points ?? [],
  );
  const acceptedPatterns: number[][] = acceptedPoints.map((points) =>
    directionPatternFromPoints(points, aspect),
  );
  const proposals: GeneratedRouteProposal[] = [];

  let boulderIndex = 1;
  let traverseIndex = 1;

  // Generate-and-evaluate budget: several candidates per requested route,
  // scaled down for large batches so total generation time stays bounded.
  const targetCandidates =
    config.totalCount <= 10 ? 6 : config.totalCount <= 25 ? 4 : 3;
  const maxAttempts = targetCandidates * 5;

  for (const job of jobs) {
    const candidates: SequenceCandidateResult[] = [];
    const fallbackCandidates: SequenceCandidateResult[] = [];

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      // Bias move counts towards the lower half of the configured range
      // (more strongly on traverses): route length is fatigue, and always
      // drawing the longest routes made grades feel harder than labelled.
      const moveDraw = Math.pow(rng(), job.isTraverse ? 1.45 : 1.2);
      const targetMoves = job.isTraverse
        ? Math.round(
            config.minTraverseMoves +
              moveDraw *
                Math.max(0, config.maxTraverseMoves - config.minTraverseMoves),
          )
        : Math.round(
            config.minBoulderMoves +
              moveDraw *
                Math.max(0, config.maxBoulderMoves - config.minBoulderMoves),
          );

      const candidate = job.isTraverse
        ? buildTraverseSequence(
            usableHands,
            holds,
            job.grade,
            targetMoves,
            usageCount,
            rng,
            aspect,
            geometry,
            bodyFor(true, job.grade),
          )
        : buildBoulderSequence(
            usableHands,
            holds,
            job.grade,
            targetMoves,
            usageCount,
            rng,
            aspect,
            geometry,
            bodyFor(false, job.grade),
          );

      if (!candidate) continue;
      if (!candidate.hardConstraintsOk) {
        // Caps are hard when a clean candidate exists; on extreme
        // grade/wall combinations the best repaired candidate is kept as
        // fallback rather than returning no route at all.
        fallbackCandidates.push(candidate);
        continue;
      }

      const isDuplicate = acceptedPoints.some(
        (existing) => pathSimilarity(candidate.points, existing) > 0.7,
      );
      if (isDuplicate) continue;

      candidates.push(candidate);
      if (candidates.length >= targetCandidates) break;
    }

    // Generate-and-evaluate selection, weighted rather than winner-takes-all
    // (best-of-N alone homogenised routes towards one pattern): quality,
    // closeness of the estimated whole-route difficulty to the grade, and
    // diversity against routes already accepted in this batch.
    const bestCandidate = pickWeightedTop(
      (candidates.length > 0 ? candidates : fallbackCandidates).map(
        (candidate) => ({
          item: candidate,
          score: candidateSelectionScore(
            candidate,
            acceptedPoints,
            acceptedPatterns,
          ),
        }),
      ),
      rng,
      4,
      0.55,
    );
    if (!bestCandidate) continue;
    const points = bestCandidate.points;

    acceptedPoints.push(points);
    acceptedPatterns.push(bestCandidate.directionPattern);
    const matchedHolds: DetectedHold[] = [];
    for (const pt of points) {
      const matched = holds.find((h) => dist(h, pt) < 0.005);
      if (matched) {
        matchedHolds.push(matched);
        if (pt.state !== 'foot') {
          usageCount.set(matched.id, (usageCount.get(matched.id) ?? 0) + 1);
        }
      }
    }

    const avgHoldDiameter =
      matchedHolds.length > 0
        ? matchedHolds.reduce((sum, h) => sum + (h.w + h.h) / 2, 0) /
          matchedHolds.length
        : 0.035;
    // TopoRouteRenderer computes circleR = width * 3500 in a 1000-wide viewBox,
    // so width = avgHoldDiameter / 7 matches the detected hold radius 1:1.
    const pathWidth = Number(
      clamp(avgHoldDiameter / 7, 0.003, 0.012).toFixed(4),
    );

    const movesCount = calculateRouteMoves({ points });
    const color = getRouteColor(job.grade);
    const gradeLabel =
      GRADE_NUMBER_TO_LABEL[job.grade as VERTICAL_LIFE_GRADES] ??
      String(job.grade);
    const name = job.isTraverse
      ? `Travesía #${traverseIndex++} (${gradeLabel})`
      : `Bloque #${boulderIndex++} (${gradeLabel})`;

    const path: TopoPath = {
      points,
      type: job.isTraverse ? 'line' : 'circle',
      width: pathWidth,
      isTraverse: job.isTraverse,
      color,
    };
    proposals.push({
      id: `proposal-${proposals.length + 1}`,
      selected: true,
      name,
      grade: job.grade,
      isTraverse: job.isTraverse,
      movesCount,
      color,
      path,
      metadata: buildMetadata(
        bestCandidate,
        path,
        job.grade,
        bodyFor(job.isTraverse, job.grade),
      ),
    });
  }

  return proposals;
}

export interface SingleRouteGenerationOptions {
  grade: number;
  movesCount: number;
  isTraverse: boolean;
  pathType?: 'circle' | 'line';
  /** Topo image width/height ratio for realistic reach. */
  aspectRatio?: number;
  /** Physical wall height in meters (typical gym range: 3.5–4.5 m, default 4.0). */
  wallHeightMeters?: number;
  footRule?: FootRule;
  footTypes?: FootType[] | null;
  wallAngleDegrees?: number | null;
  calibrationScale?: number | null;
  calibrationScales?: CalibrationScaleEntry[] | null;
}

/**
 * Generates a single spray-wall route path matching the requested grade,
 * approximate move count, traverse mode, and path type (circle or line).
 */
export function generateSingleSprayWallRoute(
  holds: DetectedHold[],
  options: SingleRouteGenerationOptions,
  existingPaths: TopoPath[] = [],
  seed?: number,
): TopoPath | null {
  if (holds.length < 4) return null;

  const aspect = resolveAspectRatio(options.aspectRatio);
  const geometry = estimateWallGeometry(
    holds,
    aspect,
    options.wallHeightMeters,
  );
  const rng = createSeededRandom(
    seed ?? Math.floor(Math.random() * 1_000_000) ^ (holds.length * 1337),
  );
  const body: GenerationBodyOptions = {
    footRule: options.footRule ?? defaultFootRule(options.isTraverse),
    footTypes: options.footTypes,
    wallAngleDegrees: options.wallAngleDegrees,
    calibrationScale: options.calibrationScales?.length
      ? selectCalibrationScale(options.calibrationScales, {
          generatorVersion: GENERATOR_VERSION,
          isTraverse: options.isTraverse,
          grade: options.grade,
        })
      : options.calibrationScale,
  };
  const handHolds = holds.filter((h) => h.role !== 'foot');
  if (handHolds.length < 3) return null;

  const existingPointSets: TopoPoint[][] = existingPaths
    .map((p) => p.points ?? [])
    .filter((pts) => pts.length >= 3);
  const usageCount = new Map<string, number>();
  const targetMoves = clamp(
    Math.round(options.movesCount),
    options.isTraverse ? 5 : 3,
    25,
  );

  const uniqueCandidates: SequenceCandidateResult[] = [];
  const fallbackCandidates: SequenceCandidateResult[] = [];
  const existingPatterns = existingPointSets.map((points) =>
    directionPatternFromPoints(points, aspect),
  );
  const maxAttempts = 36;
  const targetUniqueCandidates = 6;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const candidate = options.isTraverse
      ? buildTraverseSequence(
          handHolds,
          holds,
          options.grade,
          targetMoves,
          usageCount,
          rng,
          aspect,
          geometry,
          body,
        )
      : buildBoulderSequence(
          handHolds,
          holds,
          options.grade,
          targetMoves,
          usageCount,
          rng,
          aspect,
          geometry,
          body,
        );
    if (!candidate) continue;

    fallbackCandidates.push(candidate);
    if (!candidate.hardConstraintsOk) {
      // Extreme grade/wall combinations may never satisfy every cap.
      // After enough repaired fallbacks, stop searching for a clean
      // candidate instead of burning the whole attempt budget.
      if (uniqueCandidates.length === 0 && fallbackCandidates.length >= 18) {
        break;
      }
      continue;
    }

    const isDuplicate = existingPointSets.some(
      (prev) => pathSimilarity(prev, candidate.points) > 0.72,
    );
    if (!isDuplicate) {
      uniqueCandidates.push(candidate);
      if (uniqueCandidates.length >= targetUniqueCandidates) break;
    }
  }

  // Generate-and-evaluate selection (see generateSprayWallRoutes), weighted
  // among good candidates: always returning the single best-scoring one
  // made repeated generations converge on the same route pattern.
  const pickFrom = (
    pool: SequenceCandidateResult[],
  ): SequenceCandidateResult | null =>
    pickWeightedTop(
      pool.map((candidate) => ({
        item: candidate,
        score: candidateSelectionScore(
          candidate,
          existingPointSets,
          existingPatterns,
        ),
      })),
      rng,
      5,
      0.55,
    );
  const chosen = pickFrom(uniqueCandidates) ?? pickFrom(fallbackCandidates);
  if (!chosen) return null;
  const points = chosen.points;

  const matchedHolds = points
    .map((pt) => holds.find((h) => dist(h, pt) < 0.005))
    .filter((h): h is DetectedHold => Boolean(h));

  const avgHoldDiameter =
    matchedHolds.length > 0
      ? matchedHolds.reduce((sum, h) => sum + (h.w + h.h) / 2, 0) /
        matchedHolds.length
      : 0.035;

  const pathWidth = Number(clamp(avgHoldDiameter / 7, 0.003, 0.012).toFixed(4));

  const path: TopoPath = {
    points,
    type: options.isTraverse ? 'line' : 'circle',
    width: pathWidth,
    isTraverse: options.isTraverse,
    color: getRouteColor(options.grade),
  };
  path['generated_metadata'] = buildMetadata(
    chosen,
    path,
    options.grade,
    body,
  ) as unknown as Record<string, unknown>;
  return path;
}
