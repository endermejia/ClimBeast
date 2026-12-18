import { Location } from '@angular/common';
import { ComponentRef, PLATFORM_ID, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IS_BROWSER } from '../../app/is-browser';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { AuthStateService } from '../../services/auth-state.service';
import { CragRoutesDataService } from '../../services/crag-routes-data.service';
import { IndoorDataService } from '../../services/indoor-data.service';
import { IndoorService } from '../../services/indoor.service';
import { OutdoorDataService } from '../../services/outdoor-data.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { ToposService } from '../../services/topos.service';

import { TopoFormComponent } from './topo-form';

import { IndoorCenterDto, IndoorRouteDto } from '../../models';

describe('TopoFormComponent - Indoor Permissions & Route Creation', () => {
  let fixture: ComponentFixture<TopoFormComponent>;
  let component: TopoFormComponent;
  let componentRef: ComponentRef<TopoFormComponent>;

  const mockCenterAll: IndoorCenterDto = {
    id: 'center-1',
    name: 'Boulder Club',
    slug: 'boulder-club',
    created_at: '',
    description: null,
    location: null,
    avatar_url: null,
    gallery_urls: null,
    latitude: null,
    longitude: null,
    city: null,
    country: null,
    schedule: null,
    warning: null,
    contact_info: null,
    permissions: {
      can_create_routes: 'all',
      can_create_lines: 'all',
      can_edit_routes: 'routesetters_and_creator',
      can_edit_lines: 'routesetters_and_creator',
      can_create_topos: 'routesetters',
      can_edit_topos: 'routesetters_and_creator',
      can_archive_routes: 'routesetters_and_creator',
      can_archive_topos: 'routesetters_and_creator',
    },
  };

  const mockCenterRestricted: IndoorCenterDto = {
    ...mockCenterAll,
    id: 'center-2',
    permissions: {
      can_create_routes: 'routesetters',
      can_create_lines: 'routesetters',
      can_edit_routes: 'routesetters_and_creator',
      can_edit_lines: 'routesetters_and_creator',
      can_create_topos: 'routesetters',
      can_edit_topos: 'routesetters_and_creator',
      can_archive_routes: 'routesetters_and_creator',
      can_archive_topos: 'routesetters_and_creator',
    },
  };

  let mockIndoorService: {
    getCenterById: ReturnType<typeof vi.fn>;
    openIndoorRouteForm: ReturnType<typeof vi.fn>;
    openIndoorTopoForm: ReturnType<typeof vi.fn>;
    createTopo: ReturnType<typeof vi.fn>;
    updateTopo: ReturnType<typeof vi.fn>;
    getWallPanels: ReturnType<typeof vi.fn>;
    saveWallPanels: ReturnType<typeof vi.fn>;
    setTopoLegacy: ReturnType<typeof vi.fn>;
    deleteRoute: ReturnType<typeof vi.fn>;
    reloadCenterRoutes: ReturnType<typeof vi.fn>;
    uploadAsset: ReturnType<typeof vi.fn>;
  };

  let mockToposService: {
    openTopoPathEditor: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    uploadPhoto: ReturnType<typeof vi.fn>;
    removeRoute: ReturnType<typeof vi.fn>;
    addRoute: ReturnType<typeof vi.fn>;
    updateRouteOrder: ReturnType<typeof vi.fn>;
    bulkUpdateRoutePaths: ReturnType<typeof vi.fn>;
  };

  let mockAuthState: {
    isAdmin: ReturnType<typeof vi.fn>;
    canCreateIndoorRoute: ReturnType<typeof vi.fn>;
    canCreateIndoorTopo: ReturnType<typeof vi.fn>;
    canCreateIndoorInCenter: ReturnType<typeof vi.fn>;
    canCreateIndoorLine: ReturnType<typeof vi.fn>;
    canEditIndoorLine: ReturnType<typeof vi.fn>;
  };

  let mockSupabase: {
    whenReady: ReturnType<typeof vi.fn>;
    authUserId: ReturnType<typeof vi.fn>;
    client: {
      from: ReturnType<typeof vi.fn>;
    };
    getPublicUrl: ReturnType<typeof vi.fn>;
    getTopoSignedUrl: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    mockIndoorService = {
      getCenterById: vi.fn().mockResolvedValue(mockCenterAll),
      openIndoorRouteForm: vi.fn(),
      openIndoorTopoForm: vi.fn(),
      createTopo: vi
        .fn()
        .mockResolvedValue({ id: 'topo-new-1', name: 'Wall A' }),
      updateTopo: vi.fn().mockResolvedValue(true),
      getWallPanels: vi.fn().mockResolvedValue([]),
      saveWallPanels: vi.fn().mockResolvedValue([]),
      setTopoLegacy: vi.fn().mockResolvedValue(true),
      deleteRoute: vi.fn().mockResolvedValue(true),
      reloadCenterRoutes: vi.fn(),
      uploadAsset: vi.fn().mockResolvedValue('uploaded-url'),
    };

    mockToposService = {
      openTopoPathEditor: vi.fn().mockResolvedValue({ saved: true }),
      create: vi.fn().mockResolvedValue({ id: 1, slug: 'test' }),
      update: vi.fn().mockResolvedValue({ id: 1, slug: 'test' }),
      uploadPhoto: vi.fn().mockResolvedValue(undefined),
      removeRoute: vi.fn().mockResolvedValue(undefined),
      addRoute: vi.fn().mockResolvedValue(undefined),
      updateRouteOrder: vi.fn().mockResolvedValue(undefined),
      bulkUpdateRoutePaths: vi.fn().mockResolvedValue(undefined),
    };

    mockAuthState = {
      isAdmin: vi.fn().mockReturnValue(false),
      canCreateIndoorRoute: vi.fn((center: IndoorCenterDto) => {
        const p = center?.permissions as Record<string, string> | undefined;
        return p?.['can_create_routes'] === 'all';
      }),
      canCreateIndoorTopo: vi.fn().mockReturnValue(true),
      canCreateIndoorInCenter: vi.fn().mockReturnValue(false),
      canCreateIndoorLine: vi.fn((center: IndoorCenterDto) => {
        const p = center?.permissions as Record<string, string> | undefined;
        return p?.['can_create_lines'] === 'all';
      }),
      canEditIndoorLine: vi.fn().mockReturnValue(true),
    };

    mockSupabase = {
      whenReady: vi.fn().mockResolvedValue(undefined),
      authUserId: vi.fn().mockReturnValue('user-climber-1'),
      client: {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: [], error: null }),
              maybeSingle: vi
                .fn()
                .mockResolvedValue({ data: null, error: null }),
            }),
          }),
          insert: vi.fn().mockResolvedValue({ data: null, error: null }),
          upsert: vi.fn().mockResolvedValue({ data: null, error: null }),
          update: vi.fn().mockReturnValue({
            in: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: null, error: null }),
            }),
          }),
          delete: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({ data: null, error: null }),
            }),
          }),
        }),
      },
      getPublicUrl: vi.fn().mockReturnValue('https://example.com/asset.jpg'),
      getTopoSignedUrl: vi
        .fn()
        .mockResolvedValue('https://example.com/signed.jpg'),
    };

    await TestBed.configureTestingModule({
      imports: [TopoFormComponent, TranslateModule.forRoot()],
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        {
          provide: AppDialogsService,
          useValue: { confirm: vi.fn().mockResolvedValue(true) },
        },
        { provide: AuthStateService, useValue: mockAuthState },
        { provide: IndoorService, useValue: mockIndoorService },
        { provide: ToposService, useValue: mockToposService },
        { provide: SupabaseService, useValue: mockSupabase },
        {
          provide: OutdoorDataService,
          useValue: {
            cragDetail: signal(null),
            selectedCragSlug: signal(''),
            topoPhotoVersion: signal(1),
            topoDetailResource: { reload: vi.fn() },
          },
        },
        {
          provide: IndoorDataService,
          useValue: {
            centerToposResource: { reload: vi.fn() },
          },
        },
        {
          provide: CragRoutesDataService,
          useValue: {
            cragRoutes: signal([]),
          },
        },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn() },
        },
        { provide: Location, useValue: { back: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TopoFormComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
  });

  it('allows route creation when isIndoor is true and center has can_create_routes = all and hides linked routes selector', () => {
    componentRef.setInput('typeInput', 'indoor');
    componentRef.setInput('centerIdInput', 'center-1');
    componentRef.setInput('centerInput', mockCenterAll);
    fixture.detectChanges();

    expect(component.canCreateRoute()).toBe(true);

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('#routes-select')).toBeNull();
  });

  it('disallows route creation when center restricts routes to routesetters', () => {
    componentRef.setInput('typeInput', 'indoor');
    componentRef.setInput('centerIdInput', 'center-2');
    componentRef.setInput('centerInput', mockCenterRestricted);
    fixture.detectChanges();

    expect(component.canCreateRoute()).toBe(false);

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('#routes-select')).toBeNull();
  });

  it('passes effective center to openTopoPathEditor when opening the path editor', async () => {
    componentRef.setInput('typeInput', 'indoor');
    componentRef.setInput('centerIdInput', 'center-1');
    componentRef.setInput('centerInput', mockCenterAll);
    fixture.detectChanges();

    // Call openPathEditor with a dummy overrideUrl
    await (
      component as unknown as { openPathEditor: (url: string) => Promise<void> }
    ).openPathEditor('https://example.com/photo.jpg');

    expect(mockToposService.openTopoPathEditor).toHaveBeenCalledWith(
      expect.objectContaining({
        isIndoor: true,
        centerId: 'center-1',
        center: mockCenterAll,
      }),
    );
  });

  it('createNewIndoorRoute opens route form and appends created route to selectedRoutes and pendingNewIndoorRouteIds', async () => {
    componentRef.setInput('typeInput', 'indoor');
    componentRef.setInput('centerIdInput', 'center-1');
    componentRef.setInput('centerInput', mockCenterAll);
    fixture.detectChanges();

    const createdRoute: IndoorRouteDto = {
      id: 'route-new-1',
      name: 'Bloque Azul',
      slug: 'bloque-azul',
      center_id: 'center-1',
      grade: 14,
      color: '#3B82F6',
      climbing_kind: 'boulder',
      legacy: false,
      topo_id: null,
      user_creator_id: 'user-climber-1',
      created_at: '',
      origin: null,
      generated_status: null,
      generated_path: null,
      generated_metadata: null,
      generated_at: null,
    };

    mockIndoorService.openIndoorRouteForm.mockResolvedValue(createdRoute);

    await component.createNewIndoorRoute();

    expect(mockIndoorService.openIndoorRouteForm).toHaveBeenCalledWith(
      'center-1',
      undefined,
      expect.objectContaining({ hideTopo: true }),
    );

    expect(component.model().selectedRoutes).toContainEqual(
      createdRoute as never,
    );
    expect(
      (
        component as unknown as { pendingNewIndoorRouteIds: () => string[] }
      ).pendingNewIndoorRouteIds(),
    ).toContain('route-new-1');
  });

  it('goBack deletes pending newly created indoor routes on cancel', async () => {
    componentRef.setInput('typeInput', 'indoor');
    componentRef.setInput('centerIdInput', 'center-1');
    fixture.detectChanges();

    (
      component as unknown as {
        pendingNewIndoorRouteIds: { set: (ids: string[]) => void };
      }
    ).pendingNewIndoorRouteIds.set(['pending-route-1', 'pending-route-2']);

    await component.goBack();

    expect(mockIndoorService.deleteRoute).toHaveBeenCalledWith(
      'pending-route-1',
    );
    expect(mockIndoorService.deleteRoute).toHaveBeenCalledWith(
      'pending-route-2',
    );
  });

  it('keeps deleted path as null instead of falling back to existing path when reopening editor', async () => {
    const existingPath = {
      points: [
        { x: 0.1, y: 0.9 },
        { x: 0.2, y: 0.2 },
      ],
    };
    componentRef.setInput('topoData', {
      id: 10,
      name: 'Wall A',
      slug: 'wall-a',
      crag_id: 5,
      photo: 'photo.jpg',
      shade_morning: false,
      shade_afternoon: false,
      shade_change_hour: null,
      topo_routes: [
        {
          topo_id: 10,
          route_id: 42,
          number: 0,
          path: existingPath,
          route: {
            id: 42,
            name: 'Via 1',
            slug: 'via-1',
            grade: 14,
            climbing_kind: 'sport',
            height: 20,
            own_ascent: null,
            project: false,
          },
        },
      ],
    } as never);
    fixture.detectChanges();

    component.model.update((m) => ({
      ...m,
      selectedRoutes: [
        { id: 42, name: 'Via 1', grade: 14, climbing_kind: 'sport' } as never,
      ],
    }));

    mockToposService.openTopoPathEditor.mockResolvedValueOnce({
      saved: true,
      paths: [{ routeId: 42, path: null }],
    });

    await (
      component as unknown as { openPathEditor: (url: string) => Promise<void> }
    ).openPathEditor('https://example.com/photo.jpg');

    mockToposService.openTopoPathEditor.mockResolvedValueOnce({ saved: false });

    await (
      component as unknown as { openPathEditor: (url: string) => Promise<void> }
    ).openPathEditor('https://example.com/photo.jpg');

    expect(mockToposService.openTopoPathEditor).toHaveBeenLastCalledWith(
      expect.objectContaining({
        topoRoutes: [
          expect.objectContaining({
            route_id: 42,
            path: null,
          }),
        ],
      }),
    );
  });

  it('uses form-sheet layout with tui-scrollbar body and pinned footer actions inside the form', () => {
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const formEl = el.querySelector('form.lw-form-sheet');
    const bodyEl = formEl?.querySelector('tui-scrollbar.lw-form-sheet-body');
    const footerEl = formEl?.querySelector('.lw-form-sheet-footer');
    const footerButtons = Array.from(
      footerEl?.querySelectorAll('button[tuiButton]') ?? [],
    );

    expect(formEl).not.toBeNull();
    expect(bodyEl).not.toBeNull();
    expect(bodyEl?.querySelector('#name')).not.toBeNull();
    expect(el.querySelectorAll('tui-scrollbar').length).toBe(1);
    expect(footerEl).not.toBeNull();
    expect(footerButtons.length).toBe(2);
    expect(
      footerButtons.every((btn) => btn.getAttribute('data-size') === 'm'),
    ).toBe(true);
    expect(footerEl?.querySelector('button[type="submit"]')).not.toBeNull();
  });

  it('renders draw button with size m and without rounded-xl! override', () => {
    componentRef.setInput('typeInput', 'indoor');
    componentRef.setInput('centerIdInput', 'center-1');
    fixture.detectChanges();

    (
      component as unknown as {
        previewUrl: { set: (val: string | null) => void };
      }
    ).previewUrl.set('data:image/png;base64,abc');
    fixture.detectChanges();

    const drawBtn = fixture.nativeElement.querySelector(
      'button[tuiButton][appearance="accent"]',
    ) as HTMLButtonElement | null;

    expect(drawBtn).not.toBeNull();
    expect(drawBtn?.getAttribute('data-size')).toBe('m');
    expect(drawBtn?.classList.contains('rounded-xl!')).toBe(false);
    expect(drawBtn?.classList.contains('shrink-0')).toBe(true);

    (
      component as unknown as { isSubmitting: { set: (val: boolean) => void } }
    ).isSubmitting.set(true);
    fixture.detectChanges();

    expect(drawBtn?.disabled).toBe(true);
    const cancelBtn = fixture.nativeElement.querySelector(
      '.lw-form-sheet-footer button[type="button"]',
    ) as HTMLButtonElement | null;
    expect(cancelBtn?.disabled).toBe(true);
  });

  it('does not render legacy checkbox or legacy button when creating an indoor topo', () => {
    componentRef.setInput('typeInput', 'indoor');
    componentRef.setInput('centerIdInput', 'center-1');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('input[type="checkbox"]')).toBeNull();
    expect(
      el.querySelector(
        'button[iconStart="@tui.archive"], button[iconStart="@tui.archive-restore"]',
      ),
    ).toBeNull();
  });
});

