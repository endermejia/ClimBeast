/* eslint-disable @typescript-eslint/no-explicit-any */
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { describe, it, expect, beforeEach, vi } from 'vitest';

import { SupabaseService } from '../services/supabase.service';

import { IS_BROWSER } from '../app/is-browser';
import { MockSupabaseService } from '../testing';
import {
  adminGuard,
  areaAdminGuard,
  indoorAdminGuard,
  routesetterGuard,
} from './admin.guard';
import { authGuard } from './auth.guard';

import { noAuthGuard } from './no-auth.guard';
import { rootRedirectGuard } from './root-redirect.guard';

function createMockSession(userId = 'user-1', email = 'test@example.com') {
  return {
    user: { id: userId, email },
    access_token: 'mock-token',
  } as any;
}

describe('authGuard', () => {
  let mockSupabase: MockSupabaseService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'protected',
            canMatch: [authGuard],
            component: { template: '' } as any,
          },
          {
            path: 'login',
            component: { template: '' } as any,
          },
          {
            path: 'info',
            component: { template: '' } as any,
          },
          {
            path: 'profile/config',
            canMatch: [authGuard],
            component: { template: '' } as any,
          },
        ]),
        { provide: SupabaseService, useClass: MockSupabaseService },
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
      ],
    });
    mockSupabase = TestBed.inject(
      SupabaseService,
    ) as unknown as MockSupabaseService;
  });

  it('should redirect to /login when no session', async () => {
    mockSupabase.setSession(null);
    const router = TestBed.inject(Router);
    await router.navigate(['protected']);
    expect(router.url).toBe('/login');
  });

  it('should redirect to /info when offline and no session', async () => {
    mockSupabase.setSession(null);
    mockSupabase.setOnline(false);
    const router = TestBed.inject(Router);
    await router.navigate(['protected']);
    expect(router.url).toBe('/info');
  });

  it('should allow access with a restored offline session', async () => {
    const session = createMockSession('user-1', 'different@example.com');
    mockSupabase.setSession(session);
    mockSupabase.setOnline(false);
    mockSupabase.setUserProfile({
      name: 'Complete User',
      is_admin: false,
    } as any);
    (mockSupabase.userProfileResource as any)._setValue({
      name: 'Complete User',
      is_admin: false,
    });
    const router = TestBed.inject(Router);
    await router.navigate(['protected']);
    expect(router.url).toBe('/protected');
  });

  it('should allow access when session exists and profile name differs from email', async () => {
    const session = createMockSession('user-1', 'different@example.com');
    mockSupabase.setSession(session);
    mockSupabase.setUserProfile({
      name: 'Complete User',
      is_admin: false,
    } as any);
    (mockSupabase.userProfileResource as any)._setValue({
      name: 'Complete User',
      is_admin: false,
    });
    const router = TestBed.inject(Router);
    await router.navigate(['protected']);
    expect(router.url).toBe('/protected');
  });

  it('should redirect to /profile/config when profile name equals email', async () => {
    const session = createMockSession('user-1', 'test@example.com');
    mockSupabase.setSession(session);
    mockSupabase.setUserProfile({
      name: 'test@example.com',
      is_admin: false,
    } as any);
    (mockSupabase.userProfileResource as any)._setValue({
      name: 'test@example.com',
      is_admin: false,
    });
    const router = TestBed.inject(Router);
    await router.navigate(['protected']);
    expect(router.url).toBe('/profile/config');
  });

  it('should allow /profile/config route when profile name equals email (name was just updated)', async () => {
    const session = createMockSession('user-1', 'test@example.com');
    mockSupabase.setSession(session);
    const router = TestBed.inject(Router);
    await router.navigate(['profile/config']);
    expect(router.url).toBe('/profile/config');
  });

  it('should reload profile resource when name differs from email on config route', async () => {
    const session = createMockSession('user-1', 'test@example.com');
    mockSupabase.setSession(session);
    const reloadSpy = vi.fn();
    (mockSupabase.userProfileResource as any).reload = reloadSpy;

    const mockClient = (mockSupabase as any).client;
    const originalFrom = mockClient.from;
    mockClient.from = (table: string) => {
      if (table === 'user_profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () =>
                Promise.resolve({
                  data: { name: 'Updated Name' },
                  error: null,
                }),
            }),
          }),
        };
      }
      return originalFrom.call(mockClient, table);
    };

    const router = TestBed.inject(Router);
    await router.navigate(['profile/config']);
    expect(reloadSpy).toHaveBeenCalled();
  });

  it('should use cached profile from localStorage without waiting for hanging network when online (lie-fi)', async () => {
    const session = createMockSession('user-liefi', 'climber@example.com');
    mockSupabase.setSession(session);
    mockSupabase.setOnline(true);
    localStorage.setItem(
      'cached_user_profile_user-liefi_v1',
      JSON.stringify({ name: 'Climber Pro' }),
    );

    const mockClient = (mockSupabase as any).client;
    const fromSpy = vi.spyOn(mockClient, 'from');

    const router = TestBed.inject(Router);
    await router.navigate(['protected']);
    expect(router.url).toBe('/protected');
    expect(fromSpy).not.toHaveBeenCalled();
    localStorage.removeItem('cached_user_profile_user-liefi_v1');
  });

  it('should return true on server platform', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'protected',
            canMatch: [authGuard],
            component: { template: '' } as any,
          },
        ]),
        { provide: SupabaseService, useClass: MockSupabaseService },
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: IS_BROWSER, useValue: false },
      ],
    });
    const router = TestBed.inject(Router);
    await router.navigate(['protected']);
    expect(router.url).toBe('/protected');
  });
});

