import { Component, computed, inject, resource } from '@angular/core';

import {
  TuiAppearance,
  TuiButton,
  TuiDataList,
  TuiHint,
  TuiIcon,
} from '@taiga-ui/core';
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
import { LayoutService } from '../../services/layout.service';
import { TopoImageCacheService } from '../../services/topo-image-cache.service';

import {
  TopoFilterDialogComponent,
  type TopoFilterDialogData,
  type TopoFilterDialogResult,
} from '../../components/dialogs/topo-filter-dialog';
import { PaywallComponent } from '../../components/paywall/paywall';
import { TopoRoutesTableComponent } from '../../components/topo/topo-routes-table';
import { TopoViewerComponent } from '../../components/topo/topo-viewer';
import type { TopoRouteRow } from '../../components/topo/topo.types';
import { OfflineNotCachedComponent } from '../../components/ui/offline-not-cached';
import {
  SectionHeaderAction,
  SectionHeaderComponent,
} from '../../components/ui/section-header';
import { SectionHeaderSkeletonComponent } from '../../components/ui/section-header-skeleton';

import type {
  TopoDetail,
  TopoListItem,
  TopoRouteWithRoute,
} from '../../models';

import { ShadeInfoPipe } from '../../pipes';
import { clamp } from '../../utils';

import { TopoPageBase } from './topo-page-base';

