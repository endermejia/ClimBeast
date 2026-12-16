import { AscentType } from './app-enums.model';
import {
  Json,
  TableInsert,
  TableRow,
  TableUpdate,
  EquipperWithAvatar,
  UserProfileDto,
} from './supabase-interfaces';

// --- Indoor DTOs ---
export type IndoorPermissionBinary = 'all' | 'routesetters';
export type IndoorPermissionWithCreator = 'all' | 'routesetters_and_creator';

export interface IndoorCenterPermissions {
  can_create_routes: IndoorPermissionBinary;
  can_edit_routes: IndoorPermissionWithCreator;
  can_archive_routes: IndoorPermissionWithCreator;
  can_create_topos: IndoorPermissionBinary;
  can_edit_topos: IndoorPermissionWithCreator;
  can_archive_topos: IndoorPermissionWithCreator;
  can_create_lines: IndoorPermissionBinary;
  can_edit_lines: IndoorPermissionWithCreator;
}

export const DEFAULT_INDOOR_CENTER_PERMISSIONS: IndoorCenterPermissions = {
  can_create_routes: 'routesetters',
  can_edit_routes: 'routesetters_and_creator',
  can_archive_routes: 'routesetters_and_creator',
  can_create_topos: 'routesetters',
  can_edit_topos: 'routesetters_and_creator',
  can_archive_topos: 'routesetters_and_creator',
  can_create_lines: 'routesetters',
  can_edit_lines: 'routesetters_and_creator',
};

export function parseIndoorCenterPermissions(
  permissions: Json | null | undefined,
): IndoorCenterPermissions {
  if (
    !permissions ||
    typeof permissions !== 'object' ||
    Array.isArray(permissions)
  ) {
    return { ...DEFAULT_INDOOR_CENTER_PERMISSIONS };
  }
  const p = permissions as Record<string, unknown>;
  return {
    can_create_routes:
      p['can_create_routes'] === 'all' ? 'all' : 'routesetters',
    can_edit_routes:
      p['can_edit_routes'] === 'all' ? 'all' : 'routesetters_and_creator',
    can_archive_routes:
      p['can_archive_routes'] === 'all' ? 'all' : 'routesetters_and_creator',
    can_create_topos: p['can_create_topos'] === 'all' ? 'all' : 'routesetters',
    can_edit_topos:
      p['can_edit_topos'] === 'all' ? 'all' : 'routesetters_and_creator',
    can_archive_topos:
      p['can_archive_topos'] === 'all' ? 'all' : 'routesetters_and_creator',
    can_create_lines: p['can_create_lines'] === 'all' ? 'all' : 'routesetters',
    can_edit_lines:
      p['can_edit_lines'] === 'all' ? 'all' : 'routesetters_and_creator',
  };
}

export type IndoorCenterDto = TableRow<'indoor_centers'>;
export type IndoorCenterInsertDto = TableInsert<'indoor_centers'>;
export type IndoorCenterUpdateDto = TableUpdate<'indoor_centers'>;

export type IndoorCenterLikeDto = TableRow<'indoor_center_likes'>;
export type IndoorCenterLikeInsertDto = TableInsert<'indoor_center_likes'>;
export type IndoorCenterLikeUpdateDto = TableUpdate<'indoor_center_likes'>;

export type IndoorCenterAdminDto = TableRow<'indoor_center_admins'>;
export type IndoorCenterAdminInsertDto = TableInsert<'indoor_center_admins'>;
export type IndoorCenterAdminUpdateDto = TableUpdate<'indoor_center_admins'>;

export type IndoorCenterAdminRequestDto =
  TableRow<'indoor_center_admin_requests'>;
export type IndoorCenterAdminRequestInsertDto =
  TableInsert<'indoor_center_admin_requests'>;
export type IndoorCenterAdminRequestUpdateDto =
  TableUpdate<'indoor_center_admin_requests'>;

export interface IndoorCenterAdminRequestWithCenter {
  id: string;
  created_at: string;
  center: { id: string; name: string; slug: string };
  user: { id: string; name: string | null; avatar: string | null };
}

