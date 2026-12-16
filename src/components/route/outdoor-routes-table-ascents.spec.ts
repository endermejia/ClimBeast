import { PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { AscentsService } from '../../services/ascents.service';
import { AuthStateService } from '../../services/auth-state.service';
import { CragRoutesDataService } from '../../services/crag-routes-data.service';
import { LayoutService } from '../../services/layout.service';
import { OutdoorDataService } from '../../services/outdoor-data.service';
import { RoutesService } from '../../services/routes.service';
import { ToastService } from '../../services/toast.service';
import { ToposService } from '../../services/topos.service';

import { RouteItem, RoutesTableRow } from '../../models';

import { createSignalEvent, SignalEventBus } from '../../utils';

import { IS_BROWSER } from '../../app/is-browser';
import { OutdoorRoutesTableComponent } from './outdoor-routes-table';

function createMockRoute(id: number): RouteItem {
  return {
    id,
    name: `Route ${id}`,
    slug: `route-${id}`,
    grade: 15,
    climbing_kind: 'sport',
    crag_id: 10,
    crag_name: 'Crag 10',
    crag_slug: 'crag-10',
    area_id: 1,
    area_name: 'Area 1',
    area_slug: 'area-1',
    height: 20,
    ascent_count: 3,
    rating: 4,
    liked: false,
    project: false,
    climbed: false,
    own_ascent: null,
    topos: [],
    equippers: [],
  } as unknown as RouteItem;
}

describe('OutdoorRoutesTableComponent ascent & project updates', () => {
  let ascentCreatedBus: SignalEventBus<unknown>;
  let ascentUpdatedBus: SignalEventBus<unknown>;
  let ascentDeletedBus: SignalEventBus<number | string>;
  let toggleRouteProjectMock: ReturnType<
    typeof vi.fn<() => Promise<boolean | null>>
  >;

  beforeEach(async () => {
    ascentCreatedBus = createSignalEvent<unknown>();
    ascentUpdatedBus = createSignalEvent<unknown>();
    ascentDeletedBus = createSignalEvent<number | string>();
    toggleRouteProjectMock = vi
      .fn<() => Promise<boolean | null>>()
      .mockResolvedValue(true);

    await TestBed.configureTestingModule({
      imports: [OutdoorRoutesTableComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        {
          provide: AppDialogsService,
          useValue: { confirm: vi.fn().mockResolvedValue(true) },
        },
        {
          provide: AscentsService,
          useValue: {
            ascentInfo: signal({}),
            ascentCreated: ascentCreatedBus.signal,
            ascentUpdated: ascentUpdatedBus.signal,
            ascentDeleted: ascentDeletedBus.signal,
            openAscentForm: vi.fn(),
            viewAscent: vi.fn(),
          },
        },
        {
          provide: AuthStateService,
          useValue: {
            canEditAsAdmin: signal(false),
            areaAdminPermissions: signal({}),
            checkRouteEditPermission: () => false,
          },
        },
        {
          provide: CragRoutesDataService,
          useValue: {
            cragRoutesResource: { reload: vi.fn() },
          },
        },
        {
          provide: LayoutService,
          useValue: { isMobile: signal(false) },
        },
        {
          provide: OutdoorDataService,
          useValue: {
            cragsList: signal([]),
            cragDetail: signal(null),
            areaTopos: signal([]),
            cragDetailResource: { reload: vi.fn() },
          },
        },
        {
          provide: RoutesService,
          useValue: {
            toggleRouteProject: toggleRouteProjectMock,
            openRouteForm: vi.fn(),
          },
        },
        {
          provide: ToastService,
          useValue: { error: vi.fn(), success: vi.fn() },
        },
        {
          provide: ToposService,
          useValue: { addRoute: vi.fn(), removeRoute: vi.fn() },
        },
      ],
    }).compileComponents();
  });

  it('emits routeUpdated whenever an ascent is created, updated, or deleted', () => {
    const fixture = TestBed.createComponent(OutdoorRoutesTableComponent);
    fixture.componentRef.setInput('data', [createMockRoute(1)]);
    const emitted: number[] = [];
    fixture.componentInstance.routeUpdated.subscribe(() => emitted.push(1));
    fixture.detectChanges();

    ascentCreatedBus.emit({ id: 101 });
    ascentUpdatedBus.emit({ id: 101, changes: {} });
    ascentDeletedBus.emit(101);
    TestBed.tick();

    expect(emitted.length).toBe(3);
  });

  it('emits routeUpdated when toggling project succeeds and skips when null', async () => {
    const fixture = TestBed.createComponent(OutdoorRoutesTableComponent);
    const route = createMockRoute(2);
    fixture.componentRef.setInput('data', [route]);
    let emitCount = 0;
    fixture.componentInstance.routeUpdated.subscribe(() => emitCount++);
    fixture.detectChanges();

    const row = { _ref: route } as unknown as RoutesTableRow;
    await (
      fixture.componentInstance as unknown as {
        onToggleProject: (r: RoutesTableRow) => Promise<void>;
      }
    ).onToggleProject(row);
    expect(emitCount).toBe(1);

    toggleRouteProjectMock.mockResolvedValueOnce(null);
    await (
      fixture.componentInstance as unknown as {
        onToggleProject: (r: RoutesTableRow) => Promise<void>;
      }
    ).onToggleProject(row);
    expect(emitCount).toBe(1);
  });
});