@Component({
  selector: 'app-outdoor-topo',
  imports: [
    OfflineNotCachedComponent,
    PaywallComponent,
    ShadeInfoPipe,
    SectionHeaderComponent,
    SectionHeaderSkeletonComponent,
    TopoViewerComponent,
    TopoRoutesTableComponent,
    TranslatePipe,
    TuiAppearance,
    TuiBadge,
    TuiBadgedContent,
    TuiBadgeNotification,
    TuiButton,
    TuiDataList,
    TuiHint,
    TuiIcon,
    TuiSkeleton,
  ],
  template: `
    <div class="h-full w-full">
      <section class="flex flex-col w-full h-full md:p-4">
        @let isMobile = layoutService.isMobile();
        @let canEditAsAdmin = authState.canEditAsAdmin();
        @if (topo(); as t) {
          @let canAreaAdmin =
            t.crag
              ? authState.areaAdminPermissions()[t.crag.area_id || -1]
              : false;
          <div class="px-4 pt-4 pb-1.5 md:p-0 md:mb-4 shrink-0">
            <app-section-header
              [title]="t.name"
              [showLike]="false"
              [titleDropdown]="topoDropdown"
              [itemCount]="sortedAreaTopos().length"
              [actions]="headerActions()"
            >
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
                @if (t | shadeInfo; as info) {
                  <tui-icon
                    [icon]="info.icon"
                    [tuiHint]="
                      (info.label | translate) +
                      (t.shade_change_hour
                        ? ' (' +
                          ('filters.shade.changeAt' | translate) +
                          ' ' +
                          t.shade_change_hour +
                          ')'
                        : '')
                    "
                    class="text-2xl opacity-70 shrink-0"
                  />
                }
              </ng-container>

              <ng-template #topoDropdown>
                <tui-data-list>
                  @for (
                    group of groupedAreaTopos();
                    track group.cragSlug;
                    let first = $first
                  ) {
                    <div
                      class="flex items-center gap-2 px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-(--tui-text-tertiary) select-none"
                      [class.pt-1]="first"
                      [class.pt-2.5]="!first"
                    >
                      <span class="truncate">{{ group.cragName }}</span>
                      <span
                        class="h-px flex-1 bg-(--tui-border-normal)"
                        aria-hidden="true"
                      ></span>
                    </div>
                    @for (item of group.topos; track item.id) {
                      <button
                        tuiOption
                        new
                        type="button"
                        [tuiAppearance]="group.isCurrentCrag ? 'info' : ''"
                        [disabled]="item.id === t.id"
                        (click.zoneless)="navigateToTopo(item)"
                      >
                        {{ item.name }}
                      </button>
                    }
                  }
                </tui-data-list>
              </ng-template>
            </app-section-header>
          </div>

          @let isPublic = t.crag?.area?.is_public;
          @let purchased = t.crag?.area?.purchased;
          @let isCreator =
            t.crag?.user_creator_id === authState.userProfile()?.id;
          @let hasAccess =
            isPublic ||
            purchased ||
            canEditAsAdmin ||
            canAreaAdmin ||
            isCreator;

          @if (!hasAccess) {
            @let isSecret =
              !isPublic &&
              (t.crag?.area?.price === null || t.crag?.area?.price === 0);
            @if (!isSecret) {
              <div
                class="flex flex-col items-center justify-center grow p-4 sm:p-8 w-full max-w-lg mx-auto"
              >
                <app-paywall
                  [areaId]="t.crag?.area?.id || 0"
                  [price]="t.crag?.area?.price || 0"
                  [areaName]="t.crag?.area?.name || ''"
                />
              </div>
            } @else {
              <div
                class="flex flex-col items-center justify-center grow gap-4 p-8 text-center h-[50vh] w-full"
              >
                <tui-icon icon="@tui.lock" class="text-6xl opacity-50" />
                <h2 class="text-2xl font-bold">
                  {{ 'topos.restricted' | translate }}
                </h2>
                <p class="max-w-md opacity-70">
                  {{ 'topos.restrictedMessage' | translate }}
                </p>
                <button
                  tuiButton
                  appearance="secondary"
                  (click)="router.navigate(['/area', t.crag?.area?.slug])"
                >
                  {{ 'back' | translate }}
                </button>
              </div>
            }
          } @else {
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
                  [hasAccess]="hasAccess"
                  [selectedRouteId]="selectedRouteId()"
                  [hoveredRouteId]="hoveredRouteId()"
                  (selectedRouteIdChange)="selectedRouteId.set($event)"
                  (hoveredRouteIdChange)="hoveredRouteId.set($event)"
                  (imageRatioChange)="imageRatio.set($event)"
                />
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
                [hasAccess]="hasAccess"
                [isIndoor]="isIndoor()"
                [direction]="direction()"
                [sorter]="sorter()"
                [topoId]="t.id"
                [areaId]="t.crag?.area?.id || 0"
                [areaPrice]="t.crag?.area?.price || 0"
                (selectedRouteIdChange)="selectedRouteId.set($event)"
                (hoveredRouteIdChange)="hoveredRouteId.set($event)"
                (sortChange)="onSortChange($event)"
              />
            </div>
          }
        } @else if (isTopoLoading()) {
          <div
            class="flex flex-col gap-4 w-full h-full min-h-0 p-4 md:p-0"
            aria-busy="true"
          >
            <app-section-header-skeleton
              [breadcrumbCount]="3"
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
                [isIndoor]="false"
                [direction]="direction()"
                [sorter]="sorter()"
                [topoId]="0"
              />
            </div>
          </div>
        } @else {
          <app-offline-not-cached
            [fallbackUrl]="'/area/' + areaSlug() + '/' + cragSlug()"
          />
        }
      </section>
    </div>
  `,
  host: {
    class: 'flex grow h-full overflow-hidden',
    style: 'touch-action: auto',
  },
})
export class OutdoorTopoComponent extends TopoPageBase {
  protected readonly authState = inject(AuthStateService);
  protected readonly filterState = inject(FilterStateService);
  protected readonly layoutService = inject(LayoutService);
  protected readonly topoImageCache = inject(TopoImageCacheService);

  override isIndoor = computed(() => false);

  protected override onRouteParamSelected(routeId: string | number): void {
    const isVisible = this.filteredTableData().some(
      (row) =>
        row._ref.route_id === routeId ||
        String(row._ref.route_id) === String(routeId),
    );
    if (!isVisible && this.hasActiveFilters()) {
      this.filterState.resetOutdoorTopoFilters();
    }
  }

