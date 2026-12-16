import { Component, computed, inject, resource, signal } from '@angular/core';

import { TuiSortDirection } from '@taiga-ui/addon-table';
import type { TuiComparator } from '@taiga-ui/addon-table/types';
import { TuiAppearance, TuiButton, TuiDataList } from '@taiga-ui/core';
import {
  TuiBadge,
  TuiBadgedContent,
  TuiBadgeNotification,
  TuiSkeleton,
} from '@taiga-ui/kit';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';

import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { AuthStateService } from '../../services/auth-state.service';
import { FilterStateService } from '../../services/filter-state.service';
import { IndoorService } from '../../services/indoor.service';
import { LayoutService } from '../../services/layout.service';
import { TopoImageCacheService } from '../../services/topo-image-cache.service';

import {
  TopoFilterDialogComponent,
  type TopoFilterDialogData,
  type TopoFilterDialogResult,
} from '../../components/dialogs/topo-filter-dialog';
import { TopoRoutesTableComponent } from '../../components/topo/topo-routes-table';
import { TopoViewerComponent } from '../../components/topo/topo-viewer';
import type { TopoRouteRow } from '../../components/topo/topo.types';
import { OfflineNotCachedComponent } from '../../components/ui/offline-not-cached';
import {
  SectionHeaderAction,
  SectionHeaderComponent,
} from '../../components/ui/section-header';
import { SectionHeaderSkeletonComponent } from '../../components/ui/section-header-skeleton';

import { type IndoorTopoDto, type TopoDetail } from '../../models';

import { TOPO_ROUTE_SORTERS } from '../../pipes';
import { calculateRouteMoves, clamp } from '../../utils';

import { TopoPageBase } from '../area/topo-page-base';