export type IndoorCenterRoutesetterDto = TableRow<'indoor_center_routesetters'>;
export type IndoorCenterRoutesetterInsertDto =
  TableInsert<'indoor_center_routesetters'>;
export type IndoorCenterRoutesetterUpdateDto =
  TableUpdate<'indoor_center_routesetters'>;

export type IndoorCenterRoutesetterRequestDto =
  TableRow<'indoor_center_routesetter_requests'>;
export type IndoorCenterRoutesetterRequestInsertDto =
  TableInsert<'indoor_center_routesetter_requests'>;
export type IndoorCenterRoutesetterRequestUpdateDto =
  TableUpdate<'indoor_center_routesetter_requests'>;

export interface IndoorCenterRoutesetterRequestWithCenter {
  id: string;
  created_at: string;
  center: { id: string; name: string; slug: string };
  user: { id: string; name: string | null; avatar: string | null };
}

export type IndoorRouteDto = TableRow<'indoor_routes'>;
export type IndoorRouteInsertDto = TableInsert<'indoor_routes'>;
export type IndoorRouteUpdateDto = TableUpdate<'indoor_routes'>;

export type IndoorAscentDto = TableRow<'indoor_ascents'>;
export type IndoorAscentInsertDto = TableInsert<'indoor_ascents'>;
export type IndoorAscentUpdateDto = TableUpdate<'indoor_ascents'>;

export type IndoorTopoDto = TableRow<'indoor_topos'>;
export type IndoorTopoInsertDto = TableInsert<'indoor_topos'>;
export type IndoorTopoUpdateDto = TableUpdate<'indoor_topos'>;

export type IndoorVoucherDto = TableRow<'indoor_vouchers'>;
export type IndoorVoucherInsertDto = TableInsert<'indoor_vouchers'>;
export type IndoorVoucherUpdateDto = TableUpdate<'indoor_vouchers'>;

export type IndoorVoucherPurchaseDto = TableRow<'indoor_voucher_purchases'>;
export type IndoorVoucherPurchaseInsertDto =
  TableInsert<'indoor_voucher_purchases'>;
export type IndoorVoucherPurchaseUpdateDto =
  TableUpdate<'indoor_voucher_purchases'>;

/** Voucher purchase row with the embedded voucher from `indoor_vouchers` */
export interface IndoorVoucherPurchaseWithVoucher extends IndoorVoucherPurchaseDto {
  voucher?: IndoorVoucherDto | null;
}

export type IndoorVoucherUsageDto = TableRow<'indoor_voucher_usage'>;
export type IndoorVoucherUsageInsertDto = TableInsert<'indoor_voucher_usage'>;
export type IndoorVoucherUsageUpdateDto = TableUpdate<'indoor_voucher_usage'>;

export type IndoorSaleDto = TableRow<'indoor_sales'>;
export type IndoorSaleInsertDto = TableInsert<'indoor_sales'>;
export type IndoorSaleUpdateDto = TableUpdate<'indoor_sales'>;

export type IndoorInventoryDto = TableRow<'indoor_inventory'>;
export type IndoorInventoryInsertDto = TableInsert<'indoor_inventory'>;
export type IndoorInventoryUpdateDto = TableUpdate<'indoor_inventory'>;

// --- Extras ---

export interface IndoorCenterWithExtras extends IndoorCenterDto {
  distance?: number;
  active_vouchers?: IndoorVoucherPurchaseDto[];
  available_vouchers?: IndoorVoucherDto[];
}

export interface IndoorSchedule {
  normal: Record<
    string,
    {
      open: string | null;
      close: string | null;
      closed?: boolean;
      open2?: string | null;
      close2?: string | null;
    }
  >;
  exceptions: {
    date: string;
    open?: string;
    close?: string;
    closed: boolean;
    note?: string;
  }[];
}

/** Safely convert an IndoorSchedule to Json for Supabase storage */
export function scheduleToJson(schedule: IndoorSchedule): Json {
  return schedule as unknown as Json;
}

