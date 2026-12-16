import {
  DecimalPipe,
  Location,
  LowerCasePipe,
  NgTemplateOutlet,
} from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  InputSignal,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { TuiButton, TuiHint, TuiIcon, TuiScrollbar } from '@taiga-ui/core';
import { TuiAvatar, TuiRating } from '@taiga-ui/kit';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { AscentsService } from '../../services/ascents.service';
import { AuthStateService } from '../../services/auth-state.service';
import { OutdoorDataService } from '../../services/outdoor-data.service';
import { ProfileDataService } from '../../services/profile-data.service';
import { RoutesService } from '../../services/routes.service';
import { SeoService } from '../../services/seo.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { TopoImageCacheService } from '../../services/topo-image-cache.service';
import { ToposService } from '../../services/topos.service';

import { AscentsFeedComponent } from '../../components/ascent/ascents-feed';
import { ChartAscentsByGradeComponent } from '../../components/charts/chart-ascents-by-grade';
import { ChartAscentsByStyleComponent } from '../../components/charts/chart-ascents-by-style';
import { RouteDetailSkeletonComponent } from '../../components/route/route-detail-skeleton';
import { RouteMetaLinksComponent } from '../../components/route/route-meta-links';
import {
  type RouteTopoPreviewItem,
  RouteTopoPreviewsComponent,
} from '../../components/topo/route-topo-previews';
import { GradeComponent } from '../../components/ui/avatar-grade';
import { OfflineNotCachedComponent } from '../../components/ui/offline-not-cached';
import {
  SectionHeaderAction,
  SectionHeaderComponent,
} from '../../components/ui/section-header';

import {
  CLIMBING_ICONS,
  FeedItem,
  GRADE_NUMBER_TO_LABEL,
  PROJECT_GRADE_LABEL,
  RouteAscentWithExtras,
  type RouteBasicWithOwnData,
  type TopoPath,
  VERTICAL_LIFE_GRADES,
} from '../../models';

import { handleErrorToast, reactToObservable } from '../../utils';

import { IS_BROWSER } from '../../app/is-browser';
import { AscentCountDirective } from '../../directives/ascent-count.directive';