describe('noAuthGuard', () => {
  let mockSupabase: MockSupabaseService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'login',
            canMatch: [noAuthGuard],
            component: { template: '' } as any,
          },
          {
            path: 'home',
            component: { template: '' } as any,
          },
        ]),
        { provide: SupabaseService, useClass: MockSupabaseService },
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
      ],
    });
    mockSupabase = TestBed.inject(
      SupabaseService,
    ) as unknown as MockSupabaseService;
  });

  it('should allow unauthenticated users', async () => {
    mockSupabase.setSession(null);
    const router = TestBed.inject(Router);
    await router.navigate(['login']);
    expect(router.url).toBe('/login');
  });

  it('should redirect authenticated users to /home', async () => {
    mockSupabase.setSession(createMockSession());
    const router = TestBed.inject(Router);
    await router.navigate(['login']);
    expect(router.url).toBe('/home');
  });

  it('should allow authenticated users during password recovery', async () => {
    mockSupabase.setSession(createMockSession());
    const router = TestBed.inject(Router);
    await router.navigate(['login'], { queryParams: { type: 'recovery' } });
    expect(router.url).toBe('/login?type=recovery');
  });
});

describe('rootRedirectGuard', () => {
  let mockSupabase: MockSupabaseService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: '',
            canActivate: [rootRedirectGuard],
            component: { template: '' } as any,
          },
          {
            path: 'home',
            component: { template: '' } as any,
          },
          {
            path: 'info',
            component: { template: '' } as any,
          },
          {
            path: 'login',
            component: { template: '' } as any,
          },
        ]),
        { provide: SupabaseService, useClass: MockSupabaseService },
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
      ],
    });
    mockSupabase = TestBed.inject(
      SupabaseService,
    ) as unknown as MockSupabaseService;
  });

  it('should redirect authenticated users to /home', async () => {
    mockSupabase.setSession(createMockSession());
    const router = TestBed.inject(Router);
    await router.navigate(['']);
    expect(router.url).toBe('/home');
  });

  it('should redirect unauthenticated users to /info', async () => {
    mockSupabase.setSession(null);
    const router = TestBed.inject(Router);
    await router.navigate(['']);
    expect(router.url).toBe('/info');
  });

  it('should forward Supabase auth callback errors in hash to /login', async () => {
    mockSupabase.setSession(null);
    window.history.replaceState(
      {},
      '',
      '/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    );
    try {
      const router = TestBed.inject(Router);
      await router.navigate(['']);
      expect(router.url).toContain('/login?');
      expect(router.url).toContain('error_code=otp_expired');
      expect(router.url).toContain('error=access_denied');
    } finally {
      window.history.replaceState({}, '', '/');
    }
  });

  it('should allow SSR rendering on server without redirecting to /info', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: '',
            pathMatch: 'full',
            canActivate: [rootRedirectGuard],
            component: { template: '' } as any,
          },
          {
            path: 'info',
            component: { template: '' } as any,
          },
        ]),
        { provide: SupabaseService, useClass: MockSupabaseService },
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: IS_BROWSER, useValue: false },
      ],
    });
    const router = TestBed.inject(Router);
    await router.navigate(['']);
    expect(router.url).toBe('/');
  });
});

