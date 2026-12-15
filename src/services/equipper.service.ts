import { inject, Injectable, signal, WritableSignal } from '@angular/core';
import { resource } from '@angular/core';

import {
  AscentType,
  CragDto,
  EquipperDto,
  IndoorRouteDto,
  IndoorRouteWithExtras,
  IndoorTopoDto,
  RouteAscentDto,
  RouteDto,
  RouteWithExtras,
  UserProfileDto,
} from '../models';

import { mapRouteToExtras, mapRouteTopos, RawRouteData } from '../utils';

import { IS_BROWSER } from '../app/is-browser';

import { ErrorLogService } from './error-log.service';
import { SupabaseService } from './supabase.service';

/**
 * Manages equipper-related data and queries.
 * Extracted from GlobalData to reduce its responsibilities.
 */
@Injectable({ providedIn: 'root' })
export class EquipperService {
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly supabase = inject(SupabaseService);
  private readonly errorLog = inject(ErrorLogService);

  readonly selectedEquipperId: WritableSignal<number | null> = signal(null);

  readonly equipperDetailResource = resource({
    params: () => this.selectedEquipperId(),
    loader: async ({ params: id }) => {
      if (!id || !this.isBrowser) return null;
      await this.supabase.whenReady();

      const { data, error } = await this.supabase.client
        .from('equippers')
        .select('*, user_profile:user_profiles(*)')
        .eq('id', id)
        .maybeSingle();

      if (error || !data) {
        return null;
      }

      return data as EquipperDto & {
        user_profile: UserProfileDto | null;
      };
    },
  });

  readonly equipperRoutesResource = resource({
    params: () => this.selectedEquipperId(),
    loader: async ({ params: id }) => {
      if (!id || !this.isBrowser) return [];
      await this.supabase.whenReady();
      const userId = this.supabase.authUser()?.id;

      let query = this.supabase.client.from('route_equippers').select(
        `
          route:routes (
            *,
            liked:route_likes(id),
            project:route_projects(id),
            ascents:route_ascents(rate, type),
            own_ascent:route_ascents(*),
            crag:crags (
              *,
              area:areas (*)
            ),
            route_equippers(equipper:equippers(*)),
            topo_routes(path, topo:topos(id, name, slug))
          )
        `,
      );

      if (userId) {
        query = query
          .eq('route.own_ascent.user_id', userId)
          .eq('route.project.user_id', userId)
          .eq('route.liked.user_id', userId);
      }

      const { data, error } = await query.eq('equipper_id', id);

      if (error) {
        return [];
      }

      return (data || [])
        .map((d) => {
          const r = d.route as
            | (RouteDto & {
                liked: { id: number }[];
                project: { id: number }[];
                ascents: { rate: number | null; type: AscentType }[];
                own_ascent: RouteAscentDto[];
                crag:
                  | (CragDto & {
                      area: { id: number; name: string; slug: string } | null;
                    })
                  | null;
                route_equippers: { equipper: EquipperDto }[];
                topo_routes: {
                  path?: unknown;
                  topo: { id: number; name: string; slug: string } | null;
                }[];
              })
            | null;
          if (!r) return null;

          return mapRouteToExtras(r as RawRouteData, {
            areaIdSource: 'crag.area.id',
            includeEquippers: true,
            includeTopos: true,
          }) as RouteWithExtras;
        })
        .filter((r): r is RouteWithExtras => !!r);
    },
  });

