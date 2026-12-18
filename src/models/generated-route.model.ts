import type { TopoPath } from './topo.model';

/** Lifecycle of a route that came from the automatic generator. */
export type GeneratedRouteStatus = 'proposal' | 'validated' | 'discarded';

/** Where a route came from. Manual routes keep a null origin in the DB. */
export type IndoorRouteOrigin = 'manual' | 'generated';

/** Foot rule the route was generated and must be climbed with. */
export type FootRule = 'free' | 'hand_holds_only' | 'marked_feet';

/** Answer to "is it climbable?" in the validation step. */
export type RouteFeasibility =
  'as_is' | 'other_beta' | 'one_move_fails' | 'not_feasible';

/** How the route was sent, mirroring indoor_ascents.type values. */
export type SendStyle = 'os' | 'f' | 'rp';

/** Optional hold vocabulary. Null means "not informed yet". */
export type HoldType =
  | 'jug'
  | 'crimp'
  | 'sloper'
  | 'pinch'
  | 'pocket'
  | 'sidepull'
  | 'undercling'
  | 'foot_chip';

/**
 * A wall panel with its own inclination. The zone is a normalized rectangle
 * over the topo photo. Angle convention everywhere in the app:
 * 0 degrees is vertical, positive is overhanging, negative is slab.
 */
export interface WallPanel {
  id?: string;
  name?: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
  angle_degrees: number;
}

/** Metadata captured when a generated route is finally chosen and saved. */
export interface GeneratedRouteMetadata {
  generator_version: string;
  target_grade: number;
  foot_rule: FootRule;
  wall_angle_degrees: number | null;
  estimated_difficulty: number | null;
  cheat_beta_risk: number | null;
  /** Path exactly as the generator produced it, before manual edits. */
  generated_path: TopoPath;
  /** Structured generated-to-final diff summary, by hold identity. */
  edit_summary?: Record<string, number>;
}

/** One validation vote. A single vote never changes the route grade alone. */
export interface RouteValidationFeedback {
  route_id: string;
  topo_id?: string | null;
  user_id: string;
  feasibility: RouteFeasibility;
  perceived_grade: number | null;
  send_style: SendStyle | null;
  generator_version?: string | null;
  created_at?: string;
}

export const GENERATOR_VERSION = 'route-generator-v3-body';
