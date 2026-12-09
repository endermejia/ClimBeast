import { inject, Injectable, Signal } from '@angular/core';

import { RouteWithExtras } from '../models';

import { CACHE_KEYS } from '../constants';
import { createCachedResource } from '../utils';

import { IS_BROWSER } from '../app/is-browser';

import { AuthStateService } from './auth-state.service';

import { CacheService } from './cache.service';
import { OutdoorDataService } from './outdoor-data.service';

import { SupabaseService } from './supabase.service';

/**
 * Manages crag routes data with caching and signals.
 * Extracted from GlobalData for better separation of concerns.
 */
@Injectable({
  providedIn: 'root',
})
export class CragRoutesDataService {
  private readonly cache = inject(CacheService);
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly supabase = inject(SupabaseService);
  private readonly outdoorData = inject(OutdoorDataService);
  private readonly authState = inject(AuthStateService);

  private readonly cachedCragRoutes = createCachedResource<
    { cragId?: number; cragSlug?: string; filterTopos: boolean },
    RouteWithExtras[]
  >({
    params: () => {
      const crag = this.outdoorData.cragDetail();
      const hasAccess = crag
        ? crag.is_public ||
          crag.purchased ||
          this.authState.canEditAsAdmin() ||
          this.authState.areaAdminPermissions()[crag.area_id]
        : false;
      return {
        cragId: crag?.id,
        cragSlug: crag?.slug,
        filterTopos: crag
          ? !crag.is_public &&
            (crag.price === null || crag.price === 0) &&
            !hasAccess
          : false,
      };
    },
    isBrowser: this.isBrowser,
    cacheKey: ({ cragSlug }) =>
      cragSlug ? CACHE_KEYS.cragRoutes(cragSlug) : null,
    fetcher: async ({ cragId, filterTopos }) => {
      if (!cragId) return [];
      await this.supabase.whenReady();
      const { data, error } = await this.supabase.client.rpc(
        'get_outdoor_routes',
        { p_crag_id: cragId },
      );

      if (error) {
        throw error;
      }

      const routes = (Array.isArray(data)
        ? data
        : []) as unknown as RouteWithExtras[];
      if (!filterTopos) {
        return routes;
      }
      return routes.map((r) => ({
        ...r,
        rating: r.rating || null,
        topos: [],
      })) as RouteWithExtras[];
    },
    cache: this.cache,
    fallbackValue: [],
    logTag: 'CragRoutesDataService',
  });

  readonly cragRoutesResource = this.cachedCragRoutes.resource;
  readonly cragRoutesShowSkeleton = this.cachedCragRoutes.showSkeleton;
  readonly cragRoutes: Signal<RouteWithExtras[]> = this.cachedCragRoutes.signal;
}
