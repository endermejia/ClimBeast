import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TranslateService, TranslateStore } from '@ngx-translate/core';

import { describe, it, expect, vi, beforeEach } from 'vitest';

import { IS_BROWSER } from '../app/is-browser';
import { MockSupabaseService } from '../testing/mock-supabase.service';
import { AppNotificationsService } from './app-notifications.service';
import { AscentsService } from './ascents.service';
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
    warning: vi.fn(),
    showWithUndo: vi.fn(),
    showLoader: vi.fn(() => ({ next: vi.fn(), complete: vi.fn() })),
  };
}

function createMockNotifications() {
  return {
    createNotification: vi.fn().mockResolvedValue(undefined),
    createNotifications: vi.fn().mockResolvedValue(undefined),
  };
}

function createMockDialogs() {
  return {
    open: vi.fn(),
  };
}

describe('AscentsService', () => {
  let service: AscentsService;
  let mockSupabase: MockSupabaseService;
  let mockToast: ReturnType<typeof createMockToast>;
  let mockNotifications: ReturnType<typeof createMockNotifications>;

  beforeEach(() => {
    mockSupabase = new MockSupabaseService();
    mockSupabase.setSession({
      access_token: 'tok',
      refresh_token: 'ref',
      expires_in: 3600,
      expires_at: Date.now() + 3600000,
      token_type: 'bearer',
      user: { id: 'user-1', email: 'test@test.com' } as never,
    });
    mockToast = createMockToast();
    mockNotifications = createMockNotifications();

    TestBed.configureTestingModule({
      providers: [
        AscentsService,
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        { provide: SupabaseService, useValue: mockSupabase },
        { provide: ToastService, useValue: mockToast },
        { provide: AppNotificationsService, useValue: mockNotifications },
        { provide: 'TuiDialogService', useValue: createMockDialogs() },
        { provide: TranslateService, useValue: MOCK_TRANSLATE },
        { provide: TranslateStore, useValue: {} },
      ],
    });
    service = TestBed.inject(AscentsService);
  });

  describe('ascentInfo', () => {
    it('returns info for all ascent types', () => {
      const info = service.ascentInfo();
      expect(info.os).toBeDefined();
      expect(info.f).toBeDefined();
      expect(info.rp).toBeDefined();
      expect(info.attempt).toBeDefined();
      expect(info.default).toBeDefined();
    });

    it('each type has icon, background, backgroundSubtle', () => {
      const info = service.ascentInfo();
      for (const key of Object.keys(info)) {
        const entry = info[key as keyof typeof info];
        expect(entry.icon).toBeTruthy();
        expect(entry.background).toBeTruthy();
        expect(entry.backgroundSubtle).toBeTruthy();
      }
    });
  });

  describe('getAscentById', () => {
    it('returns null for invalid id', async () => {
      expect(await service.getAscentById(0)).toBeNull();
      expect(await service.getAscentById(-1)).toBeNull();
      expect(await service.getAscentById(NaN)).toBeNull();
    });
  });

  describe('getUserStats', () => {
    it('returns empty for empty userId', async () => {
      const result = await service.getUserStats('');
      expect(result).toEqual([]);
    });
  });

  describe('getUserAscentDates', () => {
    it('returns empty for empty userId', async () => {
      const result = await service.getUserAscentDates('');
      expect(result).toEqual([]);
    });
  });

  describe('getUserAscentsByMonth', () => {
    it('returns empty for empty userId', async () => {
      const result = await service.getUserAscentsByMonth('', 2024, 1);
      expect(result).toEqual([]);
    });
  });

  describe('toggleLike', () => {
    it('returns null on server platform', async () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          AscentsService,
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: IS_BROWSER, useValue: false },
          { provide: SupabaseService, useValue: mockSupabase },
          { provide: ToastService, useValue: mockToast },
          { provide: AppNotificationsService, useValue: mockNotifications },
          { provide: TranslateService, useValue: MOCK_TRANSLATE },
          { provide: TranslateStore, useValue: {} },
        ],
      });
      const serverService = TestBed.inject(AscentsService);
      expect(await serverService.toggleLike(1)).toBeNull();
    });
  });

  describe('getLikesInfo', () => {
    it('returns default on server platform', async () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          AscentsService,
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: IS_BROWSER, useValue: false },
          { provide: SupabaseService, useValue: mockSupabase },
          { provide: ToastService, useValue: mockToast },
          { provide: AppNotificationsService, useValue: mockNotifications },
          { provide: TranslateService, useValue: MOCK_TRANSLATE },
          { provide: TranslateStore, useValue: {} },
        ],
      });
      const serverService = TestBed.inject(AscentsService);
      const result = await serverService.getLikesInfo(1);
      expect(result).toEqual({ likes_count: 0, user_liked: false });
    });
  });

  describe('getCommentsCount', () => {
    it('returns 0 on server platform', async () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          AscentsService,
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: IS_BROWSER, useValue: false },
          { provide: SupabaseService, useValue: mockSupabase },
          { provide: ToastService, useValue: mockToast },
          { provide: AppNotificationsService, useValue: mockNotifications },
          { provide: TranslateService, useValue: MOCK_TRANSLATE },
          { provide: TranslateStore, useValue: {} },
        ],
      });
      const serverService = TestBed.inject(AscentsService);
      expect(await serverService.getCommentsCount(1)).toBe(0);
    });
  });

  describe('refreshComments', () => {
    it('emits ascent id to comments update signal', () => {
      service.refreshComments(42);
      expect(service.ascentCommentsUpdate()?.payload).toBe(42);
    });
  });

  describe('ascent lifecycle signals', () => {
    it('emits on ascentDeleted when notifyAscentDeleted is called', () => {
      service.notifyAscentDeleted(123);
      expect(service.ascentDeleted()?.payload).toBe(123);
    });

    it('emits on ascentUpdated when notifyAscentUpdated is called', () => {
      service.notifyAscentUpdated(123, { comment: 'Nice route' } as never);
      expect(service.ascentUpdated()?.payload).toEqual({
        id: 123,
        changes: { comment: 'Nice route' },
      });
    });

    it('emits on ascentCreated when notifyAscentCreated is called', () => {
      service.notifyAscentCreated();
      expect(service.ascentCreated()).not.toBeNull();
      expect(service.ascentCreated()?.payload).toBeUndefined();
    });
  });

  describe('refreshResources', () => {
    it('calls reload on resources', () => {
      const profileData = (
        service as unknown as {
          profileData: {
            userAscentsResource: { reload: () => void };
            userProjectsResource: { reload: () => void };
            userTotalAscentsCountResource: { reload: () => void };
          };
        }
      ).profileData;
      const outdoorData = (
        service as unknown as {
          outdoorData: {
            routeAscentsResource: { reload: () => void };
            routeDetailResource: { reload: () => void };
            topoDetailResource: { reload: () => void };
          };
        }
      ).outdoorData;
      const cragRoutesData = (
        service as unknown as {
          cragRoutesData: { cragRoutesResource: { reload: () => void } };
        }
      ).cragRoutesData;

      const userAscentsSpy = vi.spyOn(
        profileData.userAscentsResource,
        'reload',
      );
      const routeAscentsSpy = vi.spyOn(
        outdoorData.routeAscentsResource,
        'reload',
      );
      const routeDetailSpy = vi.spyOn(
        outdoorData.routeDetailResource,
        'reload',
      );
      const cragRoutesSpy = vi.spyOn(
        cragRoutesData.cragRoutesResource,
        'reload',
      );
      const topoDetailSpy = vi.spyOn(outdoorData.topoDetailResource, 'reload');
      const userProjectsSpy = vi.spyOn(
        profileData.userProjectsResource,
        'reload',
      );
      const userTotalAscentsCountSpy = vi.spyOn(
        profileData.userTotalAscentsCountResource,
        'reload',
      );

      service.refreshResources();

      expect(userAscentsSpy).toHaveBeenCalled();
      expect(routeAscentsSpy).toHaveBeenCalled();
      expect(routeDetailSpy).toHaveBeenCalled();
      expect(cragRoutesSpy).toHaveBeenCalled();
      expect(topoDetailSpy).toHaveBeenCalled();
      expect(userProjectsSpy).toHaveBeenCalled();
      expect(userTotalAscentsCountSpy).toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('returns false on server platform', async () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          AscentsService,
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: IS_BROWSER, useValue: false },
          { provide: SupabaseService, useValue: mockSupabase },
          { provide: ToastService, useValue: mockToast },
          { provide: AppNotificationsService, useValue: mockNotifications },
          { provide: TranslateService, useValue: MOCK_TRANSLATE },
          { provide: TranslateStore, useValue: {} },
        ],
      });
      const serverService = TestBed.inject(AscentsService);
      expect(await serverService.delete(1)).toBe(false);
    });

    it('returns false if ascent is not found', async () => {
      vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      } as never);

      const result = await service.delete(999);
      expect(result).toBe(false);
      expect(mockToast.showWithUndo).not.toHaveBeenCalled();
    });

    it('deletes ascent and shows undo toast', async () => {
      const mockAscent = {
        id: 1,
        route_id: 10,
        user_id: 'user-1',
        date: '2026-01-01',
        type: 'rp',
      };
      vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi
              .fn()
              .mockResolvedValue({ data: mockAscent, error: null }),
          }),
        }),
        delete: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
        insert: vi.fn().mockReturnValue(Promise.resolve({ error: null })),
      } as never);

      const result = await service.delete(1);
      expect(result).toBe(true);
      expect(mockToast.showWithUndo).toHaveBeenCalledWith(
        'messages.toasts.ascentDeleted',
        expect.any(Function),
      );
    });

    it('restores ascent on undo', async () => {
      const mockAscent = {
        id: 1,
        route_id: 10,
        user_id: 'user-1',
        date: '2026-01-01',
        type: 'rp',
      };
      const insertMock = vi
        .fn()
        .mockReturnValue(Promise.resolve({ error: null }));
      vi.spyOn(mockSupabase.client, 'from').mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi
              .fn()
              .mockResolvedValue({ data: mockAscent, error: null }),
          }),
        }),
        delete: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
        insert: insertMock,
      } as never);

      let undoCallback: (() => void) | undefined;
      mockToast.showWithUndo.mockImplementation(
        (_msg: string, cb: () => void) => {
          undoCallback = cb;
        },
      );

      await service.delete(1);
      expect(undoCallback).toBeDefined();

      undoCallback!();
      expect(insertMock).toHaveBeenCalledWith(mockAscent);
    });
  });

  describe('uploadPhoto', () => {
    it('calls upload-route-ascent-photo edge function for outdoor ascent', async () => {
      const invokeSpy = vi
        .spyOn(mockSupabase.client.functions, 'invoke')
        .mockResolvedValue({ data: { path: 'user-1/10.jpg' }, error: null });

      const file = new File(['content'], 'test.jpg', { type: 'image/jpeg' });
      await service.uploadPhoto(10, file);

      expect(invokeSpy).toHaveBeenCalledWith(
        'upload-route-ascent-photo',
        expect.objectContaining({
          body: expect.objectContaining({
            file_name: 'test.jpg',
            content_type: 'image/jpeg',
          }),
          headers: expect.objectContaining({
            'ascent-id': '10',
            'ngsw-bypass': 'true',
          }),
        }),
      );
      const callOptions = invokeSpy.mock.calls[0][1] as
        { headers?: Record<string, string> } | undefined;
      expect(callOptions?.headers?.['is-indoor']).toBeUndefined();
      expect(mockToast.success).toHaveBeenCalledWith(
        'messages.toasts.ascentUpdated',
      );
    });

    it('passes is-indoor header for indoor ascent', async () => {
      const invokeSpy = vi
        .spyOn(mockSupabase.client.functions, 'invoke')
        .mockResolvedValue({ data: { path: 'user-1/uuid.jpg' }, error: null });

      const file = new File(['content'], 'test.jpg', { type: 'image/jpeg' });
      await service.uploadPhoto('uuid-1234', file, true);

      expect(invokeSpy).toHaveBeenCalledWith(
        'upload-route-ascent-photo',
        expect.objectContaining({
          headers: expect.objectContaining({
            'ascent-id': 'uuid-1234',
            'is-indoor': 'true',
            'ngsw-bypass': 'true',
          }),
        }),
      );
    });
  });

  describe('deletePhoto', () => {
    it('calls delete-route-ascent-photo edge function for outdoor ascent', async () => {
      const invokeSpy = vi
        .spyOn(mockSupabase.client.functions, 'invoke')
        .mockResolvedValue({ data: { success: true }, error: null });

      await service.deletePhoto(10);

      expect(invokeSpy).toHaveBeenCalledWith(
        'delete-route-ascent-photo',
        expect.objectContaining({
          headers: expect.objectContaining({
            'ascent-id': '10',
            'ngsw-bypass': 'true',
          }),
        }),
      );
      const callOptions = invokeSpy.mock.calls[0][1] as
        { headers?: Record<string, string> } | undefined;
      expect(callOptions?.headers?.['is-indoor']).toBeUndefined();
      expect(mockToast.success).toHaveBeenCalledWith(
        'messages.toasts.photoDeleted',
      );
    });

    it('passes is-indoor header for indoor ascent delete', async () => {
      const invokeSpy = vi
        .spyOn(mockSupabase.client.functions, 'invoke')
        .mockResolvedValue({ data: { success: true }, error: null });

      await service.deletePhoto('uuid-1234', true);

      expect(invokeSpy).toHaveBeenCalledWith(
        'delete-route-ascent-photo',
        expect.objectContaining({
          headers: expect.objectContaining({
            'ascent-id': 'uuid-1234',
            'is-indoor': 'true',
            'ngsw-bypass': 'true',
          }),
        }),
      );
      expect(mockToast.success).toHaveBeenCalledWith(
        'messages.toasts.photoDeleted',
      );
    });
  });

  describe('getUserRouteAttemptCount', () => {
    function mockAttemptsQuery(
      data: { attempts: number | null }[] | null,
      error: unknown = null,
    ) {
      const thirdEq = vi.fn().mockResolvedValue({ data, error });
      const secondEq = vi.fn().mockReturnValue({ eq: thirdEq });
      const firstEq = vi.fn().mockReturnValue({ eq: secondEq });
      const select = vi.fn().mockReturnValue({ eq: firstEq });
      const fromSpy = vi
        .spyOn(mockSupabase.client, 'from')
        .mockReturnValue({ select } as never);
      return { fromSpy, select, firstEq, secondEq, thirdEq };
    }

    it('sums attempts from outdoor attempt ascents for the route and user', async () => {
      const { fromSpy, firstEq, secondEq, thirdEq } = mockAttemptsQuery([
        { attempts: 2 },
        { attempts: 3 },
        { attempts: null },
      ]);

      const total = await service.getUserRouteAttemptCount(42, 'user-1', false);

      expect(total).toBe(5);
      expect(fromSpy).toHaveBeenCalledWith('route_ascents');
      expect(firstEq).toHaveBeenCalledWith('route_id', 42);
      expect(secondEq).toHaveBeenCalledWith('user_id', 'user-1');
      expect(thirdEq).toHaveBeenCalledWith('type', 'attempt');
    });

    it('sums attempts from indoor attempt ascents for indoor routes', async () => {
      const { fromSpy, firstEq } = mockAttemptsQuery([
        { attempts: 1 },
        { attempts: 4 },
      ]);

      const total = await service.getUserRouteAttemptCount(
        'indoor-uuid',
        'user-1',
        true,
      );

      expect(total).toBe(5);
      expect(fromSpy).toHaveBeenCalledWith('indoor_ascents');
      expect(firstEq).toHaveBeenCalledWith('route_id', 'indoor-uuid');
    });

    it('returns 0 when the query errors', async () => {
      mockAttemptsQuery(null, { message: 'boom' });

      const total = await service.getUserRouteAttemptCount(42, 'user-1', false);

      expect(total).toBe(0);
    });
  });
});