  protected readonly areaId = computed(
    () => this.topo()?.crag?.area?.id ?? null,
  );

  protected readonly groupedAreaTopos = computed(() => {
    const topos = this.sortedAreaTopos() as (TopoListItem & {
      crag_slug?: string;
    })[];
    const currentCragSlug = this.cragSlug() || this.topo()?.crag?.slug || '';
    const crags = this.outdoorData.cragsList();

    const cragNameBySlug = new Map<string, string>();
    for (const c of crags) {
      cragNameBySlug.set(c.slug, c.name);
    }
    const topoCrag = this.topo()?.crag;
    if (topoCrag?.slug && topoCrag.name) {
      cragNameBySlug.set(topoCrag.slug, topoCrag.name);
    }
    const detailCrag = this.crag();
    if (detailCrag?.slug && detailCrag.name) {
      cragNameBySlug.set(detailCrag.slug, detailCrag.name);
    }

    const currentCrag = crags.find((c) => c.slug === currentCragSlug);
    const currentCragTopoIds = new Set(
      currentCrag?.topos?.map((item) => item.id) ?? [],
    );

    const currentTopos: (TopoListItem & { crag_slug: string })[] = [];
    const otherByCrag = new Map<
      string,
      (TopoListItem & { crag_slug: string })[]
    >();

    for (const item of topos) {
      const slug = item.crag_slug ?? '';
      const belongsToCurrent =
        (!!currentCragSlug && slug === currentCragSlug) ||
        currentCragTopoIds.has(item.id);
      if (belongsToCurrent) {
        currentTopos.push({
          ...item,
          crag_slug: currentCragSlug || slug,
        });
      } else {
        const list = otherByCrag.get(slug) ?? [];
        list.push({ ...item, crag_slug: slug });
        otherByCrag.set(slug, list);
      }
    }

    const groups: {
      cragSlug: string;
      cragName: string;
      isCurrentCrag: boolean;
      topos: (TopoListItem & { crag_slug: string })[];
    }[] = [];

    if (currentTopos.length > 0) {
      groups.push({
        cragSlug: currentCragSlug,
        cragName:
          cragNameBySlug.get(currentCragSlug) ||
          topoCrag?.name ||
          detailCrag?.name ||
          currentCragSlug,
        isCurrentCrag: true,
        topos: currentTopos,
      });
    }

    const otherGroups = [...otherByCrag.entries()]
      .map(([slug, items]) => ({
        cragSlug: slug,
        cragName: cragNameBySlug.get(slug) || slug,
        isCurrentCrag: false,
        topos: items,
      }))
      .sort((a, b) => a.cragName.localeCompare(b.cragName));

    return [...groups, ...otherGroups];
  });

  private readonly topoImageKey = computed(() => {
    const t = this.topo();
    if (!t?.photo) return null;
    const area = t.crag?.area;
    const isPublic = area?.is_public;
    const purchased = area?.purchased;
    const isCreator =
      t.crag?.user_creator_id === this.authState.userProfile()?.id;
    const canEditAsAdmin = this.authState.canEditAsAdmin();
    const areaId = t.crag?.area_id ?? this.crag()?.area_id ?? -1;
    const canAreaAdmin =
      areaId !== -1 ? !!this.authState.areaAdminPermissions()[areaId] : false;
    const hasAccess =
      isPublic || purchased || canEditAsAdmin || canAreaAdmin || isCreator;
    if (!hasAccess) return null;
    return `${t.photo}\0${this.outdoorData.topoPhotoVersion()}`;
  });

  protected readonly topoImageResource = resource({
    params: () => this.topoImageKey(),
    loader: async ({ params }) => {
      if (!params) return null;
      const sep = params.lastIndexOf('\0');
      const path = sep >= 0 ? params.slice(0, sep) : params;
      const version = sep >= 0 ? Number(params.slice(sep + 1)) : 0;
      const url = await this.supabase.getTopoSignedUrl(path, version);
      // Bytes cacheados: la imagen ya vista se muestra sin red (offline).
      // La versión (?v=) de la URL cambia al subir una foto nueva, por lo que
      // la copia antigua se descarta sola con el límite de entradas.
      return this.topoImageCache.resolve(url);
    },
  });