@Component({
  selector: 'app-indoor-topo',
  imports: [
    OfflineNotCachedComponent,
    SectionHeaderComponent,
    SectionHeaderSkeletonComponent,
    TopoRoutesTableComponent,
    TopoViewerComponent,
    TranslatePipe,
    TuiAppearance,
    TuiBadge,
    TuiBadgedContent,
    TuiBadgeNotification,
    TuiButton,
    TuiDataList,
    TuiSkeleton,
  ],
  template: `
    <div class="h-full w-full">
      <section class="flex flex-col w-full h-full md:p-4">
        @let isMobile = layoutService.isMobile();
        @if (topo(); as t) {
          <div class="px-4 pt-4 pb-1.5 md:p-0 md:mb-4 shrink-0">
            <app-section-header
              [title]="t.name"
              [showLike]="false"
              [titleDropdown]="topoDropdown"
              [itemCount]="sortedAreaTopos().length"
              [actions]="headerActions()"
            >
              @if (showStandaloneAddRoute()) {
                <button
                  actionButtons
                  tuiButton
                  type="button"
                  size="s"
                  appearance="textfield"
                  iconStart="@tui.plus"
                  (click.zoneless)="openDrawNewRoute(t)"
                >
                  {{ 'topos.addRoute' | translate }}
                </button>
              }

              <ng-container titleInfo>
                @if (t.legacy) {
                  <span
                    tuiBadge
                    size="s"
                    appearance="neutral"
                    class="uppercase text-[10px] shrink-0"
                  >
                    {{ 'indoor.legacy' | translate }}
                  </span>
                }
              </ng-container>

              <ng-template #topoDropdown>
                <tui-data-list>
                  @for (item of sortedAreaTopos(); track item.id) {
                    <button
                      tuiOption
                      new
                      type="button"
                      [disabled]="item.id === t.id"
                      (click.zoneless)="navigateToTopo(item)"
                    >
                      {{ item.name }}
                    </button>
                  }
                </tui-data-list>
              </ng-template>
            </app-section-header>
          </div>

          <div
            class="grid grid-cols-1 grid-rows-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-cols-3 lg:grid-rows-1 w-full flex-1 min-h-0 gap-0 lg:gap-4 overflow-hidden"
          >
            <div
              class="relative w-full h-full lg:col-span-2 min-w-0 min-h-0 overflow-hidden"
            >
              <app-topo-viewer
                #topoViewer
                class="relative block w-full h-full min-w-0"
                [topoImage]="topoImageResource.value()"
                [topoName]="t.name"
                [renderedRoutes]="filteredRenderedTopoRoutes()"
                [hideUnselected]="true"
                [requireRouteSelection]="true"
                [hasAccess]="true"
                [isIndoor]="true"
                [selectedRouteId]="selectedRouteId()"
                [hoveredRouteId]="hoveredRouteId()"
                (selectedRouteIdChange)="selectedRouteId.set($event)"
                (hoveredRouteIdChange)="hoveredRouteId.set($event)"
                (imageRatioChange)="imageRatio.set($event)"
              />
              @if (hasAiHolds()) {
                <div class="absolute right-4 bottom-4 z-10 pointer-events-none">
                  <button
                    tuiButton
                    type="button"
                    size="s"
                    appearance="accent"
                    iconStart="@tui.sparkles"
                    class="pointer-events-auto"
                    (click.zoneless)="openQuickAiRoute(t)"
                  >
                    {{ 'autoRoutes.quickAction' | translate }}
                  </button>
                </div>
              } @else if (canEnableAi()) {
                <div class="absolute left-4 top-4 z-10 pointer-events-none">
                  <button
                    tuiButton
                    type="button"
                    size="s"
                    appearance="primary-grayscale"
                    iconStart="@tui.sparkles"
                    class="pointer-events-auto"
                    (click.zoneless)="openEnableAiHolds(t)"
                  >
                    {{ 'autoRoutes.enableAiShort' | translate }}
                  </button>
                </div>
              }
              <div
                class="absolute right-4 top-4 z-10 flex items-center gap-2 pointer-events-none"
              >
                @if (topoImageResource.value()) {
                  <button
                    tuiIconButton
                    type="button"
                    size="s"
                    appearance="primary-grayscale"
                    iconStart="@tui.maximize-2"
                    class="pointer-events-auto"
                    [title]="'fullscreen' | translate"
                    (click.zoneless)="topoViewer.openFullscreen()"
                  >
                    {{ 'fullscreen' | translate }}
                  </button>
                }
                <tui-badged-content>
                  @if (hasActiveFilters()) {
                    <tui-badge-notification
                      tuiAppearance="accent"
                      size="s"
                      tuiSlot="top"
                    />
                  }
                  <button
                    tuiIconButton
                    type="button"
                    size="s"
                    appearance="primary-grayscale"
                    iconStart="@tui.sliders-horizontal"
                    class="pointer-events-auto"
                    (click.zoneless)="openFilters()"
                  >
                    {{ 'filters' | translate }}
                  </button>
                </tui-badged-content>
              </div>
            </div>

            <app-topo-routes-table
              class="w-full h-full min-w-0 min-h-0 overflow-hidden"
              [sortedTableData]="sortedTableData()"
              [columns]="columns()"
              [isMobile]="isMobile"
              [selectedRouteId]="selectedRouteId()"
              [hasAccess]="true"
              [isIndoor]="true"
              [direction]="direction()"
              [sorter]="sorter()"
              [topoId]="t.id"
              (selectedRouteIdChange)="selectedRouteId.set($event)"
              (hoveredRouteIdChange)="hoveredRouteId.set($event)"
              (sortChange)="onSortChange($event)"
            />
          </div>
        } @else if (isTopoLoading()) {
          <div
            class="flex flex-col gap-4 w-full h-full min-h-0 p-4 md:p-0"
            aria-busy="true"
          >
            <app-section-header-skeleton
              [breadcrumbCount]="2"
              [showLike]="false"
              class="shrink-0"
            />
            <div
              class="grid grid-cols-1 grid-rows-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-cols-3 lg:grid-rows-1 w-full flex-1 min-h-0 gap-0 lg:gap-4 overflow-hidden"
            >
              <div
                [tuiSkeleton]="true"
                class="w-full h-full lg:col-span-2 rounded-3xl"
              ></div>
              <app-topo-routes-table
                class="w-full h-full min-w-0 min-h-0 overflow-hidden"
                [sortedTableData]="[]"
                [loading]="true"
                [columns]="columns()"
                [isMobile]="isMobile"
                [hasAccess]="true"
                [isIndoor]="true"
                [direction]="direction()"
                [sorter]="sorter()"
                [topoId]="0"
              />
            </div>
          </div>
        } @else {
          <app-offline-not-cached [fallbackUrl]="'/indoor/' + centerSlug()" />
        }
      </section>
    </div>
  `,
  host: {
    class: 'flex grow h-full overflow-hidden',
    style: 'touch-action: auto',
  },
})
export class IndoorTopoComponent extends TopoPageBase {
  protected readonly authState = inject(AuthStateService);
  protected readonly filterState = inject(FilterStateService);
  protected readonly layoutService = inject(LayoutService);
  protected readonly indoorService = inject(IndoorService);
  protected readonly topoImageCache = inject(TopoImageCacheService);

