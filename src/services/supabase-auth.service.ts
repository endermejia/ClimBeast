import {
  computed,
  inject,
  Injectable,
  resource,
  signal,
  WritableSignal,
} from '@angular/core';
import { Router } from '@angular/router';

import type { Session, SupabaseClient } from '@supabase/supabase-js';

import { UserProfileDto } from '../models';

import { Database } from '../models/supabase-generated';

import { STORAGE_KEYS } from '../constants';
import { CACHE_KEYS } from '../constants/cache-keys';

import { IS_BROWSER } from '../app/is-browser';

import { CacheService } from './cache.service';
import { LocalStorage } from './local-storage';

@Injectable({ providedIn: 'root' })
export class SupabaseAuthService {
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly router = inject(Router);
  private readonly cache = inject(CacheService);
  private readonly storage = inject(LocalStorage);

  readonly _session: WritableSignal<Session | null> = signal<Session | null>(
    null,
  );
  readonly _lastEvent: WritableSignal<string | null> = signal<string | null>(
    null,
  );

  readonly session = computed(() => this._session());
  readonly lastAuthEvent = computed(() => this._lastEvent());
  readonly authUser = computed(() => this.session()?.user ?? null);
  readonly authUserId = computed(() => this.authUser()?.id ?? null);

  /** Function getter to access client dynamically from caller */
  private clientGetter: (() => SupabaseClient<Database>) | null = null;
  private whenReadyGetter: (() => Promise<void>) | null = null;
  /** Fallback a la sesión persistida cuando auth.getSession() devuelve null (offline). */
  private sessionFallback: (() => Session | null) | null = null;

  setClientGetter(
    getter: () => SupabaseClient<Database>,
    whenReady?: () => Promise<void>,
  ): void {
    this.clientGetter = getter;
    if (whenReady) {
      this.whenReadyGetter = whenReady;
    }
  }

  setSessionFallback(getter: () => Session | null): void {
    this.sessionFallback = getter;
  }

  isPasswordRecoveryFlow(): boolean {
    if (this._lastEvent() === 'PASSWORD_RECOVERY') return true;
    if (this.isBrowser && typeof window !== 'undefined') {
      const hash = window.location.hash || '';
      const search = window.location.search || '';
      return hash.includes('type=recovery') || search.includes('type=recovery');
    }
    return false;
  }

  async getClient(): Promise<SupabaseClient<Database>> {
    if (this.whenReadyGetter) {
      await this.whenReadyGetter();
    }
    return this.client;
  }

  private get client(): SupabaseClient<Database> {
    if (!this.clientGetter) {
      throw new Error('Supabase client not set in SupabaseAuthService');
    }
    return this.clientGetter();
  }

  readonly userProfileResource = resource({
    params: () => this.authUserId(),
    loader: async ({ params: userId }) => {
      if (!userId || !this.isBrowser) return null;
      const cacheKey = CACHE_KEYS.userProfile(userId);
      return this.cache.fetchOrCache(
        cacheKey,
        async () => {
          const client = await this.getClient();
          const { data, error } = await client
            .from('user_profiles')
            .select('*')
            .eq('id', userId)
            .maybeSingle();

          if (error) {
            throw error;
          }

          if (data) {
            return data;
          }

          // Never sign out during a password recovery flow: killing the
          // recovery session prevents `updateUser({ password })` from working.
          if (this.isPasswordRecoveryFlow()) {
            return null;
          }

          // Only sign out if the client actually has an active authenticated
          // session for this user (avoids logging out on transient anon/stale
          // requests where RLS returns 0 rows instead of an error).
          const { data: sessionData } = await client.auth.getSession();
          if (sessionData?.session?.user?.id === userId) {
            await this.logout();
          }
          return null;
        },
        { fallbackValue: null, logTag: 'SupabaseAuthService' },
      );
    },
  });

