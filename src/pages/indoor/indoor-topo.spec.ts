import { PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { TuiDialogService } from '@taiga-ui/core';
import { provideEventPlugins } from '@taiga-ui/event-plugins';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { AscentsService } from '../../services/ascents.service';
import { AuthStateService } from '../../services/auth-state.service';
import { BreadcrumbsService } from '../../services/breadcrumbs.service';
import { FilterStateService } from '../../services/filter-state.service';
import { IndoorDataService } from '../../services/indoor-data.service';
import { IndoorService } from '../../services/indoor.service';
import { LayoutService } from '../../services/layout.service';
import { OutdoorDataService } from '../../services/outdoor-data.service';
import { RoutesService } from '../../services/routes.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { TopoImageCacheService } from '../../services/topo-image-cache.service';
import { ToposService } from '../../services/topos.service';

import type { IndoorCenterDto, TopoDetail } from '../../models';

import { IS_BROWSER } from '../../app/is-browser';

import { IndoorTopoComponent } from './indoor-topo';

function makeIndoorTopo(overrides?: Partial<TopoDetail>): TopoDetail {
  return {
    id: 'topo-1',
    name: 'Spray Wall',
    photo: 'centers/c1/spray.jpg',
    center_id: 'c1',
    legacy: false,
    indoor_center: {
      id: 'c1',
      name: 'Boulder Gym',
      slug: 'boulder-gym',
      permissions: { can_create_routes: 'all' },
    } as unknown as IndoorCenterDto,
    topo_routes: [
      {
        topo_id: 'topo-1',
        route_id: 'r1',
        number: 0,
        path: null,
        route: {
          id: 'r1',
          name: 'Existing Route',
          slug: 'existing-route',
          grade: 14,
          climbing_kind: 'boulder',
        },
      },
    ],
    ...overrides,
  } as unknown as TopoDetail;
}

describe('IndoorTopoComponent - quick single-route draw button', () => {
  let topoDetailSignal: ReturnType<typeof signal<TopoDetail | null>>;
  let selectedTopoIdSignal: ReturnType<typeof signal<string | null>>;
  let isAdminSignal: ReturnType<typeof signal<boolean>>;
  let isIndoorAdminOfSpy: ReturnType<typeof vi.fn>;
  let canEditIndoorTopoSpy: ReturnType<typeof vi.fn>;
  let canCreateIndoorLineSpy: ReturnType<typeof vi.fn>;
  let canEditIndoorLineSpy: ReturnType<typeof vi.fn>;
  let canCreateIndoorRouteSpy: ReturnType<typeof vi.fn>;
  let openTopoPathEditorSpy: ReturnType<typeof vi.fn>;
  let invalidateTopoCacheSpy: ReturnType<typeof vi.fn>;
  let reloadCenterRoutesSpy: ReturnType<typeof vi.fn>;
  let reloadTopoDetailSpy: ReturnType<typeof vi.fn>;
  let openAutoGenerateRoutesDialogSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    topoDetailSignal = signal<TopoDetail | null>(makeIndoorTopo());
    selectedTopoIdSignal = signal<string | null>('topo-1');
    isAdminSignal = signal(false);
    isIndoorAdminOfSpy = vi.fn().mockReturnValue(false);
    canEditIndoorTopoSpy = vi.fn().mockReturnValue(false);
    canCreateIndoorLineSpy = vi.fn().mockReturnValue(false);
    canEditIndoorLineSpy = vi.fn().mockReturnValue(false);
    canCreateIndoorRouteSpy = vi.fn().mockReturnValue(true);
    openTopoPathEditorSpy = vi.fn().mockResolvedValue(false);
    invalidateTopoCacheSpy = vi.fn();
    reloadCenterRoutesSpy = vi.fn();
    reloadTopoDetailSpy = vi.fn();
    openAutoGenerateRoutesDialogSpy = vi.fn().mockResolvedValue(0);

    await TestBed.configureTestingModule({
      imports: [IndoorTopoComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        provideEventPlugins(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        {
          provide: AuthStateService,
          useValue: {
            isAdmin: isAdminSignal,
            isIndoorAdminOf: isIndoorAdminOfSpy,
            canEditIndoorTopo: canEditIndoorTopoSpy,
            canCreateIndoorLine: canCreateIndoorLineSpy,
            canEditIndoorLine: canEditIndoorLineSpy,
            canCreateIndoorRoute: canCreateIndoorRouteSpy,
          },
        },
        {
          provide: FilterStateService,
          useValue: {
            indoorTopoGradeRange: signal<[number, number]>([0, 100]),
            indoorTopoMovesRange: signal<[number, number]>([0, 100]),
            indoorTopoShowClimbed: signal(true),
            resetIndoorTopoFilters: vi.fn(),
          },
        },
        {
          provide: LayoutService,
          useValue: { isMobile: signal(false) },
        },
        {
          provide: IndoorService,
          useValue: {
            invalidateTopoCache: invalidateTopoCacheSpy,
            reloadCenterRoutes: reloadCenterRoutesSpy,
            openIndoorTopoForm: vi.fn().mockResolvedValue(false),
            openAutoGenerateRoutesDialog: openAutoGenerateRoutesDialogSpy,
            getTopoHolds: vi.fn().mockResolvedValue([]),
            deleteTopo: vi.fn().mockResolvedValue(true),
          },
        },
        {
          provide: IndoorDataService,
          useValue: {
            topoDetail: topoDetailSignal,
            selectedTopoId: selectedTopoIdSignal,
            selectedCenterSlug: signal<string | null>('boulder-gym'),
            topoDetailResource: {
              isLoading: () => false,
              reload: reloadTopoDetailSpy,
            },
            centerToposResource: { value: () => [] },
          },
        },
        {
          provide: OutdoorDataService,
          useValue: {
            topoDetail: signal(null),
            selectedTopoId: signal(null),
            topoDetailResource: { isLoading: () => false },
            cragDetail: signal(null),
            areaTopos: signal([]),
            selectTopo: vi.fn(),
          },
        },
        {
          provide: BreadcrumbsService,
          useValue: {
            slicedBreadcrumbs: signal([]),
            selectedIndoorCenter: signal(null),
          },
        },
        {
          provide: SupabaseService,
          useValue: {
            userProfile: signal(null),
            authUserId: signal('u1'),
            getPublicUrl: vi
              .fn()
              .mockReturnValue('https://cdn.example.com/spray.jpg'),
          },
        },
        {
          provide: TopoImageCacheService,
          useValue: {
            resolve: vi
              .fn()
              .mockResolvedValue('https://cdn.example.com/spray.jpg'),
            invalidate: vi.fn(),
          },
        },
        {
          provide: ToposService,
          useValue: { openTopoPathEditor: openTopoPathEditorSpy },
        },
        {
          provide: AscentsService,
          useValue: { ascentInfo: signal({}) },
        },
        { provide: RoutesService, useValue: {} },
        { provide: TuiDialogService, useValue: { open: vi.fn() } },
        {
          provide: AppDialogsService,
          useValue: { confirm: vi.fn().mockResolvedValue(false) },
        },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn() },
        },
      ],
    }).compileComponents();
  });

  it('shows the add-route button when user can create indoor routes and hides it otherwise', async () => {
    const fixture = TestBed.createComponent(IndoorTopoComponent);
    fixture.componentRef.setInput('centerSlug', 'boulder-gym');
    fixture.componentRef.setInput('id', 'topo-1');
    fixture.detectChanges();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const addBtn = host.querySelector(
      'button[actionButtons]',
    ) as HTMLButtonElement | null;
    expect(addBtn).not.toBeNull();
    expect(addBtn?.textContent).toContain('topos.addRoute');

    canCreateIndoorRouteSpy.mockReturnValue(false);
    topoDetailSignal.set(makeIndoorTopo());
    fixture.detectChanges();
    expect(host.querySelector('button[actionButtons]')).toBeNull();

    canCreateIndoorRouteSpy.mockReturnValue(true);
    topoDetailSignal.set(makeIndoorTopo({ photo: null }));
    fixture.detectChanges();
    expect(host.querySelector('button[actionButtons]')).toBeNull();
  });

  it('opens the path editor in singleRouteMode and selects the created route upon completion', async () => {
    openTopoPathEditorSpy.mockResolvedValueOnce({
      saved: true,
      newIndoorRoutes: [{ id: 'new-route-42', name: 'Pinch Party' }],
    });

    const fixture = TestBed.createComponent(IndoorTopoComponent);
    fixture.componentRef.setInput('centerSlug', 'boulder-gym');
    fixture.componentRef.setInput('id', 'topo-1');
    fixture.detectChanges();
    await fixture.whenStable();

    const addBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'button[actionButtons]',
    ) as HTMLButtonElement;
    addBtn.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(openTopoPathEditorSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        imageUrl: 'https://cdn.example.com/spray.jpg',
        topoRoutes: [],
        topoId: 'topo-1',
        standalone: true,
        isIndoor: true,
        singleRouteMode: true,
        nextRouteNumber: 1,
        centerId: 'c1',
      }),
    );
    expect(invalidateTopoCacheSpy).toHaveBeenCalledWith('topo-1');
    expect(reloadTopoDetailSpy).toHaveBeenCalled();
    expect(reloadCenterRoutesSpy).toHaveBeenCalled();
    expect(
      (
        fixture.componentInstance as unknown as {
          selectedRouteId: () => string | number | null;
        }
      ).selectedRouteId(),
    ).toBe('new-route-42');
  });

  it('places topos.addRoute inside the 3-dots menu and hides the standalone button for admins and users with topo permissions', async () => {
    isAdminSignal.set(true);
    isIndoorAdminOfSpy.mockReturnValue(true);
    canEditIndoorTopoSpy.mockReturnValue(true);
    canCreateIndoorLineSpy.mockReturnValue(true);
    canCreateIndoorRouteSpy.mockReturnValue(true);

    const fixture = TestBed.createComponent(IndoorTopoComponent);
    fixture.componentRef.setInput('centerSlug', 'boulder-gym');
    fixture.componentRef.setInput('id', 'topo-1');
    fixture.detectChanges();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('button[actionButtons]')).toBeNull();
    expect(
      host.querySelector('button[iconStart="@tui.ellipsis-vertical"]'),
    ).not.toBeNull();

    const actions = (
      fixture.componentInstance as unknown as {
        headerActions: () => { label: string; action: () => void }[];
      }
    ).headerActions();
    expect(actions.map((a) => a.label)).toEqual([
      'topos.addRoute',
      'editLines',
      'edit',
      'delete',
    ]);

    actions[0].action();
    await Promise.resolve();

    expect(openTopoPathEditorSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        isIndoor: true,
        singleRouteMode: true,
        topoId: 'topo-1',
        centerId: 'c1',
      }),
    );
  });

  it('hides editLines when the user has no edit permission on any route of the topo', async () => {
    canCreateIndoorLineSpy.mockReturnValue(true);
    canEditIndoorLineSpy.mockReturnValue(false);
    canEditIndoorTopoSpy.mockReturnValue(false);
    topoDetailSignal.set({
      ...topoDetailSignal()!,
      topo_routes: [
        {
          topo_id: 'topo-1',
          route_id: 'r-other',
          number: 0,
          path: { points: [{ x: 0.2, y: 0.2 }], type: 'circle' },
          route: {
            id: 'r-other',
            name: 'Other Route',
            slug: 'other-route',
            grade: 16,
            climbing_kind: 'boulder',
            user_creator_id: 'someone-else',
          },
        } as unknown as TopoDetail['topo_routes'][number],
      ],
    });

    const fixture = TestBed.createComponent(IndoorTopoComponent);
    fixture.componentRef.setInput('centerSlug', 'boulder-gym');
    fixture.componentRef.setInput('id', 'topo-1');
    fixture.detectChanges();
    await fixture.whenStable();

    const actions = (
      fixture.componentInstance as unknown as {
        headerActions: () => { label: string }[];
      }
    ).headerActions();
    expect(actions.map((a) => a.label)).not.toContain('editLines');
  });

  it('shows Enable AI overlay button on the topo photo for admins/editors when no holds are saved and hides it without permissions', async () => {
    canEditIndoorTopoSpy.mockReturnValue(true);

    const fixture = TestBed.createComponent(IndoorTopoComponent);
    fixture.componentRef.setInput('centerSlug', 'boulder-gym');
    fixture.componentRef.setInput('id', 'topo-1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const enableBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'button[iconStart="@tui.sparkles"]',
    ) as HTMLButtonElement | null;
    expect(enableBtn).not.toBeNull();
    expect(enableBtn?.textContent).toContain('autoRoutes.enableAiShort');

    enableBtn?.click();
    await Promise.resolve();

    expect(openAutoGenerateRoutesDialogSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        centerId: 'c1',
        topoId: 'topo-1',
        mode: 'holds-only',
      }),
    );

    canEditIndoorTopoSpy.mockReturnValue(false);
    const fixtureNoPerm = TestBed.createComponent(IndoorTopoComponent);
    fixtureNoPerm.componentRef.setInput('centerSlug', 'boulder-gym');
    fixtureNoPerm.componentRef.setInput('id', 'topo-1');
    fixtureNoPerm.detectChanges();
    await fixtureNoPerm.whenStable();
    fixtureNoPerm.detectChanges();

    expect(
      (fixtureNoPerm.nativeElement as HTMLElement).querySelector(
        'button[iconStart="@tui.sparkles"]',
      ),
    ).toBeNull();
  });
});