/** Safely parse a Json value from Supabase as IndoorSchedule */
export function scheduleFromJson(value: unknown): IndoorSchedule {
  return value as unknown as IndoorSchedule;
}

export interface IndoorVoucherWithCenter extends IndoorVoucherDto {
  center_name?: string;
}

export interface IndoorVoucherPurchaseWithDetails extends IndoorVoucherPurchaseDto {
  voucher_name?: string;
  center_id?: string;
  center_name?: string;
}

export interface IndoorRouteWithExtras extends IndoorRouteDto {
  equippers?: EquipperWithAvatar[];
  creator?: {
    id: string;
    name: string;
    avatar?: string | null;
  } | null;
  center_name?: string;
  center_slug?: string;
  own_ascent?: { id: string; type: AscentType | null } | null;
  topos?: {
    id: string;
    name: string;
    legacy?: boolean;
    image_url?: string | null;
    has_path?: boolean;
    path?: unknown;
  }[];
  rating?: number | null;
  ascent_count?: number | null;
}

export interface IndoorAscentWithExtras extends IndoorAscentDto {
  route?: Pick<
    IndoorRouteWithExtras,
    | 'id'
    | 'name'
    | 'slug'
    | 'grade'
    | 'climbing_kind'
    | 'center_name'
    | 'center_slug'
  >;
  user_profile?: { id: string; name: string | null; avatar: string | null };
  user?: { id: string; name: string | null; avatar: string | null };
}

export interface IndoorAscentRaw extends IndoorAscentDto {
  user?: UserProfileDto;
  route?: IndoorRouteDto & {
    center?: IndoorCenterDto;
  };
}

// --- Query result shapes (raw Supabase joins) ---

/** Row returned by getCenterTopos query */
export interface IndoorTopoQueryRow extends IndoorTopoDto {
  indoor_topo_routes: {
    route: {
      id: string;
      grade: number | null;
      ascents: { id: string; user_id: string | null }[];
    } | null;
  }[];
  indoor_topo_holds?: { count: number }[];
}

/** Row returned by getRouteAscents / getCenterAscents queries */
export interface IndoorAscentQueryRow extends IndoorAscentDto {
  route: {
    id: string;
    name: string;
    slug: string;
    color: string | null;
    climbing_kind: string | null;
    grade: number | null;
    center: { id: string; name: string; slug: string } | null;
  } | null;
  user_profile: {
    id: string;
    name: string | null;
    avatar: string | null;
  } | null;
}

/** Row returned by openIndoorTopoForm initial routes query */
export interface IndoorTopoRouteWithRoute {
  id: string;
  topo_id: string;
  route_id: string;
  number: number;
  path: import('./topo.model').TopoPath | null;
  route: IndoorRouteDto;
}

/** Enriched topo returned by getCenterTopos after mapping */
export interface IndoorTopoListItem extends IndoorTopoDto {
  photo: string | null;
  grades: Record<number, number>;
  total_routes: number;
  own_ascents_count: number;
  has_ai_holds?: boolean;
  slug: string;
  shade_afternoon: boolean;
  shade_change_hour: string | null;
  shade_morning: boolean;
}

/** Modelo para datos de centro indoor en el mapa */
export interface MapIndoorCenterRaw {
  id: string;
  name: string;
  slug: string;
  latitude: number | string | null;
  longitude: number | string | null;
  city?: string | null;
  country?: string | null;
  avatar_url?: string | null;
  routes?: {
    grade: number | null;
    climbing_kind?: string | null;
    legacy?: boolean | null;
  }[];
  topos?: {
    id: string;
    name: string;
  }[];
}

/** Modelo para datos de ruta indoor en el mapa */
export interface MapIndoorRouteRaw {
  grade: number | null;
  climbing_kind?: string | null;
  legacy?: boolean | null;
}

/** Modelo para datos de topo indoor en el mapa */
export interface MapIndoorTopoRaw {
  id: string;
  name: string;
}