  readonly equipperIndoorRoutesResource = resource({
    params: () => this.selectedEquipperId(),
    loader: async ({ params: id }) => {
      if (!id || !this.isBrowser) return [];
      await this.supabase.whenReady();
      try {
        const { data, error } = await this.supabase.client
          .from('indoor_route_equippers')
          .select(
            `
            route:indoor_routes (
              *,
              center:indoor_centers (
                name,
                slug
              ),
              equippers:indoor_route_equippers(equipper:equippers(*)),
              ascents:indoor_ascents(id, type, user_id, rate),
              topo_routes:indoor_topo_routes(path, topo:indoor_topos(id, name, legacy))
            )
          `,
          )
          .eq('equipper_id', id);

        if (error) throw error;

        const userId = this.supabase.authUserId();

        return (data || [])
          .map((d) => {
            const r = d.route as
              | (IndoorRouteDto & {
                  equippers?: { equipper: EquipperDto | null }[];
                  center?: { name: string; slug: string } | null;
                  ascents?: {
                    id: string;
                    type: AscentType | null;
                    user_id: string;
                    rate: number | null;
                  }[];
                  topo_routes?: {
                    path?: unknown;
                    topo: Pick<IndoorTopoDto, 'id' | 'name' | 'legacy'> | null;
                  }[];
                })
              | null;
            if (!r) return null;

            const ascents = r.ascents || [];
            const ratedAscents = ascents.filter(
              (ascent) => ascent.rate !== null && ascent.rate > 0,
            );
            const totalRating = ratedAscents.reduce(
              (sum, ascent) => sum + (ascent.rate || 0),
              0,
            );
            const rating =
              ratedAscents.length > 0 ? totalRating / ratedAscents.length : 0;

            const ownAscent = userId
              ? (ascents.find((a) => a.user_id === userId) ?? null)
              : null;

            return {
              ...r,
              center_name: r.center?.name || '',
              center_slug: r.center?.slug || '',
              equippers: (r.equippers || [])
                .map((e) => e.equipper)
                .filter((e): e is EquipperDto => e !== null),
              topos: mapRouteTopos(r.topo_routes),
              own_ascent: ownAscent
                ? { id: String(ownAscent.id), type: ownAscent.type }
                : null,
              ascent_count: ascents.length,
              rating: rating || null,
            } as IndoorRouteWithExtras;
          })
          .filter((r): r is IndoorRouteWithExtras => r !== null);
      } catch (e) {
        this.errorLog.logError(e, 'error', 'Equipper.indoorRoutes');
        return [];
      }
    },
  });

