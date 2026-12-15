import { LowerCasePipe } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  InputSignal,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import {
  TuiDataList,
  TuiDropdown,
  TuiIcon,
  TuiNotification,
  TuiScrollbar,
} from '@taiga-ui/core';
import { TuiSegmented } from '@taiga-ui/kit';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { AuthStateService } from '../../services/auth-state.service';
import { CacheService } from '../../services/cache.service';
import { CragRoutesDataService } from '../../services/crag-routes-data.service';
import { CragsService } from '../../services/crags.service';
import { LanguageService } from '../../services/language.service';
import { LayoutService } from '../../services/layout.service';
import { MapDataService } from '../../services/map-data.service';
import { OutdoorDataService } from '../../services/outdoor-data.service';
import { ParkingsService } from '../../services/parkings.service';
import { RoutesService } from '../../services/routes.service';
import { SeoService } from '../../services/seo.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { ToposService } from '../../services/topos.service';
import { VisitedCragsService } from '../../services/visited-crags.service';

import { AreaRevenuePanelComponent } from '../../components/area/area-revenue-panel';
import { AscentsFeedComponent } from '../../components/ascent/ascents-feed';
import { ChartRoutesByGradeComponent } from '../../components/charts/chart-routes-by-grade';
import { CragRoutesComponent } from '../../components/crag/crag-routes';
import { CragToposComponent } from '../../components/crag/crag-topos';
import { TopoCardSkeletonComponent } from '../../components/topo/topo-card-skeleton';
import { DetailPageSkeletonComponent } from '../../components/ui/detail-page-skeleton';
import { MeteoButtonComponent } from '../../components/ui/meteo-button';
import { OfflineNotCachedComponent } from '../../components/ui/offline-not-cached';
import { ParkingButtonComponent } from '../../components/ui/parking-button';
import {
  SectionHeaderAction,
  SectionHeaderComponent,
} from '../../components/ui/section-header';
import { UbicacionDropdownComponent } from '../../components/ui/ubicacion-dropdown';

import {
  AmountByEveryGrade,
  ClimbingKinds,
  type CragDetail,
  type FeedItem,
  VERTICAL_LIFE_GRADES,
} from '../../models';

import { CACHE_KEYS } from '../../constants';
import { LinkifySegmentsPipe } from '../../pipes';
import {
  addLoadedTab,
  createCachedResource,
  handleErrorToast,
  hydrateOutdoorAscentsFeed,
  mergePaginatedItems,
  slugify,
} from '../../utils';

