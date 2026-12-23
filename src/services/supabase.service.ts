import { computed, effect, inject, Injectable, untracked } from '@angular/core';

import { createClient, Session, SupabaseClient } from '@supabase/supabase-js';

import { UserProfileDto } from '../models';

import { SupabaseNotInitializedError } from '../models';
import { Database } from '../models/supabase-generated';

import { hasUrlAuthCallback } from '../utils';

import { IS_BROWSER } from '../app/is-browser';
import { ENV_STORAGE_URL, ENV_SUPABASE_URL } from '../environments/environment';

import { LocalStorage } from './local-storage';
import { OnlineStatusService } from './online-status.service';
import { SupabaseAuthService } from './supabase-auth.service';
import {
  provideSupabaseConfig,
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  SupabaseConfig,
  SupabaseConfigService,
} from './supabase-config.service';
import {
  AscentSignedUrlOptions,
  SupabaseStorageService,
} from './supabase-storage.service';

export type { SupabaseConfig };
export { provideSupabaseConfig, SUPABASE_ANON_KEY, SUPABASE_URL };

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly localStorage = inject(LocalStorage);
  private readonly configService = inject(SupabaseConfigService);
  private readonly storageService = inject(SupabaseStorageService);
  private readonly authService = inject(SupabaseAuthService);
  private readonly onlineStatus = inject(OnlineStatusService);

  private _client: SupabaseClient<Database> | null = null;
  private _readyResolve: (() => void) | null = null;
  private readonly _ready: Promise<void>;

  /** `false` cuando el navegador reporta que no hay conexión. */
  readonly isOnline = computed(() => !this.onlineStatus.isOffline());

  // Auth signals re-exported for backwards compatibility
  readonly session = this.authService.session;
  readonly lastAuthEvent = this.authService.lastAuthEvent;
  readonly authUser = this.authService.authUser;
  readonly authUserId = this.authService.authUserId;
  readonly userProfileResource = this.authService.userProfileResource;
  readonly userProfile = this.authService.userProfile;
  readonly adminAreasResource = this.authService.adminAreasResource;
  readonly adminAreas = this.authService.adminAreas;
  readonly adminIndoorCentersResource =
    this.authService.adminIndoorCentersResource;
  readonly adminIndoorCenters = this.authService.adminIndoorCenters;
  readonly routesetterIndoorCentersResource =
    this.authService.routesetterIndoorCentersResource;
  readonly routesetterIndoorCenters = this.authService.routesetterIndoorCenters;

  constructor() {
    this._ready = new Promise<void>(
      (resolve) => (this._readyResolve = resolve),
    );
    this.authService.setClientGetter(
      () => this.client,
      () => this.whenReady(),
    );
    // Si el refresh del token no puede completarse (sin conexión), la sesión
    // persistida se conserva en modo solo lectura: los guards y la UI no
    // expulsan al usuario de los datos cacheados.
    this.authService.setSessionFallback(() => this.readStoredSession());

    if (this.isBrowser && typeof window !== 'undefined') {
      this.initClient();
      // Hidrata la sesión de forma síncrona desde localStorage para que el
      // primer render y los guards no esperen a la red cuando hay mala cobertura.
      // Si venimos de un callback en la URL (OAuth / recovery), dejamos que
      // `supabase-js` procese primero el token del enlace para no disparar
      // peticiones con una sesión anterior/caducada.
      if (!this.hasAuthCallbackInUrl()) {
        const storedSession = this.readStoredSession();
        if (storedSession) {
          this.authService._session.set(storedSession);
        }
      }
      // El estado on/off lo gestiona OnlineStatusService; aquí solo se
      // reintenta el refresh del token al recuperar la conexión.
      let wasOffline = this.onlineStatus.isOffline();
      effect(() => {
        const offline = this.onlineStatus.isOffline();
        if (wasOffline && !offline) {
          untracked(() => this.refreshAuthOnReconnect());
        }
        wasOffline = offline;
      });
    } else {
      this._readyResolve?.();
    }
  }

  private hasAuthCallbackInUrl(): boolean {
    if (!this.isBrowser || typeof window === 'undefined') return false;
    return hasUrlAuthCallback(window.location.search, window.location.hash);
  }

  private initClient(): void {
    if (this._client) return;
    const url = this.configService.url;
    const anonKey = this.configService.anonKey;

    if (!url || !anonKey) {
      console.warn(
        '[SupabaseService] Missing SUPABASE config. Provide it via provideSupabaseConfig({ url, anonKey }).',
      );
      this._readyResolve?.();
      this._readyResolve = null;
      return;
    }
    try {
      this._client = createClient<Database>(url, anonKey, {
        global: {
          fetch: async (reqUrl, options) => {
            const controller = new AbortController();
            const isOffline =
              typeof navigator !== 'undefined' && !navigator.onLine;
            const urlStr = reqUrl.toString();
            const isAuthTokenRequest = urlStr.includes('/auth/v1/token');
            const isStorageOrUpload =
              urlStr.includes('/storage/v1') ||
              urlStr.includes('/functions/v1') ||
              options?.body instanceof Blob ||
              options?.body instanceof FormData ||
              options?.body instanceof ArrayBuffer ||
              options?.body instanceof Uint8Array;

            // Give uploads up to 2 minutes, token refresh/grant requests 4s
            // (to avoid holding GoTrue internal lock on flaky coverage),
            // SMTP-backed auth actions (/signup, /resend, /recover) and
            // standard queries 15s, offline 3s
            const timeoutMs = isOffline
              ? 3000
              : isAuthTokenRequest
                ? 4000
                : isStorageOrUpload
                  ? 120000
                  : 15000;

            const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
            const onExternalAbort = () =>
              controller.abort(options?.signal?.reason);
            if (options?.signal) {
              if (options.signal.aborted) {
                controller.abort(options.signal.reason);
              } else {
                options.signal.addEventListener('abort', onExternalAbort, {
                  once: true,
                });
              }
            }
            try {
              const storageBase = (ENV_STORAGE_URL || url).replace(/\/$/, '');
              const supStoragePrefix = `${url.replace(/\/$/, '')}/storage/v1`;
              const targetUrl =
                url === ENV_SUPABASE_URL && urlStr.startsWith(supStoragePrefix)
                  ? `${storageBase}/storage/v1${urlStr.slice(supStoragePrefix.length)}`
                  : reqUrl;
              return await fetch(targetUrl, {
                ...options,
                signal: controller.signal,
              });
            } finally {
              clearTimeout(timeoutId);
              options?.signal?.removeEventListener('abort', onExternalAbort);
            }
          },
        },
        auth: {
          storage: this.localStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true,
        },
      });

      this._client.auth.onAuthStateChange((event, sess) => {
        // En cierre de sesión explícito, limpiar siempre la sesión.
        // En otros eventos, si la red está caída el refresh falla y `sess` llega
        // null: se conserva la sesión persistida en modo solo lectura.
        const nextSession =
          event === 'SIGNED_OUT' ? null : (sess ?? this.readStoredSession());
        this.authService._session.set(nextSession);
        this.authService._lastEvent.set(event ?? null);
        if (this._readyResolve) {
          this._readyResolve();
          this._readyResolve = null;
        }
      });

      // Si no venimos de un callback OAuth/magic-link en la URL, ya tenemos el
      // cliente creado y la sesión hidratada desde localStorage: desbloqueamos
      // `whenReady()` de inmediato para que los guards no esperen al refresh de
      // red (`POST /auth/v1/token`) cuando hay poca cobertura ("lie-fi").
      if (!this.hasAuthCallbackInUrl() && this._readyResolve) {
        this._readyResolve();
        this._readyResolve = null;
      }

      const sessionPromise = this._client.auth
        .getSession()
        .then(({ data }) => {
          this.authService._session.set(
            data?.session ?? this.readStoredSession(),
          );
        })
        .catch((err) => {
          console.warn('[SupabaseService] getSession error:', err);
          this.authService._session.set(this.readStoredSession());
        })
        .finally(() => {
          if (this._readyResolve) {
            this._readyResolve();
            this._readyResolve = null;
          }
        });

      if (this._readyResolve) {
        void Promise.race([
          sessionPromise,
          new Promise<void>((resolve) => setTimeout(resolve, 2500)),
        ]).then(() => {
          if (this._readyResolve) {
            this._readyResolve();
            this._readyResolve = null;
          }
        });
      }
    } catch (e) {
      console.error('[SupabaseService] Failed to initialize client', e);
      this._readyResolve?.();
      this._readyResolve = null;
    }
  }

  /**
   * Lee la sesión persistida por supabase-js en el storage. Devuelve `null`
   * si no existe o está mal formada.
   *
   * Se usa como fallback cuando `auth.getSession()` devuelve `null` porque el
   * refresh del token no pudo completarse (red caída): así la app conserva la
   * sesión en modo solo lectura en lugar de mandar al usuario a /login y
   * perder el acceso a los datos cacheados. Si el token está realmente
   * rechazado (online), supabase-js lo elimina del storage y este fallback
   * devuelve `null` (se redirige a login como hasta ahora).
   */
  private readStoredSession(): Session | null {
    if (!this.isBrowser) return null;
    try {
      const url = this.configService.url;
      if (!url) return null;
      // Misma clave por defecto que usa supabase-js: sb-<project-ref>-auth-token
      const storageKey = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
      const raw = this.localStorage.getItem(storageKey);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      const isValid =
        typeof parsed === 'object' &&
        parsed !== null &&
        'access_token' in parsed &&
        'refresh_token' in parsed &&
        'expires_at' in parsed;
      return isValid ? (parsed as Session) : null;
    } catch {
      return null;
    }
  }

  /**
   * Al recuperar la conexión se reintenta el refresh del token pendiente. Si
   * la sesión ya no es válida de verdad, supabase-js la borra del storage y
   * se emite SIGNED_OUT (la señal `_session` se actualiza sola).
   */
  private refreshAuthOnReconnect(): void {
    if (!this._client) return;
    void this._client.auth
      .getSession()
      .then(({ data }) => {
        const session = data?.session;
        if (session) {
          this.authService._session.set(session);
        } else if (!this.readStoredSession()) {
          this.authService._session.set(null);
        }
      })
      .catch(() => {
        // Aún sin red real: se reintentará en el próximo evento 'online'.
      });
  }

  whenReady(): Promise<void> {
    return this._ready;
  }

  get hasClient(): boolean {
    if (!this._client && this.isBrowser && typeof window !== 'undefined') {
      this.initClient();
    }
    return this._client !== null;
  }

  get client() {
    if (!this._client && this.isBrowser && typeof window !== 'undefined') {
      this.initClient();
    }
    if (!this._client) {
      throw new SupabaseNotInitializedError();
    }
    return this._client;
  }

  async getClient(): Promise<SupabaseClient<Database>> {
    await this.whenReady();
    return this.client;
  }

  // Delegated auth operations
  async getUserProfile(userId: string): Promise<UserProfileDto | null> {
    return this.authService.getUserProfile(userId);
  }

  async getSession(): Promise<Session | null> {
    return this.authService.getSession(this._client);
  }

  async register(
    email: string,
    password: string,
    options?: { data?: Record<string, unknown>; emailRedirectTo?: string },
  ) {
    return this.authService.register(email, password, options);
  }

  async resendConfirmationEmail(email: string, emailRedirectTo?: string) {
    return this.authService.resendConfirmationEmail(email, emailRedirectTo);
  }

  async login(email: string, password: string) {
    return this.authService.login(email, password);
  }

  async logout(): Promise<void> {
    return this.authService.logout(this._client);
  }

  async deleteAccount(): Promise<void> {
    return this.authService.deleteAccount();
  }

  async resetPassword(email: string, redirectTo?: string) {
    return this.authService.resetPassword(email, redirectTo);
  }

  async updatePassword(newPassword: string) {
    return this.authService.updatePassword(newPassword);
  }

  // Delegated storage operations
  buildAvatarUrl(path?: string | null): string {
    return this.storageService.buildAvatarUrl(path);
  }

  getPublicUrl(bucket: string, path: string | null | undefined): string {
    return this.storageService.getPublicUrl(bucket, path);
  }

  getCachedTopoSignedUrl(
    path: string | null | undefined,
    version?: number,
  ): string | null {
    return this.storageService.getCachedTopoSignedUrl(path, version);
  }

  async getTopoSignedUrl(
    path: string | null | undefined,
    version?: number,
  ): Promise<string> {
    return this.storageService.getTopoSignedUrl(
      this._client,
      () => this.whenReady(),
      path,
      version,
    );
  }

  async prefetchAscentSignedUrls(
    paths: readonly (string | null | undefined)[],
  ): Promise<void> {
    return this.storageService.prefetchAscentSignedUrls(
      this._client,
      () => this.whenReady(),
      paths,
    );
  }

  invalidateAscentSignedUrl(
    path: string | null | undefined,
    options?: AscentSignedUrlOptions,
  ): void {
    this.storageService.invalidateAscentSignedUrl(path, options);
  }

  async getAscentSignedUrl(
    path: string | null | undefined,
    options?: AscentSignedUrlOptions,
  ): Promise<string> {
    return this.storageService.getAscentSignedUrl(
      this._client,
      () => this.whenReady(),
      path,
      options,
    );
  }

  async uploadAvatar(
    file: File,
  ): Promise<{ path: string; publicUrl: string } | null> {
    return this.storageService.uploadAvatar(this._client, file);
  }
}
