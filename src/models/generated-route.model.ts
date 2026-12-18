import type { TopoPath } from './topo.model';

/** Lifecycle of a route that came from the automatic generator. */
export type GeneratedRouteStatus = 'proposal' | 'validated' | 'discarded';

/** Where a route came from. Manual routes keep a null origin in the DB. */
export type IndoorRouteOrigin = 'manual' | 'generated';

/** Foot rule the route was generated and must be climbed with. */
export type FootRule = 'free' | 'marked' | 'type' | 'campus';

/**
 * Only marked feet are drawn on the image. Delimiting by type/colour, free
 * feet and campus (no feet) are communicated as a route indication instead:
 * the climber is told which feet to use, without foot points on the photo.
 */
export function footRuleDrawsFeet(rule: FootRule | null | undefined): boolean {
  return rule === 'marked';
}

/**
 * One entry of the "delimit by type" multi-selection: 'wooden', 'small' or a
 * foot colour hex (e.g. '#EF4444'). Several may be selected at once.
 */
export type FootType = string;

/** Colours inside a foot-type selection, in selection order. */
export function footColorsFromTypes(
  footTypes: readonly FootType[] | null | undefined,
): string[] {
  return (footTypes ?? []).filter((t) => t.startsWith('#'));
}

/** Default foot rule per route kind: traverses free, boulders marked feet. */
export function defaultFootRule(isTraverse: boolean): FootRule {
  return isTraverse ? 'free' : 'marked';
}

/**
 * Legacy answer to "is it climbable?" from the old validation step. New
 * feedback no longer asks it: the indicated grade alone says whether the
 * route felt harder or softer than generated.
 */
export type RouteFeasibility =
  'as_is' | 'other_beta' | 'one_move_fails' | 'not_feasible';

/**
 * Validation result, mirroring indoor_ascents.type values. There is no
 * plain "no": not sending the route is recorded as an attempt.
 */
export type SendStyle = 'os' | 'f' | 'rp' | 'attempt';

/** Metadata captured when a generated route is finally chosen and saved. */
export interface GeneratedRouteMetadata {
  generator_version: string;
  target_grade: number;
  foot_rule: FootRule;
  /** Selected types/colours when foot_rule is 'type' (wooden/small/hex). */
  foot_types?: FootType[] | null;
  /** Colour subset of foot_types, kept for readers that only need colours. */
  foot_colors?: string[] | null;
  wall_angle_degrees: number | null;
  estimated_difficulty: number | null;
  cheat_beta_risk: number | null;
  /** Automatic calibration scale applied when generating, if any. */
  calibration_scale?: number | null;
  /** Path exactly as the generator produced it, before manual edits. */
  generated_path: TopoPath;
  /** Structured generated-to-final diff summary, by hold identity. */
  edit_summary?: Record<string, number>;
}

/**
 * One validation vote: the grade the route felt like plus the result. The
 * first vote creates the route with that grade; the generated target grade
 * stays in the route metadata so calibration can compare both.
 */
export interface RouteValidationFeedback {
  route_id: string;
  topo_id?: string | null;
  user_id: string;
  /** Legacy votes only; new feedback leaves it null. */
  feasibility: RouteFeasibility | null;
  perceived_grade: number | null;
  send_style: SendStyle | null;
  generator_version?: string | null;
  created_at?: string;
}

export const GENERATOR_VERSION = 'route-generator-v4-repair';

/** One stored automatic-calibration stratum for a topo. */
export interface CalibrationScaleEntry {
  generatorVersion: string;
  routeKind: 'boulder' | 'traverse' | 'all';
  gradeBand: 'easy' | 'mid' | 'hard' | 'all';
  scaleAdjustment: number;
  effectiveSamples?: number | null;
  updatedAt?: string | null;
}