import { IS_BROWSER } from '../../app/is-browser';
import { AscentCountDirective } from '../../directives/ascent-count.directive';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-crag',
  imports: [
    AreaRevenuePanelComponent,
    AscentCountDirective,
    AscentsFeedComponent,
    ChartRoutesByGradeComponent,
    CragRoutesComponent,
    CragToposComponent,
    DetailPageSkeletonComponent,
    LinkifySegmentsPipe,
    LowerCasePipe,
    MeteoButtonComponent,
    OfflineNotCachedComponent,
    ParkingButtonComponent,
    SectionHeaderComponent,
    TopoCardSkeletonComponent,
    TranslatePipe,
    TuiDataList,
    TuiDropdown,
    TuiIcon,
    TuiNotification,
    TuiScrollbar,
    TuiSegmented,
    UbicacionDropdownComponent,
  ],
  template: `
    <tui-scrollbar class="w-full h-full min-h-0 min-w-0">
      <section
        class="w-full min-w-0 max-w-[1600px] mx-auto pt-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row gap-6 lg:h-full lg:min-h-0 lg:overflow-hidden overflow-x-clip pb-2"
      >
        @if (cragDetail(); as c) {
          <!-- Left Column: Info + Segmented Tabs -->
          <div
            class="flex flex-col w-full lg:flex-1 min-w-0 lg:h-full lg:min-h-0 lg:overflow-hidden"
          >
            <tui-scrollbar class="column-scrollbar w-full h-full min-h-0">
              <div
                class="flex flex-col gap-4 w-full min-w-0 px-4 lg:px-0 lg:pr-4 sm:[--lw-table-bleed:2.5rem]"
              >
                <ng-template #cragSwitcher>
                  <tui-data-list>
                    @for (cragItem of sortedCrags(); track cragItem.id) {
                      <button
                        tuiOption
                        (click)="
                          router.navigate(['/area', areaSlug(), cragItem.slug])
                        "
                      >
                        {{ cragItem.name }}
                      </button>
                    }
                  </tui-data-list>
                </ng-template>

                <div>
                  <app-section-header
                    [title]="c.name"
                    [liked]="c.liked"
                    [titleDropdown]="cragSwitcher"
                    [itemCount]="sortedCrags().length"
                    [actions]="headerActions()"
                    (toggleLike)="onToggleLike()"
                  >
                    @if (!c.is_public) {
                      <tui-icon icon="@tui.lock" />
                    }
                  </app-section-header>
                </div>

                @let lang = languageService.selectedLanguage();
                @let desc = lang === 'es' ? c.description_es : c.description_en;

                @if (desc) {
                  <p class="text-lg">{{ desc }}</p>
                }

                <div class="flex items-center justify-between gap-2">
                  <div class="flex gap-2 items-center flex-wrap min-w-0">
                    @if (c.latitude && c.longitude) {
                      <app-ubicacion-dropdown
                        [latitude]="c.latitude"
                        [longitude]="c.longitude"
                        (viewOnMap)="viewOnMap(c.latitude, c.longitude)"
                      />
                      <app-meteo-button
                        [latitude]="c.latitude"
                        [longitude]="c.longitude"
                      />
                    }
                    @if (c.parkings.length) {
                      <app-parking-button [crag]="c" />
                    }
                    @if (c.approach) {
                      <div class="flex w-fit items-center gap-1 opacity-70">
                        <tui-icon icon="@tui.footprints" />
                        <span class="text-lg font-medium whitespace-nowrap">
                          {{ c.approach }}
                          min.
                        </span>
                      </div>
                    }
                    @let hasCragAccess =
                      authState.canEditAsAdmin() ||
                      authState.areaAdminPermissions()[c.area_id] ||
                      c.is_public ||
                      c.purchased;
                    @if (!hasCragAccess) {
                      @let isSecret = !c.price || c.price <= 0;
                      <div
                        class="flex items-center gap-1.5 opacity-60 text-xs py-2"
                      >
                        <tui-icon icon="@tui.lock" />
                        <span>
                          {{
                            isSecret
                              ? ('topos.secretText' | translate)
                              : ('donations.toposUnlockHint'
                                | translate: { price: c.price })
                          }}
                        </span>
                      </div>
                    }
                  </div>
                  <app-chart-routes-by-grade
                    class="ml-auto"
                    [grades]="c.grades"
                  />
                </div>

                @if (areaWarning(); as areaWarn) {
                  <div tuiNotification appearance="warning" class="max-w-full">
                    @for (seg of areaWarn | linkifySegments; track $index) {
                      @if (seg.url) {
                        <a
                          [href]="seg.url"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-block max-w-full align-bottom overflow-hidden whitespace-nowrap underline font-semibold text-ellipsis"
                          >{{ seg.text }}</a
                        >
                      } @else {
                        {{ seg.text }}
                      }
                    }
                  </div>
                }

                @if (cragWarning(); as warn) {
                  <div tuiNotification appearance="warning" class="max-w-full">
                    @for (seg of warn | linkifySegments; track $index) {
                      @if (seg.url) {
                        <a
                          [href]="seg.url"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-block max-w-full align-bottom overflow-hidden whitespace-nowrap underline font-semibold text-ellipsis"
                          >{{ seg.text }}</a
                        >
                      } @else {
                        {{ seg.text }}
                      }
                    }
                  </div>
                }

                @if (layoutService.isNotDesktop()) {
                  <app-area-revenue-panel
                    [areaId]="c.area_id"
                    [areaName]="c.area_name"
                    [isPaywalled]="!c.is_public"
                    [areaPrice]="c.price || 0"
                    [isPurchased]="!!c.purchased"
                    [toposCount]="areaToposCount()"
                    class="block lg:hidden"
                  />
                }

                @if (segmentedTabs().length > 1) {
                  <div
                    class="w-full max-w-full min-w-0 overflow-x-auto no-scrollbar rounded-(--tui-radius-m)"
                  >
                    <tui-segmented
                      [size]="layoutService.isNotDesktop() ? 's' : 'm'"
                      class="w-max min-w-full"
                      [activeItemIndex]="activeTabIndex()"
                      (activeItemIndexChange)="activeTabIndex.set($event)"
                    >
                      @for (tabIdx of segmentedTabs(); track tabIdx) {
                        <button type="button" class="grow shrink-0">
                          @if (tabIdx === 0) {
                            <span [appAscentCount]="routesCount()"></span>
                            {{ 'routes' | translate | lowercase }}
                          } @else if (tabIdx === 1) {
                            <span [appAscentCount]="toposCount()"></span>
                            {{ 'topos' | translate | lowercase }}
                          } @else {
                            <span [appAscentCount]="ascentsCount()"></span>
                            {{ 'ascents' | translate | lowercase }}
                          }
                        </button>
                      }
                    </tui-segmented>
                  </div>
                }

                <div class="lg:flex-1 lg:min-h-0">
                  @let currentTab = segmentedTabs()[activeTabIndex()];
                  @if (loadedTabs().has(0)) {
                    <div
                      [hidden]="currentTab !== 0"
                      [class.hidden]="currentTab !== 0"
                    >
                      <app-crag-routes [crag]="c" />
                    </div>
                  }
                  @if (loadedTabs().has(1)) {
                    <div
                      [hidden]="currentTab !== 1"
                      [class.hidden]="currentTab !== 1"
                    >
                      @defer (on viewport; hydrate on viewport) {
                        <app-crag-topos
                          [crag]="c"
                          [areaSlug]="areaSlug()"
                          [cragSlug]="cragSlug()"
                        />
                      } @placeholder {
                        <div
                          class="grid gap-4 grid-cols-1 xl:grid-cols-2"
                          aria-busy="true"
                        >
                          @for (i of [1, 2, 3, 4]; track i) {
                            <app-topo-card-skeleton />
                          }
                        </div>
                      }
                    </div>
                  }
                  @if (loadedTabs().has(2)) {
                    <div
                      [hidden]="currentTab !== 2"
                      [class.hidden]="currentTab !== 2"
                    >
                      <app-ascents-feed
                        [ascents]="accumulatedAscents()"
                        [isLoading]="ascentsLoading()"
                        [hasMore]="hasMoreAscents()"
                        [showRoute]="true"
                        [showCrag]="false"
                        [showArea]="false"
                        (loadMore)="loadMoreAscents()"
                      />
                    </div>
                  }
                </div>
              </div>
            </tui-scrollbar>
          </div>

          <!-- Right Column: Ascents Sidebar (desktop only) -->
          @if (!layoutService.isNotDesktop()) {
            <div
              class="hidden lg:flex lg:w-[420px] xl:w-[460px] 2xl:w-[500px] shrink-0 min-w-0 lg:h-full flex-col"
            >
              <div class="flex flex-col w-full lg:h-full min-w-0 lg:min-h-0">
                <app-area-revenue-panel
                  [areaId]="c.area_id"
                  [areaName]="c.area_name"
                  [isPaywalled]="!c.is_public"
                  [areaPrice]="c.price || 0"
                  [isPurchased]="!!c.purchased"
                  [toposCount]="areaToposCount()"
                  class="mb-6 block"
                />
                <tui-scrollbar class="w-full lg:flex-1 lg:min-h-0">
                  <div class="w-full min-w-0 px-4 lg:px-0 lg:pr-4 pb-6">
                    <app-ascents-feed
                      [ascents]="accumulatedAscents()"
                      [isLoading]="ascentsLoading()"
                      [hasMore]="hasMoreAscents()"
                      [showRoute]="true"
                      [showCrag]="false"
                      [showArea]="false"
                      (loadMore)="loadMoreAscents()"
                    />
                  </div>
                </tui-scrollbar>
              </div>
            </div>
          }
        } @else if (
          outdoorData.areasListLoading() ||
          outdoorData.cragDetailResource.isLoading()
        ) {
          <div
            class="flex flex-col w-full lg:flex-1 min-w-0 lg:h-full lg:min-h-0 lg:overflow-hidden"
          >
            <tui-scrollbar class="column-scrollbar w-full h-full min-h-0">
              <div
                class="flex flex-col gap-4 w-full min-w-0 px-4 lg:px-0 lg:pr-4 sm:[--lw-table-bleed:2.5rem]"
              >
                <app-detail-page-skeleton
                  [breadcrumbCount]="2"
                  [tabsCount]="layoutService.isNotDesktop() ? 3 : 2"
                  contentKind="outdoor-routes"
                />
              </div>
            </tui-scrollbar>
          </div>
          @if (!layoutService.isNotDesktop()) {
            <div
              class="hidden lg:flex lg:w-[420px] xl:w-[460px] 2xl:w-[500px] shrink-0 min-w-0 lg:h-full flex-col"
              aria-busy="true"
            >
              <div class="flex flex-col w-full lg:h-full min-w-0 lg:min-h-0">
                <app-area-revenue-panel [loading]="true" class="mb-6 block" />
                <tui-scrollbar class="w-full lg:flex-1 lg:min-h-0">
                  <div class="w-full min-w-0 px-4 lg:px-0 lg:pr-4 pb-6">
                    <app-ascents-feed
                      [ascents]="[]"
                      [isLoading]="true"
                      [showRoute]="true"
                      [showCrag]="false"
                      [showArea]="false"
                    />
                  </div>
                </tui-scrollbar>
              </div>
            </div>
          }
        } @else {
          <app-offline-not-cached [fallbackUrl]="'/area/' + areaSlug()" />
        }
      </section>
    </tui-scrollbar>
  `,
  host: { class: 'flex flex-col w-full h-full min-h-0 lw-two-col-scroll-host' },
})
export class CragComponent {
  protected readonly authState = inject(AuthStateService);
  protected readonly outdoorData = inject(OutdoorDataService);
  protected readonly languageService = inject(LanguageService);
  protected readonly cragRoutesData = inject(CragRoutesDataService);
  protected readonly layoutService = inject(LayoutService);
  protected readonly mapData = inject(MapDataService);
  protected readonly parkingsService = inject(ParkingsService);
  private readonly routesService = inject(RoutesService);
  private readonly toposService = inject(ToposService);
  protected readonly activeTabIndex = signal(0);
  protected readonly loadedTabs = signal<Set<number>>(new Set([0]));
  protected readonly supabase = inject(SupabaseService);
  protected readonly router = inject(Router);
  protected readonly cragsService = inject(CragsService);
  protected readonly isBrowser = inject(IS_BROWSER);
  private readonly cache = inject(CacheService);
  protected readonly toast = inject(ToastService);
  protected readonly translate = inject(TranslateService);
  private readonly appDialogs = inject(AppDialogsService);
  private readonly visitedCragsService = inject(VisitedCragsService);
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  protected readonly queryParams = toSignal(this.route.queryParams);