@Component({
  selector: 'app-route',
  imports: [
    AscentCountDirective,
    AscentsFeedComponent,
    ChartAscentsByGradeComponent,
    ChartAscentsByStyleComponent,
    DecimalPipe,
    FormsModule,
    GradeComponent,
    LowerCasePipe,
    NgTemplateOutlet,
    OfflineNotCachedComponent,
    RouteDetailSkeletonComponent,
    RouteMetaLinksComponent,
    RouteTopoPreviewsComponent,
    SectionHeaderComponent,
    TranslatePipe,
    TuiAvatar,
    TuiButton,
    TuiHint,
    TuiIcon,
    TuiRating,
    TuiScrollbar,
  ],
  template: `
    <tui-scrollbar class="w-full h-full min-h-0 min-w-0">
      <section
        class="w-full max-w-[1600px] mx-auto py-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row gap-6 lg:h-full lg:min-h-0 lg:overflow-hidden pb-6 lg:pb-2"
      >
        @if (route(); as r) {
          <!-- Left Column: Route Details & Charts -->
          <div
            class="flex flex-col w-full lg:flex-1 min-w-0 lg:h-full lg:min-h-0 lg:overflow-hidden"
          >
            <tui-scrollbar class="w-full h-full min-h-0">
              <div
                class="flex flex-col gap-4 w-full min-w-0 px-4 lg:px-0 lg:pr-4 pb-6"
              >
                <div>
                  <app-section-header
                    class="w-full"
                    [title]="r.name"
                    [liked]="r.liked"
                    [actions]="headerActions()"
                    (toggleLike)="routesService.toggleRouteLike(r.id, r)"
                  >
                    <app-grade
                      [grade]="r.grade"
                      [kind]="r.climbing_kind"
                      size="l"
                      titleInfo
                    />
                  </app-section-header>
                </div>

                <!-- Chart and Stats Grid -->
                <div class="mt-2 grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <!-- Charts -->
                  <div class="flex flex-col gap-6 items-center w-full">
                    <div
                      class="flex flex-col gap-4 items-center justify-center w-full"
                    >
                      <app-chart-ascents-by-grade
                        [ascents]="ascents()"
                        [gradeLabel]="gradeLabel()"
                        class="w-full"
                      />
                      <app-chart-ascents-by-style
                        [ascents]="ascents()"
                        class="w-full"
                      />
                    </div>
                  </div>

                  <!-- Stats & Actions -->
                  <div class="flex flex-col gap-6">
                    <div class="flex flex-wrap justify-around gap-6">
                      @if (r.height; as height) {
                        <div class="flex flex-col items-center">
                          <span
                            class="text-xs uppercase opacity-60 font-semibold tracking-wider mb-2"
                          >
                            {{ 'height' | translate }}
                          </span>
                          <div class="flex items-center gap-2">
                            <span
                              [tuiAvatar]="'@tui.arrow-up-right'"
                              size="s"
                              appearance="secondary"
                            ></span>
                            <span class="text-xl font-semibold"
                              >{{ height || '--' }}m</span
                            >
                          </div>
                        </div>
                      }

                      <div class="flex flex-col items-center">
                        <span
                          class="text-xs uppercase opacity-60 font-semibold tracking-wider mb-2"
                        >
                          {{ 'climbing_kind' | translate }}
                        </span>
                        <div class="flex items-center gap-2">
                          <span
                            [tuiAvatar]="
                              climbingIcons[r.climbing_kind] || '@tui.mountain'
                            "
                            size="s"
                            appearance="secondary"
                          ></span>
                          <span class="text-xl font-semibold">{{
                            'climbingKinds.' + r.climbing_kind | translate
                          }}</span>
                        </div>
                      </div>

                      <div class="flex flex-col items-center">
                        <span
                          class="text-xs uppercase opacity-60 font-semibold tracking-wider mb-2"
                        >
                          {{ 'rating' | translate }}
                        </span>
                        <div class="flex items-center gap-2">
                          <tui-rating
                            [max]="5"
                            [ngModel]="r.rating || 0"
                            [readOnly]="true"
                            [style.font-size.rem]="1.5"
                          />
                          @if (r.rating; as rating) {
                            <span class="text-xl font-semibold">
                              {{ rating | number: '1.1-1' }}
                            </span>
                          }
                        </div>
                      </div>
                    </div>

                    <!-- Action Buttons -->
                    <div
                      class="flex flex-col gap-3 justify-center w-full max-w-sm mx-auto"
                    >
                      @if (!r.climbed) {
                        <button
                          tuiButton
                          appearance="primary"
                          size="m"
                          iconStart="@tui.circle-plus"
                          (click)="onLogAscent()"
                        >
                          {{ 'ascent.new' | translate }}
                        </button>
                      } @else if (r.own_ascent) {
                        <div class="flex gap-2 w-full">
                          <button
                            tuiButton
                            [appearance]="
                              ownAscentInfo()?.appearance || 'neutral'
                            "
                            tuiAppearanceMode="checked"
                            class="group relative grow"
                            size="m"
                            (click)="onViewAscent(r.own_ascent)"
                          >
                            <!-- Normal State -->
                            <span
                              class="flex items-center gap-2 transition-all duration-300 ease-out group-hover:opacity-0 group-hover:scale-90 group-hover:-translate-y-1"
                            >
                              <tui-icon [icon]="ownAscentInfo()?.icon" />
                              {{
                                'ascentTypes.' + r.own_ascent.type | translate
                              }}
                            </span>

                            <!-- Hover State -->
                            <span
                              class="absolute inset-0 flex items-center justify-center gap-2 opacity-0 scale-90 translate-y-1 transition-all duration-300 ease-out group-hover:opacity-100 group-hover:scale-100 group-hover:translate-y-0 pointer-events-none"
                            >
                              <tui-icon icon="@tui.eye" />
                              {{ 'ascent.view' | translate }}
                            </span>
                          </button>
                          <button
                            tuiIconButton
                            appearance="secondary"
                            size="m"
                            iconStart="@tui.circle-plus"
                            class="shrink-0"
                            [tuiHint]="'ascent.new' | translate"
                            (click)="onLogAscent()"
                          >
                            <span class="tui-sr-only">{{
                              'ascent.new' | translate
                            }}</span>
                          </button>
                        </div>
                      }
                      @if (!r.climbed) {
                        <button
                          tuiButton
                          [appearance]="r.project ? 'info' : 'neutral'"
                          size="m"
                          iconStart="@tui.bookmark"
                          (click)="routesService.toggleRouteProject(r.id, r)"
                        >
                          {{ 'project' | translate }}
                        </button>
                      }
                    </div>

                    <app-route-meta-links [equippers]="equippers()" />

                    @if (topoPreviews().length > 0) {
                      <app-route-topo-previews
                        [previews]="topoPreviews()"
                        [route]="r"
                        [isIndoor]="false"
                      />
                    }
                  </div>
                </div>

                <!-- Ascents Section (Mobile only) -->
                <div class="lg:hidden mt-6">
                  <ng-container *ngTemplateOutlet="ascentsSection" />
                </div>
              </div>
            </tui-scrollbar>
          </div>

          <!-- Right Column: Ascents Sidebar (desktop only) -->
          <div
            class="hidden lg:flex lg:w-[420px] xl:w-[460px] 2xl:w-[500px] shrink-0 min-w-0 lg:h-full flex-col"
          >
            <div class="flex flex-col w-full lg:h-full min-w-0 lg:min-h-0">
              <tui-scrollbar class="w-full lg:flex-1 lg:min-h-0">
                <div class="w-full min-w-0 px-4 lg:px-0 lg:pr-4 pb-6">
                  <ng-container *ngTemplateOutlet="ascentsSection" />
                </div>
              </tui-scrollbar>
            </div>
          </div>

          <ng-template #ascentsSection>
            <h2 class="text-2xl font-bold mb-4">
              <span [appAscentCount]="totalAscents()"></span>
              {{
                (totalAscents() === 1 ? 'ascent' : 'ascents')
                  | translate
                  | lowercase
              }}
            </h2>
            <app-ascents-feed
              [ascents]="accumulatedAscents()"
              [isLoading]="isLoading()"
              [hasMore]="hasMore()"
              [showRoute]="false"
              [highlightOwn]="true"
              (loadMore)="loadMore()"
            />
          </ng-template>
        } @else if (
          outdoorData.areasListResource.isLoading() ||
          outdoorData.cragDetailResource.isLoading() ||
          outdoorData.routeDetailResource.isLoading()
        ) {
          <app-route-detail-skeleton />
        } @else {
          <app-offline-not-cached
            [fallbackUrl]="'/area/' + areaSlug() + '/' + cragSlug()"
          />
        }
      </section>
    </tui-scrollbar>
  `,
  host: { class: 'flex flex-col w-full h-full min-h-0 lw-desktop-scroll-lock' },
})
export class OutdoorRouteComponent {
  protected readonly authState = inject(AuthStateService);
  protected readonly outdoorData = inject(OutdoorDataService);
  protected readonly profileData = inject(ProfileDataService);
  private readonly location = inject(Location);
  protected readonly routesService = inject(RoutesService);
  protected readonly ascentsService = inject(AscentsService);
  protected readonly router = inject(Router);
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly translate = inject(TranslateService);
  private readonly appDialogs = inject(AppDialogsService);
  private readonly toast = inject(ToastService);
  private readonly seo = inject(SeoService);
  private readonly supabase = inject(SupabaseService);
  private readonly topoImageCache = inject(TopoImageCacheService);
  private readonly toposService = inject(ToposService);

