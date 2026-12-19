import { inject, Injectable, signal } from '@angular/core';

import { TuiDialogService } from '@taiga-ui/core';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';

import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import {
  AutoGenerateRoutesDialogComponent,
  type AutoGenerateRoutesDialogData,
} from '../components/dialogs/auto-generate-routes-dialog';
import { IndoorCenterFormComponent } from '../components/forms/indoor-center-form';
import IndoorRouteFormComponent from '../components/forms/indoor-route-form';
import TopoFormComponent from '../components/forms/topo-form';

import {
  CalibrationScaleEntry,
  ClimbingKinds,
  GENERATOR_VERSION,
  DetectedHold,
  EquipperDto,
  EquipperWithAvatar,
  GeneratedRouteMetadata,
  GeneratedRouteProposal,
  HoldRole,
  HoldSource,
  IndoorAscentDto,
  IndoorAscentInsertDto,
  IndoorAscentQueryRow,
  IndoorAscentWithExtras,
  IndoorCenterAdminRequestWithCenter,
  IndoorCenterDto,
  IndoorCenterRoutesetterRequestWithCenter,
  IndoorInventoryDto,
  IndoorRouteDto,
  IndoorRouteInsertDto,
  IndoorRouteWithExtras,
  IndoorSaleDto,
  IndoorTopoDto,
  IndoorTopoHoldDto,
  IndoorTopoInsertDto,
  IndoorTopoListItem,
  IndoorTopoQueryRow,
  IndoorTopoRouteWithRoute,
  IndoorVoucherDto,
  IndoorVoucherPurchaseWithVoucher,
  Json,
  RouteAscentWithExtras,
  SendStyle,
  topoPathToJson,
} from '../models';
import type { TopoPath } from '../models/topo.model';

import {
  handleErrorToast,
  mapRouteTopos,
  sanitizeStorageFileName,
  selectCalibrationScale,
  slugify,
  summarizeRouteEdits,
} from '../utils';

import { IS_BROWSER } from '../app/is-browser';

import { AscentsService } from './ascents.service';
import { AuthStateService } from './auth-state.service';
import { EquipperService } from './equipper.service';
import { FavoritesDataService } from './favorites-data.service';
import { IndoorCentersDataService } from './indoor-centers-data.service';
import { IndoorDataService } from './indoor-data.service';
import { IndoorRequestsService } from './indoor-requests.service';
import { SupabaseService } from './supabase.service';
import { ToastService } from './toast.service';

type CenterRouteQuery = IndoorRouteDto & {
  ascents: Pick<IndoorAscentDto, 'id' | 'type' | 'user_id' | 'rate'>[];
  equippers: { equipper: EquipperDto | null }[];
  topo_routes: {
    path?: unknown;
    topo: Pick<IndoorTopoDto, 'id' | 'name' | 'legacy'> | null;
  }[];
};

