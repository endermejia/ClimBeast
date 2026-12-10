import {
  ComponentRef,
  effect,
  inject,
  Injectable,
  Injector,
  runInInjectionContext,
} from '@angular/core';
import {
  ActivatedRouteSnapshot,
  BaseRouteReuseStrategy,
  DetachedRouteHandle,
} from '@angular/router';

import { SupabaseService } from '../services/supabase.service';

import { IS_BROWSER } from './is-browser';

interface StoredRouteEntry {
  handle: DetachedRouteHandle;
  userId: string | null;
}

/**
 * Keeps routes opted-in with `data: { reuse: true }` (e.g. `/home`) attached in
 * memory when navigating away, so the full DOM tree (hydrated `@defer` cards,
 * loaded comments, decoded images, and exact scroll position) is preserved
 * without re-fetching or layout shifts on return.
 */
@Injectable()
export class AppRouteReuseStrategy extends BaseRouteReuseStrategy {
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly injector = inject(Injector);

  private readonly stored = new Map<string, StoredRouteEntry>();
  private authWatcherRegistered = false;
  private lastUserId: string | null = null;

  private getCurrentUserId(): string | null {
    return this.injector.get(SupabaseService).authUserId();
  }

  private ensureAuthWatcher(): void {
    if (this.authWatcherRegistered || !this.isBrowser) return;
    this.authWatcherRegistered = true;
    const supabase = this.injector.get(SupabaseService);
    this.lastUserId = supabase.authUserId();

    // Never leak a previous user's detached route across logout or account switch.
    runInInjectionContext(this.injector, () => {
      effect(() => {
        const userId = supabase.authUserId();
        if (userId !== this.lastUserId) {
          this.lastUserId = userId;
          this.clearAll();
        }
      });
    });
  }

  private getKey(route: ActivatedRouteSnapshot): string | null {
    if (!this.isBrowser) return null;
    if (!route.routeConfig?.data?.['reuse']) return null;
    return route.routeConfig.path ?? null;
  }

  override shouldDetach(route: ActivatedRouteSnapshot): boolean {
    return this.getKey(route) !== null;
  }

  override store(
    route: ActivatedRouteSnapshot,
    handle: DetachedRouteHandle | null,
  ): void {
    const key = this.getKey(route);
    if (!key) return;

    this.ensureAuthWatcher();

    if (handle) {
      const existing = this.stored.get(key);
      if (existing && existing.handle !== handle) {
        this.destroyHandle(existing.handle);
      }
      this.stored.set(key, {
        handle,
        userId: this.getCurrentUserId(),
      });
    } else {
      this.stored.delete(key);
    }
  }

  override shouldAttach(route: ActivatedRouteSnapshot): boolean {
    const key = this.getKey(route);
    if (!key) return false;

    const entry = this.stored.get(key);
    if (!entry) return false;

    if (entry.userId !== this.getCurrentUserId()) {
      this.destroyHandle(entry.handle);
      this.stored.delete(key);
      return false;
    }

    return true;
  }

  override retrieve(route: ActivatedRouteSnapshot): DetachedRouteHandle | null {
    const key = this.getKey(route);
    if (!key) return null;
    return this.stored.get(key)?.handle ?? null;
  }

  clearAll(): void {
    for (const entry of this.stored.values()) {
      this.destroyHandle(entry.handle);
    }
    this.stored.clear();
  }

  private destroyHandle(handle: DetachedRouteHandle): void {
    const componentRef = (handle as { componentRef?: ComponentRef<unknown> })
      ?.componentRef;
    componentRef?.destroy();
  }
}
