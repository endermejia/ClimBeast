import { Injectable, signal, WritableSignal, computed } from '@angular/core';
import { ResourceRef } from '@angular/core';

import type { Session } from '@supabase/supabase-js';
import { vi } from 'vitest';

import { UserProfileDto } from '../models';

function createMockResource<T>(
  value: T,
): ResourceRef<T> & { _setValue: (v: T) => void } {
  const s = signal<T | undefined>(value);
  const ref = {
    value: s.asReadonly(),
    reload: vi.fn(),
    hasValue: () => value !== undefined,
    status: signal('resolved' as const),
    error: signal(null),
    _setValue: (v: T) => s.set(v),
  } as unknown as ResourceRef<T> & { _setValue: (v: T) => void };
  return ref;
}

function mockResult<T>(data: T, error: unknown = null) {
  const p = Promise.resolve({ data, error });
  return Object.assign(p, {
    overrideTypes: () => p,
  });
}

@Injectable()
export class MockSupabaseService {
  private readonly _session: WritableSignal<Session | null> = signal(null);
  private readonly _userProfile: WritableSignal<UserProfileDto | null> =
    signal(null);

  readonly hasClient = true;
  readonly isOnline = signal(true);
  readonly lastAuthEvent = signal<string | null>(null);
  readonly session = computed(() => this._session());
  readonly authUser = computed(() => this._session()?.user ?? null);
  readonly authUserId = computed(() => this.authUser()?.id ?? null);

  readonly userProfileResource = createMockResource<UserProfileDto | null>(
    null,
  );
  readonly userProfile = computed(() => this._userProfile());
  private readonly _adminAreas = signal<number[]>([]);
  readonly adminAreasResource = createMockResource<number[]>([]);
  readonly adminAreas = computed(() => this._adminAreas());

  private readonly _adminIndoorCenters = signal<string[]>([]);
  readonly adminIndoorCentersResource = createMockResource<string[]>([]);
  readonly adminIndoorCenters = computed(() => this._adminIndoorCenters());

  private readonly _routesetterIndoorCenters = signal<string[]>([]);
  readonly routesetterIndoorCentersResource = createMockResource<string[]>([]);
  readonly routesetterIndoorCenters = computed(() =>
    this._routesetterIndoorCenters(),
  );

  setAdminAreas(areas: number[]): void {
    this._adminAreas.set(areas);
  }

  setAdminIndoorCenters(centers: string[]): void {
    this._adminIndoorCenters.set(centers);
  }

  setRoutesetterIndoorCenters(centers: string[]): void {
    this._routesetterIndoorCenters.set(centers);
  }