  readonly userProfile = computed(() => {
    let val: UserProfileDto | null | undefined;
    try {
      if (this.userProfileResource.hasValue()) {
        val = this.userProfileResource.value();
      }
    } catch {
      val = undefined;
    }
    // Valor fresco no nulo → úselo. Un `null` transitorio (recurso cargado
    // aún sin sesión o a medio recargar) no debe tapar la caché: los guards
    // y la UI lo leerían como "sin perfil" y dispararían una petición de red.
    if (val) return val;
    const userId = this.authUserId();
    if (!userId) return null;
    const cached = this.cache.get<UserProfileDto | null>(
      CACHE_KEYS.userProfile(userId),
      null,
    );
    return cached ?? null;
  });

  readonly adminAreasResource = resource({
    params: () => this.authUserId(),
    loader: async ({ params: userId }) => {
      if (!userId || !this.isBrowser) return [];
      const cacheKey = CACHE_KEYS.adminAreas(userId);
      return this.cache.fetchOrCache(
        cacheKey,
        async () => {
          const client = await this.getClient();
          const { data, error } = await client
            .from('area_admins')
            .select('area_id')
            .eq('user_id', userId);
          if (error) {
            console.error(
              '[SupabaseAuthService] adminAreasResource error',
              error,
            );
            return [];
          }
          return data.map((d) => d.area_id);
        },
        { fallbackValue: [] as number[], logTag: 'SupabaseAuthService' },
      );
    },
  });

  readonly adminAreas = computed(() => {
    let val: number[] | undefined;
    try {
      if (this.adminAreasResource.hasValue()) {
        val = this.adminAreasResource.value();
      }
    } catch {
      val = undefined;
    }
    if (val !== undefined) return val;
    const userId = this.authUserId();
    if (!userId) return [];
    return this.cache.get<number[]>(CACHE_KEYS.adminAreas(userId), []);
  });

  readonly adminIndoorCentersResource = resource({
    params: () => this.authUserId(),
    loader: async ({ params: userId }) => {
      if (!userId || !this.isBrowser) return [];
      const cacheKey = CACHE_KEYS.adminIndoorCenters(userId);
      return this.cache.fetchOrCache(
        cacheKey,
        async () => {
          const client = await this.getClient();
          const { data, error } = await client
            .from('indoor_center_admins')
            .select('center_id')
            .eq('user_id', userId);
          if (error) {
            console.error(
              '[SupabaseAuthService] adminIndoorCentersResource error',
              error,
            );
            return [];
          }
          return data
            .map((d) => d.center_id)
            .filter((id): id is string => !!id);
        },
        { fallbackValue: [] as string[], logTag: 'SupabaseAuthService' },
      );
    },
  });

  readonly adminIndoorCenters = computed(() => {
    let val: string[] | undefined;
    try {
      if (this.adminIndoorCentersResource.hasValue()) {
        val = this.adminIndoorCentersResource.value();
      }
    } catch {
      val = undefined;
    }
    if (val !== undefined) return val;
    const userId = this.authUserId();
    if (!userId) return [];
    return this.cache.get<string[]>(CACHE_KEYS.adminIndoorCenters(userId), []);
  });

  readonly routesetterIndoorCentersResource = resource({
    params: () => this.authUserId(),
    loader: async ({ params: userId }) => {
      if (!userId || !this.isBrowser) return [];
      const cacheKey = CACHE_KEYS.routesetterIndoorCenters(userId);
      return this.cache.fetchOrCache(
        cacheKey,
        async () => {
          const client = await this.getClient();
          const { data, error } = await client
            .from('indoor_center_routesetters')
            .select('center_id')
            .eq('user_id', userId);
          if (error) {
            throw error;
          }
          return data
            .map((d) => d.center_id)
            .filter((id): id is string => !!id);
        },
        { fallbackValue: [] as string[], logTag: 'SupabaseAuthService' },
      );
    },
  });

  readonly routesetterIndoorCenters = computed(() => {
    let val: string[] | undefined;
    try {
      if (this.routesetterIndoorCentersResource.hasValue()) {
        val = this.routesetterIndoorCentersResource.value();
      }
    } catch {
      val = undefined;
    }
    if (val !== undefined) return val;
    const userId = this.authUserId();
    if (!userId) return [];
    return this.cache.get<string[]>(
      CACHE_KEYS.routesetterIndoorCenters(userId),
      [],
    );
  });

