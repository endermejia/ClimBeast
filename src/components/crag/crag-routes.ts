import {
  Component,
  computed,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import {
  TuiAppearance,
  TuiButton,
  TuiIcon,
  TuiLabel,
  TuiInput,
} from '@taiga-ui/core';
import {
  TuiBadgedContent,
  TuiBadgeNotification,
  TuiSkeleton,
} from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

import { AuthStateService } from '../../services/auth-state.service';
import { CragRoutesDataService } from '../../services/crag-routes-data.service';
import { EightAnuService } from '../../services/eight-anu.service';
import { FilterStateService } from '../../services/filter-state.service';
import { FiltersService } from '../../services/filters.service';
import { RoutesService } from '../../services/routes.service';

import {
  ClimbingKind,
  ClimbingKinds,
  CragDetail,
  ORDERED_GRADE_VALUES,
  RouteDto,
  SearchRouteItem,
} from '../../models';

import { IconSrcPipe } from '../../pipes';
import { filterRoutes, gradeToVerticalLife, slugify } from '../../utils';

import { OutdoorRoutesTableComponent } from '../route/outdoor-routes-table';

import { GradeComponent } from '../ui/avatar-grade';
import { EmptyStateComponent } from '../ui/empty-state';

@Component({
  selector: 'app-crag-routes',
  imports: [
    EmptyStateComponent,
    FormsModule,
    GradeComponent,
    IconSrcPipe,
    OutdoorRoutesTableComponent,
    TranslatePipe,
    TuiAppearance,
    TuiBadgedContent,
    TuiBadgeNotification,
    TuiButton,
    TuiIcon,
    TuiInput,
    TuiLabel,
    TuiSkeleton,
  ],
  template: `
    <div class="flex flex-col gap-2 min-w-0">
      @if (canCreateRoute()) {
        <div class="flex justify-end">
          <button
            tuiButton
            appearance="textfield"
            size="s"
            iconStart="@tui.plus"
            (click.zoneless)="openCreateRoute()"
          >
            {{ 'new' | translate }}
          </button>
        </div>
      }
      <div
        class="lw-sticky-bar-mobile-bleed sticky top-0 z-10 flex items-end gap-2 bg-(--tui-background-base) py-2"
      >
        <tui-textfield
          class="grow block min-w-0"
          tuiTextfieldSize="l"
          [tuiTextfieldCleaner]="true"
        >
          <label tuiLabel for="routes-search">{{
            'searchPlaceholder' | translate
          }}</label>
          <input
            tuiInput
            #routesSearch
            id="routes-search"
            autocomplete="off"
            [value]="query()"
            (input.zoneless)="query.set(routesSearch.value)"
          />
        </tui-textfield>
        <tui-badged-content>
          @if (hasActiveFilters()) {
            <tui-badge-notification
              tuiAppearance="accent"
              size="s"
              tuiSlot="top"
            />
          }
          <button
            tuiButton
            appearance="textfield"
            size="l"
            type="button"
            iconStart="@tui.sliders-horizontal"
            [attr.aria-label]="'filters' | translate"
            (click.zoneless)="openFilters()"
          ></button>
        </tui-badged-content>
      </div>

      @let routesList = filteredRoutes();
      @let isSearchingAnu = eightAnuResource.isLoading();
      @let anuResults = mappedAnuResults();

      @if (cragRoutesData.cragRoutesShowSkeleton() || routesList.length > 0) {
        <app-outdoor-routes-table
          [data]="routesList"
          [loading]="cragRoutesData.cragRoutesShowSkeleton()"
          [showAddRouteToTopo]="true"
          [showLocation]="query().trim().length >= 2"
          (routeUpdated)="onRouteUpdated()"
        />
      }

      @if (query().length >= 2 && routesList.length === 0) {
        @if (isSearchingAnu) {
          <div class="flex flex-col gap-3" aria-busy="true">
            @for (i of [1, 2, 3]; track i) {
              <div
                tuiAppearance="flat"
                class="p-4 rounded-3xl flex items-center justify-between gap-4"
              >
                <div class="flex flex-col gap-2 min-w-0 grow">
                  <div
                    [tuiSkeleton]="true"
                    class="h-5 w-40 max-w-full rounded-full"
                  ></div>
                  <div
                    [tuiSkeleton]="true"
                    class="h-3 w-56 max-w-full rounded-full"
                  ></div>
                </div>
                <div
                  [tuiSkeleton]="true"
                  class="h-8 w-20 rounded-full shrink-0"
                ></div>
              </div>
            }
          </div>
        } @else {
          @if (anuResults.length > 0) {
            <div class="flex flex-col gap-3">
              <div class="flex items-center gap-2 opacity-70">
                <tui-icon [icon]="'8anu' | iconSrc" />
                <span class="font-medium">
                  {{ 'eightAnuResults' | translate }}
                </span>
              </div>
              @for (item of anuResults; track item.zlaggableId) {
                <div
                  tuiAppearance="flat"
                  class="p-4 rounded-3xl flex items-center justify-between gap-4"
                >
                  <div class="flex flex-col gap-1 min-w-0">
                    <div class="flex items-center gap-2">
                      <app-grade [grade]="item._grade" [kind]="cragKind()" />
                      <span class="font-bold truncate">
                        {{ item.zlaggableName }}
                      </span>
                    </div>
                    <span class="text-xs opacity-60 truncate">
                      {{ item.cragName }} · {{ item.sectorName }}
                    </span>
                  </div>
                  <button
                    tuiButton
                    appearance="textfield"
                    size="s"
                    type="button"
                    iconStart="@tui.download"
                    (click.zoneless)="importRoute(item)"
                  >
                    {{ 'import' | translate }}
                  </button>
                </div>
              }
            </div>
          }

          <div
            tuiAppearance="flat"
            class="flex flex-col items-center justify-center p-8 gap-4 rounded-3xl"
          >
            @if (anuResults.length === 0) {
              <tui-icon icon="@tui.search-x" class="text-4xl opacity-50" />
              <span class="text-sm opacity-60 text-center">
                {{ 'crags.8anuNotFound' | translate }}
              </span>
            } @else {
              <span class="text-sm opacity-60 text-center">
                {{ 'crags.createLocalInstead' | translate }}
              </span>
            }
            <button
              tuiButton
              appearance="primary"
              size="m"
              type="button"
              iconStart="@tui.plus"
              (click.zoneless)="openCreateRoute(query())"
            >
              {{ 'crags.createRouteAction' | translate }}
            </button>
          </div>
        }
      }

      @if (routesList.length === 0 && query().length < 2) {
        <app-empty-state icon="@tui.list" />
      }
    </div>
  `,
})
export class CragRoutesComponent {
  crag = input.required<CragDetail | null>();

  protected readonly authState = inject(AuthStateService);
  protected readonly cragRoutesData = inject(CragRoutesDataService);
  protected readonly routesService = inject(RoutesService);
  protected readonly filtersService = inject(FiltersService);
  protected readonly filterState = inject(FilterStateService);
  protected readonly eightAnuService = inject(EightAnuService);

  readonly query = signal('');
  readonly selectedGradeRange = this.filterState.areaListGradeRange;
  readonly selectedCategories = this.filterState.areaListCategories;
  readonly selectedShowClimbed = this.filterState.areaListShowClimbed;

  readonly canEditAsAdmin = this.authState.canEditAsAdmin;
  readonly canAreaAdmin = computed(() => {
    const c = this.crag();
    if (!c) return false;
    return this.authState.areaAdminPermissions()[c.area_id];
  });

  readonly canCreateRoute = computed(() => !!this.crag());

  readonly hasActiveFilters = computed(() => {
    const [lo, hi] = this.selectedGradeRange();
    const gradeActive = !(lo === 0 && hi === ORDERED_GRADE_VALUES.length - 1);
    return (
      gradeActive ||
      this.selectedCategories().length > 0 ||
      !this.selectedShowClimbed()
    );
  });

  protected readonly areaRoutesResource = resource({
    params: () => {
      if (this.query().trim().length < 2) return null;
      const crag = this.crag();
      if (!crag) return null;
      const hasAccess =
        crag.is_public ||
        crag.purchased ||
        this.canEditAsAdmin() ||
        this.canAreaAdmin();
      const filterTopos =
        !crag.is_public &&
        (crag.price === null || crag.price === 0) &&
        !hasAccess;
      return { areaId: crag.area_id, filterTopos };
    },
    loader: async ({ params }) => {
      if (!params) return [];
      return this.routesService.getRoutesByAreaWithDetails(params.areaId, {
        filterTopos: params.filterTopos,
      });
    },
  });

  readonly filteredRoutes = computed(() => {
    const query = this.query();
    const gradeRange = this.selectedGradeRange();
    const categories = this.selectedCategories();
    const showClimbed = this.selectedShowClimbed();
    const crag = this.crag();
    const localList = this.cragRoutesData.cragRoutes() ?? [];

    const filterOpts = { query, gradeRange, categories, showClimbed };
    const filteredLocals = filterRoutes(localList, filterOpts);

    if (query.trim().length >= 2 && crag) {
      const otherCragsRoutes = this.areaRoutesResource.value() ?? [];
      const filteredOthers = filterRoutes(
        otherCragsRoutes.filter((r) => r.crag_id !== crag.id),
        filterOpts,
      );

      const seenSlugs = new Set(filteredLocals.map((r) => r.slug));
      const othersToAdd = filteredOthers.filter((r) => !seenSlugs.has(r.slug));

      return [...filteredLocals, ...othersToAdd];
    }

    return filteredLocals;
  });

  protected readonly eightAnuResource = resource({
    params: () => {
      const q = this.query().trim();
      const crag = this.crag();
      const allMatchesCount = this.filteredRoutes().length;

      if (q.length >= 2 && crag && allMatchesCount === 0) {
        const slug =
          crag.eight_anu_crag_slugs?.[0] || crag.eight_anu_sector_slugs?.[0];
        return { q, slug };
      }
      return null;
    },
    loader: async ({ params }): Promise<SearchRouteItem[]> => {
      if (!params) return [];
      const searchQuery = params.slug ? `${params.q} ${params.slug}` : params.q;
      const results = await this.eightAnuService.searchRoutes(searchQuery);

      const areaRoutes = this.areaRoutesResource.value() || [];
      const existingSlugs = new Set(areaRoutes.map((r) => r.slug));
      const existingEightAnuSlugs = new Set(
        areaRoutes.flatMap((r) => r.eight_anu_route_slugs || []),
      );

      const updatePromises: Promise<RouteDto | null>[] = [];

      for (const item of results) {
        const itemSlug = slugify(item.zlaggableName);
        if (existingSlugs.has(itemSlug) || existingEightAnuSlugs.has(itemSlug))
          continue;

        const currentCragRoutes = this.cragRoutesData.cragRoutes() || [];
        const matchingLocals = currentCragRoutes.filter(
          (r) => slugify(r.name) === itemSlug,
        );

        if (matchingLocals.length > 0) {
          for (const local of matchingLocals) {
            const currentSlugs = local.eight_anu_route_slugs || [];
            if (!currentSlugs.includes(itemSlug)) {
              if (this.canEditAsAdmin() || this.canAreaAdmin()) {
                updatePromises.push(
                  this.routesService.update(
                    local.id,
                    {
                      eight_anu_route_slugs: [...currentSlugs, itemSlug],
                    },
                    true,
                  ),
                );
              }
            }
          }
          existingEightAnuSlugs.add(itemSlug);
        }
      }

      if (updatePromises.length > 0) {
        await Promise.all(updatePromises);
      }

      return results.filter((item) => {
        const itemSlug = slugify(item.zlaggableName);
        return (
          !existingSlugs.has(itemSlug) && !existingEightAnuSlugs.has(itemSlug)
        );
      });
    },
  });

  protected readonly routesCount = computed(() => this.filteredRoutes().length);

  protected readonly cragKind = computed(() => {
    const routes = this.cragRoutesData.cragRoutes() ?? [];
    if (routes.length === 0) return ClimbingKinds.SPORT;

    const counts: Record<string, number> = {
      sport: 0,
      boulder: 0,
      multipitch: 0,
      mixed: 0,
      trad: 0,
    };
    routes.forEach((r) => {
      if (r.climbing_kind) counts[r.climbing_kind]++;
    });

    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    return sorted[0][0] as ClimbingKind;
  });

  protected readonly mappedAnuResults = computed(() => {
    return (this.eightAnuResource.value() || []).slice(0, 3).map((item) => ({
      ...item,
      _grade: gradeToVerticalLife(item.difficulty),
    }));
  });

  protected importRoute(item: SearchRouteItem): void {
    const crag = this.crag();
    if (!crag) return;

    this.routesService.openRouteForm({
      cragId: crag.id,
      routeData: {
        id: 0,
        crag_id: crag.id,
        name: item.zlaggableName,
        slug: '',
        grade: gradeToVerticalLife(item.difficulty),
        climbing_kind: ClimbingKinds.SPORT,
        height: null,
        eight_anu_route_slugs: [slugify(item.zlaggableName)],
      },
    });
  }

  protected onRouteUpdated(): void {
    if (this.query().trim().length >= 2) {
      this.areaRoutesResource.reload();
    }
  }

  openFilters(): void {
    this.filtersService.openFilters({
      showShade: false,
      showClimbed: true,
    });
  }

  openCreateRoute(prefillName?: string): void {
    const c = this.crag();
    if (!c) return;
    this.routesService.openRouteForm({
      cragId: c.id,
      routeData: prefillName
        ? {
            id: 0,
            crag_id: c.id,
            name: prefillName,
            slug: slugify(prefillName),
            grade: 0,
            climbing_kind: ClimbingKinds.SPORT,
          }
        : undefined,
    });
  }
}