  private readonly ascentsPage = signal(0);
  protected readonly accumulatedAscents = signal<FeedItem[]>([]);
  private readonly cachedAscents = createCachedResource<
    { cragId: number; page: number } | null,
    FeedItem[]
  >({
    params: () => {
      const crag = this.outdoorData.cragDetail();
      if (!crag) return null;
      return { cragId: crag.id, page: this.ascentsPage() };
    },
    isBrowser: this.isBrowser,
    cacheKey: (p) => (p ? CACHE_KEYS.cragAscents(p.cragId, p.page) : null),
    fetcher: async (p) => {
      if (!p || !this.isBrowser) return [];
      await this.supabase.whenReady();
      const from = p.page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      const limit = Math.max(0, to - from + 1);
      const { data: ascentIdRows, error: ascentIdsError } =
        await this.supabase.client.rpc('get_crag_route_ascent_ids', {
          p_crag_id: p.cragId,
          p_limit: limit,
          p_offset: from,
        });

      if (ascentIdsError) {
        throw ascentIdsError;
      }

      const ascentIds = (ascentIdRows ?? []).map((row) => row.id);
      const { data, error } =
        ascentIds.length === 0
          ? { data: [], error: null }
          : await this.supabase.client
              .from('route_ascents')
              .select(
                `
                *,
                route:routes!inner(
                  *,
                  crag:crags!inner(id, slug, name, area:areas(slug, name))
                )
              `,
              )
              .in('id', ascentIds)
              .order('date', { ascending: false })
              .order('id', { ascending: false });

      if (error) {
        console.error('[CragComponent] Error fetching ascents:', error);
        throw error;
      }

      return hydrateOutdoorAscentsFeed(this.supabase.client, data);
    },
    cache: this.cache,
    fallbackValue: [],
    logTag: 'CragComponent',
  });
  protected readonly ascentsResource = this.cachedAscents.resource;
  private readonly ascentsSignal = this.cachedAscents.signal;