describe('adminGuard', () => {
  let mockSupabase: MockSupabaseService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'admin',
            canMatch: [adminGuard],
            component: { template: '' } as any,
          },
          {
            path: 'login',
            component: { template: '' } as any,
          },
          {
            path: 'info',
            component: { template: '' } as any,
          },
          {
            path: 'page-not-found',
            component: { template: '' } as any,
          },
        ]),
        { provide: SupabaseService, useClass: MockSupabaseService },
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
      ],
    });
    mockSupabase = TestBed.inject(
      SupabaseService,
    ) as unknown as MockSupabaseService;
  });

  it('should redirect to /login when no session', async () => {
    mockSupabase.setSession(null);
    const router = TestBed.inject(Router);
    await router.navigate(['admin']);
    expect(router.url).toBe('/login');
  });

  it('should redirect to /info when offline and no session', async () => {
    mockSupabase.setSession(null);
    mockSupabase.setOnline(false);
    const router = TestBed.inject(Router);
    await router.navigate(['admin']);
    expect(router.url).toBe('/info');
  });

  it('should allow admin users', async () => {
    mockSupabase.setSession(createMockSession());
    (mockSupabase.userProfileResource as any)._setValue({
      name: 'Admin',
      is_admin: true,
    });
    const router = TestBed.inject(Router);
    await router.navigate(['admin']);
    expect(router.url).toBe('/admin');
  });

  it('should redirect non-admin to /page-not-found', async () => {
    mockSupabase.setSession(createMockSession());
    (mockSupabase.userProfileResource as any)._setValue({
      name: 'User',
      is_admin: false,
    });
    const router = TestBed.inject(Router);
    await router.navigate(['admin']);
    expect(router.url).toBe('/page-not-found');
  });

  it('should redirect when profile is undefined (timeout)', async () => {
    mockSupabase.setSession(createMockSession());
    (mockSupabase.userProfileResource as any)._setValue(undefined);
    const router = TestBed.inject(Router);
    await router.navigate(['admin']);
    expect(router.url).toBe('/page-not-found');
  });

  it('should return true on server platform', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'admin',
            canMatch: [adminGuard],
            component: { template: '' } as any,
          },
        ]),
        { provide: SupabaseService, useClass: MockSupabaseService },
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: IS_BROWSER, useValue: false },
      ],
    });
    const router = TestBed.inject(Router);
    await router.navigate(['admin']);
    expect(router.url).toBe('/admin');
  });
});

describe('areaAdminGuard', () => {
  let mockSupabase: MockSupabaseService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'area-admin',
            canMatch: [areaAdminGuard],
            component: { template: '' } as any,
          },
          {
            path: 'login',
            component: { template: '' } as any,
          },
          {
            path: 'page-not-found',
            component: { template: '' } as any,
          },
        ]),
        { provide: SupabaseService, useClass: MockSupabaseService },
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
      ],
    });
    mockSupabase = TestBed.inject(
      SupabaseService,
    ) as unknown as MockSupabaseService;
  });

  it('should redirect to /login when no session', async () => {
    mockSupabase.setSession(null);
    const router = TestBed.inject(Router);
    await router.navigate(['area-admin']);
    expect(router.url).toBe('/login');
  });

  it('should allow admin users', async () => {
    mockSupabase.setSession(createMockSession());
    (mockSupabase.userProfileResource as any)._setValue({
      name: 'Admin',
      is_admin: true,
    });
    const router = TestBed.inject(Router);
    await router.navigate(['area-admin']);
    expect(router.url).toBe('/area-admin');
  });

  it('should allow area admin users with admin areas', async () => {
    mockSupabase.setSession(createMockSession());
    (mockSupabase.userProfileResource as any)._setValue({
      name: 'User',
      is_admin: false,
    });
    (mockSupabase.adminAreasResource as any)._setValue([1, 2, 3]);
    const router = TestBed.inject(Router);
    await router.navigate(['area-admin']);
    expect(router.url).toBe('/area-admin');
  });

  it('should redirect non-admin without areas to /page-not-found', async () => {
    mockSupabase.setSession(createMockSession());
    (mockSupabase.userProfileResource as any)._setValue({
      name: 'User',
      is_admin: false,
    });
    (mockSupabase.adminAreasResource as any)._setValue([]);
    const router = TestBed.inject(Router);
    await router.navigate(['area-admin']);
    expect(router.url).toBe('/page-not-found');
  });

  it('should redirect when profile is undefined (timeout)', async () => {
    mockSupabase.setSession(createMockSession());
    (mockSupabase.userProfileResource as any)._setValue(undefined);
    const router = TestBed.inject(Router);
    await router.navigate(['area-admin']);
    expect(router.url).toBe('/page-not-found');
  });

  it('should redirect when admin areas is undefined (timeout)', async () => {
    mockSupabase.setSession(createMockSession());
    (mockSupabase.userProfileResource as any)._setValue({
      name: 'User',
      is_admin: false,
    });
    (mockSupabase.adminAreasResource as any)._setValue(undefined);
    const router = TestBed.inject(Router);
    await router.navigate(['area-admin']);
    expect(router.url).toBe('/page-not-found');
  });

  it('should return true on server platform', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'area-admin',
            canMatch: [areaAdminGuard],
            component: { template: '' } as any,
          },
        ]),
        { provide: SupabaseService, useClass: MockSupabaseService },
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: IS_BROWSER, useValue: false },
      ],
    });
    const router = TestBed.inject(Router);
    await router.navigate(['area-admin']);
    expect(router.url).toBe('/area-admin');
  });
});

