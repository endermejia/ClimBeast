import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { provideEventPlugins } from '@taiga-ui/event-plugins';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IS_BROWSER } from '../../app/is-browser';

import { AuthStateService } from '../../services/auth-state.service';
import { IndoorService } from '../../services/indoor.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { UnsavedChangesService } from '../../services/unsaved-changes.service';

import IndoorRouteFormComponent, {
  type IndoorRouteFormData,
} from './indoor-route-form';

import {
  ClimbingKinds,
  IndoorRouteDto,
  VERTICAL_LIFE_GRADES,
} from '../../models';

describe('IndoorRouteFormComponent', () => {
  const topo = {
    id: 'topo-1',
    name: 'Muro principal',
    center_id: 'center-1',
    image_url: 'topo.jpg',
    legacy: false,
  };

  const existingRoute = {
    id: 'route-1',
    center_id: 'center-1',
    name: 'Vía existente',
    slug: 'via-existente',
    climbing_kind: ClimbingKinds.BOULDER,
    grade: VERTICAL_LIFE_GRADES.G6a,
    color: '#EF4444',
    topo_id: 'topo-1',
    legacy: false,
    user_creator_id: 'user-1',
    created_at: '',
  } as IndoorRouteDto;

  let completeWith: ReturnType<typeof vi.fn>;
  let updateRoute: ReturnType<typeof vi.fn>;
  let setRouteEquippers: ReturnType<typeof vi.fn>;
  let supabase: {
    whenReady: ReturnType<typeof vi.fn>;
    authUserId: ReturnType<typeof vi.fn>;
    authUser: ReturnType<typeof vi.fn>;
    client: { from: ReturnType<typeof vi.fn> };
  };

  async function setup(data: IndoorRouteFormData) {
    completeWith = vi.fn();
    updateRoute = vi.fn().mockResolvedValue(true);
    setRouteEquippers = vi.fn().mockResolvedValue(undefined);
    const maybeSingle = vi
      .fn()
      .mockResolvedValue({ data: { route_id: 'route-1' }, error: null });

    supabase = {
      whenReady: vi.fn().mockResolvedValue(undefined),
      authUserId: vi.fn().mockReturnValue('user-1'),
      authUser: vi.fn().mockReturnValue({ id: 'user-1', email: 'u@test.dev' }),
      client: {
        from: vi.fn().mockImplementation((table: string) => {
          if (table === 'equippers') {
            return {
              select: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({ data: [], error: null }),
              }),
            };
          }
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({ maybeSingle }),
              }),
            }),
            insert: vi.fn().mockResolvedValue({ error: null }),
          };
        }),
      },
    };

    await TestBed.configureTestingModule({
      imports: [IndoorRouteFormComponent, TranslateModule.forRoot()],
      providers: [
        provideEventPlugins(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        { provide: POLYMORPHEUS_CONTEXT, useValue: { data, completeWith } },
        {
          provide: AuthStateService,
          useValue: { userProfile: vi.fn().mockReturnValue({ name: 'Ana' }) },
        },
        {
          provide: IndoorService,
          useValue: {
            getCenterTopos: vi.fn().mockResolvedValue([topo]),
            getRouteEquippers: vi.fn().mockResolvedValue([]),
            updateRoute,
            createRoute: vi.fn(),
            setRouteEquippers,
            ensureUserEquipper: vi.fn(),
            invalidateTopoCache: vi.fn(),
            syncRouteUpdate: vi.fn(),
          },
        },
        { provide: SupabaseService, useValue: supabase },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
        },
        {
          provide: UnsavedChangesService,
          useValue: {
            register: vi.fn().mockReturnValue({
              confirmIfDirty: vi.fn().mockResolvedValue(true),
              markClean: vi.fn(),
              unregister: vi.fn(),
            }),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(IndoorRouteFormComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it('hides the topo selector when editing an existing route', async () => {
    const fixture = await setup({
      centerId: 'center-1',
      routeData: existingRoute,
    });

    expect(fixture.nativeElement.querySelector('#topo')).toBeNull();
  });

  it('shows the topo selector when creating a route', async () => {
    const fixture = await setup({ centerId: 'center-1' });

    expect(fixture.nativeElement.querySelector('#topo')).not.toBeNull();
  });

  it('keeps the original topo_id when saving an edited route', async () => {
    const fixture = await setup({
      centerId: 'center-1',
      routeData: existingRoute,
    });

    const component = fixture.componentInstance as unknown as {
      onSubmit: () => void;
    };
    component.onSubmit();
    await fixture.whenStable();

    expect(updateRoute).toHaveBeenCalledWith(
      'route-1',
      expect.objectContaining({ topo_id: 'topo-1' }),
    );
    expect(completeWith).toHaveBeenCalled();
  });
});