  override isIndoor = computed(() => true);

  protected override onRouteParamSelected(routeId: string | number): void {
    const isVisible = this.filteredTableData().some(
      (row) =>
        row._ref.route_id === routeId ||
        String(row._ref.route_id) === String(routeId),
    );
    if (!isVisible && this.hasActiveFilters()) {
      this.filterState.resetIndoorTopoFilters();
    }
  }

  protected readonly topoImageResource = resource({
    params: () => this.topo()?.photo ?? null,
    loader: async ({ params: photo }) => {
      if (!photo) return null;
      const url = this.supabase.getPublicUrl('indoor-assets', photo);
      // Bytes cacheados: la imagen ya vista se muestra sin red (offline).
      return this.topoImageCache.resolve(url);
    },
  });

  protected readonly topoHoldsResource = resource({
    params: () => {
      const t = this.topo();
      if (!t?.id || !t.photo || !this.isBrowser) return null;
      return String(t.id);
    },
    loader: async ({ params: topoId }) => {
      if (!topoId) return [];
      try {
        return await this.indoorService.getTopoHolds(topoId);
      } catch {
        return [];
      }
    },
  });

  protected readonly hasAiHolds = computed(
    () => (this.topoHoldsResource.value()?.length ?? 0) >= 4,
  );

  protected readonly canEnableAi = computed(
    () =>
      !this.hasAiHolds() &&
      !this.topoHoldsResource.isLoading() &&
      this.canEdit() &&
      Boolean(this.topo()?.photo),
  );

  protected readonly canEdit = computed(() => {
    const t = this.topo();
    if (!t) return false;
    return this.authState.canEditIndoorTopo(t.indoor_center, t);
  });

  protected readonly canDraw = computed(() => {
    const t = this.topo();
    if (!t?.photo) return false;
    const center = t.indoor_center;
    if (this.authState.canEditIndoorTopo(center, t)) return true;
    const routes = t.topo_routes ?? [];
    return routes.some((tr) =>
      tr.path
        ? this.authState.canEditIndoorLine(center, tr)
        : this.authState.canCreateIndoorLine(center),
    );
  });

  protected readonly canAddRoute = computed(() => {
    const t = this.topo();
    if (!t?.photo) return false;
    return this.authState.canCreateIndoorRoute(t.indoor_center);
  });

  private readonly managementHeaderActions = computed<SectionHeaderAction[]>(
    () => {
      const t = this.topo();
      if (!t) return [];

      const centerId = t.center_id ?? '';
      const isAdmin = this.authState.isAdmin();
      const isCenterAdmin = this.authState.isIndoorAdminOf(centerId);

      return this.buildTopoHeaderActions(
        t,
        {
          canDraw: this.canDraw(),
          canEdit: this.canEdit(),
          canDelete: isAdmin || isCenterAdmin,
        },
        {
          onDraw: (topo) => void this.openDrawTopo(topo),
          onEdit: (topo) => this.openEditTopo(topo),
          onDelete: (topo) => this.deleteTopo(topo),
        },
      );
    },
  );