describe('indoorAdminGuard', () => {
  let mockSupabase: MockSupabaseService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'indoor-admin',
            canMatch: [indoorAdminGuard],
            component: { template: '' } as any,
          },
          {
            path: 'login',
            component: { template: '' } as any,
          },
          {
            path: 'page-not-found',
            component: { template: '' } as any,
          },
        ]),
        { provide: SupabaseService, useClass: MockSupabaseService },
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
      ],
    });
    mockSupabase = TestBed.inject(
      SupabaseService,
    ) as unknown as MockSupabaseService;
  });

  it('should redirect to /login when no session', async () => {
    mockSupabase.setSession(null);
    const router = TestBed.inject(Router);
    await router.navigate(['indoor-admin']);
    expect(router.url).toBe('/login');
  });

  it('should allow access for admin user', async () => {
    mockSupabase.setSession(createMockSession());
    (mockSupabase.userProfileResource as any)._setValue({
      name: 'Admin',
      is_admin: true,
    });
    const router = TestBed.inject(Router);
    await router.navigate(['indoor-admin']);
    expect(router.url).toBe('/indoor-admin');
  });

  it('should allow access for indoor admin user', async () => {
    mockSupabase.setSession(createMockSession());
    (mockSupabase.userProfileResource as any)._setValue({
      name: 'Indoor Admin',
      is_admin: false,
    });
    (mockSupabase.adminIndoorCentersResource as any)._setValue(['center-1']);
    const router = TestBed.inject(Router);
    await router.navigate(['indoor-admin']);
    expect(router.url).toBe('/indoor-admin');
  });

  it('should redirect non-indoor-admin to /page-not-found', async () => {
    mockSupabase.setSession(createMockSession());
    (mockSupabase.userProfileResource as any)._setValue({
      name: 'User',
      is_admin: false,
    });
    (mockSupabase.adminIndoorCentersResource as any)._setValue([]);
    const router = TestBed.inject(Router);
    await router.navigate(['indoor-admin']);
    expect(router.url).toBe('/page-not-found');
  });
});

describe('routesetterGuard', () => {
  let mockSupabase: MockSupabaseService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'routesetting-route',
            canMatch: [routesetterGuard],
            component: { template: '' } as any,
          },
          {
            path: 'login',
            component: { template: '' } as any,
          },
          {
            path: 'page-not-found',
            component: { template: '' } as any,
          },
        ]),
        { provide: SupabaseService, useClass: MockSupabaseService },
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
      ],
    });
    mockSupabase = TestBed.inject(
      SupabaseService,
    ) as unknown as MockSupabaseService;
  });

  it('should redirect to /login when no session', async () => {
    mockSupabase.setSession(null);
    const router = TestBed.inject(Router);
    await router.navigate(['routesetting-route']);
    expect(router.url).toBe('/login');
  });

  it('should allow access for admin user', async () => {
    mockSupabase.setSession(createMockSession());
    (mockSupabase.userProfileResource as any)._setValue({
      name: 'Admin',
      is_admin: true,
    });
    const router = TestBed.inject(Router);
    await router.navigate(['routesetting-route']);
    expect(router.url).toBe('/routesetting-route');
  });

  it('should allow access for routesetter user', async () => {
    mockSupabase.setSession(createMockSession());
    (mockSupabase.userProfileResource as any)._setValue({
      name: 'Setter',
      is_admin: false,
    });
    (mockSupabase.routesetterIndoorCentersResource as any)._setValue([
      'center-1',
    ]);
    const router = TestBed.inject(Router);
    await router.navigate(['routesetting-route']);
    expect(router.url).toBe('/routesetting-route');
  });

  it('should redirect non-routesetter to /page-not-found', async () => {
    mockSupabase.setSession(createMockSession());
    (mockSupabase.userProfileResource as any)._setValue({
      name: 'User',
      is_admin: false,
    });
    (mockSupabase.routesetterIndoorCentersResource as any)._setValue([]);
    const router = TestBed.inject(Router);
    await router.navigate(['routesetting-route']);
    expect(router.url).toBe('/page-not-found');
  });
});