  protected readonly canDraw = computed(() => {
    const t = this.topo();
    if (!t || !t.photo) return false;
    const crag = this.crag();
    if (this.authState.checkCragEditPermissionDirect(t.crag ?? crag)) {
      return true;
    }
    const userId = this.authState.userProfile()?.id;
    if (!userId) return false;
    return (t.topo_routes ?? []).some((tr) => {
      const route = tr.route as
        | { user_creator_id?: string | null; created_at?: string | null }
        | undefined;
      return (
        route?.user_creator_id === userId &&
        this.authState.isWithinOneWeek(route?.created_at)
      );
    });
  });

  protected readonly headerActions = computed<SectionHeaderAction[]>(() => {
    const t = this.topo();
    if (!t) return [];

    const isAdmin = this.authState.isAdmin();
    const crag = this.crag();
    const areaId = t.crag?.area_id ?? crag?.area_id ?? -1;
    const canAreaAdmin = this.authState.isAreaAdminOf(areaId);
    const canEdit = this.authState.checkCragEditPermissionDirect(
      t.crag ?? crag,
    );

    return this.buildTopoHeaderActions(
      t,
      {
        canDraw: this.canDraw(),
        canEdit,
        canDelete: isAdmin || canAreaAdmin,
      },
      {
        onDraw: (topo) => void this.openDrawTopo(topo),
        onEdit: (topo) => this.openEditTopo(topo),
        onDelete: (topo) => this.deleteTopo(topo),
      },
    );
  });

  protected readonly columns = computed(() => {
    const isMobile = this.layoutService.isMobile();
    return isMobile
      ? ['index', 'grade', 'name', 'actions']
      : ['index', 'grade', 'name', 'height', 'actions'];
  });

  protected readonly maxPossibleHeight = computed(() => {
    const routes = this.topo()?.topo_routes ?? [];
    let max = 0;
    for (const tr of routes) {
      const h = tr.route?.height ?? 0;
      if (h > max) max = h;
    }
    return max;
  });

  protected readonly hasHeightData = computed(
    () => this.maxPossibleHeight() > 0,
  );

  protected readonly currentGradeRange = computed<[number, number]>(() => {
    const stored = this.filterState.outdoorTopoGradeRange();
    const lo = clamp(stored[0], 0, this.maxGradeIndex);
    const hi = clamp(stored[1], 0, this.maxGradeIndex);
    return [Math.min(lo, hi), Math.max(lo, hi)];
  });

  protected readonly currentHeightRange = computed<[number, number]>(() => {
    const stored = this.filterState.outdoorTopoHeightRange();
    const maxHeight = this.maxPossibleHeight();
    const lo = clamp(stored[0], 0, maxHeight);
    const hi = stored[1] >= 1000 ? maxHeight : clamp(stored[1], 0, maxHeight);
    return [Math.min(lo, hi), Math.max(lo, hi)];
  });

  protected readonly showClimbed = this.filterState.outdoorTopoShowClimbed;

  protected readonly hasActiveGradeFilter = computed(() => {
    const gr = this.currentGradeRange();
    return gr[0] > 0 || gr[1] < this.maxGradeIndex;
  });

  protected readonly hasActiveHeightFilter = computed(() => {
    const hr = this.currentHeightRange();
    const maxHeight = this.maxPossibleHeight();
    return hr[0] > 0 || hr[1] < maxHeight;
  });

  protected readonly hasActiveFilters = computed(
    () =>
      this.hasActiveGradeFilter() ||
      (this.hasHeightData() && this.hasActiveHeightFilter()) ||
      !this.showClimbed(),
  );

