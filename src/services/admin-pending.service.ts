import { isPlatformBrowser } from '@angular/common';
import {
  computed,
  inject,
  Injectable,
  PLATFORM_ID,
  resource,
} from '@angular/core';

import { safeResourceValue } from '../utils';

import { AuthStateService } from './auth-state.service';
import { SupabaseService } from './supabase.service';

@Injectable({
  providedIn: 'root',
})
export class AdminPendingService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly authState = inject(AuthStateService);
  private readonly supabase = inject(SupabaseService);

  private readonly pendingCountsResource = resource({
    params: () => {
      if (!this.isBrowser || !this.authState.isAdmin()) return null;
      return this.supabase.authUserId();
    },
    loader: async ({ params: userId }) => {
      if (!userId) return 0;
      await this.supabase.whenReady();

      const [
        ordersRes,
        areaReqsRes,
        equipperReqsRes,
        materialReqsRes,
        userReportsRes,
        indoorAdminReqsRes,
        indoorRoutesetterReqsRes,
      ] = await Promise.all([
        this.supabase.client
          .from('orders')
          .select('*', { count: 'exact', head: true })
          .not('status', 'in', '("delivered","cancelled","refunded")'),
        this.supabase.client
          .from('area_admin_requests')
          .select('*', { count: 'exact', head: true }),
        this.supabase.client
          .from('equipper_requests')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'pending'),
        this.supabase.client
          .from('area_material_requests')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'pending'),
        this.supabase.client
          .from('user_reports')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'pending'),
        this.supabase.client
          .from('indoor_center_admin_requests')
          .select('*', { count: 'exact', head: true }),
        this.supabase.client
          .from('indoor_center_routesetter_requests')
          .select('*', { count: 'exact', head: true }),
      ]);

      return (
        (ordersRes.count ?? 0) +
        (areaReqsRes.count ?? 0) +
        (equipperReqsRes.count ?? 0) +
        (materialReqsRes.count ?? 0) +
        (userReportsRes.count ?? 0) +
        (indoorAdminReqsRes.count ?? 0) +
        (indoorRoutesetterReqsRes.count ?? 0)
      );
    },
  });

  readonly totalPendingCount = computed(() => {
    if (!this.authState.isAdmin()) return 0;
    return safeResourceValue(this.pendingCountsResource, 0);
  });

  refresh(): void {
    if (this.isBrowser && this.authState.isAdmin()) {
      this.pendingCountsResource.reload();
    }
  }
}