  protected readonly headerActions = computed<SectionHeaderAction[]>(() => {
    const t = this.topo();
    if (!t) return [];

    const baseActions = this.managementHeaderActions();
    if (baseActions.length === 0) {
      return [];
    }

    if (this.canAddRoute()) {
      return [
        {
          label: 'topos.addRoute',
          icon: '@tui.plus',
          appearance: 'neutral',
          action: () => void this.openDrawNewRoute(t),
        },
        ...baseActions,
      ];
    }

    return baseActions;
  });

  protected readonly showStandaloneAddRoute = computed(
    () => this.canAddRoute() && this.managementHeaderActions().length === 0,
  );

  protected readonly columns = computed(() => {
    const hasMoves = this.hasMovesData();
    return ['grade', 'name', ...(hasMoves ? ['moves'] : []), 'actions'];
  });

  protected override readonly direction = signal<TuiSortDirection>(
    TuiSortDirection.Asc,
  );
  protected override readonly sorter = signal<TuiComparator<TopoRouteRow>>(
    TOPO_ROUTE_SORTERS['moves'],
  );

  protected readonly maxPossibleMoves = computed(() => {
    const routes = this.topo()?.topo_routes ?? [];
    let max = 0;
    for (const tr of routes) {
      const m = calculateRouteMoves(tr.path);
      if (m > max) max = m;
    }
    return max;
  });

  /** True if at least one route in this topo has a drawn path with moves */
  protected readonly hasMovesData = computed(() => this.maxPossibleMoves() > 0);

  protected readonly currentGradeRange = computed<[number, number]>(() => {
    const stored = this.filterState.indoorTopoGradeRange();
    const lo = clamp(stored[0], 0, this.maxGradeIndex);
    const hi = clamp(stored[1], 0, this.maxGradeIndex);
    return [Math.min(lo, hi), Math.max(lo, hi)];
  });

  protected readonly currentMovesRange = computed<[number, number]>(() => {
    const stored = this.filterState.indoorTopoMovesRange();
    const maxMoves = this.maxPossibleMoves();
    const lo = clamp(stored[0], 0, maxMoves);
    const hi = stored[1] >= 100 ? maxMoves : clamp(stored[1], 0, maxMoves);
    return [Math.min(lo, hi), Math.max(lo, hi)];
  });

  protected readonly showClimbed = this.filterState.indoorTopoShowClimbed;

  protected readonly hasActiveGradeFilter = computed(() => {
    const gr = this.currentGradeRange();
    return gr[0] > 0 || gr[1] < this.maxGradeIndex;
  });

  protected readonly hasActiveMovesFilter = computed(() => {
    const mr = this.currentMovesRange();
    const maxMoves = this.maxPossibleMoves();
    return mr[0] > 0 || mr[1] < maxMoves;
  });

  protected readonly hasActiveFilters = computed(
    () =>
      this.hasActiveGradeFilter() ||
      (this.hasMovesData() && this.hasActiveMovesFilter()) ||
      !this.showClimbed(),
  );

  protected openFilters(): void {
    if (!this.isBrowser) return;
    const data: TopoFilterDialogData = {
      mode: 'indoor',
      gradeRange: this.currentGradeRange(),
      movesRange: this.currentMovesRange(),
      maxPossibleMoves: this.maxPossibleMoves(),
      showClimbed: this.showClimbed(),
    };

    void firstValueFrom(
      this.dialogs.open<TopoFilterDialogResult>(
        new PolymorpheusComponent(TopoFilterDialogComponent),
        {
          label: this.translate.instant('filters'),
          size: 's',
          data,
          dismissible: false,
        },
      ),
      { defaultValue: null },
    ).then((result) => {
      if (!result) return;
      if (result.cleared) {
        this.filterState.resetIndoorTopoFilters();
        return;
      }

      const [gLo, gHi] = result.gradeRange;
      this.filterState.indoorTopoGradeRange.set([
        clamp(Math.round(gLo), 0, this.maxGradeIndex),
        clamp(Math.round(gHi), 0, this.maxGradeIndex),
      ]);

      if (result.movesRange && this.hasMovesData()) {
        const maxMoves = this.maxPossibleMoves();
        const lo = clamp(Math.round(result.movesRange[0]), 0, maxMoves);
        const hi = clamp(Math.round(result.movesRange[1]), 0, maxMoves);
        const savedHi = hi >= maxMoves ? 100 : hi;
        this.filterState.indoorTopoMovesRange.set([Math.min(lo, hi), savedHi]);
      }

      this.filterState.indoorTopoShowClimbed.set(result.showClimbed);
    });
  }