  protected readonly ascentsLoading = computed(
    () =>
      this.ascentsResource.isLoading() &&
      this.ascentsPage() === 0 &&
      this.accumulatedAscents().length === 0,
  );

  protected readonly hasMoreAscents = computed(() => {
    if (this.ascentsResource.isLoading()) return false;
    return this.ascentsSignal().length === PAGE_SIZE;
  });

  private readonly cachedAscentsCount = createCachedResource<
    number | null,
    number
  >({
    params: () => this.outdoorData.cragDetail()?.id ?? null,
    isBrowser: this.isBrowser,
    cacheKey: (cragId) => (cragId ? CACHE_KEYS.cragAscentsCount(cragId) : null),
    fetcher: async (cragId) => {
      if (!cragId || !this.isBrowser) return 0;
      await this.supabase.whenReady();
      const { data: count, error: countError } = await this.supabase.client.rpc(
        'get_crag_route_ascents_count',
        { p_crag_id: cragId },
      );
      if (countError) {
        console.error(
          '[CragComponent] Error fetching ascents count:',
          countError,
        );
        throw countError;
      }
      return count ?? 0;
    },
    cache: this.cache,
    fallbackValue: 0,
    logTag: 'CragComponent',
  });
  protected readonly ascentsCountResource = this.cachedAscentsCount.resource;
  protected readonly ascentsCount = this.cachedAscentsCount.signal;