  readonly client = {
    from: (_table: string) => ({
      select: (_cols?: string) => ({
        eq: (_col: string, _val: unknown) => ({
          maybeSingle: () => mockResult(null),
          single: () => mockResult(null),
          overrideTypes: () => mockResult(null),
          then: (resolve: (v: { data: unknown; error: null }) => void) =>
            resolve({ data: null, error: null }),
        }),
        in: (_col: string, _vals: unknown[]) => ({
          maybeSingle: () => mockResult(null),
          single: () => mockResult(null),
          overrideTypes: () => mockResult([]),
        }),
        ilike: (_col: string, _pattern: string) => ({
          eq: (_col2: string, _val: unknown) => ({
            maybeSingle: () => mockResult(null),
          }),
        }),
        order: (_col: string, _opts?: { ascending: boolean }) => ({
          range: (_from: number, _to: number) =>
            Promise.resolve({ data: [], error: null, count: 0 }),
          maybeSingle: () => mockResult(null),
        }),
        limit: (_count: number) => ({
          maybeSingle: () => mockResult(null),
        }),
        overrideTypes: () => mockResult([]),
        then: (resolve: (v: { data: unknown[]; error: null }) => void) =>
          resolve({ data: [], error: null }),
      }),
      insert: (_data: unknown) => ({
        select: () => ({
          single: () => mockResult(null),
        }),
        then: (resolve: (v: { data: unknown; error: null }) => void) =>
          resolve({ data: null, error: null }),
      }),
      update: (_data: unknown) => ({
        eq: (_col: string, _val: unknown) => ({
          select: () => ({
            single: () => mockResult(null),
          }),
          then: (resolve: (v: { data: unknown; error: null }) => void) =>
            resolve({ data: null, error: null }),
        }),
      }),
      delete: () => ({
        eq: (_col: string, _val: unknown) => mockResult(null),
      }),
      upsert: (_data: unknown) => ({
        select: () => ({
          single: () => mockResult(null),
        }),
        then: (resolve: (v: { data: unknown; error: null }) => void) =>
          resolve({ data: null, error: null }),
      }),
    }),
    storage: {
      from: (_bucket: string) => ({
        createSignedUrl: (_path: string, _expires: number) =>
          Promise.resolve({
            data: { signedUrl: 'https://mock.url' },
            error: null,
          }),
        upload: (_path: string, _file: File) =>
          Promise.resolve({ data: { path: 'mock/path' }, error: null }),
        remove: (_paths: string[]) =>
          Promise.resolve({ data: null, error: null }),
      }),
    },
    auth: {
      signOut: () => Promise.resolve({ error: null }),
      getSession: () =>
        Promise.resolve({ data: { session: this._session() }, error: null }),
      onAuthStateChange: (_callback: (event: string) => void) => ({
        data: {
          subscription: {
            unsubscribe: () => {
              /* noop */
            },
          },
        },
      }),
    },
    rpc: vi.fn((_fn?: string, _params?: unknown) =>
      Promise.resolve({ data: null, error: null }),
    ),
    functions: {
      invoke: vi.fn((_name?: string, _options?: unknown) =>
        Promise.resolve<{ data: unknown; error: unknown }>({
          data: null,
          error: null,
        }),
      ),
    },
  };

  setSession(session: Session | null): void {
    this._session.set(session);
  }

  setOnline(online: boolean): void {
    this.isOnline.set(online);
  }

  setUserProfile(profile: UserProfileDto | null): void {
    this._userProfile.set(profile);
  }

  async whenReady(): Promise<void> {
    // Intentionally empty for mock
  }
  async getClient(): Promise<typeof this.client> {
    await this.whenReady();
    return this.client;
  }
  async getSession(): Promise<Session | null> {
    return this._session();
  }
  login = vi.fn(async (_email: string, _password: string) => ({
    data: { session: this._session(), user: this._session()?.user ?? null },
    error: null as unknown,
  }));
  register = vi.fn(
    async (
      _email: string,
      _password: string,
      _options?: { data?: Record<string, unknown>; emailRedirectTo?: string },
    ) => ({
      data: { user: null, session: null },
      error: null as unknown,
    }),
  );
  resendConfirmationEmail = vi.fn(
    async (_email: string, _emailRedirectTo?: string) => ({
      data: { user: null, session: null },
      error: null as unknown,
    }),
  );
  resetPassword = vi.fn(async (_email: string, _redirectTo?: string) => ({
    data: {},
    error: null as unknown,
  }));
  updatePassword = vi.fn(async (_newPassword: string) => ({
    data: { user: null },
    error: null as unknown,
  }));
  async logout(): Promise<void> {
    this._session.set(null);
    this._userProfile.set(null);
  }
  buildAvatarUrl(path?: string | null): string {
    return path
      ? `https://mock.supabase.co/storage/v1/object/public/avatar/${path}`
      : '';
  }
  getPublicUrl(bucket: string, path: string | null | undefined): string {
    return path
      ? `https://mock.supabase.co/storage/v1/object/public/${bucket}/${path}`
      : '';
  }
  getCachedTopoSignedUrl(path: string | null | undefined): string | null {
    return path ? `https://mock.url/signed/${path}` : null;
  }
  async getTopoSignedUrl(path: string | null | undefined): Promise<string> {
    return path ? `https://mock.url/signed/${path}` : '';
  }
  async prefetchAscentSignedUrls(
    _paths: readonly (string | null | undefined)[],
  ): Promise<void> {
    return;
  }
  invalidateAscentSignedUrl(_path: string | null | undefined): void {
    return;
  }
  async getAscentSignedUrl(path: string | null | undefined): Promise<string> {
    return path ? `https://mock.url/signed/${path}` : '';
  }
  async getUserProfile(_userId: string): Promise<UserProfileDto | null> {
    return this._userProfile();
  }
}