  async syncRouteEquippers(
    junctionTable: 'route_equippers' | 'indoor_route_equippers',
    routeId: number | string,
    equippers: readonly (EquipperDto | string)[],
  ): Promise<EquipperDto[]> {
    if (!this.isBrowser) return [];
    await this.supabase.whenReady();

    // 1. Get or create all equippers to resolve their IDs
    const normalizedInput: (EquipperDto | string)[] = equippers.map((e) =>
      typeof e === 'string' ? e : Number(e.id) > 0 ? e : e.name,
    );

    const stringEquippers = normalizedInput
      .filter((e): e is string => typeof e === 'string')
      .map((e) => e.trim())
      .filter(Boolean);

    const existingEquipperMap = new Map<string, EquipperDto>();

    if (stringEquippers.length > 0) {
      // Build an "or" query to find exact matches case-insensitively.
      // Quote values so commas, spaces, dots, or parentheses don't break PostgREST syntax.
      const orQuery = stringEquippers
        .map((name) => {
          const escaped = name.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
          return `name.ilike."${escaped}"`;
        })
        .join(',');

      const { data: existing, error: existingError } =
        await this.supabase.client.from('equippers').select('*').or(orQuery);

      if (existingError) throw existingError;

      if (existing) {
        for (const eq of existing as EquipperDto[]) {
          existingEquipperMap.set(eq.name.toLowerCase(), eq);
        }
      }

      // Determine which equippers need to be created (case-insensitively deduplicated)
      const seenCreateLower = new Set<string>();
      const toCreateNames: string[] = [];
      for (const name of stringEquippers) {
        const lower = name.toLowerCase();
        if (!existingEquipperMap.has(lower) && !seenCreateLower.has(lower)) {
          seenCreateLower.add(lower);
          toCreateNames.push(name);
        }
      }

      if (toCreateNames.length > 0) {
        const payloads = toCreateNames.map((name) => ({ name }));
        const { data: created, error: createError } = await this.supabase.client
          .from('equippers')
          .insert(payloads)
          .select('*');

        if (createError) {
          if ((createError as { code?: string }).code !== '23505') {
            throw createError;
          }

          const buildOrFilter = (items: string[]) =>
            items
              .map((name) => {
                const escaped = name
                  .replace(/\\/g, '\\\\')
                  .replace(/"/g, '\\"');
                return `name.ilike."${escaped}"`;
              })
              .join(',');

          const { data: refetched, error: refetchError } =
            await this.supabase.client
              .from('equippers')
              .select('*')
              .or(buildOrFilter(toCreateNames));

          if (refetchError) throw refetchError;

          if (refetched) {
            for (const eq of refetched as EquipperDto[]) {
              existingEquipperMap.set(eq.name.toLowerCase(), eq);
            }
          }

          const remaining = toCreateNames.filter(
            (name) => !existingEquipperMap.has(name.toLowerCase()),
          );

          for (const missingName of remaining) {
            const { data: singleCreated, error: singleErr } =
              await this.supabase.client
                .from('equippers')
                .insert([{ name: missingName }])
                .select('*');

            if (singleErr) {
              if ((singleErr as { code?: string }).code !== '23505') {
                throw singleErr;
              }

              const { data: singleRefetch, error: singleRefetchErr } =
                await this.supabase.client
                  .from('equippers')
                  .select('*')
                  .or(buildOrFilter([missingName]));

              if (singleRefetchErr) throw singleRefetchErr;

              if (singleRefetch) {
                for (const eq of singleRefetch as EquipperDto[]) {
                  existingEquipperMap.set(eq.name.toLowerCase(), eq);
                }
              }
            } else if (singleCreated) {
              for (const eq of singleCreated as EquipperDto[]) {
                existingEquipperMap.set(eq.name.toLowerCase(), eq);
              }
            }
          }
        } else if (created) {
          for (const eq of created as EquipperDto[]) {
            existingEquipperMap.set(eq.name.toLowerCase(), eq);
          }
        }
      }
    }

    // Preserve original order and deduplicate by ID
    const resolvedEquippers: EquipperDto[] = [];
    const seenIds = new Set<number>();

    for (const item of normalizedInput) {
      const resolved =
        typeof item === 'string'
          ? existingEquipperMap.get(item.trim().toLowerCase())
          : item;
      const resolvedId = resolved ? Number(resolved.id) : NaN;
      if (resolved && !seenIds.has(resolvedId)) {
        seenIds.add(resolvedId);
        resolvedEquippers.push(resolved);
      }
    }

    // 2. Sync junction table
    if (junctionTable === 'route_equippers') {
      const numericRouteId = Number(routeId);
      const { error: deleteError } = await this.supabase.client
        .from('route_equippers')
        .delete()
        .eq('route_id', numericRouteId);

      if (deleteError) throw deleteError;

      if (resolvedEquippers.length > 0) {
        const { error: insertError } = await this.supabase.client
          .from('route_equippers')
          .insert(
            resolvedEquippers.map((eq) => ({
              route_id: numericRouteId,
              equipper_id: Number(eq.id),
            })),
          );

        if (insertError) throw insertError;
      }
    } else {
      const stringRouteId = String(routeId);
      const { error: deleteError } = await this.supabase.client
        .from('indoor_route_equippers')
        .delete()
        .eq('route_id', stringRouteId);

      if (deleteError) throw deleteError;

      if (resolvedEquippers.length > 0) {
        const { error: insertError } = await this.supabase.client
          .from('indoor_route_equippers')
          .insert(
            resolvedEquippers.map((eq) => ({
              route_id: stringRouteId,
              equipper_id: Number(eq.id),
            })),
          );

        if (insertError) throw insertError;
      }
    }

    return resolvedEquippers;
  }
}