@Injectable({
  providedIn: 'root',
})
export class IndoorService {
  private readonly supabase = inject(SupabaseService);
  private readonly indoorCentersData = inject(IndoorCentersDataService);
  private readonly authState = inject(AuthStateService);
  private readonly indoorData = inject(IndoorDataService);
  private readonly favoritesData = inject(FavoritesDataService);
  private readonly ascentsService = inject(AscentsService);
  private readonly equipperService = inject(EquipperService);
  private readonly requestsService = inject(IndoorRequestsService);
  private readonly dialogs = inject(TuiDialogService);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);

  private readonly isBrowser = inject(IS_BROWSER);
  private readonly pendingLikes = new Set<string>();
  loading = signal(false);

  /** Toggle like for an indoor center using Supabase RPC toggle_indoor_center_like */
  async toggleIndoorCenterLike(centerId: string): Promise<boolean | null> {
    if (!this.isBrowser) return null;
    if (!centerId) {
      throw new Error(
        `[IndoorService] toggleIndoorCenterLike invalid centerId: ${String(centerId)}`,
      );
    }
    if (this.pendingLikes.has(centerId)) return null;
    this.pendingLikes.add(centerId);
    try {
      await this.supabase.whenReady();
      const {
        data: { session },
      } = await this.supabase.client.auth.getSession();
      if (!session) return null;

      const params = { p_center_id: centerId } as const;
      const { data, error } = await this.supabase.client.rpc(
        'toggle_indoor_center_like',
        params,
      );
      if (error) throw error;
      const liked = data;
      // Update global indoor centers list
      this.indoorCentersData.indoorCentersResource.update((value) => {
        if (!value) return value;
        return value
          .map((item) => (item.id === centerId ? { ...item, liked } : item))
          .sort((a, b) => {
            // First sort by liked status (liked items first)
            if (a.liked && !b.liked) return -1;
            if (!a.liked && b.liked) return 1;
            // Then sort by name
            return a.name.localeCompare(b.name);
          });
      });
      if (!liked) {
        this.favoritesData.likedIndoorCentersResource.update((curr) =>
          (curr || []).filter((item) => item.id !== centerId),
        );
        this.toast.showWithUndo('messages.toasts.favoriteRemoved', () => {
          void this.toggleIndoorCenterLike(centerId);
        });
      } else {
        this.toast.success('messages.toasts.favoriteAdded');
      }
      this.favoritesData.likedIndoorCentersResource.reload();
      return liked;
    } catch (e) {
      console.error('[IndoorService] toggleIndoorCenterLike error', e);
      throw e;
    } finally {
      this.pendingLikes.delete(centerId);
    }
  }

  /** Signals to outdoor/indoor consumers that routes should be reloaded */
  reloadCenterRoutes(): void {
    this.indoorCentersData.indoorRoutesReloadTick.update((v) => v + 1);
  }

  async getAllCenters(): Promise<IndoorCenterDto[]> {
    if (!this.isBrowser) return [];
    await this.supabase.whenReady();
    this.loading.set(true);
    try {
      const { data, error } = await this.supabase.client
        .from('indoor_centers')
        .select('*')
        .order('name');

      if (error) throw error;
      return data as IndoorCenterDto[];
    } finally {
      this.loading.set(false);
    }
  }

  openIndoorCenterForm(data?: {
    centerData?: Partial<IndoorCenterDto>;
  }): Promise<boolean> {
    const isEdit = !!data?.centerData?.id;
    return firstValueFrom(
      this.dialogs.open<string | boolean | null>(
        new PolymorpheusComponent(IndoorCenterFormComponent),
        {
          label: this.translate.instant(
            isEdit ? 'indoor.editTitle' : 'indoor.newTitle',
          ),
          size: 'l',
          data,
          dismissible: false,
        },
      ),
      { defaultValue: null },
    ).then((result) => {
      if (result) {
        this.indoorCentersData.indoorCentersResource.reload();
        return true;
      }
      return false;
    });
  }

  async createCenter(
    payload: Omit<IndoorCenterDto, 'id' | 'created_at'>,
  ): Promise<IndoorCenterDto | null> {
    if (!this.isBrowser) return null;
    await this.supabase.whenReady();
    const userId = this.supabase.authUserId();

    const { data, error } = await this.supabase.client
      .from('indoor_centers')
      .insert(payload)
      .select('*')
      .single();

    if (error) throw error;

    if (data && userId) {
      try {
        await this.supabase.client
          .from('indoor_center_admins')
          .insert({ center_id: data.id, user_id: userId });
      } catch {
        // Ignore if already admin or handled downstream
      }
    }

    return data as IndoorCenterDto;
  }

  async getCenterBySlug(slug: string): Promise<IndoorCenterDto | null> {
    if (!this.isBrowser) return null;
    await this.supabase.whenReady();
    this.loading.set(true);
    try {
      const { data, error } = await this.supabase.client
        .from('indoor_centers')
        .select('*')
        .eq('slug', slug)
        .maybeSingle();

      if (error) throw error;
      return data as IndoorCenterDto | null;
    } finally {
      this.loading.set(false);
    }
  }

  async getCenterById(id: string): Promise<IndoorCenterDto | null> {
    if (!this.isBrowser) return null;
    await this.supabase.whenReady();
    this.loading.set(true);
    try {
      const { data, error } = await this.supabase.client
        .from('indoor_centers')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;
      return data as IndoorCenterDto | null;
    } finally {
      this.loading.set(false);
    }
  }

  async getCenterVouchers(centerId: string): Promise<IndoorVoucherDto[]> {
    if (!this.isBrowser) return [];
    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client
      .from('indoor_vouchers')
      .select('*')
      .eq('center_id', centerId)
      .eq('active', true);

    if (error) throw error;
    return data || [];
  }

  async getUserActiveVouchers(
    userId: string,
    centerId: string,
  ): Promise<IndoorVoucherPurchaseWithVoucher[]> {
    const { data, error } = await this.supabase.client
      .from('indoor_voucher_purchases')
      .select('*, voucher:indoor_vouchers(*)')
      .eq('user_id', userId)
      .eq('status', 'active')
      .eq('indoor_vouchers.center_id', centerId);

    if (error) throw error;
    return data || [];
  }

  async getCenterRoutes(
    centerId: string,
    showLegacy = false,
  ): Promise<IndoorRouteWithExtras[]> {
    if (!this.isBrowser) return [];
    await this.supabase.whenReady();
    let query = this.supabase.client
      .from('indoor_routes')
      .select(
        '*, equippers:indoor_route_equippers(equipper:equippers(*)), ascents:indoor_ascents(id, type, user_id, rate), topo_routes:indoor_topo_routes(path, topo:indoor_topos(id, name, legacy))',
      )
      .eq('center_id', centerId);

    if (!showLegacy) {
      query = query.or('legacy.eq.false,legacy.is.null');
    }

    const { data, error } = await query;

    if (error) throw error;
    if (!data) return [];

    const userId = this.authState.userProfile()?.id;
    const routes = data as CenterRouteQuery[];
    return routes.map((route) => {
      const ratedAscents = route.ascents.filter(
        (ascent) => ascent.rate !== null && ascent.rate > 0,
      );
      const totalRating = ratedAscents.reduce(
        (sum, ascent) => sum + (ascent.rate || 0),
        0,
      );
      const rating =
        ratedAscents.length > 0 ? totalRating / ratedAscents.length : 0;

      return {
        ...route,
        equippers: route.equippers
          .map((entry) => entry.equipper)
          .filter((equipper): equipper is EquipperDto => equipper !== null),
        topos: mapRouteTopos(route.topo_routes),
        own_ascent: userId
          ? (route.ascents.find((ascent) => ascent.user_id === userId) ?? null)
          : null,
        ascent_count: route.ascents.length,
        rating: rating || null,
      };
    }) as IndoorRouteWithExtras[];
  }

  async getCenterTopos(
    centerId: string,
    showLegacyTopos = false,
  ): Promise<IndoorTopoListItem[]> {
    if (!this.isBrowser) return [];
    await this.supabase.whenReady();
    let query = this.supabase.client
      .from('indoor_topos')
      .select(
        '*, indoor_topo_routes ( route:indoor_routes ( id, grade, ascents:indoor_ascents(id, user_id) ) ), indoor_topo_holds ( count )',
      )
      .eq('center_id', centerId);

    if (!showLegacyTopos) {
      query = query.or('legacy.eq.false,legacy.is.null');
    }

    const { data, error } = await query;
    if (error) throw error;

    const userId = this.authState.userProfile()?.id;
    return (data || []).map((t) => {
      const row = t as IndoorTopoQueryRow;
      const grades: Record<number, number> = {};
      const topoRoutes = row.indoor_topo_routes || [];
      let ownAscentsCount = 0;
      for (const tr of topoRoutes) {
        const grade = tr.route?.grade;
        if (grade !== undefined && grade !== null) {
          grades[grade] = (grades[grade] || 0) + 1;
        }
        if (userId && tr.route?.ascents?.some((a) => a.user_id === userId)) {
          ownAscentsCount++;
        }
      }
      const holdsCount = row.indoor_topo_holds?.[0]?.count ?? 0;
      return {
        ...row,
        photo: row.image_url,
        grades,
        total_routes: topoRoutes.length,
        own_ascents_count: ownAscentsCount,
        has_ai_holds: holdsCount >= 4,
        slug: row.id,
        shade_afternoon: false,
        shade_change_hour: null,
        shade_morning: false,
      };
    });
  }

  async checkIn(purchaseId: string): Promise<boolean> {
    const { data: purchase, error: purchaseError } = await this.supabase.client
      .from('indoor_voucher_purchases')
      .select('remaining_sessions')
      .eq('id', purchaseId)
      .single();

    if (purchaseError) throw purchaseError;

    if (
      purchase.remaining_sessions !== null &&
      purchase.remaining_sessions <= 0
    ) {
      throw new Error('No sessions remaining');
    }

    const { error: usageError } = await this.supabase.client
      .from('indoor_voucher_usage')
      .insert({ purchase_id: purchaseId });

    if (usageError) throw usageError;

    if (purchase.remaining_sessions !== null) {
      const { error: updateError } = await this.supabase.client
        .from('indoor_voucher_purchases')
        .update({
          remaining_sessions: purchase.remaining_sessions - 1,
          status:
            purchase.remaining_sessions - 1 === 0 ? 'exhausted' : 'active',
        })
        .eq('id', purchaseId);

      if (updateError) throw updateError;
    }

    return true;
  }

  // Admin methods
  async updateCenter(
    centerId: string,
    updates: Partial<IndoorCenterDto>,
  ): Promise<boolean> {
    const { error } = await this.supabase.client
      .from('indoor_centers')
      .update(updates)
      .eq('id', centerId);

    if (error) throw error;
    return true;
  }

  async deleteCenter(centerId: string): Promise<boolean> {
    const { error } = await this.supabase.client
      .from('indoor_centers')
      .delete()
      .eq('id', centerId);

    if (error) throw error;
    this.indoorCentersData.indoorCentersResource.reload();
    return true;
  }

  async getSales(centerId: string): Promise<IndoorSaleDto[]> {
    const { data, error } = await this.supabase.client
      .from('indoor_sales')
      .select('*')
      .eq('center_id', centerId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  }

  async getInventory(centerId: string): Promise<IndoorInventoryDto[]> {
    const { data, error } = await this.supabase.client
      .from('indoor_inventory')
      .select('*')
      .eq('center_id', centerId);

    if (error) throw error;
    return data || [];
  }

  async uploadAsset(
    centerId: string,
    file: File,
    thumbnailFile?: File,
  ): Promise<string | null> {
    if (!this.isBrowser) return null;
    await this.supabase.whenReady();
    const safeName = sanitizeStorageFileName(file.name);
    const fileName = `${Date.now()}_${safeName}`;
    const filePath = `centers/${centerId}/${fileName}`;

    const { data, error } = await this.supabase.client.storage
      .from('indoor-assets')
      .upload(filePath, file);

    if (error) throw error;

    if (thumbnailFile) {
      const dotIndex = fileName.lastIndexOf('.');
      const nameWithoutExt =
        dotIndex !== -1 ? fileName.substring(0, dotIndex) : fileName;
      const thumbPath = `centers/${centerId}/${nameWithoutExt}_thumb.webp`;

      const { error: thumbError } = await this.supabase.client.storage
        .from('indoor-assets')
        .upload(thumbPath, thumbnailFile, {
          contentType: thumbnailFile.type || 'image/webp',
          upsert: true,
        });

      if (thumbError) {
        console.warn(
          '[IndoorService] Failed to upload thumbnail asset:',
          thumbError,
        );
      }
    }

    return data.path;
  }

  // Indoor Routes management

  /**
   * `indoor_routes` has a unique (center_id, slug) constraint and routes are
   * slugged from their name, so two routes sharing a name collide. Returns the
   * first free variant inside the center: `base`, `base-2`, `base-3`…
   */
  private async uniqueRouteSlug(
    centerId: string | null,
    baseSlug: string,
    excludeRouteId?: string,
  ): Promise<string> {
    if (!centerId || !baseSlug) return baseSlug;

    const { data, error } = await this.supabase.client
      .from('indoor_routes')
      .select('id, slug')
      .eq('center_id', centerId);

    if (error) throw error;

    const taken = new Set(
      (data ?? [])
        .filter((route) => route.id !== excludeRouteId)
        .map((route) => route.slug),
    );

    if (!taken.has(baseSlug)) return baseSlug;

    let suffix = 2;
    while (taken.has(`${baseSlug}-${suffix}`)) suffix++;
    return `${baseSlug}-${suffix}`;
  }

  /** center_id of a route, only fetched when an update does not carry it. */
  private async getRouteCenterId(routeId: string): Promise<string | null> {
    const { data, error } = await this.supabase.client
      .from('indoor_routes')
      .select('center_id')
      .eq('id', routeId)
      .maybeSingle();

    if (error) throw error;
    return data?.center_id ?? null;
  }

  invalidateTopoCache(topoId?: string | number | null): void {
    this.indoorData.invalidateTopoCache(topoId);
  }

  syncRouteUpdate(routeId: string, changes: Partial<IndoorRouteDto>): void {
    this.indoorData.syncRouteUpdate(routeId, changes);
    this.reloadCenterRoutes();
    this.equipperService.equipperIndoorRoutesResource.reload();
  }

  syncRouteCreate(route: IndoorRouteDto): void {
    this.indoorData.invalidateTopoCache(route.topo_id);
    this.indoorData.topoDetailResource.reload();
    this.indoorData.centerToposResource.reload();
    this.reloadCenterRoutes();
    this.equipperService.equipperIndoorRoutesResource.reload();
  }

  syncRouteDelete(routeId: string): void {
    this.indoorData.syncRouteDelete(routeId);
    this.reloadCenterRoutes();
    this.equipperService.equipperIndoorRoutesResource.reload();
  }

  async createRoute(
    payload: IndoorRouteInsertDto,
  ): Promise<IndoorRouteDto | null> {
    const baseSlug = payload.slug || slugify(payload.name);
    const slug = await this.uniqueRouteSlug(
      payload.center_id ?? null,
      baseSlug,
    );
    const toInsert = {
      ...payload,
      slug,
      user_creator_id: payload.user_creator_id ?? this.supabase.authUserId(),
    };

    let { data, error } = await this.supabase.client
      .from('indoor_routes')
      .insert(toInsert)
      .select('*')
      .single();

    // Two routes created at the same time can pick the same slug: retry once
    if (error?.code === '23505') {
      const retrySlug = await this.uniqueRouteSlug(
        payload.center_id ?? null,
        baseSlug,
      );
      if (retrySlug !== slug) {
        ({ data, error } = await this.supabase.client
          .from('indoor_routes')
          .insert({ ...toInsert, slug: retrySlug })
          .select('*')
          .single());
      }
    }

    if (error) throw error;
    this.syncRouteCreate(data as IndoorRouteDto);
    return data as IndoorRouteDto;
  }

  async updateRoute(
    id: string,
    updates: Partial<IndoorRouteDto>,
  ): Promise<boolean> {
    let payload = updates;

    if (payload.slug !== undefined) {
      const centerId =
        payload.center_id !== undefined
          ? payload.center_id
          : await this.getRouteCenterId(id);
      payload = {
        ...payload,
        slug: await this.uniqueRouteSlug(
          centerId,
          payload.slug || slugify(payload.name ?? ''),
          id,
        ),
      };
    }

    const { error } = await this.supabase.client
      .from('indoor_routes')
      .update(payload)
      .eq('id', id);

    if (error) throw error;
    this.syncRouteUpdate(id, payload);
    return true;
  }

  async deleteRoute(id: string): Promise<boolean> {
    await this.supabase.whenReady();

    const { data: linkedTopos, error: linkedError } = await this.supabase.client
      .from('indoor_topo_routes')
      .select('topo_id')
      .eq('route_id', id);
    if (linkedError) throw linkedError;

    const { error: linkDeleteError } = await this.supabase.client
      .from('indoor_topo_routes')
      .delete()
      .eq('route_id', id);
    if (linkDeleteError) throw linkDeleteError;

    const { error } = await this.supabase.client
      .from('indoor_routes')
      .delete()
      .eq('id', id);

    if (error) throw error;

    for (const row of linkedTopos ?? []) {
      if (row.topo_id) this.indoorData.invalidateTopoCache(row.topo_id);
    }
    this.syncRouteDelete(id);
    this.toast.success('messages.toasts.routeDeleted');
    return true;
  }

  // Indoor Topos management
  async createTopo(
    payload: IndoorTopoInsertDto,
  ): Promise<IndoorTopoDto | null> {
    const toInsert = {
      ...payload,
      user_creator_id: payload.user_creator_id ?? this.supabase.authUserId(),
    };
    const { data, error } = await this.supabase.client
      .from('indoor_topos')
      .insert(toInsert)
      .select('*')
      .single();

    if (error) throw error;
    return data as IndoorTopoDto;
  }

  async updateTopo(
    id: string,
    updates: Partial<IndoorTopoDto>,
  ): Promise<boolean> {
    const { error } = await this.supabase.client
      .from('indoor_topos')
      .update(updates)
      .eq('id', id);

    if (error) throw error;
    return true;
  }

  async setTopoLegacy(topoId: string, legacy: boolean): Promise<boolean> {
    if (!this.isBrowser) return false;
    await this.supabase.whenReady();

    const { error: topoError } = await this.supabase.client
      .from('indoor_topos')
      .update({ legacy })
      .eq('id', topoId);
    if (topoError) throw topoError;

    const { data: topoRoutes, error: topoRoutesError } =
      await this.supabase.client
        .from('indoor_topo_routes')
        .select('route_id')
        .eq('topo_id', topoId);
    if (topoRoutesError) throw topoRoutesError;

    const { error: directRoutesError } = await this.supabase.client
      .from('indoor_routes')
      .update({ legacy })
      .eq('topo_id', topoId);
    if (directRoutesError) throw directRoutesError;

    const routeIds = Array.from(
      new Set(
        (topoRoutes ?? [])
          .map((row) => row.route_id)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    if (routeIds.length > 0) {
      const { error: linkedRoutesError } = await this.supabase.client
        .from('indoor_routes')
        .update({ legacy })
        .in('id', routeIds);
      if (linkedRoutesError) throw linkedRoutesError;
    }

    this.invalidateTopoCache(topoId);
    this.indoorData.topoDetailResource.reload();
    this.indoorData.centerToposResource.reload();
    this.reloadCenterRoutes();
    this.equipperService.equipperIndoorRoutesResource.reload();
    return true;
  }

  async deleteTopo(id: string): Promise<boolean> {
    const { error } = await this.supabase.client
      .from('indoor_topos')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return true;
  }

  async getTopoHolds(topoId: string): Promise<DetectedHold[]> {
    if (!this.isBrowser || !topoId) return [];
    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client
      .from('indoor_topo_holds')
      .select('*')
      .eq('topo_id', topoId)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return (data ?? []).map((row: IndoorTopoHoldDto) => ({
      id: row.id,
      x: row.x,
      y: row.y,
      w: row.w,
      h: row.h,
      confidence: row.confidence,
      source: row.source as HoldSource,
      role: row.role as HoldRole,
      difficulty: row.difficulty,
      calibrated_difficulty: row.calibrated_difficulty,
      route_samples: row.route_samples,
      ascent_samples: row.ascent_samples,
    }));
  }

  async saveTopoHolds(
    topoId: string,
    holds: DetectedHold[],
  ): Promise<DetectedHold[]> {
    if (!this.isBrowser || !topoId) return [];
    await this.supabase.whenReady();

    const { error: deleteErr } = await this.supabase.client
      .from('indoor_topo_holds')
      .delete()
      .eq('topo_id', topoId);
    if (deleteErr) throw deleteErr;

    if (holds.length === 0) return [];

    const rows = holds.map((h) => ({
      topo_id: topoId,
      x: h.x,
      y: h.y,
      w: h.w,
      h: h.h,
      confidence: h.confidence,
      source: h.source,
      role: h.role,
      difficulty: Math.min(5, Math.max(1, Math.round(h.difficulty))),
      calibrated_difficulty: h.calibrated_difficulty ?? null,
      route_samples: h.route_samples ?? 0,
      ascent_samples: h.ascent_samples ?? 0,
    }));

    const { data, error } = await this.supabase.client
      .from('indoor_topo_holds')
      .insert(rows)
      .select('*');
    if (error) throw error;

    return (data ?? []).map((row: IndoorTopoHoldDto) => ({
      id: row.id,
      x: row.x,
      y: row.y,
      w: row.w,
      h: row.h,
      confidence: row.confidence,
      source: row.source as HoldSource,
      role: row.role as HoldRole,
      difficulty: row.difficulty,
      calibrated_difficulty: row.calibrated_difficulty,
      route_samples: row.route_samples,
      ascent_samples: row.ascent_samples,
    }));
  }

  async recalibrateTopoHolds(topoId: string): Promise<number> {
    if (!this.isBrowser || !topoId) return 0;
    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client.rpc(
      'recalibrate_indoor_topo_holds',
      { p_topo_id: topoId },
    );
    if (error) throw error;
    return typeof data === 'number' ? data : 0;
  }

  async createGeneratedRoutesBatch(
    centerId: string,
    topoId: string,
    proposals: GeneratedRouteProposal[],
    startNumber = 0,
  ): Promise<IndoorRouteDto[]> {
    if (!this.isBrowser || !centerId || !topoId || proposals.length === 0) {
      return [];
    }
    await this.supabase.whenReady();
    const userId = this.supabase.authUserId();
    const created: IndoorRouteDto[] = [];

    for (let i = 0; i < proposals.length; i++) {
      const proposal = proposals[i];
      const baseSlug = slugify(proposal.name);
      const slug = await this.uniqueRouteSlug(centerId, baseSlug);

      const { data: route, error: routeErr } = await this.supabase.client
        .from('indoor_routes')
        .insert({
          center_id: centerId,
          topo_id: topoId,
          name: proposal.name,
          slug,
          grade: proposal.grade,
          color: null,
          climbing_kind: ClimbingKinds.BOULDER,
          legacy: false,
          user_creator_id: userId,
          origin: 'generated',
          generated_status: 'proposal',
          generated_path: proposal.metadata
            ? topoPathToJson(proposal.metadata.generated_path)
            : topoPathToJson(proposal.path),
          generated_metadata: (proposal.metadata ?? null) as unknown as Json,
          generated_at: new Date().toISOString(),
        })
        .select('*')
        .single();

      if (routeErr) throw routeErr;
      if (!route) continue;

      const { error: linkErr } = await this.supabase.client
        .from('indoor_topo_routes')
        .insert({
          topo_id: topoId,
          route_id: route.id,
          number: startNumber + i,
          path: topoPathToJson(proposal.path),
          user_creator_id: userId,
        });
      if (linkErr) throw linkErr;

      created.push(route as IndoorRouteDto);
    }

    try {
      await this.recalibrateTopoHolds(topoId);
    } catch {
      // Best-effort Phase C recalibration
    }

    this.invalidateTopoCache(topoId);
    this.indoorData.topoDetailResource.reload();
    this.indoorData.centerToposResource.reload();
    this.reloadCenterRoutes();
    this.equipperService.equipperIndoorRoutesResource.reload();
    return created;
  }

  /**
   * Stores the generator snapshot and metadata on the finally chosen route.
   * The edit summary compares generated vs final by hold identity, so the
   * calibration signal comes from the chosen, possibly modified route only.
   */
  async saveGeneratedRouteMetadata(
    routeId: string,
    metadata: GeneratedRouteMetadata,
    finalPath: TopoPath,
  ): Promise<void> {
    const editSummary = summarizeRouteEdits(metadata.generated_path, finalPath);
    const fullMetadata: GeneratedRouteMetadata = {
      ...metadata,
      edit_summary: editSummary,
    };
    const { error } = await this.supabase.client
      .from('indoor_routes')
      .update({
        origin: 'generated',
        generated_status: 'proposal',
        generated_path: topoPathToJson(metadata.generated_path),
        generated_metadata: fullMetadata as unknown as Json,
        generated_at: new Date().toISOString(),
      })
      .eq('id', routeId);
    if (error) throw error;
  }

  /**
   * Records the grade-only validation feedback for a generated route and
   * registers the result directly: onsight/flash/redpoint create the
   * ascent, attempt creates an attempt record (never a sent ascent), both
   * with the grade the tester indicated. The first feedback also creates
   * the route with that grade (database trigger on the feedback row, so
   * any tester can validate without write access to the route itself);
   * the generated target grade stays in generated_metadata, and the gap
   * between both grades is the calibration signal. Later ascents logged
   * on the route feed the same calibration through the refresh RPC.
   */
  async submitRouteValidation(input: {
    routeId: string;
    topoId?: string | null;
    perceivedGrade: number;
    sendStyle: SendStyle;
    generatorVersion?: string | null;
    editRatio?: number | null;
  }): Promise<void> {
    await this.supabase.whenReady();
    const userId = this.supabase.authUserId();
    if (!userId) throw new Error('Not authenticated');

    const { error: feedbackError } = await this.supabase.client
      .from('indoor_route_validation_feedback')
      .upsert(
        {
          route_id: input.routeId,
          topo_id: input.topoId ?? null,
          user_id: userId,
          feasibility: null,
          perceived_grade: input.perceivedGrade,
          send_style: input.sendStyle,
          generator_version: input.generatorVersion ?? null,
          edit_ratio: input.editRatio ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'route_id,user_id' },
      );
    if (feedbackError) throw feedbackError;

    const ascent: IndoorAscentInsertDto = {
      route_id: input.routeId,
      user_id: userId,
      type: input.sendStyle,
      date: new Date().toISOString(),
      grade: input.perceivedGrade,
      attempts: input.sendStyle === 'rp' ? null : 1,
    };
    const { error: ascentError } = await this.supabase.client
      .from('indoor_ascents')
      .insert(ascent);
    if (ascentError) throw ascentError;

    if (input.topoId) {
      try {
        await this.refreshGeneratorCalibration(input.topoId);
      } catch {
        // Best-effort: the feedback is stored either way.
      }
    }
    this.reloadCenterRoutes();
  }

  /** Generic wall inclination of the topo, for generation and display. */
  async getTopoInclination(
    topoId: string,
  ): Promise<{ angleDegrees: number | null }> {
    if (!this.isBrowser || !topoId) return { angleDegrees: null };
    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client
      .from('indoor_topos')
      .select('wall_angle_degrees')
      .eq('id', topoId)
      .maybeSingle();
    if (error) throw error;
    return { angleDegrees: data?.wall_angle_degrees ?? null };
  }

  /**
   * Automatic calibration for this wall, computed in the database from
   * grade-only feedback and ascents logged later on generated routes,
   * stratified by generator version, route kind and grade band.
   * Refreshing is safe for any authenticated user: the RPC only aggregates
   * stored signals, with effective-sample minimums, shrinkage and clamped
   * steps, so nobody can move the adjustment beyond their own signal.
   * Returns the scale selected for the current generator version (and the
   * requested kind/grade when given).
   */
  async refreshGeneratorCalibration(
    topoId: string,
    request?: { isTraverse: boolean; grade: number },
  ): Promise<number | null> {
    if (!this.isBrowser || !topoId) return null;
    await this.supabase.whenReady();
    const { error } = await this.supabase.client.rpc(
      'refresh_indoor_generator_calibration',
      { p_topo_id: topoId },
    );
    if (error) throw error;
    const entries = await this.getGeneratorCalibrationScales(topoId);
    return selectCalibrationScale(entries, {
      generatorVersion: GENERATOR_VERSION,
      isTraverse: request?.isTraverse ?? false,
      grade: request?.grade ?? 16,
    });
  }

  /** All stored calibration strata for a topo, for per-route selection. */
  async getGeneratorCalibrationScales(
    topoId: string,
  ): Promise<CalibrationScaleEntry[]> {
    if (!this.isBrowser || !topoId) return [];
    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client
      .from('indoor_generator_calibration')
      .select(
        'generator_version, route_kind, grade_band, scale_adjustment, effective_samples, updated_at',
      )
      .eq('topo_id', topoId);
    if (error) throw error;
    return (data ?? []).map((row) => ({
      generatorVersion: row.generator_version,
      routeKind: row.route_kind as CalibrationScaleEntry['routeKind'],
      gradeBand: row.grade_band as CalibrationScaleEntry['gradeBand'],
      scaleAdjustment: row.scale_adjustment,
      effectiveSamples: row.effective_samples,
      updatedAt: row.updated_at,
    }));
  }

  async getGeneratorCalibrationScale(
    topoId: string,
    request?: { isTraverse: boolean; grade: number },
  ): Promise<number | null> {
    const entries = await this.getGeneratorCalibrationScales(topoId);
    return selectCalibrationScale(entries, {
      generatorVersion: GENERATOR_VERSION,
      isTraverse: request?.isTraverse ?? false,
      grade: request?.grade ?? 16,
    });
  }

  openAutoGenerateRoutesDialog(
    data: AutoGenerateRoutesDialogData,
  ): Promise<number> {
    return firstValueFrom(
      this.dialogs.open<number>(
        new PolymorpheusComponent(AutoGenerateRoutesDialogComponent),
        {
          appearance: 'fullscreen',
          closable: false,
          dismissible: false,
          data,
        },
      ),
      { defaultValue: 0 },
    );
  }

  openIndoorRouteForm(
    centerId: string,
    routeData?: IndoorRouteDto,
    options?: { hideTopo?: boolean; defaultTopoId?: string },
  ): Promise<IndoorRouteDto | boolean> {
    return firstValueFrom(
      this.dialogs.open<IndoorRouteDto | boolean>(
        new PolymorpheusComponent(IndoorRouteFormComponent),
        {
          label: this.translate.instant(routeData ? 'edit' : 'create'),
          size: 'm',
          data: {
            centerId,
            routeData,
            hideTopo: options?.hideTopo,
            defaultTopoId: options?.defaultTopoId,
          },
          dismissible: false,
        },
      ),
      { defaultValue: false },
    );
  }

  async openIndoorTopoForm(
    centerId: string,
    topoData?: IndoorTopoDto,
    center?: IndoorCenterDto,
    options?: { initialName?: string; archiveSourceTopoId?: string },
  ): Promise<string | boolean> {
    let initialRoutes: IndoorRouteDto[] & { path?: TopoPath | null }[] = [];
    if (topoData) {
      try {
        await this.supabase.whenReady();
        const { data } = await this.supabase.client
          .from('indoor_topo_routes')
          .select(
            `
            *,
            route: indoor_routes!inner (*)
          `,
          )
          .eq('topo_id', topoData.id)
          .order('number', { ascending: true });

        if (data) {
          initialRoutes = data.map((tr: unknown) => {
            const row = tr as IndoorTopoRouteWithRoute;
            return { ...row.route, path: row.path } as IndoorRouteDto & {
              path?: TopoPath | null;
            };
          });
        }
      } catch (e) {
        console.error('[IndoorService] Error loading initial topo routes:', e);
      }
    }

    return firstValueFrom(
      this.dialogs.open<string | boolean>(
        new PolymorpheusComponent(TopoFormComponent),
        {
          label: this.translate.instant(
            topoData ? 'topos.editTitle' : 'topos.newTitle',
          ),
          size: 'l',
          data: {
            type: 'indoor',
            centerId,
            center,
            indoorTopoData: topoData,
            initialRoutes,
            initialRouteIds: initialRoutes.map((r) => r.id),
            initialName: options?.initialName,
            archiveSourceTopoId: options?.archiveSourceTopoId,
          },
          dismissible: false,
        },
      ),
      { defaultValue: false },
    );
  }

  // Indoor Vouchers management
  async createVoucher(
    payload: Omit<IndoorVoucherDto, 'id' | 'created_at'>,
  ): Promise<IndoorVoucherDto | null> {
    const { data, error } = await this.supabase.client
      .from('indoor_vouchers')
      .insert(payload)
      .select('*')
      .single();

    if (error) throw error;
    return data as IndoorVoucherDto;
  }

  async updateVoucher(
    id: string,
    updates: Partial<IndoorVoucherDto>,
  ): Promise<boolean> {
    const { error } = await this.supabase.client
      .from('indoor_vouchers')
      .update(updates)
      .eq('id', id);

    if (error) throw error;
    return true;
  }

  async deleteVoucher(id: string): Promise<boolean> {
    const { error } = await this.supabase.client
      .from('indoor_vouchers')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return true;
  }

  // Equipper & Ascent methods for Indoor Routes
  async getRouteBySlug(
    centerSlug: string,
    routeSlug: string,
  ): Promise<IndoorRouteWithExtras | null> {
    if (!this.isBrowser) return null;
    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client
      .from('indoor_routes')
      .select(
        '*, center:indoor_centers!inner(name, slug), creator:user_profiles!indoor_routes_user_creator_id_fkey(id, name, avatar), topo_routes:indoor_topo_routes(path, topo:indoor_topos(id, name, legacy, image_url))',
      )
      .eq('slug', routeSlug)
      .eq('center.slug', centerSlug)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;

    const route = data as IndoorRouteDto & {
      center?: { name: string; slug: string } | null;
      creator?: { id: string; name: string; avatar?: string | null } | null;
      topo_routes?: {
        path?: unknown;
        topo: Pick<
          IndoorTopoDto,
          'id' | 'name' | 'legacy' | 'image_url'
        > | null;
      }[];
    };
    const equippers = await this.getRouteEquippers(route.id);
    const topos = mapRouteTopos(route.topo_routes);
    return {
      ...route,
      creator: route.creator ?? null,
      center_name: route.center?.name,
      center_slug: route.center?.slug,
      equippers,
      topos,
    } as IndoorRouteWithExtras;
  }

  /**
   * Returns the equipper linked to `userId`, creating one (with `user_id` set)
   * if none exists yet.
   */
  async ensureUserEquipper(
    userId: string,
    preferredName?: string | null,
  ): Promise<EquipperDto | null> {
    if (!this.isBrowser || !userId) return null;
    await this.supabase.whenReady();

    const { data: existing, error: findError } = await this.supabase.client
      .from('equippers')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (findError) throw findError;
    if (existing) return existing as EquipperDto;

    let baseName = preferredName?.trim() || '';
    if (!baseName) {
      const { data: profile } = await this.supabase.client
        .from('user_profiles')
        .select('name')
        .eq('id', userId)
        .maybeSingle();
      baseName =
        profile?.name?.trim() ||
        this.supabase.authUser()?.email?.split('@')[0]?.trim() ||
        'Equipper';
    }

    const tryInsert = (name: string) =>
      this.supabase.client
        .from('equippers')
        .insert({ name, user_id: userId })
        .select('*')
        .single();

    let { data: created, error: createError } = await tryInsert(baseName);

    if (createError?.code === '23505') {
      const { data: raceExisting } = await this.supabase.client
        .from('equippers')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (raceExisting) return raceExisting as EquipperDto;

      let suffix = 2;
      while (createError?.code === '23505' && suffix <= 10) {
        ({ data: created, error: createError } = await tryInsert(
          `${baseName} ${suffix}`,
        ));
        suffix++;
      }

      if (createError?.code === '23505') {
        ({ data: created, error: createError } = await tryInsert(
          `${baseName} (${userId.slice(0, 6)})`,
        ));
      }
    }

    if (createError) throw createError;
    return (created as EquipperDto) ?? null;
  }

  async getRouteEquippers(routeId: string): Promise<EquipperWithAvatar[]> {
    if (!this.isBrowser) return [];
    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client
      .from('indoor_route_equippers')
      .select('equipper:equippers(*, user_profile:user_profiles(avatar))')
      .eq('route_id', routeId);
    if (error) throw error;
    return (data ?? [])
      .map((item) => {
        const eq = item.equipper as
          | (EquipperDto & {
              user_profile?: { avatar: string | null } | null;
            })
          | null;
        if (!eq) return null;
        const { user_profile, ...equipper } = eq;
        return {
          ...equipper,
          avatar: user_profile?.avatar ?? null,
        } as EquipperWithAvatar;
      })
      .filter((equipper): equipper is EquipperWithAvatar => equipper !== null);
  }

  async setRouteEquippers(
    routeId: string,
    equippers: readonly (EquipperDto | string)[],
  ): Promise<EquipperDto[]> {
    if (!this.isBrowser) return [];

    try {
      const resolvedEquippers = await this.equipperService.syncRouteEquippers(
        'indoor_route_equippers',
        routeId,
        equippers,
      );

      this.reloadCenterRoutes();
      this.equipperService.equipperIndoorRoutesResource.reload();

      return resolvedEquippers;
    } catch (e) {
      console.error('[IndoorService] setRouteEquippers error', e);
      throw e;
    }
  }

  async getRouteAscents(routeId: string): Promise<IndoorAscentWithExtras[]> {
    if (!this.isBrowser) return [];
    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client
      .from('indoor_ascents')
      .select(
        '*, route:indoor_routes(id, name, slug, color, climbing_kind, grade, center:indoor_centers(id, name, slug)), user_profile:user_profiles(id, name, avatar)',
      )
      .eq('route_id', routeId)
      .order('date', { ascending: false });

    if (error) throw error;

    return (data || []).map((ascent) => {
      const row = ascent as IndoorAscentQueryRow;
      return {
        ...row,
        route: row.route
          ? {
              ...row.route,
              center_slug: row.route.center?.slug,
              center_name: row.route.center?.name,
            }
          : undefined,
        user: row.user_profile,
      } as IndoorAscentWithExtras;
    });
  }

  async getCenterAscents(centerId: string): Promise<IndoorAscentWithExtras[]> {
    if (!this.isBrowser) return [];
    await this.supabase.whenReady();

    // First, let's get all route IDs for this center
    const { data: routes, error: routesError } = await this.supabase.client
      .from('indoor_routes')
      .select('id')
      .eq('center_id', centerId);

    if (routesError) throw routesError;
    if (!routes || routes.length === 0) return [];

    const routeIds = routes.map((r) => r.id);

    // Then get all ascents for these route IDs
    const { data, error } = await this.supabase.client
      .from('indoor_ascents')
      .select(
        '*, route:indoor_routes(id, name, slug, color, climbing_kind, grade, center:indoor_centers(id, name, slug)), user_profile:user_profiles(id, name, avatar)',
      )
      .in('route_id', routeIds)
      .order('date', { ascending: false });

    if (error) throw error;

    return (data || []).map((ascent) => {
      const row = ascent as IndoorAscentQueryRow;
      return {
        ...row,
        route: row.route
          ? {
              ...row.route,
              center_slug: row.route.center?.slug,
              center_name: row.route.center?.name,
            }
          : undefined,
        user: row.user_profile,
      } as IndoorAscentWithExtras;
    });
  }

  async createRouteAscent(payload: {
    route_id: string;
    user_id: string;
    attempts?: number | null;
    private_ascent?: boolean | null;
    rate?: number | null;
    recommended?: boolean | null;
    grade?: number | null;
    video_url?: string | null;
    photo_path?: string | null;
    type: string;
    date: string;
    notes?: string | null;
  }): Promise<IndoorAscentWithExtras> {
    const { data, error } = await this.supabase.client
      .from('indoor_ascents')
      .insert(payload)
      .select(
        '*, route:indoor_routes(id, name, slug, color, climbing_kind, grade, center:indoor_centers(id, name, slug)), user_profile:user_profiles(id, name, avatar)',
      )
      .single();

    if (error) throw error;
    this.reloadCenterRoutes();
    this.equipperService.equipperIndoorRoutesResource.reload();
    this.toast.success('messages.toasts.ascentCreated');
    const row = data as IndoorAscentQueryRow;
    const result = {
      ...row,
      route: row.route
        ? {
            ...row.route,
            center_slug: row.route.center?.slug,
            center_name: row.route.center?.name,
          }
        : undefined,
      user: row.user_profile,
    } as IndoorAscentWithExtras;
    this.ascentsService.notifyAscentCreated(
      result as unknown as RouteAscentWithExtras,
    );
    return result;
  }

  async updateRouteAscent(
    id: string,
    updates: {
      type?: string;
      date?: string;
      notes?: string | null;
      attempts?: number | null;
      private_ascent?: boolean | null;
      rate?: number | null;
      recommended?: boolean | null;
      grade?: number | null;
      video_url?: string | null;
      photo_path?: string | null;
      photo_width?: number | null;
      photo_height?: number | null;
      photo_lqip?: string | null;
    },
  ): Promise<void> {
    const { error } = await this.supabase.client
      .from('indoor_ascents')
      .update(updates)
      .eq('id', id);

    if (error) throw error;
    this.reloadCenterRoutes();
    this.equipperService.equipperIndoorRoutesResource.reload();
    this.ascentsService.notifyAscentUpdated(
      id,
      updates as Partial<RouteAscentWithExtras>,
    );
    this.toast.success('messages.toasts.ascentUpdated');
  }

  async uploadPhoto(ascentId: string, file: File): Promise<void> {
    await this.ascentsService.uploadPhoto(ascentId, file, true);
    this.reloadCenterRoutes();
    this.equipperService.equipperIndoorRoutesResource.reload();
  }

  async deletePhoto(ascentId: string): Promise<void> {
    await this.ascentsService.deletePhoto(ascentId, true);
    this.reloadCenterRoutes();
    this.equipperService.equipperIndoorRoutesResource.reload();
  }

  async deleteRouteAscent(ascentId: string): Promise<void> {
    const { data: ascent, error: fetchError } = await this.supabase.client
      .from('indoor_ascents')
      .select('*')
      .eq('id', ascentId)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!ascent) return;

    const { error } = await this.supabase.client
      .from('indoor_ascents')
      .delete()
      .eq('id', ascentId);

    if (error) throw error;

    this.reloadCenterRoutes();
    this.equipperService.equipperIndoorRoutesResource.reload();
    this.ascentsService.refreshResources();
    this.ascentsService.notifyAscentDeleted(ascentId);

    const undoFn = () => {
      this.supabase.client
        .from('indoor_ascents')
        .insert(ascent as IndoorAscentInsertDto)
        .then(({ error: undoError }) => {
          if (undoError) {
            handleErrorToast(undoError, this.toast);
          } else {
            this.reloadCenterRoutes();
            this.indoorData.indoorRouteDetailResource.reload();
            this.indoorData.topoDetailResource.reload();
            this.equipperService.equipperIndoorRoutesResource.reload();
            this.ascentsService.refreshResources();
            this.ascentsService.notifyAscentCreated(
              ascent as unknown as RouteAscentWithExtras,
            );
          }
        });
    };

    if (ascent.photo_path) {
      const photoPath = ascent.photo_path;
      this.toast.showWithUndo(
        'messages.toasts.ascentDeleted',
        undoFn,
        5000,
        () => {
          void this.ascentsService.deleteOrphanedPhoto(
            ascentId,
            photoPath,
            true,
          );
        },
      );
    } else {
      this.toast.showWithUndo('messages.toasts.ascentDeleted', undoFn);
    }
  }

  private async runWithLoading<T>(task: () => Promise<T>): Promise<T> {
    this.loading.set(true);
    try {
      return await task();
    } finally {
      this.loading.set(false);
    }
  }

  // --- Indoor Center Admin Requests ---
  requestIndoorCenterAdmin(centerId: string): Promise<boolean> {
    return this.runWithLoading(() =>
      this.requestsService.requestIndoorCenterAdmin(centerId),
    );
  }

  getIndoorCenterAdminRequests(): Promise<
    IndoorCenterAdminRequestWithCenter[]
  > {
    return this.requestsService.getIndoorCenterAdminRequests();
  }

  approveIndoorCenterAdminRequest(
    requestId: string,
    centerId: string,
    userId: string,
  ): Promise<boolean> {
    return this.runWithLoading(() =>
      this.requestsService.approveIndoorCenterAdminRequest(
        requestId,
        centerId,
        userId,
      ),
    );
  }

  rejectIndoorCenterAdminRequest(requestId: string): Promise<boolean> {
    return this.runWithLoading(() =>
      this.requestsService.rejectIndoorCenterAdminRequest(requestId),
    );
  }

  // --- Indoor Center Routesetter Requests ---
  requestIndoorCenterRoutesetter(centerId: string): Promise<boolean> {
    return this.runWithLoading(() =>
      this.requestsService.requestIndoorCenterRoutesetter(centerId),
    );
  }

  getIndoorCenterRoutesetterRequests(
    centerId?: string,
  ): Promise<IndoorCenterRoutesetterRequestWithCenter[]> {
    return this.requestsService.getIndoorCenterRoutesetterRequests(centerId);
  }

  approveIndoorCenterRoutesetterRequest(
    requestId: string,
    centerId: string,
    userId: string,
  ): Promise<boolean> {
    return this.runWithLoading(() =>
      this.requestsService.approveIndoorCenterRoutesetterRequest(
        requestId,
        centerId,
        userId,
      ),
    );
  }

  rejectIndoorCenterRoutesetterRequest(requestId: string): Promise<boolean> {
    return this.runWithLoading(() =>
      this.requestsService.rejectIndoorCenterRoutesetterRequest(requestId),
    );
  }
}