describe('TopoFormComponent - Indoor Topo Legacy Toggle Button', () => {
  it('renders a reversible button instead of a checkbox when editing an indoor topo', async () => {
    const completeWith = vi.fn();
    const complete = vi.fn();
    const setTopoLegacy = vi.fn().mockResolvedValue(true);
    const confirm = vi.fn().mockResolvedValue(true);
    const toastSuccess = vi.fn();

    await TestBed.configureTestingModule({
      imports: [TopoFormComponent, TranslateModule.forRoot()],
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            data: {
              type: 'indoor',
              centerId: 'center-1',
              indoorTopoData: {
                id: 'topo-1',
                name: 'Muro 1',
                image_url: 'muro.jpg',
                legacy: false,
              },
              initialRoutes: [],
              initialRouteIds: [],
            },
            completeWith,
            $implicit: { complete },
          },
        },
        { provide: AppDialogsService, useValue: { confirm } },
        {
          provide: AuthStateService,
          useValue: {
            isAdmin: vi.fn().mockReturnValue(true),
            canCreateIndoorRoute: vi.fn().mockReturnValue(true),
            canCreateIndoorTopo: vi.fn().mockReturnValue(true),
            canCreateIndoorInCenter: vi.fn().mockReturnValue(true),
            canCreateIndoorLine: vi.fn().mockReturnValue(true),
            canEditIndoorLine: vi.fn().mockReturnValue(true),
          },
        },
        {
          provide: IndoorService,
          useValue: {
            getCenterById: vi.fn().mockResolvedValue(null),
            openIndoorRouteForm: vi.fn(),
            openIndoorTopoForm: vi.fn().mockResolvedValue('topo-new-2'),
            createTopo: vi.fn(),
            updateTopo: vi.fn().mockResolvedValue(true),
            getWallPanels: vi.fn().mockResolvedValue([]),
            saveWallPanels: vi.fn().mockResolvedValue([]),
            setTopoLegacy,
            deleteRoute: vi.fn().mockResolvedValue(true),
            reloadCenterRoutes: vi.fn(),
            uploadAsset: vi.fn(),
          },
        },
        {
          provide: ToposService,
          useValue: {
            openTopoPathEditor: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            uploadPhoto: vi.fn(),
            removeRoute: vi.fn(),
            addRoute: vi.fn(),
            updateRouteOrder: vi.fn(),
            bulkUpdateRoutePaths: vi.fn(),
          },
        },
        {
          provide: SupabaseService,
          useValue: {
            whenReady: vi.fn().mockResolvedValue(undefined),
            authUserId: vi.fn().mockReturnValue('user-1'),
            client: {
              from: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  eq: vi.fn().mockResolvedValue({ data: [], error: null }),
                }),
              }),
            },
            getPublicUrl: vi.fn().mockReturnValue('https://example.com/a.jpg'),
            getTopoSignedUrl: vi.fn(),
          },
        },
        {
          provide: OutdoorDataService,
          useValue: {
            cragDetail: signal(null),
            selectedCragSlug: signal(''),
            topoPhotoVersion: signal(1),
            topoDetailResource: { reload: vi.fn() },
          },
        },
        {
          provide: IndoorDataService,
          useValue: { centerToposResource: { reload: vi.fn() } },
        },
        {
          provide: CragRoutesDataService,
          useValue: { cragRoutes: signal([]) },
        },
        {
          provide: ToastService,
          useValue: { success: toastSuccess, error: vi.fn() },
        },
        { provide: Location, useValue: { back: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(TopoFormComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('input[type="checkbox"]')).toBeNull();
    expect(el.querySelector('#routes-select')).toBeNull();
    expect(el.textContent).toContain('topos.markAsLegacyAction');

    await component.toggleIndoorTopoLegacy();
    fixture.detectChanges();

    expect(confirm).toHaveBeenCalledTimes(1);
    expect(setTopoLegacy).toHaveBeenCalledWith('topo-1', true);
    expect(component.model().legacy).toBe(true);
    expect(el.textContent).toContain('topos.unmarkAsLegacyAction');
    expect(toastSuccess).toHaveBeenCalledWith(
      'messages.toasts.topoMarkedLegacy',
    );

    await component.toggleIndoorTopoLegacy();
    fixture.detectChanges();

    expect(setTopoLegacy).toHaveBeenCalledWith('topo-1', false);
    expect(component.model().legacy).toBe(false);
    expect(el.textContent).toContain('topos.markAsLegacyAction');
    expect(toastSuccess).toHaveBeenCalledWith(
      'messages.toasts.topoUnmarkedLegacy',
    );

    await component.goBack();
    expect(completeWith).toHaveBeenCalledWith(true);
  });

  it('opens a new indoor topo form with same name and archiveSourceTopoId from edit mode', async () => {
    const completeWith = vi.fn();
    const openIndoorTopoForm = vi.fn().mockResolvedValue('topo-new-2');

    await TestBed.configureTestingModule({
      imports: [TopoFormComponent, TranslateModule.forRoot()],
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            data: {
              type: 'indoor',
              centerId: 'center-1',
              indoorTopoData: {
                id: 'topo-old-1',
                name: 'Plafón Principal',
                image_url: 'old.jpg',
                legacy: false,
              },
              initialRoutes: [],
              initialRouteIds: [],
            },
            completeWith,
            $implicit: { complete: vi.fn() },
          },
        },
        {
          provide: AppDialogsService,
          useValue: { confirm: vi.fn().mockResolvedValue(true) },
        },
        {
          provide: AuthStateService,
          useValue: {
            isAdmin: vi.fn().mockReturnValue(true),
            canCreateIndoorRoute: vi.fn().mockReturnValue(true),
            canCreateIndoorTopo: vi.fn().mockReturnValue(true),
            canCreateIndoorInCenter: vi.fn().mockReturnValue(true),
            canCreateIndoorLine: vi.fn().mockReturnValue(true),
            canEditIndoorLine: vi.fn().mockReturnValue(true),
          },
        },
        {
          provide: IndoorService,
          useValue: {
            getCenterById: vi.fn().mockResolvedValue(null),
            openIndoorRouteForm: vi.fn(),
            openIndoorTopoForm,
            createTopo: vi.fn(),
            updateTopo: vi.fn().mockResolvedValue(true),
            getWallPanels: vi.fn().mockResolvedValue([]),
            saveWallPanels: vi.fn().mockResolvedValue([]),
            setTopoLegacy: vi.fn().mockResolvedValue(true),
            deleteRoute: vi.fn().mockResolvedValue(true),
            reloadCenterRoutes: vi.fn(),
            uploadAsset: vi.fn(),
          },
        },
        {
          provide: ToposService,
          useValue: {
            openTopoPathEditor: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            uploadPhoto: vi.fn(),
            removeRoute: vi.fn(),
            addRoute: vi.fn(),
            updateRouteOrder: vi.fn(),
            bulkUpdateRoutePaths: vi.fn(),
          },
        },
        {
          provide: SupabaseService,
          useValue: {
            whenReady: vi.fn().mockResolvedValue(undefined),
            authUserId: vi.fn().mockReturnValue('user-1'),
            client: {
              from: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  eq: vi.fn().mockResolvedValue({ data: [], error: null }),
                }),
              }),
            },
            getPublicUrl: vi.fn().mockReturnValue('https://example.com/a.jpg'),
            getTopoSignedUrl: vi.fn(),
          },
        },
        {
          provide: OutdoorDataService,
          useValue: {
            cragDetail: signal(null),
            selectedCragSlug: signal(''),
            topoPhotoVersion: signal(1),
            topoDetailResource: { reload: vi.fn() },
          },
        },
        {
          provide: IndoorDataService,
          useValue: { centerToposResource: { reload: vi.fn() } },
        },
        {
          provide: CragRoutesDataService,
          useValue: { cragRoutes: signal([]) },
        },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn() },
        },
        { provide: Location, useValue: { back: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(TopoFormComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'topos.createNewVersionAction',
    );

    await component.createNewTopoVersion();

    expect(openIndoorTopoForm).toHaveBeenCalledWith(
      'center-1',
      undefined,
      undefined,
      {
        initialName: 'Plafón Principal',
        archiveSourceTopoId: 'topo-old-1',
      },
    );
    expect(completeWith).toHaveBeenCalledWith('topo-new-2');
  });

  it('prefills name and archives previous topo when submitting a new topo version', async () => {
    const completeWith = vi.fn();
    const createTopo = vi
      .fn()
      .mockResolvedValue({ id: 'topo-new-2', name: 'Plafón Principal' });
    const setTopoLegacy = vi.fn().mockResolvedValue(true);

    await TestBed.configureTestingModule({
      imports: [TopoFormComponent, TranslateModule.forRoot()],
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            data: {
              type: 'indoor',
              centerId: 'center-1',
              initialName: 'Plafón Principal',
              archiveSourceTopoId: 'topo-old-1',
              initialRoutes: [],
              initialRouteIds: [],
            },
            completeWith,
            $implicit: { complete: vi.fn() },
          },
        },
        {
          provide: AppDialogsService,
          useValue: { confirm: vi.fn().mockResolvedValue(true) },
        },
        {
          provide: AuthStateService,
          useValue: {
            isAdmin: vi.fn().mockReturnValue(true),
            canCreateIndoorRoute: vi.fn().mockReturnValue(true),
            canCreateIndoorTopo: vi.fn().mockReturnValue(true),
            canCreateIndoorInCenter: vi.fn().mockReturnValue(true),
            canCreateIndoorLine: vi.fn().mockReturnValue(true),
            canEditIndoorLine: vi.fn().mockReturnValue(true),
          },
        },
        {
          provide: IndoorService,
          useValue: {
            getCenterById: vi.fn().mockResolvedValue(null),
            openIndoorRouteForm: vi.fn(),
            openIndoorTopoForm: vi.fn(),
            createTopo,
            updateTopo: vi.fn().mockResolvedValue(true),
            getWallPanels: vi.fn().mockResolvedValue([]),
            saveWallPanels: vi.fn().mockResolvedValue([]),
            setTopoLegacy,
            deleteRoute: vi.fn().mockResolvedValue(true),
            reloadCenterRoutes: vi.fn(),
            uploadAsset: vi.fn(),
          },
        },
        {
          provide: ToposService,
          useValue: {
            openTopoPathEditor: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            uploadPhoto: vi.fn(),
            removeRoute: vi.fn(),
            addRoute: vi.fn(),
            updateRouteOrder: vi.fn(),
            bulkUpdateRoutePaths: vi.fn(),
          },
        },
        {
          provide: SupabaseService,
          useValue: {
            whenReady: vi.fn().mockResolvedValue(undefined),
            authUserId: vi.fn().mockReturnValue('user-1'),
            client: {
              from: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  eq: vi.fn().mockResolvedValue({ data: [], error: null }),
                }),
              }),
            },
            getPublicUrl: vi.fn().mockReturnValue('https://example.com/a.jpg'),
            getTopoSignedUrl: vi.fn(),
          },
        },
        {
          provide: OutdoorDataService,
          useValue: {
            cragDetail: signal(null),
            selectedCragSlug: signal(''),
            topoPhotoVersion: signal(1),
            topoDetailResource: { reload: vi.fn() },
          },
        },
        {
          provide: IndoorDataService,
          useValue: { centerToposResource: { reload: vi.fn() } },
        },
        {
          provide: CragRoutesDataService,
          useValue: { cragRoutes: signal([]) },
        },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn() },
        },
        { provide: Location, useValue: { back: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(TopoFormComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.model().name).toBe('Plafón Principal');
    expect(component.model().photo).toBeNull();
    expect(component.isEdit()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain(
      'topos.newVersionArchiveHint',
    );

    await component.onSubmit(new Event('submit'));
    await Promise.resolve();

    expect(createTopo).toHaveBeenCalledWith(
      expect.objectContaining({
        center_id: 'center-1',
        name: 'Plafón Principal',
        legacy: false,
      }),
    );
    expect(setTopoLegacy).toHaveBeenCalledWith('topo-old-1', true);
    expect(completeWith).toHaveBeenCalledWith('topo-new-2');
  });
});