  readonly showToposTab = computed(() => {
    return this.toposCount() > 0;
  });

  readonly visibleTabs = computed(() => {
    const tabs: number[] = [0];
    if (this.showToposTab()) tabs.push(1);
    return tabs;
  });

  protected readonly segmentedTabs = computed(() => {
    const tabs = [...this.visibleTabs()];
    if (this.layoutService.isNotDesktop()) {
      tabs.push(2);
    }
    return tabs;
  });

  protected readonly headerActions = computed<SectionHeaderAction[]>(() => {
    const c = this.cragDetail();
    if (!c) return [];

    const actions: SectionHeaderAction[] = [];
    const isAdmin = this.authState.isAdmin();
    const canAreaAdmin = this.authState.isAreaAdminOf(c.area_id);
    const canEdit = this.authState.checkCragEditPermissionDirect(c);

    if (canEdit) {
      actions.push({
        label: 'edit',
        icon: '@tui.square-pen',
        appearance: 'neutral',
        action: () => this.openEditCrag(),
      });
    }

    if (canAreaAdmin) {
      actions.push({
        label: 'routes.unifyTitle',
        icon: '@tui.blend',
        appearance: 'neutral',
        action: () => this.routesService.openUnifyRoutes(),
      });
      actions.push({
        label: 'topos.newTitle',
        icon: '@tui.plus',
        appearance: 'neutral',
        action: () => this.openCreateTopo(),
      });
      actions.push({
        label: 'admin.parkings.new',
        icon: '@tui.square-parking',
        appearance: 'neutral',
        action: () => this.openCreateParking(),
      });
      actions.push({
        label: 'admin.parkings.link',
        icon: '@tui.link',
        appearance: 'neutral',
        action: () => this.openLinkParking(),
      });
    }

    if (canEdit && (isAdmin || canAreaAdmin)) {
      actions.push({
        label: 'delete',
        icon: '@tui.trash',
        appearance: 'negative',
        action: () => this.deleteCrag(),
      });
    }

    return actions;
  });