  protected readonly tableData = computed<TopoRouteRow[]>(() => {
    const topo = this.topo();
    if (!topo) return [];
    return topo.topo_routes.map((tr) =>
      this.mapTopoRouteToRow(
        tr,
        ['/indoor', this.centerSlug()!, 'route', tr.route.slug],
        { moves: calculateRouteMoves(tr.path) },
      ),
    );
  });

  protected readonly filteredTableData = computed(() => {
    const data = this.tableData();
    const gr = this.currentGradeRange();
    const mr = this.currentMovesRange();
    const maxMoves = this.maxPossibleMoves();
    const showClimbed = this.showClimbed();

    return data.filter((item) =>
      this.matchesTopoFilters(
        item.climbed,
        item.moves ?? 0,
        item._ref.route?.grade,
        gr,
        mr,
        maxMoves,
        showClimbed,
      ),
    );
  });

  protected readonly sortedTableData = computed(() => {
    const data = this.filteredTableData();
    const sorter = this.sorter();
    const direction = this.direction();
    if (!sorter) return data;
    return [...data].sort((a, b) => {
      const result = sorter(a, b);
      return direction === 1 ? result : -result;
    });
  });

  protected readonly filteredRenderedTopoRoutes = computed(() => {
    const all = this.renderedTopoRoutes();
    const gr = this.currentGradeRange();
    const mr = this.currentMovesRange();
    const maxMoves = this.maxPossibleMoves();
    const showClimbed = this.showClimbed();

    return all.filter((tr) =>
      this.matchesTopoFilters(
        !!tr.route?.own_ascent && tr.route.own_ascent.type !== 'attempt',
        calculateRouteMoves(tr.path),
        tr.route?.grade,
        gr,
        mr,
        maxMoves,
        showClimbed,
      ),
    );
  });

  protected async openDrawTopo(topo: TopoDetail): Promise<void> {
    if (!this.isBrowser) return;
    const photoPath = topo.photo;
    if (!photoPath) return;
    const imageUrl =
      this.topoImageResource.value() ||
      this.supabase.getPublicUrl('indoor-assets', photoPath);
    if (!imageUrl) return;

    await this.toposService.openTopoPathEditor({
      imageUrl,
      topoRoutes: this.mapTopoRoutesForEditor(topo),
      topoName: topo.name,
      topoId: topo.id,
      standalone: true,
      isIndoor: true,
      centerId: topo.center_id ? String(topo.center_id) : undefined,
      center: topo.indoor_center ?? undefined,
    });

    if (topo.id) {
      this.indoorService.invalidateTopoCache(topo.id);
    }
    this.indoorData.topoDetailResource.reload();
    this.indoorService.reloadCenterRoutes();
  }

  protected async openDrawNewRoute(topo: TopoDetail): Promise<void> {
    await this.openSingleRouteEditor(topo, false);
  }

  protected async openQuickAiRoute(topo: TopoDetail): Promise<void> {
    await this.openSingleRouteEditor(topo, true);
  }

  protected async openEnableAiHolds(topo: TopoDetail): Promise<void> {
    if (!this.isBrowser || !this.canEdit()) return;
    const centerId = topo.center_id ? String(topo.center_id) : '';
    const photoPath = topo.photo;
    if (!centerId || !photoPath || !topo.id) return;

    const imageUrl =
      this.topoImageResource.value() ||
      this.supabase.getPublicUrl('indoor-assets', photoPath);
    if (!imageUrl) return;

    const existingPaths = (topo.topo_routes ?? [])
      .map((tr) => tr.path)
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    const savedHoldsCount =
      await this.indoorService.openAutoGenerateRoutesDialog({
        centerId,
        topoId: String(topo.id),
        topoName: topo.name,
        imageUrl,
        existingPaths,
        nextRouteNumber: topo.topo_routes?.length ?? 0,
        mode: 'holds-only',
      });

    if (savedHoldsCount > 0) {
      this.topoHoldsResource.reload();
    }
  }