  areaSlug: InputSignal<string> = input.required<string>();
  cragSlug: InputSignal<string> = input.required<string>();
  routeSlug: InputSignal<string> = input.required<string>();

  protected readonly route = computed(() =>
    this.outdoorData.routeDetailResource.value(),
  );

  protected readonly equippersResource = resource({
    params: () => {
      const r = this.route();
      return r ? { id: r.id, _v: r } : undefined;
    },
    loader: async ({ params }) => {
      if (!params) return [];
      return this.routesService.getRouteEquippers(params.id);
    },
  });

  protected readonly equippers = computed(
    () => this.equippersResource.value() ?? [],
  );

  protected readonly hasTopoAccess = computed(() => {
    const crag = this.outdoorData.cragDetail();
    if (!crag) return false;
    const isPublic = crag.is_public;
    const purchased = crag.purchased;
    const isCreator = crag.user_creator_id === this.authState.userProfile()?.id;
    const canEditAsAdmin = this.authState.canEditAsAdmin();
    const canAreaAdmin = !!this.authState.areaAdminPermissions()[crag.area_id];
    return isPublic || purchased || canEditAsAdmin || canAreaAdmin || isCreator;
  });

  protected readonly accessiblePhotoTopos = computed(() => {
    if (!this.hasTopoAccess()) return [];
    const topos = this.route()?.topos;
    if (!topos?.length) return [];
    return topos
      .filter((t): t is typeof t & { photo: string } => !!t.photo)
      .sort(
        (a, b) =>
          Number(!!b.path?.points?.length) - Number(!!a.path?.points?.length),
      );
  });

