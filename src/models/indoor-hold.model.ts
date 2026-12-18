import type {
  CalibrationScaleEntry,
  FootRule,
  FootType,
  GeneratedRouteMetadata,
} from './generated-route.model';
import type { Database } from './supabase-generated';
import type { TopoPath } from './topo.model';

export type HoldSource = 'yolo' | 'manual' | 'inferred';
export type HoldRole = 'hand' | 'foot' | 'both';

export type IndoorTopoHoldDto =
  Database['public']['Tables']['indoor_topo_holds']['Row'];
export type IndoorTopoHoldInsertDto =
  Database['public']['Tables']['indoor_topo_holds']['Insert'];

export interface DetectedHold {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  confidence: number;
  source: HoldSource;
  role: HoldRole;
  difficulty: number;
  calibrated_difficulty?: number | null;
  route_samples?: number;
  ascent_samples?: number;
}

export interface RouteGenerationConfig {
  totalCount: number;
  boulderRatio: number;
  minGrade: number;
  maxGrade: number;
  minBoulderMoves: number;
  maxBoulderMoves: number;
  minTraverseMoves: number;
  maxTraverseMoves: number;
  includeTraverses: boolean;
  /**
   * Topo image width/height ratio. Used to measure real reach in image-height
   * units instead of distorted normalized coordinates.
   */
  aspectRatio?: number;
  /**
   * Physical height of the climbing wall in meters (typically 3.5–4.5 m).
   * Defaults to 4.0 m and calibrates hold-to-hold and start-foot distances.
   */
  wallHeightMeters?: number;
  /** Foot rule for boulders. Defaults to delimited feet. */
  footRuleBoulder?: FootRule;
  /** Foot rule for traverses. Defaults to free feet. */
  footRuleTraverse?: FootRule;
  /** Selected foot types/colours for boulders when delimiting by type. */
  footTypesBoulder?: FootType[] | null;
  /** Selected foot types/colours for traverses when delimiting by type. */
  footTypesTraverse?: FootType[] | null;
  /** Automatic calibration scale for this wall, from feedback and ascents. */
  calibrationScale?: number | null;
  /**
   * Stratified calibration rows for this wall; when present, the scale is
   * selected per route kind and grade band for the current generator
   * version instead of using the single calibrationScale.
   */
  calibrationScales?: CalibrationScaleEntry[] | null;
  /**
   * Wall inclination in degrees: 0 vertical, positive overhanging,
   * negative slab. Enters the difficulty estimate.
   */
  wallAngleDegrees?: number | null;
}

export interface GeneratedRouteProposal {
  id: string;
  selected: boolean;
  name: string;
  grade: number;
  isTraverse: boolean;
  movesCount: number;
  path: TopoPath;
  color: string;
  /** Generator metadata, including the untouched generated snapshot. */
  metadata?: GeneratedRouteMetadata;
}

export const DEFAULT_ROUTE_GENERATION_CONFIG: RouteGenerationConfig = {
  totalCount: 25,
  boulderRatio: 0.72, // ~18 boulders + ~7 traverses when totalCount = 25
  minGrade: 10, // 5a
  maxGrade: 23, // 7b+
  minBoulderMoves: 4,
  maxBoulderMoves: 10,
  minTraverseMoves: 8,
  maxTraverseMoves: 18,
  includeTraverses: true,
};