  protected openFilters(): void {
    if (!this.isBrowser) return;
    const data: TopoFilterDialogData = {
      mode: 'outdoor',
      gradeRange: this.currentGradeRange(),
      heightRange: this.currentHeightRange(),
      maxPossibleHeight: this.maxPossibleHeight(),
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
        this.filterState.resetOutdoorTopoFilters();
        return;
      }

      const [gLo, gHi] = result.gradeRange;
      this.filterState.outdoorTopoGradeRange.set([
        clamp(Math.round(gLo), 0, this.maxGradeIndex),
        clamp(Math.round(gHi), 0, this.maxGradeIndex),
      ]);

      if (result.heightRange && this.hasHeightData()) {
        const maxHeight = this.maxPossibleHeight();
        const lo = clamp(Math.round(result.heightRange[0]), 0, maxHeight);
        const hi = clamp(Math.round(result.heightRange[1]), 0, maxHeight);
        const savedHi = hi >= maxHeight ? 1000 : hi;
        this.filterState.outdoorTopoHeightRange.set([
          Math.min(lo, hi),
          savedHi,
        ]);
      }

      this.filterState.outdoorTopoShowClimbed.set(result.showClimbed);
    });
  }

  protected readonly tableData = computed<TopoRouteRow[]>(() => {
    const topo = this.topo();
    if (!topo) return [];
    return topo.topo_routes.map((tr: TopoRouteWithRoute) =>
      this.mapTopoRouteToRow(tr, [
        '/area',
        this.areaSlug()!,
        tr.route.crag_slug || this.cragSlug()!,
        tr.route.slug,
      ]),
    );
  });

  protected readonly filteredTableData = computed(() => {
    const data = this.tableData();
    const gr = this.currentGradeRange();
    const hr = this.currentHeightRange();
    const maxHeight = this.maxPossibleHeight();
    const showClimbed = this.showClimbed();

    return data.filter((item) =>
      this.matchesTopoFilters(
        item.climbed,
        item.height ?? 0,
        item._ref.route?.grade,
        gr,
        hr,
        maxHeight,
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
      return direction === 1 ? -result : result;
    });
  });

  protected readonly filteredRenderedTopoRoutes = computed(() => {
    const all = this.renderedTopoRoutes();
    const gr = this.currentGradeRange();
    const hr = this.currentHeightRange();
    const maxHeight = this.maxPossibleHeight();
    const showClimbed = this.showClimbed();

    return all.filter((tr) =>
      this.matchesTopoFilters(
        !!tr.route?.own_ascent && tr.route.own_ascent.type !== 'attempt',
        tr.route?.height ?? 0,
        tr.route?.grade,
        gr,
        hr,
        maxHeight,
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
      (await this.supabase.getTopoSignedUrl(
        photoPath,
        this.outdoorData.topoPhotoVersion(),
      ));
    if (!imageUrl) return;

    const result = await this.toposService.openTopoPathEditor({
      imageUrl,
      topoRoutes: this.mapTopoRoutesForEditor(topo),
      topoName: topo.name,
      topoId: topo.id,
      cragId: topo.crag_id,
      areaId: topo.crag?.area_id ?? this.crag()?.area_id,
      standalone: true,
      isIndoor: false,
    });

    if (result) {
      this.outdoorData.topoDetailResource.reload();
    }
  }

  protected openEditTopo(topo: TopoDetail): void {
    if (!this.isBrowser) return;
    const initialRouteIds = topo.topo_routes.map((tr) => tr.route_id);
    this.toposService.openTopoForm({
      cragId: topo.crag_id,
      outdoorData: topo,
      initialRouteIds,
    });
  }

  protected deleteTopo(topo: TopoDetail): void {
    this.confirmDeleteTopo(topo, () =>
      this.toposService
        .delete(topo.id)
        .then(() =>
          this.router.navigate(['/area', this.areaSlug()!, this.cragSlug()!]),
        ),
    );
  }
}