  protected readonly topoPreviewImagesResource = resource({
    params: () => {
      const topos = this.accessiblePhotoTopos();
      if (!topos.length) return null;
      return {
        items: topos.map((t) => ({ id: t.id, photo: t.photo })),
        version: this.outdoorData.topoPhotoVersion(),
      };
    },
    loader: async ({ params }) => {
      if (!params || !this.isBrowser) return new Map<number, string>();
      const entries = await Promise.all(
        params.items.map(async ({ id, photo }) => {
          const url = await this.supabase.getTopoSignedUrl(
            photo,
            params.version,
          );
          const resolved = await this.topoImageCache.resolve(url);
          return [id, resolved] as const;
        }),
      );
      return new Map(
        entries.filter((e): e is readonly [number, string] => !!e[1]),
      );
    },
  });

  protected readonly topoPreviews = computed<RouteTopoPreviewItem[]>(() => {
    const r = this.route();
    const images = this.topoPreviewImagesResource.value();
    if (!r || !images?.size) return [];
    const aSlug = this.areaSlug();
    const cSlug = this.cragSlug();
    const items: RouteTopoPreviewItem[] = [];
    for (const t of this.accessiblePhotoTopos()) {
      const imageUrl = images.get(t.id);
      if (!imageUrl) continue;
      items.push({
        id: t.id,
        name: t.name,
        imageUrl,
        link: ['/area', aSlug, cSlug, 'topo', t.id],
        queryParams: { route: r.id },
        path: t.path ?? null,
        hasPath: t.has_path,
      });
    }
    return items;
  });

  protected readonly ascents = computed(
    () => this.outdoorData.routeAscentsResource.value()?.items ?? [],
  );

  protected readonly totalAscents = computed(
    () => this.outdoorData.routeAscentsResource.value()?.total ?? 0,
  );

  protected readonly ownAscentInfo = computed(() => {
    const own = this.route()?.own_ascent;
    if (!own) return null;
    const type = own.type || 'default';
    return this.ascentsService.ascentInfo()[type] || null;
  });