  async getUserProfile(userId: string): Promise<UserProfileDto | null> {
    const { data, error } = await this.client
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.error('[SupabaseAuthService] getUserProfile error', error);
      return null;
    }

    return data;
  }

  async getSession(
    clientSupplier?: SupabaseClient<Database> | null,
  ): Promise<Session | null> {
    const activeClient =
      clientSupplier || (this.clientGetter ? this.client : null);
    if (!activeClient) {
      return this._session() ?? this.sessionFallback?.() ?? null;
    }
    let sess: Session | null = null;
    try {
      const result = await Promise.race([
        activeClient.auth.getSession(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
      ]);
      if (result) {
        if (result.error) {
          console.warn('[SupabaseAuthService] getSession error', result.error);
        }
        sess = result.data?.session ?? null;
      }
    } catch (e) {
      console.warn('[SupabaseAuthService] getSession exception', e);
    }
    if (!sess && this.sessionFallback) {
      // Sin conexión o con red muy lenta el refresh del token falla/expira:
      // se conserva la sesión persistida en modo solo lectura para no perder
      // el acceso a los datos cacheados.
      sess = this.sessionFallback();
    }
    this._session.set(sess);
    return sess;
  }

  async register(
    email: string,
    password: string,
    options?: { data?: Record<string, unknown>; emailRedirectTo?: string },
  ) {
    return this.client.auth.signUp({ email, password, options });
  }

  async resendConfirmationEmail(email: string, emailRedirectTo?: string) {
    return this.client.auth.resend({
      type: 'signup',
      email,
      options: emailRedirectTo ? { emailRedirectTo } : undefined,
    });
  }

  async login(email: string, password: string) {
    return this.client.auth.signInWithPassword({ email, password });
  }

  async logout(clientSupplier?: SupabaseClient<Database> | null) {
    this.clearSensitiveLocalData();
    const activeClient =
      clientSupplier || (this.clientGetter ? this.client : null);
    if (!activeClient) {
      void this.router.navigateByUrl('/login');
      return;
    }
    try {
      const { error } = await activeClient.auth.signOut({
        scope: 'local' as const,
      });
      if (error) {
        console.error('[SupabaseAuthService] signOut(local) error', error);
      }
    } catch (e) {
      console.error('[SupabaseAuthService] signOut exception', e);
    } finally {
      void this.router.navigateByUrl('/login');
    }
  }

  /**
   * Elimina datos personales o de sesión almacenados localmente (dirección de
   * envío, ubicación, historial de zonas, logs de errores) preservando
   * preferencias del dispositivo como el consentimiento de cookies y el tema.
   */
  private clearSensitiveLocalData(): void {
    if (!this.isBrowser) return;
    const keysToClear = [
      STORAGE_KEYS.checkoutShippingInfo,
      STORAGE_KEYS.userLocation,
      STORAGE_KEYS.visitedAreas,
      STORAGE_KEYS.visitedCrags,
      STORAGE_KEYS.visitedIndoorCenters,
      STORAGE_KEYS.errorLogs,
    ];
    for (const key of keysToClear) {
      this.storage.removeItem(key);
    }
  }

  async deleteAccount(): Promise<void> {
    const response = await this.client.functions.invoke('delete-user', {
      method: 'POST',
      headers: {
        'ngsw-bypass': 'true',
      },
    });

    if (response.error) {
      console.error(
        '[SupabaseAuthService] deleteAccount error',
        response.error,
      );
      throw response.error;
    }

    await this.logout();
  }

  async resetPassword(email: string, redirectTo?: string) {
    return this.client.auth.resetPasswordForEmail(
      email,
      redirectTo ? { redirectTo } : undefined,
    );
  }

  async updatePassword(newPassword: string) {
    return this.client.auth.updateUser({ password: newPassword });
  }
}
