import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TuiDialogService } from '@taiga-ui/core';

import { TranslateService, TranslateStore } from '@ngx-translate/core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IS_BROWSER } from '../app/is-browser';
import { MockSupabaseService } from '../testing/mock-supabase.service';
import { AscentsService } from './ascents.service';
import { AuthStateService } from './auth-state.service';
import { CacheService } from './cache.service';
import { EquipperService } from './equipper.service';
import { FavoritesDataService } from './favorites-data.service';
import { IndoorCentersDataService } from './indoor-centers-data.service';
import { IndoorDataService } from './indoor-data.service';
import { IndoorService } from './indoor.service';
import { SupabaseService } from './supabase.service';

import { ToastService } from './toast.service';

const MOCK_TRANSLATE = {
  instant: (k: string) => k,
  get: (k: string) => k,
  onTranslationChange: {
    subscribe: () => ({
      unsubscribe: () => {
        /* noop */
      },
    }),
  },
};

function createMockToast() {
  return {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    showWithUndo: vi.fn(),
    showLoader: vi.fn(() => ({ next: vi.fn(), complete: vi.fn() })),
  };
}

describe('IndoorService - Admin Requests', () => {
  let service: IndoorService;
  let mockSupabase: MockSupabaseService;
  let mockToast: ReturnType<typeof createMockToast>;

  beforeEach(() => {
    mockSupabase = new MockSupabaseService();
    mockToast = createMockToast();

    TestBed.configureTestingModule({
      providers: [
        IndoorService,
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        { provide: SupabaseService, useValue: mockSupabase },
        {
          provide: AuthStateService,
          useValue: {
            userProfile: () => ({ id: 'u-1', name: 'User 1' }),
            isAdmin: () => true,
            canCreateIndoorInCenter: () => true,
            indoorAdminPermissions: () => ({}),
          },
        },
        {
          provide: CacheService,
          useValue: { get: vi.fn(), set: vi.fn(), remove: vi.fn() },
        },
        { provide: ToastService, useValue: mockToast },
        { provide: TuiDialogService, useValue: { open: vi.fn() } },
        { provide: TranslateService, useValue: MOCK_TRANSLATE },
        { provide: TranslateStore, useValue: {} },
        {
          provide: AscentsService,
          useValue: {
            refreshResources: vi.fn(),
            notifyAscentDeleted: vi.fn(),
            notifyAscentCreated: vi.fn(),
            uploadPhoto: vi.fn().mockResolvedValue(undefined),
            deletePhoto: vi.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: EquipperService,
          useValue: { equipperIndoorRoutesResource: { reload: vi.fn() } },
        },
        {
          provide: IndoorCentersDataService,
          useValue: {
            indoorRoutesReloadTick: { update: vi.fn() },
            indoorCentersResource: { update: vi.fn(), reload: vi.fn() },
          },
        },
        {
          provide: FavoritesDataService,
          useValue: {
            likedIndoorCentersResource: { reload: vi.fn(), update: vi.fn() },
          },
        },
        {
          provide: IndoorDataService,
          useValue: {
            indoorRouteDetailResource: { reload: vi.fn() },
            topoDetailResource: { reload: vi.fn(), update: vi.fn() },
            centerToposResource: { reload: vi.fn() },
            invalidateTopoCache: vi.fn(),
            syncRouteUpdate: vi.fn(),
            syncRouteDelete: vi.fn(),
          },
        },
      ],
    });

    service = TestBed.inject(IndoorService);
  });

  describe('requestIndoorCenterAdmin', () => {
    it('returns false on server platform', async () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          IndoorService,
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: IS_BROWSER, useValue: false },
          { provide: SupabaseService, useValue: mockSupabase },
          { provide: AuthStateService, useValue: { userProfile: () => null } },
          { provide: CacheService, useValue: { remove: vi.fn() } },
          { provide: ToastService, useValue: mockToast },
          { provide: TuiDialogService, useValue: { open: vi.fn() } },
          { provide: TranslateService, useValue: MOCK_TRANSLATE },
          { provide: TranslateStore, useValue: {} },
          { provide: AscentsService, useValue: {} },
          { provide: EquipperService, useValue: {} },
          { provide: IndoorCentersDataService, useValue: {} },
          { provide: IndoorDataService, useValue: {} },
        ],
      });
      const svc = TestBed.inject(IndoorService);
      expect(await svc.requestIndoorCenterAdmin('center-1')).toBe(false);
    });

    it('inserts a request when user is logged in and returns true', async () => {
      const spy = vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        insert: vi.fn().mockReturnValue(Promise.resolve({ error: null })),
      } as unknown as ReturnType<typeof mockSupabase.client.from>);

      const result = await service.requestIndoorCenterAdmin('center-1');
      expect(result).toBe(true);
      expect(spy).toHaveBeenCalledWith('indoor_center_admin_requests');
      expect(mockToast.success).toHaveBeenCalledWith(
        'admin.indoorAdminRequests.requestSent',
      );
    });

    it('handles unique violation error gracefully and returns true', async () => {
      vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        insert: vi
          .fn()
          .mockReturnValue(Promise.resolve({ error: { code: '23505' } })),
      } as unknown as ReturnType<typeof mockSupabase.client.from>);

      const result = await service.requestIndoorCenterAdmin('center-1');
      expect(result).toBe(true);
      expect(mockToast.info).toHaveBeenCalledWith(
        'admin.indoorAdminRequests.alreadyRequested',
      );
    });
  });

  describe('getIndoorCenterAdminRequests', () => {
    it('returns empty array on server platform', async () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          IndoorService,
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: IS_BROWSER, useValue: false },
          { provide: SupabaseService, useValue: mockSupabase },
          { provide: AuthStateService, useValue: {} },
          { provide: CacheService, useValue: {} },
          { provide: ToastService, useValue: mockToast },
          { provide: TuiDialogService, useValue: {} },
          { provide: TranslateService, useValue: MOCK_TRANSLATE },
          { provide: TranslateStore, useValue: {} },
          { provide: AscentsService, useValue: {} },
          { provide: EquipperService, useValue: {} },
          { provide: IndoorCentersDataService, useValue: {} },
          { provide: IndoorDataService, useValue: {} },
        ],
      });
      const svc = TestBed.inject(IndoorService);
      expect(await svc.getIndoorCenterAdminRequests()).toEqual([]);
    });

    it('fetches requests ordered by created_at DESC', async () => {
      const mockData = [
        {
          id: 'req-1',
          created_at: '2026-09-16T12:00:00Z',
          center: { id: 'c-1', name: 'Climb Gym', slug: 'climb-gym' },
          user: { id: 'u-1', name: 'User 1', avatar: null },
        },
      ];

      vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        select: vi.fn().mockReturnValue({
          order: vi
            .fn()
            .mockReturnValue(Promise.resolve({ data: mockData, error: null })),
        }),
      } as unknown as ReturnType<typeof mockSupabase.client.from>);

      const res = await service.getIndoorCenterAdminRequests();
      expect(res).toEqual(mockData);
    });
  });

  describe('approveIndoorCenterAdminRequest', () => {
    it('inserts into indoor_center_admins and deletes the request', async () => {
      let insertCalled = false;
      let deleteCalled = false;

      vi.spyOn(mockSupabase.client, 'from').mockImplementation(
        (table: string) => {
          if (table === 'indoor_center_admins') {
            return {
              insert: vi.fn().mockImplementation(() => {
                insertCalled = true;
                return Promise.resolve({ error: null });
              }),
            } as unknown as ReturnType<typeof mockSupabase.client.from>;
          }
          if (table === 'indoor_center_admin_requests') {
            return {
              delete: vi.fn().mockReturnValue({
                eq: vi.fn().mockImplementation(() => {
                  deleteCalled = true;
                  return Promise.resolve({ error: null });
                }),
              }),
            } as unknown as ReturnType<typeof mockSupabase.client.from>;
          }
          return {} as unknown as ReturnType<typeof mockSupabase.client.from>;
        },
      );

      const result = await service.approveIndoorCenterAdminRequest(
        'req-1',
        'center-1',
        'u-1',
      );
      expect(result).toBe(true);
      expect(insertCalled).toBe(true);
      expect(deleteCalled).toBe(true);
      expect(mockToast.success).toHaveBeenCalledWith(
        'admin.indoorAdminRequests.requestApproved',
      );
    });
  });

  describe('rejectIndoorCenterAdminRequest', () => {
    it('deletes the request and notifies success', async () => {
      let deleteCalled = false;

      vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        delete: vi.fn().mockReturnValue({
          eq: vi.fn().mockImplementation(() => {
            deleteCalled = true;
            return Promise.resolve({ error: null });
          }),
        }),
      } as unknown as ReturnType<typeof mockSupabase.client.from>);

      const result = await service.rejectIndoorCenterAdminRequest('req-1');
      expect(result).toBe(true);
      expect(deleteCalled).toBe(true);
      expect(mockToast.success).toHaveBeenCalledWith(
        'admin.indoorAdminRequests.requestRejected',
      );
    });
  });

  describe('requestIndoorCenterRoutesetter', () => {
    it('returns false if user is not logged in', async () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          IndoorService,
          { provide: PLATFORM_ID, useValue: 'browser' },
          { provide: IS_BROWSER, useValue: true },
          { provide: SupabaseService, useValue: mockSupabase },
          {
            provide: AuthStateService,
            useValue: { userProfile: () => null },
          },
          { provide: CacheService, useValue: {} },
          { provide: ToastService, useValue: mockToast },
          { provide: TuiDialogService, useValue: {} },
          { provide: TranslateService, useValue: MOCK_TRANSLATE },
          { provide: TranslateStore, useValue: {} },
          { provide: AscentsService, useValue: {} },
          { provide: EquipperService, useValue: {} },
          { provide: IndoorCentersDataService, useValue: {} },
          { provide: IndoorDataService, useValue: {} },
        ],
      });
      const svc = TestBed.inject(IndoorService);
      expect(await svc.requestIndoorCenterRoutesetter('center-1')).toBe(false);
    });

    it('inserts a request when user is logged in and returns true', async () => {
      const spy = vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        insert: vi.fn().mockReturnValue(Promise.resolve({ error: null })),
      } as unknown as ReturnType<typeof mockSupabase.client.from>);

      const result = await service.requestIndoorCenterRoutesetter('center-1');
      expect(result).toBe(true);
      expect(spy).toHaveBeenCalledWith('indoor_center_routesetter_requests');
      expect(mockToast.success).toHaveBeenCalledWith(
        'admin.routesetterRequests.requestSent',
      );
    });

    it('handles unique violation error gracefully and returns true', async () => {
      vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        insert: vi
          .fn()
          .mockReturnValue(Promise.resolve({ error: { code: '23505' } })),
      } as unknown as ReturnType<typeof mockSupabase.client.from>);

      const result = await service.requestIndoorCenterRoutesetter('center-1');
      expect(result).toBe(true);
      expect(mockToast.info).toHaveBeenCalledWith(
        'admin.routesetterRequests.alreadyRequested',
      );
    });
  });

  describe('getIndoorCenterRoutesetterRequests', () => {
    it('returns empty array on server platform', async () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          IndoorService,
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: IS_BROWSER, useValue: false },
          { provide: SupabaseService, useValue: mockSupabase },
          { provide: AuthStateService, useValue: {} },
          { provide: CacheService, useValue: {} },
          { provide: ToastService, useValue: mockToast },
          { provide: TuiDialogService, useValue: {} },
          { provide: TranslateService, useValue: MOCK_TRANSLATE },
          { provide: TranslateStore, useValue: {} },
          { provide: AscentsService, useValue: {} },
          { provide: EquipperService, useValue: {} },
          { provide: IndoorCentersDataService, useValue: {} },
          { provide: IndoorDataService, useValue: {} },
        ],
      });
      const svc = TestBed.inject(IndoorService);
      expect(await svc.getIndoorCenterRoutesetterRequests()).toEqual([]);
    });

    it('fetches requests ordered by created_at DESC', async () => {
      const mockData = [
        {
          id: 'req-1',
          created_at: '2026-09-16T12:00:00Z',
          center: { id: 'c-1', name: 'Climb Gym', slug: 'climb-gym' },
          user: { id: 'u-1', name: 'User 1', avatar: null },
        },
      ];

      vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        select: vi.fn().mockReturnValue({
          order: vi
            .fn()
            .mockReturnValue(Promise.resolve({ data: mockData, error: null })),
        }),
      } as unknown as ReturnType<typeof mockSupabase.client.from>);

      const res = await service.getIndoorCenterRoutesetterRequests();
      expect(res).toEqual(mockData);
    });

    it('filters by centerId when provided', async () => {
      const mockData = [
        {
          id: 'req-1',
          created_at: '2026-09-16T12:00:00Z',
          center: { id: 'c-1', name: 'Climb Gym', slug: 'climb-gym' },
          user: { id: 'u-1', name: 'User 1', avatar: null },
        },
      ];

      const eqSpy = vi
        .fn()
        .mockReturnValue(Promise.resolve({ data: mockData, error: null }));

      vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        select: vi.fn().mockReturnValue({
          order: vi.fn().mockReturnValue({
            eq: eqSpy,
          }),
        }),
      } as unknown as ReturnType<typeof mockSupabase.client.from>);

      const res = await service.getIndoorCenterRoutesetterRequests('c-1');
      expect(res).toEqual(mockData);
      expect(eqSpy).toHaveBeenCalledWith('center_id', 'c-1');
    });
  });

  describe('approveIndoorCenterRoutesetterRequest', () => {
    it('inserts into indoor_center_routesetters and deletes the request', async () => {
      let insertCalled = false;
      let deleteCalled = false;

      vi.spyOn(mockSupabase.client, 'from').mockImplementation(
        (table: string) => {
          if (table === 'indoor_center_routesetters') {
            return {
              insert: vi.fn().mockImplementation(() => {
                insertCalled = true;
                return Promise.resolve({ error: null });
              }),
            } as unknown as ReturnType<typeof mockSupabase.client.from>;
          }
          if (table === 'indoor_center_routesetter_requests') {
            return {
              delete: vi.fn().mockReturnValue({
                eq: vi.fn().mockImplementation(() => {
                  deleteCalled = true;
                  return Promise.resolve({ error: null });
                }),
              }),
            } as unknown as ReturnType<typeof mockSupabase.client.from>;
          }
          return {} as unknown as ReturnType<typeof mockSupabase.client.from>;
        },
      );

      const result = await service.approveIndoorCenterRoutesetterRequest(
        'req-1',
        'center-1',
        'u-1',
      );
      expect(result).toBe(true);
      expect(insertCalled).toBe(true);
      expect(deleteCalled).toBe(true);
      expect(mockToast.success).toHaveBeenCalledWith(
        'admin.routesetterRequests.requestApproved',
      );
    });
  });

  describe('rejectIndoorCenterRoutesetterRequest', () => {
    it('deletes the request and notifies success', async () => {
      let deleteCalled = false;

      vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        delete: vi.fn().mockReturnValue({
          eq: vi.fn().mockImplementation(() => {
            deleteCalled = true;
            return Promise.resolve({ error: null });
          }),
        }),
      } as unknown as ReturnType<typeof mockSupabase.client.from>);

      const result =
        await service.rejectIndoorCenterRoutesetterRequest('req-1');
      expect(result).toBe(true);
      expect(deleteCalled).toBe(true);
      expect(mockToast.success).toHaveBeenCalledWith(
        'admin.routesetterRequests.requestRejected',
      );
    });
  });

  describe('toggleIndoorCenterLike', () => {
    it('returns null on server platform', async () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          IndoorService,
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: IS_BROWSER, useValue: false },
          { provide: SupabaseService, useValue: mockSupabase },
          {
            provide: AuthStateService,
            useValue: { userProfile: vi.fn(() => ({ id: 'u-1' })) },
          },
          { provide: CacheService, useValue: { remove: vi.fn() } },
          { provide: ToastService, useValue: mockToast },
          { provide: TuiDialogService, useValue: { open: vi.fn() } },
          { provide: TranslateService, useValue: MOCK_TRANSLATE },
          { provide: TranslateStore, useValue: {} },
        ],
      });
      const svc = TestBed.inject(IndoorService);
      expect(await svc.toggleIndoorCenterLike('center-1')).toBeNull();
    });

    it('returns null when there is no active session', async () => {
      const rpcSpy = vi.spyOn(mockSupabase.client, 'rpc');
      expect(await service.toggleIndoorCenterLike('center-1')).toBeNull();
      expect(rpcSpy).not.toHaveBeenCalled();
    });

    it('toggles like successfully via RPC on browser', async () => {
      vi.spyOn(mockSupabase.client.auth, 'getSession').mockResolvedValue({
        data: { session: { user: { id: 'u-1' } } },
        error: null,
      } as never);
      vi.spyOn(mockSupabase.client, 'rpc').mockResolvedValue({
        data: true,
        error: null,
      } as never);

      const result = await service.toggleIndoorCenterLike('center-1');
      expect(result).toBe(true);
      expect(mockToast.success).toHaveBeenCalledWith(
        'messages.toasts.favoriteAdded',
      );
    });

    it('unlikes successfully and shows undo toast on browser', async () => {
      vi.spyOn(mockSupabase.client.auth, 'getSession').mockResolvedValue({
        data: { session: { user: { id: 'u-1' } } },
        error: null,
      } as never);
      vi.spyOn(mockSupabase.client, 'rpc').mockResolvedValue({
        data: false,
        error: null,
      } as never);

      const result = await service.toggleIndoorCenterLike('center-1');
      expect(result).toBe(false);
      expect(mockToast.showWithUndo).toHaveBeenCalledWith(
        'messages.toasts.favoriteRemoved',
        expect.any(Function),
      );
    });

    it('ignores concurrent toggle calls for the same centerId', async () => {
      vi.spyOn(mockSupabase.client.auth, 'getSession').mockResolvedValue({
        data: { session: { user: { id: 'u-1' } } },
        error: null,
      } as never);
      let resolveRpc!: (value: unknown) => void;
      const rpcSpy = vi.spyOn(mockSupabase.client, 'rpc').mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveRpc = resolve;
          }) as never,
      );

      const first = service.toggleIndoorCenterLike('center-1');
      const second = await service.toggleIndoorCenterLike('center-1');
      expect(second).toBeNull();

      await vi.waitFor(() => expect(resolveRpc).toBeTypeOf('function'));
      resolveRpc({ data: true, error: null });
      expect(await first).toBe(true);
      expect(rpcSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('uploadPhoto and deletePhoto', () => {
    it('calls ascentsService.uploadPhoto with isIndoor=true and reloads resources', async () => {
      const ascentsService = TestBed.inject(AscentsService);
      const equipperService = TestBed.inject(EquipperService);
      const indoorCentersData = TestBed.inject(IndoorCentersDataService);
      const dummyFile = new File(['dummy'], 'photo.jpg', {
        type: 'image/jpeg',
      });

      await service.uploadPhoto('ascent-uuid-1', dummyFile);

      expect(ascentsService.uploadPhoto).toHaveBeenCalledWith(
        'ascent-uuid-1',
        dummyFile,
        true,
      );
      expect(
        equipperService.equipperIndoorRoutesResource.reload,
      ).toHaveBeenCalled();
      expect(
        indoorCentersData.indoorRoutesReloadTick.update,
      ).toHaveBeenCalled();
    });

    it('calls ascentsService.deletePhoto with isIndoor=true and reloads resources', async () => {
      const ascentsService = TestBed.inject(AscentsService);
      const equipperService = TestBed.inject(EquipperService);
      const indoorCentersData = TestBed.inject(IndoorCentersDataService);

      await service.deletePhoto('ascent-uuid-1');

      expect(ascentsService.deletePhoto).toHaveBeenCalledWith(
        'ascent-uuid-1',
        true,
      );
      expect(
        equipperService.equipperIndoorRoutesResource.reload,
      ).toHaveBeenCalled();
      expect(
        indoorCentersData.indoorRoutesReloadTick.update,
      ).toHaveBeenCalled();
    });
  });

  describe('updateRoute', () => {
    it('updates route in supabase and syncs indoor data resources', async () => {
      const indoorData = TestBed.inject(IndoorDataService);
      const equipperService = TestBed.inject(EquipperService);
      const indoorCentersData = TestBed.inject(IndoorCentersDataService);

      vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      } as unknown as ReturnType<typeof mockSupabase.client.from>);

      const result = await service.updateRoute('route-1', {
        name: 'New Route Name',
        color: '#3B82F6',
        grade: 17,
      });

      expect(result).toBe(true);
      expect(indoorData.syncRouteUpdate).toHaveBeenCalledWith('route-1', {
        name: 'New Route Name',
        color: '#3B82F6',
        grade: 17,
      });
      expect(
        equipperService.equipperIndoorRoutesResource.reload,
      ).toHaveBeenCalled();
      expect(
        indoorCentersData.indoorRoutesReloadTick.update,
      ).toHaveBeenCalled();
    });
  });

  describe('deleteRoute', () => {
    it('removes the route from its topos before deleting it and invalidates caches', async () => {
      const indoorData = TestBed.inject(IndoorDataService);
      const calls: string[] = [];
      const topoRouteSelectEq = vi.fn().mockResolvedValue({
        data: [{ topo_id: 'topo-1' }, { topo_id: 'topo-2' }],
        error: null,
      });
      const topoRouteDeleteEq = vi.fn().mockImplementation((_col, _val) => {
        calls.push('delete:indoor_topo_routes');
        return Promise.resolve({ error: null });
      });
      const routeDeleteEq = vi.fn().mockImplementation((_col, _val) => {
        calls.push('delete:indoor_routes');
        return Promise.resolve({ error: null });
      });

      vi.spyOn(mockSupabase.client, 'from').mockImplementation((table) => {
        if (table === 'indoor_topo_routes') {
          return {
            select: vi.fn().mockReturnValue({ eq: topoRouteSelectEq }),
            delete: vi.fn().mockReturnValue({ eq: topoRouteDeleteEq }),
          } as unknown as ReturnType<typeof mockSupabase.client.from>;
        }
        return {
          delete: vi.fn().mockReturnValue({ eq: routeDeleteEq }),
        } as unknown as ReturnType<typeof mockSupabase.client.from>;
      });

      await expect(service.deleteRoute('route-1')).resolves.toBe(true);

      expect(topoRouteSelectEq).toHaveBeenCalledWith('route_id', 'route-1');
      expect(topoRouteDeleteEq).toHaveBeenCalledWith('route_id', 'route-1');
      expect(routeDeleteEq).toHaveBeenCalledWith('id', 'route-1');
      expect(calls).toEqual([
        'delete:indoor_topo_routes',
        'delete:indoor_routes',
      ]);
      expect(indoorData.invalidateTopoCache).toHaveBeenCalledWith('topo-1');
      expect(indoorData.invalidateTopoCache).toHaveBeenCalledWith('topo-2');
      expect(indoorData.syncRouteDelete).toHaveBeenCalledWith('route-1');
      expect(mockToast.success).toHaveBeenCalledWith(
        'messages.toasts.routeDeleted',
      );
    });
  });

  describe('getCenterById', () => {
    it('queries indoor_centers by id and returns the center', async () => {
      const mockCenter = {
        id: 'center-123',
        name: 'Boulder Gym',
        permissions: {},
      };
      vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi
              .fn()
              .mockResolvedValue({ data: mockCenter, error: null }),
          }),
        }),
      } as unknown as ReturnType<typeof mockSupabase.client.from>);

      const result = await service.getCenterById('center-123');
      expect(result).toEqual(mockCenter as never);
    });
  });

  describe('openIndoorTopoForm', () => {
    it('passes center and centerId into the dialog context data', async () => {
      const dialogs = TestBed.inject(TuiDialogService);
      const mockCenter = {
        id: 'c-1',
        name: 'Climb Center',
        permissions: { can_create_routes: 'all' },
      };
      vi.spyOn(dialogs, 'open').mockReturnValue(of(true) as never);

      const result = await service.openIndoorTopoForm(
        'c-1',
        undefined,
        mockCenter as never,
      );
      expect(dialogs.open).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          data: expect.objectContaining({
            centerId: 'c-1',
            center: mockCenter,
            type: 'indoor',
          }),
        }),
      );
      expect(result).toBe(true);
    });
  });

  describe('ensureUserEquipper', () => {
    it('returns existing equipper when user is already linked', async () => {
      const existing = {
        id: 10,
        name: 'Alice',
        user_id: 'u-1',
        description: null,
        created_at: '2026-01-01',
      };
      vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi
              .fn()
              .mockResolvedValue({ data: existing, error: null }),
          }),
        }),
      } as unknown as ReturnType<typeof mockSupabase.client.from>);

      const result = await service.ensureUserEquipper('u-1', 'Alice');
      expect(result).toEqual(existing);
    });

    it('creates and links a new equipper when user has none', async () => {
      const created = {
        id: 25,
        name: 'Bob',
        user_id: 'u-2',
        description: null,
        created_at: '2026-01-01',
      };
      const insertSpy = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({ data: created, error: null }),
        }),
      });
      vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
        insert: insertSpy,
      } as unknown as ReturnType<typeof mockSupabase.client.from>);

      const result = await service.ensureUserEquipper('u-2', 'Bob');
      expect(insertSpy).toHaveBeenCalledWith({ name: 'Bob', user_id: 'u-2' });
      expect(result).toEqual(created);
    });

    it('retries with suffixed name on unique name collision', async () => {
      const created = {
        id: 26,
        name: 'Bob 2',
        user_id: 'u-3',
        description: null,
        created_at: '2026-01-01',
      };
      const insertSpy = vi
        .fn()
        .mockReturnValueOnce({
          select: vi.fn().mockReturnValue({
            single: vi
              .fn()
              .mockResolvedValue({ data: null, error: { code: '23505' } }),
          }),
        })
        .mockReturnValueOnce({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({ data: created, error: null }),
          }),
        });
      vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
        insert: insertSpy,
      } as unknown as ReturnType<typeof mockSupabase.client.from>);

      const result = await service.ensureUserEquipper('u-3', 'Bob');
      expect(insertSpy).toHaveBeenNthCalledWith(1, {
        name: 'Bob',
        user_id: 'u-3',
      });
      expect(insertSpy).toHaveBeenNthCalledWith(2, {
        name: 'Bob 2',
        user_id: 'u-3',
      });
      expect(result).toEqual(created);
    });
  });

  describe('setTopoLegacy', () => {
    it('marks topo and all related routes as legacy and can reverse it', async () => {
      const updateTopoEq = vi.fn().mockResolvedValue({ error: null });
      const updateTopo = vi.fn().mockReturnValue({ eq: updateTopoEq });
      const selectTopoRoutesEq = vi.fn().mockResolvedValue({
        data: [{ route_id: 'r-1' }, { route_id: 'r-2' }],
        error: null,
      });
      const updateDirectRoutesEq = vi.fn().mockResolvedValue({ error: null });
      const updateLinkedRoutesIn = vi.fn().mockResolvedValue({ error: null });
      const updateRoutes = vi.fn().mockReturnValue({
        eq: updateDirectRoutesEq,
        in: updateLinkedRoutesIn,
      });

      vi.spyOn(mockSupabase.client, 'from').mockImplementation((table) => {
        if (table === 'indoor_topos') {
          return { update: updateTopo } as unknown as ReturnType<
            typeof mockSupabase.client.from
          >;
        }
        if (table === 'indoor_topo_routes') {
          return {
            select: vi.fn().mockReturnValue({ eq: selectTopoRoutesEq }),
          } as unknown as ReturnType<typeof mockSupabase.client.from>;
        }
        return { update: updateRoutes } as unknown as ReturnType<
          typeof mockSupabase.client.from
        >;
      });

      await expect(service.setTopoLegacy('topo-1', true)).resolves.toBe(true);
      expect(updateTopo).toHaveBeenCalledWith({ legacy: true });
      expect(updateTopoEq).toHaveBeenCalledWith('id', 'topo-1');
      expect(updateRoutes).toHaveBeenCalledWith({ legacy: true });
      expect(updateDirectRoutesEq).toHaveBeenCalledWith('topo_id', 'topo-1');
      expect(updateLinkedRoutesIn).toHaveBeenCalledWith('id', ['r-1', 'r-2']);

      await expect(service.setTopoLegacy('topo-1', false)).resolves.toBe(true);
      expect(updateTopo).toHaveBeenLastCalledWith({ legacy: false });
      expect(updateRoutes).toHaveBeenLastCalledWith({ legacy: false });
    });
  });

  describe('submitRouteValidation', () => {
    function mockValidationTables() {
      const feedbackUpsert = vi.fn().mockResolvedValue({ error: null });
      const ascentInsert = vi.fn().mockResolvedValue({ error: null });
      const rpc = vi.fn().mockResolvedValue({ data: 1, error: null });
      (mockSupabase as unknown as { authUserId: () => string }).authUserId =
        () => 'user-1';
      (mockSupabase.client as unknown as { rpc: typeof rpc }).rpc = rpc;
      vi.spyOn(mockSupabase.client, 'from').mockImplementation((table) => {
        if (table === 'indoor_route_validation_feedback') {
          return { upsert: feedbackUpsert } as unknown as ReturnType<
            typeof mockSupabase.client.from
          >;
        }
        return { insert: ascentInsert } as unknown as ReturnType<
          typeof mockSupabase.client.from
        >;
      });
      return { feedbackUpsert, ascentInsert, rpc };
    }

    it('stores only grade and result, and attempt is not a sent ascent', async () => {
      const { feedbackUpsert, ascentInsert } = mockValidationTables();

      await service.submitRouteValidation({
        routeId: 'route-1',
        topoId: 'topo-1',
        perceivedGrade: 18,
        sendStyle: 'attempt',
        generatorVersion: 'v3',
        editRatio: 0,
      });

      expect(feedbackUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          route_id: 'route-1',
          feasibility: null,
          perceived_grade: 18,
          send_style: 'attempt',
        }),
        { onConflict: 'route_id,user_id' },
      );
      expect(ascentInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          route_id: 'route-1',
          type: 'attempt',
          grade: 18,
          attempts: 1,
        }),
      );
    });

    it('registers onsight/flash/redpoint ascents with the indicated grade', async () => {
      const { ascentInsert } = mockValidationTables();

      await service.submitRouteValidation({
        routeId: 'route-1',
        topoId: null,
        perceivedGrade: 14,
        sendStyle: 'os',
      });

      expect(ascentInsert).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'os', grade: 14, attempts: 1 }),
      );
    });
  });
});