  protected readonly accumulatedAscents = signal<FeedItem[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly hasMore = computed(() => {
    return this.accumulatedAscents().length < this.totalAscents();
  });

  loadMore() {
    if (this.hasMore() && !this.isLoading()) {
      this.isLoading.set(true);
      this.profileData.ascentsPage.update((p) => p + 1);
    }
  }

  protected readonly equippersNames = computed(() =>
    this.equippers()
      .map((e) => e.name)
      .join(', '),
  );

  constructor() {
    effect(() => {
      const aSlug = this.areaSlug();
      const cSlug = this.cragSlug();
      const rSlug = this.routeSlug();

      this.outdoorData.selectRoute(aSlug, cSlug, rSlug);
    });

    effect(() => {
      if (!this.isBrowser) return;
      const areaLoading = this.outdoorData.areasListResource.isLoading();
      const cragLoading = this.outdoorData.cragDetailResource.isLoading();
      const routeLoading = this.outdoorData.routeDetailResource.isLoading();
      if (areaLoading || cragLoading || routeLoading) return;
      const area = this.outdoorData.selectedArea();
      const crag = this.outdoorData.cragDetail();
      const route = this.route();
      if (!area || !crag || !route) {
        if (!navigator.onLine) return;
        this.router.navigateByUrl('/page-not-found');
      }
    });

    // Update SEO tags when route data is available
    effect(() => {
      const r = this.route();
      const area = this.outdoorData.selectedArea();
      const crag = this.outdoorData.selectedCrag();
      const aSlug = this.areaSlug();
      const cSlug = this.cragSlug();
      const rSlug = this.routeSlug();
      if (!r) return;
      const grade = this.gradeLabel();
      const cragName = crag?.name ?? cSlug;
      const areaName = area?.name ?? aSlug;
      const appDescription = this.translate.instant('seo.description');
      const totalAscents = this.totalAscents();
      const description = `${r.name} (${grade}) – ${cragName}, ${areaName}. ${totalAscents} ${this.translate.instant(totalAscents === 1 ? 'ascent' : 'ascents').toLowerCase()}. ${appDescription}`;
      this.seo.setPage({
        title: `${r.name} (${grade}) – ${cragName}`,
        description,
        canonicalUrl: `https://climbeast.com/area/${aSlug}/${cSlug}/${rSlug}`,
      });
    });

    reactToObservable(this.ascentsService.ascentDeleted, (id) => {
      this.accumulatedAscents.update((items) =>
        items.filter((item) => String(item.id) !== String(id)),
      );
      this.outdoorData.routeDetailResource.reload();
    });

    reactToObservable(
      this.ascentsService.ascentUpdated,
      async ({ id, changes }) => {
        const updated = await this.ascentsService.getAscentById(id);
        this.accumulatedAscents.update((items) =>
          items.map((item) =>
            String(item.id) === String(id)
              ? ({
                  ...item,
                  ...(updated || changes),
                  kind: 'ascent',
                } as FeedItem)
              : item,
          ),
        );
        this.outdoorData.routeDetailResource.reload();
      },
    );

    reactToObservable(this.ascentsService.ascentCreated, () => {
      this.profileData.ascentsPage.set(0);
      this.outdoorData.routeAscentsResource.reload();
      this.outdoorData.routeDetailResource.reload();
    });

    effect(() => {
      const res = this.outdoorData.routeAscentsResource.value();
      if (res) {
        const items = res.items.map((i) => ({ ...i, kind: 'ascent' as const }));
        const page = untracked(() => this.profileData.ascentsPage());
        if (page === 0) {
          this.accumulatedAscents.set(items);
        } else {
          this.accumulatedAscents.update((prev) => {
            const existingIds = new Set(prev.map((a) => String(a.id)));
            const newItems = items.filter(
              (item) => !existingIds.has(String(item.id)),
            );
            return [...prev, ...newItems];
          });
        }
        this.isLoading.set(false);
      } else if (this.outdoorData.routeAscentsResource.error()) {
        this.isLoading.set(false);
      }
    });
  }

  readonly gradeLabel = computed(() => {
    const grade = this.route()?.grade;
    return grade !== undefined
      ? (GRADE_NUMBER_TO_LABEL[grade as VERTICAL_LIFE_GRADES] ??
          PROJECT_GRADE_LABEL)
      : PROJECT_GRADE_LABEL;
  });

  protected readonly headerActions = computed<SectionHeaderAction[]>(() => {
    const r = this.route();
    if (!r) return [];

    const actions: SectionHeaderAction[] = [];
    const isAdmin = this.authState.isAdmin();
    const areaId = r.area_id ?? -1;
    const canAreaAdmin = this.authState.isAreaAdminOf(areaId);
    const canEdit = this.authState.checkRouteEditPermissionDirect(r);

    if (canEdit) {
      if (this.accessiblePhotoTopos().length > 0) {
        actions.push({
          label: 'editLine',
          icon: '@tui.route',
          appearance: 'neutral',
          action: () => void this.openEditDrawing(),
        });
      }
      actions.push({
        label: 'edit',
        icon: '@tui.square-pen',
        appearance: 'neutral',
        action: () => this.openEditRoute(),
      });
      if (isAdmin || canAreaAdmin) {
        actions.push({
          label: 'delete',
          icon: '@tui.trash',
          appearance: 'negative',
          action: () => this.deleteRoute(),
        });
      }
    }

    return actions;
  });

  readonly climbingIcons = CLIMBING_ICONS;

  onLogAscent(): void {
    const r = this.route();
    if (!r) return;
    void firstValueFrom(
      this.ascentsService.openAscentForm({
        routeId: r.id,
        routeName: r.name,
        grade: r.grade,
        climbingKind: r.climbing_kind,
      }),
      { defaultValue: undefined },
    );
  }

  onViewAscent(ascent: RouteAscentWithExtras): void {
    this.ascentsService.viewAscent(ascent.id);
  }

  async openEditDrawing(): Promise<void> {
    if (!this.isBrowser) return;
    const r = this.route();
    const topo = this.accessiblePhotoTopos()[0];
    if (!r || !topo?.id || !topo.photo) return;

    const imageUrl =
      this.topoPreviewImagesResource.value()?.get(topo.id) ||
      (await this.supabase.getTopoSignedUrl(
        topo.photo,
        this.outdoorData.topoPhotoVersion(),
      ));
    if (!imageUrl) return;

    const { data, error } = await this.supabase.client
      .from('topo_routes')
      .select('*, route:routes(*)')
      .eq('topo_id', topo.id)
      .order('number', { ascending: true });

    if (error || !data) return;

    const topoRoutes = data
      .filter((row) => Boolean(row.route))
      .map((row) => ({
        topo_id: topo.id,
        route_id: row.route_id,
        number: row.number ?? 0,
        path: row.path as unknown as TopoPath,
        route: row.route as unknown as RouteBasicWithOwnData,
      }));

    await this.toposService.openTopoPathEditor({
      imageUrl,
      topoRoutes,
      topoName: topo.name,
      topoId: topo.id,
      cragId: r.crag_id,
      areaId: r.area_id,
      standalone: true,
      initialRouteId: r.id,
    });

    this.outdoorData.routeDetailResource.reload();
    this.outdoorData.topoDetailResource.reload();
  }

  openEditRoute(): void {
    const r = this.route();
    if (!r) return;
    this.routesService.openRouteForm({
      cragId: r.crag_id,
      routeData: {
        id: r.id,
        crag_id: r.crag_id,
        name: r.name,
        slug: r.slug,
        grade: r.grade,
        climbing_kind: r.climbing_kind,
        height: r.height,
      },
    });
  }

  async deleteRoute(): Promise<void> {
    const r = this.route();
    if (!r || !this.isBrowser) return;

    const confirmed = await this.appDialogs.confirm({
      labelKey: 'routes.deleteTitle',
      contentKey: 'routes.deleteConfirm',
      contentParams: { name: r.name },
      yesKey: 'delete',
      appearance: 'primary-destructive',
    });
    if (!confirmed) return;

    try {
      await this.routesService.delete(r.id);
      this.location.back();
    } catch (err) {
      handleErrorToast(err, this.toast);
    }
  }
}