  areaSlug: InputSignal<string> = input.required<string>();
  cragSlug: InputSignal<string> = input.required<string>();

  readonly loading = this.cragsService.loading;
  protected readonly sortedCrags = computed(() => {
    const list = this.outdoorData.cragsList() || [];
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  });

  protected readonly cragDetail = computed<CragDetail | null>(() => {
    const c = this.outdoorData.cragDetail();
    if (!c) return null;

    const routes = this.cragRoutesData.cragRoutes() ?? [];
    const gradesVal: AmountByEveryGrade = {};
    for (const r of routes) {
      if (r.grade >= 0) {
        const g = r.grade as VERTICAL_LIFE_GRADES;
        gradesVal[g] = (gradesVal[g] ?? 0) + 1;
      }
    }

    return {
      ...c,
      grades: gradesVal,
    };
  });

  protected readonly routesCount = computed(() => {
    const detail = this.cragDetail();
    const routes = this.cragRoutesData.cragRoutes();
    return routes
      ? routes.length
      : Object.values(detail?.grades || {}).reduce(
          (a, b) => (a ?? 0) + (b ?? 0),
          0,
        );
  });

  protected readonly toposCount = computed(() => {
    return this.cragDetail()?.topos?.length ?? 0;
  });

  protected readonly areaToposCount = computed(() => {
    return this.outdoorData.selectedArea()?.topos_count ?? 0;
  });

  protected readonly areaWarning = computed(() => {
    const c = this.cragDetail();
    if (!c) return '';
    const lang = this.languageService.selectedLanguage();
    const primary = lang === 'es' ? c.area_warning_es : c.area_warning_en;
    const fallback = lang === 'es' ? c.area_warning_en : c.area_warning_es;
    return primary?.trim() || fallback?.trim() || '';
  });

  protected readonly cragWarning = computed(() => {
    const c = this.cragDetail();
    if (!c) return '';
    const lang = this.languageService.selectedLanguage();
    const primary = lang === 'es' ? c.warning_es : c.warning_en;
    const fallback = lang === 'es' ? c.warning_en : c.warning_es;
    return primary?.trim() || fallback?.trim() || '';
  });

  constructor() {
    effect(() => {
      const aSlug = this.areaSlug();
      const cSlug = this.cragSlug();
      this.outdoorData.selectCrag(aSlug, cSlug);
      untracked(() => {
        this.ascentsPage.set(0);
        this.accumulatedAscents.set([]);
        const currentTab = this.segmentedTabs()[this.activeTabIndex()] ?? 0;
        this.loadedTabs.set(new Set([currentTab]));
      });
    });

    effect(() => {
      const newItems = this.ascentsSignal();
      untracked(() => {
        const page = this.ascentsPage();
        this.accumulatedAscents.update((prev) =>
          mergePaginatedItems(prev, newItems, page),
        );
      });
    });

    effect(() => {
      const currentTab = this.segmentedTabs()[this.activeTabIndex()];
      if (currentTab !== undefined) {
        this.loadedTabs.update((set) => addLoadedTab(set, currentTab));
      }
    });

    effect(() => {
      if (!this.isBrowser) return;
      const areaLoading = this.outdoorData.areasListResource.isLoading();
      const cragLoading = this.outdoorData.cragDetailResource.isLoading();
      if (areaLoading || cragLoading) return;
      const area = this.outdoorData.selectedArea();
      const crag = this.outdoorData.cragDetail();
      if (!area || !crag) {
        if (!navigator.onLine) return;
        this.router.navigateByUrl('/page-not-found');
      }
    });

    effect(() => {
      const crag = this.cragDetail();
      const area = this.outdoorData.selectedArea();
      const aSlug = this.areaSlug();
      const cSlug = this.cragSlug();
      if (!crag || !area) return;
      const routesCount = this.routesCount();
      const lang = this.languageService.selectedLanguage();
      const desc = lang === 'es' ? crag.description_es : crag.description_en;
      const appDescription = this.translate.instant('seo.description');
      const description = desc
        ? `${desc} – ${routesCount} ${this.translate.instant('routes').toLowerCase()}.`
        : `${crag.name} – ${area.name}. ${routesCount} ${this.translate.instant('routes').toLowerCase()}. ${appDescription}`;
      this.seo.setPage({
        title: `${crag.name} – ${area.name}`,
        description,
        canonicalUrl: `https://climbeast.com/area/${aSlug}/${cSlug}`,
      });
    });

    effect(() => {
      const tabs = this.segmentedTabs();
      if (this.activeTabIndex() >= tabs.length && tabs.length > 0) {
        this.activeTabIndex.set(0);
      }
    });

    effect(() => {
      const params = this.queryParams();
      const tabs = this.visibleTabs();
      if (!params || !tabs.length) return;

      const tab = params['tab'];
      if (tab === 'topos' && tabs.includes(1)) {
        this.activeTabIndex.set(this.segmentedTabs().indexOf(1));
      } else if (tab === 'routes' && tabs.includes(0)) {
        this.activeTabIndex.set(this.segmentedTabs().indexOf(0));
      }
    });

    effect(() => {
      const crag = this.cragDetail();
      const area = this.outdoorData.selectedArea();
      if (crag && area) {
        this.visitedCragsService.addVisitedCrag({
          id: crag.id,
          name: crag.name,
          slug: crag.slug,
          area_slug: area.slug,
        });
      }
    });
  }

