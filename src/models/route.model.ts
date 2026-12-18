import { AscentType } from './app-enums.model';
import { CragDto } from './crag.model';
import type { GeneratedRouteMetadata } from './generated-route.model';
import { IndoorRouteWithExtras } from './indoor.model';
import { EquipperDto, RouteAscentDto, RouteDto } from './supabase-interfaces';
import type { TopoPath } from './topo.model';

export interface RouteBasicDto extends Pick<
  RouteDto,
  'name' | 'slug' | 'grade' | 'climbing_kind'
> {
  id: string | number;
  height?: number | null;
  color?: string | null;
  user_creator_id?: string | null;
  crag_id?: number;
  crag_slug?: string;
  crag_name?: string;
}

export interface RouteBasicWithOwnData extends RouteBasicDto {
  own_ascent?: RouteAscentDto | null;
  project?: boolean;
  /** Generator metadata for generated routes (foot rule lives here too). */
  generated_metadata?: GeneratedRouteMetadata | null;
}

export interface RouteWithExtras extends RouteDto {
  liked: boolean;
  project: boolean;
  crag_slug?: string;
  crag_name?: string;
  center_slug?: string;
  center_name?: string;
  area_id?: number;
  area_slug?: string;
  area_name?: string;
  rating?: number;
  ascent_count?: number;
  climbed?: boolean;
  own_ascent?: RouteAscentDto | null;
  topos?: {
    id: number;
    name: string;
    slug: string;
    photo?: string | null;
    has_path?: boolean;
    path?: TopoPath | null;
  }[];
  equippers?: EquipperDto[];
}

/** Supabase route query with common joins (for mapRouteToExtras) */
export interface RouteWithJoins extends RouteDto {
  liked: { id: number }[];
  project: { id: number }[];
  ascents: { rate: number | null; type: AscentType }[];
  own_ascent: RouteAscentDto[];
  crag:
    | (CragDto & {
        area: { id: number; name: string; slug: string } | null;
      })
    | null;
  route_equippers?: { equipper: EquipperDto }[];
  topo_routes?: {
    path?: unknown;
    topo: { id: number; name: string; slug: string } | null;
  }[];
}

/** Route query result for profile ascents (uses 'crags' alias instead of 'crag') */
export interface RouteWithJoinsAlias extends RouteDto {
  liked: { id: number }[];
  project: { id: number }[];
  ascents: { rate: number | null; type: AscentType }[];
  crag:
    | (CragDto & {
        areas?: { slug?: string; name?: string };
        area?: { id: number; name: string; slug: string } | null;
      })
    | null;
}

/** Row returned by getRoutesByAreaSimple query */
export interface RouteSimpleRow {
  id: number;
  name: string;
  slug?: string;
  crag_id: number;
  crag: {
    name: string;
    slug?: string;
    area_id: number;
    area_slug?: string;
    area_name?: string;
  } | null;
}

export type RouteItem = RouteWithExtras;

export type RoutesTableKey =
  | 'grade'
  | 'route'
  | 'area'
  | 'crag'
  | 'center'
  | 'topo'
  | 'height'
  | 'rating'
  | 'ascents'
  | 'actions'
  | 'equippers'
  | 'admin_actions'
  | 'expand'
  | 'color';

export interface RoutesTableRow {
  id: string | number;
  key: string;
  grade: string;
  gradeValue: number;
  climbing_kind: RouteDto['climbing_kind'] | null;
  route: string;
  area_name?: string;
  crag_name?: string;
  area_slug?: string;
  crag_slug?: string;
  crag_id?: number;
  center_name?: string;
  center_slug?: string;
  height: number | null;
  color: string | null;
  legacy?: boolean;
  rating: number;
  ascents: number;
  hasAscents?: boolean;
  liked: boolean;
  project: boolean;
  climbed: boolean;
  link: string[];
  topos: {
    id: number | string;
    name: string;
    legacy?: boolean;
    has_path?: boolean;
    link: string[];
  }[];
  equippers: EquipperDto[];
  /**
   * Precomputed accent/case-insensitive sort keys, built once per dataset in
   * `mapRouteToTableRow` so the table comparators never call `normalizeName`
   * (which would run O(n log n) times on every sort).
   */
  equippersSortKey: string;
  toposSortKey: string;
  own_ascent: { id: number | string; type: AscentType | null } | null;
  isIndoor: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canAddTopo?: boolean;
  _ref: RouteItem | IndoorRouteWithExtras;
}
