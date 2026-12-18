import { AmountByEveryGrade } from './grade.model';
import { IndoorCenterDto, IndoorRouteDto } from './indoor.model';
import { RouteBasicWithOwnData } from './route.model';

import { Json, RouteAscentDto, RouteDto, TopoDto } from './supabase-interfaces';

export interface TopoListItem {
  id: number;
  name: string;
  slug: string;
  photo?: string | null;
  grades: AmountByEveryGrade;
  shade_afternoon: boolean;
  shade_change_hour: string | null;
  shade_morning: boolean;
  route_ids?: number[];
}

export interface RouteWithOwnData extends RouteDto {
  own_ascent?: RouteAscentDto | null;
  project?: boolean;
}

export type PointState = 'neutral' | 'start' | 'top' | 'match' | 'foot';

export interface TopoPoint {
  x: number;
  y: number;
  state?: PointState;
  /**
   * Identity of the identified hold on the wall this point sits on
   * (indoor_topo_holds.id). Absent or null means a free point that does not
   * correspond to any identified hold; such points stay out of generator
   * calibration. Older saved paths simply have no hold_id.
   */
  hold_id?: string | null;
  /** Suggested hand for this move, when the generator worked it out. */
  hand?: 'left' | 'right';
  /** Suggested foot for foot points, when the generator worked it out. */
  foot?: 'left' | 'right';
  /** Foot colour this foot point is delimited to, when the rule is by colour. */
  color?: string;
}

export interface TopoPath {
  points: TopoPoint[];
  color?: string;
  width?: number;
  type?: 'line' | 'circle';
  isTraverse?: boolean;
  /**
   * Foot rule the route must be climbed with (FootRule). Stored in the path
   * JSON so manual and generated routes alike can show the indication;
   * generated routes also keep it in generated_metadata. Only 'marked'
   * draws foot points on the image.
   */
  foot_rule?: 'free' | 'marked' | 'type' | 'campus' | null;
  /** Selected types/colours when foot_rule is 'type' (wooden/small/hex). */
  foot_types?: string[] | null;
  [key: string]: unknown;
}

/** Safely convert a TopoPath to Json for Supabase storage */
export function topoPathToJson(path: TopoPath | null | undefined): Json {
  return (path ?? null) as Json;
}

export interface TopoRouteWithRoute {
  topo_id: string | number;
  route_id: string | number;
  number: number;
  route: RouteBasicWithOwnData;
  path?: TopoPath | null;
  user_creator_id?: string | null;
}

export interface TopoRouteRow {
  index: number;
  name: string;
  grade: number;
  height: number | null;
  slug: string;
  link: string[];
  climbed: boolean;
  project: boolean;
  moves?: number;
  _ref: TopoRouteWithRoute;
}

export interface TopoDetail extends Omit<TopoDto, 'id'> {
  id: string | number;
  topo_routes: TopoRouteWithRoute[];
  legacy?: boolean | null;
  center_id?: string | null;
  user_creator_id?: string | null;
  indoor_center?: IndoorCenterDto | null;
  crag?: {
    id: number;
    name: string;
    slug: string;
    area_id: number;
    user_creator_id: string | null;
    area: {
      id: number;
      name: string;
      slug: string;
      is_public: boolean;
      price: number;
      purchased?: boolean;
    };
  };
  crags?: {
    id: number;
    name: string;
    slug: string;
  }[];
}

export interface TopoPathEditorResult {
  saved?: boolean;
  paths?: {
    routeId: string | number;
    path: TopoPath | null;
  }[];
  routeIds?: (string | number)[];
  newIndoorRoutes?: IndoorRouteDto[];
  newRoutes?: RouteBasicWithOwnData[];
}