  loadMoreAscents(): void {
    if (this.ascentsResource.isLoading()) return;
    if (!this.hasMoreAscents()) return;
    this.ascentsPage.update((p) => p + 1);
  }

  viewOnMap(lat: number, lng: number): void {
    const pad = 0.0025;
    this.mapData.selectedMapCragItem.set(null);
    this.mapData.selectedMapParkingItem.set(null);
    this.mapData.selectedMapIndoorItem.set(null);
    this.mapData.mapBounds.set({
      south_west_latitude: lat - pad,
      south_west_longitude: lng - pad,
      north_east_latitude: lat + pad,
      north_east_longitude: lng + pad,
      zoom: 17,
    });
    void this.router.navigateByUrl('/explore');
  }

  onToggleLike(): void {
    if (!this.isBrowser) return;
    const c = this.cragDetail();
    if (!c) return;
    this.cragsService.toggleCragLike(c.id);
  }

  async deleteCrag(): Promise<void> {
    const c = this.cragDetail();
    if (!c) return;
    if (!this.isBrowser) return;

    const confirmed = await this.appDialogs.confirm({
      labelKey: 'crags.deleteTitle',
      contentKey: 'crags.deleteConfirm',
      contentParams: { name: c.name },
      yesKey: 'delete',
      appearance: 'primary-destructive',
    });
    if (!confirmed) return;
    try {
      const ok = await this.cragsService.delete(c.id);
      if (ok) {
        await this.router.navigateByUrl(`/area/${c.area_slug}`);
      }
    } catch (error) {
      handleErrorToast(error, this.toast);
    }
  }

  openEditCrag(): void {
    const c = this.cragDetail();
    if (!c) return;
    this.cragsService.openCragForm({
      cragData: {
        id: c.id,
        area_id: c.area_id!,
        name: c.name,
        slug: c.slug,
        latitude: c.latitude,
        longitude: c.longitude,
        approach: c.approach,
        description_es: c.description_es,
        description_en: c.description_en,
        warning_es: c.warning_es,
        warning_en: c.warning_en,
      },
    });
  }

  openCreateParking(): void {
    const c = this.cragDetail();
    if (!c) return;
    this.parkingsService.openParkingForm({
      cragId: c.id,
      defaultLocation:
        c.latitude && c.longitude
          ? { lat: c.latitude, lng: c.longitude }
          : undefined,
    });
  }

  openLinkParking(): void {
    const c = this.cragDetail();
    if (!c) return;
    const existingParkingIds = (c.parkings ?? []).map((p) => p.id);
    this.parkingsService.openLinkParkingForm({
      cragId: c.id,
      existingParkingIds,
    });
  }

  openCreateRoute(prefillName?: string): void {
    const c = this.cragDetail();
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

  openCreateTopo(): void {
    const c = this.cragDetail();
    if (!c) return;
    this.toposService.openTopoForm({ cragId: c.id });
  }
}
