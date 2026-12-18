import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TuiDialogService } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';

import { TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthStateService } from '../../services/auth-state.service';
import { IndoorDataService } from '../../services/indoor-data.service';
import { IndoorService } from '../../services/indoor.service';
import { LayoutService } from '../../services/layout.service';
import { OutdoorDataService } from '../../services/outdoor-data.service';
import { RoutesService } from '../../services/routes.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { ToposService } from '../../services/topos.service';

import {
  DetectedHold,
  TopoPathEditorResult,
  TopoRouteWithRoute,
} from '../../models';

import { IS_BROWSER } from '../../app/is-browser';

import {
  TopoPathEditorConfig,
  TopoPathEditorDialogComponent,
} from './topo-path-editor-dialog';

describe('TopoPathEditorDialogComponent - deleting paths', () => {
  let mockToposService: {
    removeRoute: ReturnType<typeof vi.fn>;
    addRoute: ReturnType<typeof vi.fn>;
    updateRouteOrder: ReturnType<typeof vi.fn>;
    bulkUpdateRoutePaths: ReturnType<typeof vi.fn>;
  };
  let mockDialogs: { open: ReturnType<typeof vi.fn> };
  let mockUpsert: ReturnType<typeof vi.fn>;
  let completeWith: ReturnType<typeof vi.fn>;

  function createRoute(routeId: number, hasPath: boolean): TopoRouteWithRoute {
    return {
      topo_id: 10,
      route_id: routeId,
      number: 1,
      path: hasPath
        ? {
            points: [
              { x: 0.1, y: 0.9 },
              { x: 0.2, y: 0.2 },
            ],
            type: 'line',
          }
        : null,
      route: {
        id: routeId,
        name: `Route ${routeId}`,
        slug: `route-${routeId}`,
        grade: 14,
        climbing_kind: 'sport',
        height: 20,
        own_ascent: null,
        project: false,
      } as TopoRouteWithRoute['route'],
    };
  }

  let mockIndoorService: {
    getCenterById: ReturnType<typeof vi.fn>;
    invalidateTopoCache: ReturnType<typeof vi.fn>;
    reloadCenterRoutes: ReturnType<typeof vi.fn>;
    openIndoorRouteForm: ReturnType<typeof vi.fn>;
    createRoute: ReturnType<typeof vi.fn>;
    createRouteAscent: ReturnType<typeof vi.fn>;
    getTopoHolds: ReturnType<typeof vi.fn>;
  };
  let mockDeleteEq: ReturnType<typeof vi.fn>;
  let mockToast: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    info: ReturnType<typeof vi.fn>;
    logError: ReturnType<typeof vi.fn>;
  };

  async function setup(
    config: TopoPathEditorConfig,
    options?: { isNotDesktop?: boolean },
  ) {
    mockToposService = {
      removeRoute: vi.fn().mockResolvedValue(undefined),
      addRoute: vi.fn().mockResolvedValue(undefined),
      updateRouteOrder: vi.fn().mockResolvedValue(undefined),
      bulkUpdateRoutePaths: vi.fn().mockResolvedValue(undefined),
    };
    mockDialogs = { open: vi.fn().mockReturnValue(of(true)) };
    mockUpsert = vi.fn().mockResolvedValue({ data: null, error: null });
    mockDeleteEq = vi.fn().mockResolvedValue({ data: null, error: null });
    mockIndoorService = {
      getCenterById: vi.fn().mockResolvedValue(null),
      invalidateTopoCache: vi.fn(),
      reloadCenterRoutes: vi.fn(),
      openIndoorRouteForm: vi.fn().mockResolvedValue(false),
      createRoute: vi.fn().mockResolvedValue({
        id: 'quick-route-1',
        name: 'Quick AI Route',
        color: null,
      }),
      createRouteAscent: vi.fn().mockResolvedValue(null),
      getTopoHolds: vi.fn().mockResolvedValue([]),
    };
    mockToast = {
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      logError: vi.fn(),
    };
    completeWith = vi.fn();

    await TestBed.configureTestingModule({
      imports: [TopoPathEditorDialogComponent, TranslateModule.forRoot()],
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: { data: config, completeWith },
        },
        { provide: TuiDialogService, useValue: mockDialogs },
        { provide: ToposService, useValue: mockToposService },
        {
          provide: AuthStateService,
          useValue: {
            isAdmin: signal(true),
            adminIndoorCenters: signal([]),
            routesetterIndoorCenters: signal([]),
            canCreateIndoorRoute: vi.fn().mockReturnValue(true),
            canEditIndoorTopo: vi.fn().mockReturnValue(true),
            canEditIndoorRoute: vi.fn().mockReturnValue(true),
            canCreateIndoorLine: vi.fn().mockReturnValue(true),
            canEditIndoorLine: vi.fn().mockReturnValue(true),
          },
        },
        {
          provide: IndoorService,
          useValue: mockIndoorService,
        },
        {
          provide: IndoorDataService,
          useValue: { topoDetailResource: { reload: vi.fn() } },
        },
        {
          provide: LayoutService,
          useValue: {
            isMobile: signal(options?.isNotDesktop ?? false),
            isNotDesktop: signal(options?.isNotDesktop ?? false),
          },
        },
        {
          provide: OutdoorDataService,
          useValue: {
            cragDetail: signal(null),
            topoDetailResource: { reload: vi.fn() },
            cragDetailResource: { reload: vi.fn() },
          },
        },
        { provide: RoutesService, useValue: {} },
        {
          provide: SupabaseService,
          useValue: {
            whenReady: vi.fn().mockResolvedValue(undefined),
            authUserId: signal('user-1'),
            client: {
              from: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    order: vi.fn().mockResolvedValue({ data: [], error: null }),
                    single: vi
                      .fn()
                      .mockResolvedValue({ data: null, error: null }),
                  }),
                }),
                upsert: mockUpsert,
                delete: vi.fn().mockReturnValue({ eq: mockDeleteEq }),
              }),
            },
          },
        },
        {
          provide: ToastService,
          useValue: mockToast,
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(TopoPathEditorDialogComponent);
    return fixture.componentInstance;
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it('persists path: null in outdoor standalone mode when a line is deleted and not redrawn', async () => {
    const tr1 = createRoute(1, true);
    const tr2 = createRoute(2, true);
    const component = await setup({
      imageUrl: 'https://example.com/topo.jpg',
      topoRoutes: [tr1, tr2],
      topoId: 10,
      standalone: true,
      isIndoor: false,
      cragId: 5,
    });

    await component.removePath(tr1);
    await component.saveAll();

    expect(mockToposService.bulkUpdateRoutePaths).toHaveBeenCalledWith(
      10,
      [
        { routeId: 1, path: null },
        expect.objectContaining({
          routeId: 2,
          path: expect.objectContaining({ points: tr2.path!.points }),
        }),
      ],
      false,
    );
    expect(completeWith).toHaveBeenCalledWith(true);
  });

  it('returns path: null in non-standalone mode when the only line is deleted', async () => {
    const tr1 = createRoute(1, true);
    const component = await setup({
      imageUrl: 'https://example.com/topo.jpg',
      topoRoutes: [tr1],
      topoId: 10,
      standalone: false,
      isIndoor: false,
      cragId: 5,
    });

    await component.removePath(tr1);
    await component.saveAll();

    expect(completeWith).toHaveBeenCalledWith(
      expect.objectContaining<Partial<TopoPathEditorResult>>({
        saved: true,
        paths: [{ routeId: 1, path: null }],
      }),
    );
  });

  it('persists path: null when all points are removed via removePoint', async () => {
    const tr1 = createRoute(1, true);
    tr1.path!.points = [{ x: 0.5, y: 0.5 }];
    const component = await setup({
      imageUrl: 'https://example.com/topo.jpg',
      topoRoutes: [tr1],
      topoId: 10,
      standalone: true,
      isIndoor: false,
      cragId: 5,
    });

    component.removePoint(new MouseEvent('contextmenu'), 1, 0);
    await component.saveAll();

    expect(mockToposService.bulkUpdateRoutePaths).toHaveBeenCalledWith(
      10,
      [{ routeId: 1, path: null }],
      false,
    );
  });

  it('persists route order in outdoor standalone mode when reordered without drawing', async () => {
    const tr1 = createRoute(1, false);
    const tr2 = createRoute(2, false);
    const component = await setup({
      imageUrl: 'https://example.com/topo.jpg',
      topoRoutes: [tr1, tr2],
      topoId: 10,
      standalone: true,
      isIndoor: false,
      cragId: 5,
    });

    component.dropRoute({
      previousIndex: 0,
      currentIndex: 1,
    } as CdkDragDrop<TopoRouteWithRoute[]>);
    await component.saveAll();

    expect(mockToposService.updateRouteOrder).toHaveBeenNthCalledWith(
      1,
      10,
      2,
      0,
      false,
    );
    expect(mockToposService.updateRouteOrder).toHaveBeenNthCalledWith(
      2,
      10,
      1,
      1,
      false,
    );
    expect(completeWith).toHaveBeenCalledWith(true);
  });

  it('persists route order in indoor standalone mode when reordered without drawing', async () => {
    const tr1 = createRoute(1, true);
    const tr2 = createRoute(2, true);
    const component = await setup({
      imageUrl: 'https://example.com/topo.jpg',
      topoRoutes: [tr1, tr2],
      topoId: 'topo-10',
      standalone: true,
      isIndoor: true,
      centerId: 'center-1',
    });

    component.dropRoute({
      previousIndex: 0,
      currentIndex: 1,
    } as CdkDragDrop<TopoRouteWithRoute[]>);
    await component.saveAll();

    expect(mockUpsert).toHaveBeenCalledTimes(2);
    expect(mockUpsert).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        topo_id: 'topo-10',
        route_id: '2',
        number: 0,
      }),
    );
    expect(mockUpsert).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        topo_id: 'topo-10',
        route_id: '1',
        number: 1,
      }),
    );
    expect(completeWith).toHaveBeenCalledWith(true);
  });

  it('blocks saving an indoor route without a drawn line', async () => {
    const tr1 = createRoute(1, false);
    const component = await setup({
      imageUrl: 'https://example.com/topo.jpg',
      topoRoutes: [tr1],
      topoId: 'topo-10',
      standalone: true,
      isIndoor: true,
      centerId: 'center-1',
    });

    component.dropRoute({
      previousIndex: 0,
      currentIndex: 0,
    } as CdkDragDrop<TopoRouteWithRoute[]>);
    await component.saveAll();

    expect(mockUpsert).not.toHaveBeenCalled();
    expect(completeWith).not.toHaveBeenCalled();
  });

  it('in singleRouteMode starts on setup without sidebar on both desktop and mobile', async () => {
    const existing = createRoute(99, true);
    const component = await setup(
      {
        imageUrl: 'https://example.com/topo.jpg',
        topoRoutes: [existing],
        topoId: 'topo-10',
        standalone: true,
        isIndoor: true,
        singleRouteMode: true,
        nextRouteNumber: 3,
        centerId: 'center-1',
      },
      { isNotDesktop: false },
    );

    const internal = component as unknown as {
      singleRouteStep: () => 'setup' | 'draw';
      setSelectedRouteIsTraverse: (isTraverse: boolean) => void;
      startSingleRouteDrawing: () => void;
      openSingleRouteSetup: () => void;
    };

    expect(component.topoRoutes).toHaveLength(1);
    expect(component.topoRoutes[0].route_id).not.toBe(99);
    expect(component.selectedRoute()).toBe(component.topoRoutes[0]);
    expect(component.sidebarOpen()).toBe(false);
    expect(internal.singleRouteStep()).toBe('setup');
    expect(component.pathsMap.size).toBe(1);
    expect(
      component.pathsMap.get(component.topoRoutes[0].route_id)?.points,
    ).toEqual([]);

    // Switch to traverse during setup (automatically maps to line), then start drawing
    internal.setSelectedRouteIsTraverse(true);
    internal.startSingleRouteDrawing();

    expect(internal.singleRouteStep()).toBe('draw');
    expect(component.pathsMap.get(component.topoRoutes[0].route_id)).toEqual(
      expect.objectContaining({
        type: 'line',
        isTraverse: true,
      }),
    );

    // Can reopen instructions overlay from draw step
    internal.openSingleRouteSetup();
    expect(internal.singleRouteStep()).toBe('setup');
  });

  it('in singleRouteMode opens the route form after drawing and saves the path with the created route color', async () => {
    const createdRoute = {
      id: 'route-new-1',
      name: 'New Boulder',
      slug: 'new-boulder',
      grade: 18,
      climbing_kind: 'boulder',
      color: '#3B82F6',
      center_id: 'center-1',
      topo_id: 'topo-10',
      legacy: false,
      user_creator_id: 'user-1',
      created_at: '2026-01-01T00:00:00Z',
    };
    const component = await setup({
      imageUrl: 'https://example.com/topo.jpg',
      topoRoutes: [],
      topoId: 'topo-10',
      standalone: true,
      isIndoor: true,
      singleRouteMode: true,
      nextRouteNumber: 4,
      centerId: 'center-1',
    });

    const draft = component.selectedRoute()!;
    component.pathsMap.set(draft.route_id, {
      points: [
        { x: 0.25, y: 0.8, state: 'start' },
        { x: 0.5, y: 0.2, state: 'top' },
      ],
      type: 'circle',
      isTraverse: false,
      _ref: draft,
    });
    mockIndoorService.openIndoorRouteForm.mockResolvedValueOnce(createdRoute);

    await component.saveAll();

    expect(mockIndoorService.openIndoorRouteForm).toHaveBeenCalledWith(
      'center-1',
      undefined,
      {
        hideTopo: true,
        defaultTopoId: 'topo-10',
      },
    );
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        topo_id: 'topo-10',
        route_id: 'route-new-1',
        number: 4,
        user_creator_id: 'user-1',
        path: expect.objectContaining({
          color: '#3B82F6',
          type: 'circle',
          isTraverse: false,
          points: [
            { x: 0.25, y: 0.8, state: 'start' },
            { x: 0.5, y: 0.2, state: 'top' },
          ],
        }),
      }),
    );
    expect(mockIndoorService.invalidateTopoCache).toHaveBeenCalledWith(
      'topo-10',
    );
    expect(mockIndoorService.reloadCenterRoutes).toHaveBeenCalled();
    expect(completeWith).toHaveBeenCalledWith({
      saved: true,
      newIndoorRoutes: [createdRoute],
    });
  });

  it('in singleRouteMode keeps drawn points and stays open when the route form is cancelled', async () => {
    const component = await setup({
      imageUrl: 'https://example.com/topo.jpg',
      topoRoutes: [],
      topoId: 'topo-10',
      standalone: true,
      isIndoor: true,
      singleRouteMode: true,
      centerId: 'center-1',
    });

    const draft = component.selectedRoute()!;
    component.pathsMap.set(draft.route_id, {
      points: [{ x: 0.4, y: 0.6, state: 'neutral' }],
      type: 'circle',
      _ref: draft,
    });
    mockIndoorService.openIndoorRouteForm.mockResolvedValueOnce(false);

    await component.saveAll();

    expect(mockUpsert).not.toHaveBeenCalled();
    expect(completeWith).not.toHaveBeenCalled();
    expect(component.pathsMap.get(draft.route_id)?.points).toHaveLength(1);
  });

  it('in singleRouteMode rolls back the created route if persisting indoor_topo_routes fails', async () => {
    const createdRoute = {
      id: 'route-fail-1',
      name: 'Fail Boulder',
      color: '#EF4444',
    };
    const component = await setup({
      imageUrl: 'https://example.com/topo.jpg',
      topoRoutes: [],
      topoId: 'topo-10',
      standalone: true,
      isIndoor: true,
      singleRouteMode: true,
      centerId: 'center-1',
    });

    const draft = component.selectedRoute()!;
    component.pathsMap.set(draft.route_id, {
      points: [
        { x: 0.3, y: 0.7, state: 'start' },
        { x: 0.5, y: 0.25, state: 'top' },
      ],
      type: 'circle',
      _ref: draft,
    });
    mockIndoorService.openIndoorRouteForm.mockResolvedValueOnce(createdRoute);
    mockUpsert.mockResolvedValueOnce({
      data: null,
      error: { message: 'RLS error' },
    });

    await component.saveAll();

    expect(mockDeleteEq).toHaveBeenCalledWith('id', 'route-fail-1');
    expect(mockToast.error).toHaveBeenCalled();
    expect(completeWith).not.toHaveBeenCalled();
  });

  it('in singleRouteMode clears only draft points and keeps the draft route selected', async () => {
    const component = await setup({
      imageUrl: 'https://example.com/topo.jpg',
      topoRoutes: [],
      topoId: 'topo-10',
      standalone: true,
      isIndoor: true,
      singleRouteMode: true,
      centerId: 'center-1',
    });

    const draft = component.selectedRoute()!;
    component.pathsMap.set(draft.route_id, {
      points: [{ x: 0.2, y: 0.5 }],
      type: 'line',
      isTraverse: true,
      _ref: draft,
    });

    await component.clearAllPaths();

    expect(component.selectedRoute()).toBe(draft);
    expect(component.pathsMap.get(draft.route_id)).toEqual(
      expect.objectContaining({
        points: [],
        type: 'line',
        isTraverse: true,
      }),
    );
  });

  it('in quickAiMode reuses the editable single-route toolbar, hides top close button, shows large centered roll button, and creates directly from footer', async () => {
    const holds: DetectedHold[] = [
      {
        id: 'h1',
        x: 0.2,
        y: 0.88,
        w: 0.04,
        h: 0.04,
        confidence: 0.9,
        difficulty: 3,
        role: 'foot',
        source: 'yolo',
      },
      {
        id: 'h2',
        x: 0.35,
        y: 0.86,
        w: 0.04,
        h: 0.04,
        confidence: 0.9,
        difficulty: 3,
        role: 'foot',
        source: 'yolo',
      },
      {
        id: 'h3',
        x: 0.55,
        y: 0.85,
        w: 0.04,
        h: 0.04,
        confidence: 0.9,
        difficulty: 3,
        role: 'foot',
        source: 'yolo',
      },
      {
        id: 'h4',
        x: 0.3,
        y: 0.72,
        w: 0.05,
        h: 0.05,
        confidence: 0.9,
        difficulty: 4,
        role: 'hand',
        source: 'yolo',
      },
      {
        id: 'h5',
        x: 0.42,
        y: 0.62,
        w: 0.045,
        h: 0.045,
        confidence: 0.9,
        difficulty: 5,
        role: 'hand',
        source: 'yolo',
      },
      {
        id: 'h6',
        x: 0.35,
        y: 0.48,
        w: 0.045,
        h: 0.045,
        confidence: 0.9,
        difficulty: 5,
        role: 'hand',
        source: 'yolo',
      },
      {
        id: 'h7',
        x: 0.5,
        y: 0.35,
        w: 0.045,
        h: 0.045,
        confidence: 0.9,
        difficulty: 5,
        role: 'hand',
        source: 'yolo',
      },
      {
        id: 'h8',
        x: 0.45,
        y: 0.2,
        w: 0.05,
        h: 0.05,
        confidence: 0.9,
        difficulty: 4,
        role: 'hand',
        source: 'yolo',
      },
      {
        id: 'h9',
        x: 0.6,
        y: 0.14,
        w: 0.05,
        h: 0.05,
        confidence: 0.9,
        difficulty: 4,
        role: 'hand',
        source: 'yolo',
      },
    ];

    const component = await setup({
      imageUrl: 'https://example.com/topo.jpg',
      topoRoutes: [],
      topoName: 'Desplome 20°',
      topoId: 'topo-10',
      standalone: true,
      isIndoor: true,
      singleRouteMode: true,
      quickAiMode: true,
      quickAiHolds: holds,
      canCreateRoute: true,
      centerId: 'center-1',
    });

    const fixture = TestBed.createComponent(TopoPathEditorDialogComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-single-route-setup]')).toBeNull();
    expect(el.querySelector('[data-single-route-toolbar]')).not.toBeNull();
    expect(el.querySelector('button[iconStart="@tui.x"]')).toBeNull();
    expect(el.querySelector('h2')).toBeNull();
    expect(el.querySelector('#quick-ai-route-name')).toBeNull();

    const rollBtn = el.querySelector(
      'button[iconStart="@tui.refresh-cw"]',
    ) as HTMLButtonElement | null;
    expect(rollBtn).not.toBeNull();
    expect(rollBtn?.closest('footer')).toBeNull();
    // Roll button floats over the path image (canvas overlay), anchored at bottom-right.
    // Positioned on a wrapper because Taiga's [tuiButton] forces position: relative.
    expect(rollBtn?.closest('.canvas-area')).not.toBeNull();
    const rollWrapper = rollBtn?.closest('.absolute');
    expect(rollWrapper?.classList.contains('bottom-4')).toBe(true);
    expect(rollWrapper?.classList.contains('right-3')).toBe(true);
    expect(rollBtn?.classList.contains('absolute')).toBe(false);
    expect(rollBtn?.getAttribute('data-size')).toBe('l');

    const footerButtons = Array.from(
      el.querySelectorAll('footer.editor-footer button[tuiButton]'),
    );
    // Only cancel and create in the footer; no foot button there.
    expect(footerButtons).toHaveLength(2);
    expect(
      el.querySelector('footer.editor-footer [data-foot-rule-button]'),
    ).toBeNull();
    const footButton = el.querySelector(
      '.canvas-area [data-foot-rule-indicator]',
    ) as HTMLButtonElement | null;
    expect(footButton).not.toBeNull();
    expect(footButton?.tagName).toBe('BUTTON');
    const toolbar = el.querySelector('[data-single-route-toolbar]');
    expect(toolbar?.querySelector('tui-segmented')).not.toBeNull();
    expect(toolbar?.querySelector('[data-foot-rule-button]')).toBeNull();
    // The top form keeps only grade and moves: no foot selector up there.
    expect(el.querySelector('#quick-ai-foot-rule')).toBeNull();

    // Foot panel: four options, and the by-type list scrolls inside a
    // tui-scrollbar (faded at the bottom) with Apply outside the fade.
    footButton?.click();
    fixture.detectChanges();
    expect(el.querySelector('[data-foot-option="free"]')).not.toBeNull();
    expect(el.querySelector('[data-foot-option="marked"]')).not.toBeNull();
    // Campus option with crossed foot, plus the on-canvas rule indicator button.
    const campus = el.querySelector('[data-foot-option="campus"]');
    expect(campus).not.toBeNull();
    expect(campus?.querySelector('.campus-icon')).not.toBeNull();
    expect(el.querySelector('[data-foot-rule-indicator]')).not.toBeNull();
    const byType = el.querySelector(
      '[data-foot-by-type]',
    ) as HTMLButtonElement | null;
    expect(byType).not.toBeNull();
    byType?.click();
    fixture.detectChanges();
    const footScroll = el.querySelector('tui-scrollbar.foot-types-scroll');
    expect(footScroll).not.toBeNull();
    expect(footScroll?.querySelector('[data-foot-types]')).not.toBeNull();
    expect(
      footScroll?.querySelectorAll('[data-foot-type]').length,
    ).toBeGreaterThan(2);
    const apply = el.querySelector('[data-foot-type-apply]');
    expect(apply).not.toBeNull();
    expect(footScroll?.contains(apply)).toBe(false);

    const draft = component.selectedRoute()!;
    expect(
      (component.pathsMap.get(draft.route_id)?.points.length ?? 0) >= 2,
    ).toBe(true);

    await component.saveAll();

    expect(mockIndoorService.createRoute).toHaveBeenCalled();
    expect(mockUpsert).toHaveBeenCalled();
    expect(completeWith).toHaveBeenCalledWith(
      expect.objectContaining({ saved: true }),
    );
  });
});