  private async openSingleRouteEditor(
    topo: TopoDetail,
    quickAiMode: boolean,
  ): Promise<void> {
    if (!this.isBrowser) return;
    const photoPath = topo.photo;
    if (!photoPath) return;
    const holds = quickAiMode ? (this.topoHoldsResource.value() ?? []) : [];
    if (quickAiMode && (!topo.center_id || !topo.id || holds.length < 4)) {
      return;
    }

    const imageUrl =
      this.topoImageResource.value() ||
      this.supabase.getPublicUrl('indoor-assets', photoPath);
    if (!imageUrl) return;

    const existingPaths = quickAiMode
      ? (topo.topo_routes ?? [])
          .map((tr) => tr.path)
          .filter((p): p is NonNullable<typeof p> => Boolean(p))
      : undefined;

    const result = await this.toposService.openTopoPathEditor({
      imageUrl,
      topoRoutes: [],
      topoName: topo.name,
      topoId: topo.id,
      standalone: true,
      isIndoor: true,
      singleRouteMode: true,
      quickAiMode,
      quickAiHolds: quickAiMode ? holds : undefined,
      quickAiExistingPaths: existingPaths,
      quickAiExistingNames: quickAiMode
        ? (topo.topo_routes ?? [])
            .map((tr) => tr.route?.name)
            .filter((name): name is string => Boolean(name))
        : undefined,
      canCreateRoute: quickAiMode ? this.canAddRoute() : undefined,
      nextRouteNumber: topo.topo_routes?.length ?? 0,
      centerId: topo.center_id ? String(topo.center_id) : undefined,
      center: topo.indoor_center ?? undefined,
    });

    if (result) {
      if (topo.id) {
        this.indoorService.invalidateTopoCache(topo.id);
      }
      this.indoorData.topoDetailResource.reload();
      this.indoorService.reloadCenterRoutes();
      const createdRoute =
        typeof result === 'object' ? result.newIndoorRoutes?.[0] : undefined;
      if (createdRoute?.id) {
        this.selectedRouteId.set(createdRoute.id);
      }
    }
  }

  protected openEditTopo(topo: TopoDetail): void {
    if (!this.isBrowser) return;
    const centerId = topo.center_id as string;
    const topoId = this.id();
    if (!topoId || !centerId) return;
    this.indoorService
      .openIndoorTopoForm(
        centerId,
        {
          id: topoId,
          name: topo.name,
          image_url: topo.photo ?? '',
          climbing_kind: null,
          legacy: topo.legacy ?? false,
          center_id: centerId,
          created_at: '',
          end_date: null,
          start_date: null,
          user_creator_id: topo.user_creator_id ?? null,
        } as IndoorTopoDto,
        topo.indoor_center ?? undefined,
      )
      .then((result: string | boolean) => {
        this.topoHoldsResource.reload();
        if (!result) return;
        if (typeof result === 'string' && result !== topoId) {
          this.indoorData.centerToposResource.reload();
          void this.router.navigate([
            '/indoor',
            this.centerSlug(),
            'topo',
            result,
          ]);
          return;
        }
        // La foto pudo cambiar en el mismo path: descartar la copia guardada.
        void this.topoImageCache.invalidate(topo.photo);
        this.indoorData.topoDetailResource.reload();
      });
  }

  protected deleteTopo(topo: TopoDetail): void {
    this.confirmDeleteTopo(topo, () =>
      this.indoorService.deleteTopo(String(this.id())).then(() => {
        this.toast.success('messages.toasts.topoDeleted');
        return this.router.navigate(['/indoor', this.centerSlug()]);
      }),
    );
  }
}
