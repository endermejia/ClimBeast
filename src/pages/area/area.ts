import { LowerCasePipe } from '@angular/common';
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
  WritableSignal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';

import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  TuiAppearance,
  TuiButton,
  TuiDropdown,
  TuiHint,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiNotification,
  TuiScrollbar,
  TuiTextfield,
} from '@taiga-ui/core';
import {
  TuiAvatar,
  TuiChevron,
  TuiComboBox,
  TuiDataListWrapper,
  TuiSegmented,
  TuiSkeleton,
} from '@taiga-ui/kit';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { AreaDonationsService } from '../../services/area-donations.service';
import { AreasService } from '../../services/areas.service';
import { AuthStateService } from '../../services/auth-state.service';
import { CacheService } from '../../services/cache.service';
import { CragsService } from '../../services/crags.service';
import { EightAnuService } from '../../services/eight-anu.service';
import { FilterStateService } from '../../services/filter-state.service';
import { FiltersService } from '../../services/filters.service';
import { LanguageService } from '../../services/language.service';
import { LayoutService } from '../../services/layout.service';
import { MapDataService } from '../../services/map-data.service';
import { OutdoorDataService } from '../../services/outdoor-data.service';
import { RoutesService } from '../../services/routes.service';
import { SeoService } from '../../services/seo.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { UserProfilesService } from '../../services/user-profiles.service';
import { VisitedAreasService } from '../../services/visited-areas.service';

import { AreaCardSkeletonComponent } from '../../components/area/area-card-skeleton';
import { AreaRevenuePanelComponent } from '../../components/area/area-revenue-panel';
import { AscentsFeedComponent } from '../../components/ascent/ascents-feed';
import { ChartRoutesByGradeComponent } from '../../components/charts/chart-routes-by-grade';
import { OutdoorRoutesTableComponent } from '../../components/route/outdoor-routes-table';
import { TopoCardComponent } from '../../components/topo/topo-card';
import { TopoCardSkeletonComponent } from '../../components/topo/topo-card-skeleton';
import { ToposOfflineBarComponent } from '../../components/topo/topos-offline-bar';
import { GradeComponent } from '../../components/ui/avatar-grade';
import { DetailPageSkeletonComponent } from '../../components/ui/detail-page-skeleton';
import { EmptyStateComponent } from '../../components/ui/empty-state';
import { FilterButtonComponent } from '../../components/ui/filter-button';
import { InfiniteScrollTriggerComponent } from '../../components/ui/infinite-scroll-trigger';
import { MeteoButtonComponent } from '../../components/ui/meteo-button';
import { OfflineNotCachedComponent } from '../../components/ui/offline-not-cached';
import { ParkingButtonComponent } from '../../components/ui/parking-button';
import { PlaceCardComponent } from '../../components/ui/place-card';
import {
  SectionHeaderAction,
  SectionHeaderComponent,
} from '../../components/ui/section-header';
import { UbicacionDropdownComponent } from '../../components/ui/ubicacion-dropdown';
import { UserInfoHintComponent } from '../../components/ui/user-info-hint';

import {
  AreaDetail,
  ClimbingKind,
  ClimbingKinds,
  type CragListItem,
  type FeedItem,
  isGradeRangeOverlap,
  normalizeRoutesByGrade,
  ORDERED_GRADE_VALUES,
  type ParkingDto,
  type RouteItem,
  type SearchRouteItem,
  type UserProfileBasicDto,
} from '../../models';

import { CACHE_KEYS } from '../../constants';
import {
  AvatarUrlPipe,
  IconSrcPipe,
  InitialsPipe,
  LinkifySegmentsPipe,
} from '../../pipes';
import {
  addLoadedTab,
  createCachedResource,
  filterRoutes,
  gradeToVerticalLife,
  handleErrorToast,
  hasActiveAreaFilters,
  hydrateOutdoorAscentsFeed,
  matchesQuery,
  mergePaginatedItems,
  slugify,
} from '../../utils';

import { IS_BROWSER } from '../../app/is-browser';
import { AscentCountDirective } from '../../directives/ascent-count.directive';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-area',
  imports: [
    AreaCardSkeletonComponent,
    AreaRevenuePanelComponent,
    AscentCountDirective,
    AscentsFeedComponent,
    AvatarUrlPipe,
    ChartRoutesByGradeComponent,
    DetailPageSkeletonComponent,
    EmptyStateComponent,
    FilterButtonComponent,
    GradeComponent,
    FormsModule,
    IconSrcPipe,
    InfiniteScrollTriggerComponent,
    InitialsPipe,
    LinkifySegmentsPipe,
    LowerCasePipe,
    OfflineNotCachedComponent,
    OutdoorRoutesTableComponent,
    PlaceCardComponent,
    ReactiveFormsModule,
    RouterLink,
    SectionHeaderComponent,
    TopoCardComponent,
    TopoCardSkeletonComponent,
    ToposOfflineBarComponent,
    TranslatePipe,
    TuiAppearance,
    TuiAvatar,
    TuiButton,
    TuiChevron,
    TuiComboBox,
    TuiDataListWrapper,
    TuiDropdown,
    TuiHint,
    TuiIcon,
    TuiInput,
    TuiLabel,
    TuiNotification,
    TuiScrollbar,
    TuiSegmented,
    TuiSkeleton,
    TuiTextfield,
    UbicacionDropdownComponent,
    MeteoButtonComponent,
    ParkingButtonComponent,
    UserInfoHintComponent,
  ],
  template: `
    <tui-scrollbar class="w-full h-full min-h-0 min-w-0">
      <section
        class="w-full min-w-0 max-w-[1600px] mx-auto pt-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row gap-6 lg:h-full lg:min-h-0 lg:overflow-hidden overflow-x-clip pb-2"
      >
        <!-- Left Column -->
        <div
          class="flex flex-col w-full lg:flex-1 min-w-0 lg:h-full lg:min-h-0 lg:overflow-hidden"
        >
          <tui-scrollbar class="column-scrollbar w-full h-full min-h-0">
            <div
              class="flex flex-col gap-4 w-full min-w-0 px-4 lg:px-0 lg:pr-4 sm:[--lw-table-bleed:2.5rem]"
            >
              @let canEditAsAdmin = authState.canEditAsAdmin();
              @if (outdoorData.selectedArea(); as area) {
                @let canAreaAdmin = authState.areaAdminPermissions()[area.id];
                <div>
                  <app-section-header
                    class="w-full"
                    [title]="area.name"
                    [liked]="area.liked"
                    [actions]="headerActions()"
                    (toggleLike)="onToggleLike()"
                  >
                    @if (!isPublic()) {
                      <tui-icon icon="@tui.lock" />
                    }
                  </app-section-header>
                </div>

                <div class="flex items-center justify-between gap-2">
                  <div class="flex gap-2 flex-wrap min-w-0">
                    @if (areaCenter(); as center) {
                      <app-ubicacion-dropdown
                        [latitude]="center.latitude"
                        [longitude]="center.longitude"
                        (viewOnMap)="viewOnMap()"
                      />
                      <app-meteo-button
                        [latitude]="center.latitude"
                        [longitude]="center.longitude"
                      />
                      @if (areaParkings().length) {
                        <app-parking-button [parkings]="areaParkings()" />
                      }
                    } @else {
                      @if (areaParkings().length) {
                        <app-parking-button [parkings]="areaParkings()" />
                      }
                      <app-ubicacion-dropdown (viewOnMap)="viewOnMap()" />
                    }

                    @let details = areaDetail();
                    @let hasAccess =
                      canEditAsAdmin ||
                      canAreaAdmin ||
                      details?.is_public ||
                      details?.purchased;

                    @if (hasAccess) {
                      @if (hasTopos()) {
                        <button
                          tuiButton
                          appearance="flat"
                          size="m"
                          type="button"
                          (click.zoneless)="viewFirstTopo()"
                          [iconStart]="'/image/topo.svg'"
                        >
                          {{ 'topos' | translate }}
                        </button>
                      }
                    } @else if (
                      !areaDetailLoading() && details && !details.is_public
                    ) {
                      @let isSecret =
                        details.price === null || details.price <= 0;
                      <div
                        class="flex items-center gap-1.5 opacity-60 text-xs py-2"
                      >
                        <tui-icon icon="@tui.lock" />
                        <span>
                          {{
                            isSecret
                              ? ('topos.secretText' | translate)
                              : ('donations.toposUnlockHint'
                                | translate: { price: details.price })
                          }}
                        </span>
                      </div>
                    }
                  </div>
                  <app-chart-routes-by-grade
                    class="ml-auto"
                    [grades]="area.grades"
                  />
                </div>

                @if (areaWarning(); as warn) {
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
                    [areaId]="area.id"
                    [areaName]="area.name"
                    [isPaywalled]="!isPublic()"
                    [areaPrice]="areaDetail()?.price || 0"
                    [isPurchased]="!!areaDetail()?.purchased"
                    [toposCount]="area.topos_count || 0"
                    class="block lg:hidden"
                  />
                }

                @let admins = areaAdmins();
                @if (admins.length > 0 || canEditAsAdmin) {
                  <div class="flex flex-col gap-3">
                    <span
                      class="text-xs uppercase opacity-60 font-semibold tracking-wider"
                    >
                      {{ 'admins' | translate }}
                    </span>
                    <div class="flex flex-wrap gap-4 items-center">
                      @for (admin of admins; track admin.user_id) {
                        <div
                          class="flex items-center gap-2 bg-(--tui-background-neutral-1) py-1 px-1 pr-3 rounded-full border border-(--tui-border-normal) group transition-all hover:bg-(--tui-background-neutral-1-hover) no-underline text-inherit"
                        >
                          <a
                            [routerLink]="['/profile', admin.user_id]"
                            [tuiHint]="adminUserHint"
                            (contextmenu.zoneless)="$event.preventDefault()"
                            class="flex items-center gap-2 no-underline text-inherit cursor-pointer select-none"
                          >
                            @if (admin.user.avatar) {
                              <span tuiAvatar size="s">
                                <img
                                  [src]="admin.user.avatar | avatarUrl"
                                  [alt]="admin.user.name"
                                />
                              </span>
                            } @else {
                              <span tuiAvatar size="s">
                                {{ admin.user.name | initials }}
                              </span>
                            }
                            <span class="text-sm font-medium">{{
                              admin.user.name
                            }}</span>
                          </a>
                          <ng-template #adminUserHint>
                            <app-user-info-hint
                              [userId]="admin.user_id"
                              [fallbackName]="admin.user.name"
                              [fallbackAvatar]="admin.user.avatar"
                            />
                          </ng-template>
                          @if (canEditAsAdmin) {
                            <button
                              tuiIconButton
                              appearance="flat-grayscale"
                              size="xs"
                              type="button"
                              iconStart="@tui.x"
                              [attr.aria-label]="'delete' | translate"
                              class="-mr-1"
                              (click.zoneless)="removeAdmin(admin.user_id)"
                            ></button>
                          }
                        </div>
                      }

                      @if (canEditAsAdmin) {
                        <div class="w-44">
                          <tui-textfield
                            appearance="floating"
                            size="s"
                            tuiChevron
                            [tuiTextfieldCleaner]="true"
                            [stringify]="stringifyUser"
                            class="rounded-full!"
                          >
                            <label tuiLabel for="admin-search-input">{{
                              'addUser' | translate
                            }}</label>
                            <input
                              id="admin-search-input"
                              tuiComboBox
                              [matcher]="null"
                              [placeholder]="'searchPlaceholder' | translate"
                              (ngModelChange)="
                                onAdminSelected($event, adminSearchInput)
                              "
                              [ngModel]="selectedAdminUser()"
                              (input.zoneless)="
                                userSearchQuery.set(adminSearchInput.value)
                              "
                              #adminSearchInput
                            />
                            <tui-data-list-wrapper
                              *tuiDropdown
                              [items]="foundUsers()"
                            />
                          </tui-textfield>
                        </div>
                      }
                    </div>
                  </div>
                }

                <!-- Segmented: Routes / Crags / Topos / Ascents -->
                <div
                  class="w-full max-w-full min-w-0 overflow-x-auto no-scrollbar rounded-(--tui-radius-m)"
                >
                  <tui-segmented
                    [size]="layoutService.isMobile() ? 's' : 'm'"
                    class="w-max min-w-full"
                    [activeItemIndex]="activeTabIndex()"
                    (activeItemIndexChange)="activeTabIndex.set($event)"
                  >
                    @for (tabIdx of segmentedTabs(); track tabIdx) {
                      <button type="button" class="grow shrink-0">
                        @if (tabIdx === 0) {
                          <span [appAscentCount]="allRoutes().length"></span>
                          {{ 'routes' | translate | lowercase }}
                        } @else if (tabIdx === 1) {
                          <span [appAscentCount]="cragsCount()"></span>
                          {{
                            (cragsCount() === 1 ? 'crag' : 'crags')
                              | translate
                              | lowercase
                          }}
                        } @else if (tabIdx === 2) {
                          <span [appAscentCount]="areaToposCount()"></span>
                          {{ 'topos' | translate | lowercase }}
                        } @else {
                          <span [appAscentCount]="ascentsCount()"></span>
                          {{ 'ascents' | translate | lowercase }}
                        }
                      </button>
                    }
                  </tui-segmented>
                </div>

                @let currentTab = segmentedTabs()[activeTabIndex()];
                @if (loadedTabs().has(0)) {
                  <div
                    [hidden]="currentTab !== 0"
                    [class.hidden]="currentTab !== 0"
                  >
                    <div class="flex flex-col gap-2">
                      <!-- Search + Filters for Routes -->
                      @if (canCreateAreaRoute()) {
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
                          appearance="floating"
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
                            [value]="routeQuery()"
                            (input.zoneless)="
                              routeQuery.set(routesSearch.value)
                            "
                          />
                        </tui-textfield>
                        <app-filter-button
                          [hasActiveFilters]="hasActiveRouteFilters()"
                          (clicked)="openRouteFilters()"
                        />
                      </div>

                      @let routesList = filteredAreaRoutes();
                      @let isSearchingAnu = areaEightAnuResource.isLoading();
                      @let anuResults = mappedAreaAnuResults();

                      @if (allRoutesLoading() || routesList.length > 0) {
                        @defer (on viewport) {
                          <app-outdoor-routes-table
                            [data]="filteredAreaRoutes()"
                            [loading]="allRoutesLoading()"
                            [showLocation]="true"
                            [showRowColors]="true"
                            (routeUpdated)="allRoutesResource.reload()"
                          />
                        } @placeholder {
                          <app-outdoor-routes-table
                            [data]="[]"
                            [loading]="true"
                            [showLocation]="true"
                          />
                        }
                      }

                      @if (
                        routeQuery().length >= 2 && routesList.length === 0
                      ) {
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
                              @for (
                                item of anuResults;
                                track item.zlaggableId
                              ) {
                                <div
                                  tuiAppearance="flat"
                                  class="p-4 rounded-3xl flex items-center justify-between gap-4"
                                >
                                  <div class="flex flex-col gap-1 min-w-0">
                                    <div class="flex items-center gap-2">
                                      <app-grade
                                        [grade]="item._grade"
                                        [kind]="areaRouteCragKind()"
                                      />
                                      <span class="font-bold truncate">
                                        {{ item.zlaggableName }}
                                      </span>
                                    </div>
                                    <span class="text-xs opacity-60 truncate">
                                      {{ item.cragName }} ·
                                      {{ item.sectorName }}
                                    </span>
                                  </div>
                                  <button
                                    tuiButton
                                    appearance="textfield"
                                    size="s"
                                    type="button"
                                    iconStart="@tui.download"
                                    (click.zoneless)="importAreaRoute(item)"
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
                              <tui-icon
                                icon="@tui.search-x"
                                class="text-4xl opacity-50"
                              />
                              <span class="text-sm opacity-60 text-center">
                                {{ 'crags.8anuNotFound' | translate }}
                              </span>
                            } @else {
                              <span class="text-sm opacity-60 text-center">
                                {{ 'crags.createLocalInstead' | translate }}
                              </span>
                            }
                            @if (canEditAsAdmin || canAreaAdmin) {
                              <button
                                tuiButton
                                appearance="primary"
                                size="m"
                                type="button"
                                iconStart="@tui.plus"
                                (click.zoneless)="
                                  openCreateAreaRoute(routeQuery())
                                "
                              >
                                {{ 'crags.createRouteAction' | translate }}
                              </button>
                            }
                          </div>
                        }
                      }

                      @if (
                        !allRoutesLoading() &&
                        routesList.length === 0 &&
                        routeQuery().length < 2
                      ) {
                        <app-empty-state icon="@tui.route" />
                      }
                    </div>
                  </div>
                }
                @if (loadedTabs().has(1)) {
                  <div
                    [hidden]="currentTab !== 1"
                    [class.hidden]="currentTab !== 1"
                  >
                    <div class="flex flex-col gap-4">
                      <!-- Search + Filters for Crags -->
                      @if (canCreateAreaRoute()) {
                        <div class="flex justify-end">
                          <button
                            tuiButton
                            appearance="textfield"
                            size="s"
                            iconStart="@tui.plus"
                            (click.zoneless)="openCreateCrag()"
                          >
                            {{ 'new' | translate }}
                          </button>
                        </div>
                      }
                      <div
                        class="lw-sticky-bar-mobile-bleed sticky top-0 z-10 flex items-end gap-2 bg-(--tui-background-base) py-2"
                      >
                        <tui-textfield
                          appearance="floating"
                          class="grow block min-w-0"
                          tuiTextfieldSize="l"
                          [tuiTextfieldCleaner]="true"
                        >
                          <label tuiLabel for="crags-search">{{
                            'searchPlaceholder' | translate
                          }}</label>
                          <input
                            tuiInput
                            #cragsSearch
                            id="crags-search"
                            autocomplete="off"
                            [value]="query()"
                            (input.zoneless)="onQuery(cragsSearch.value)"
                          />
                        </tui-textfield>
                        <app-filter-button
                          [hasActiveFilters]="hasActiveFilters()"
                          (clicked)="openFilters()"
                        />
                      </div>

                      @if (outdoorData.cragsListLoading()) {
                        <div
                          class="grid gap-2 grid-cols-1 xl:grid-cols-2"
                          aria-busy="true"
                        >
                          @for (i of [1, 2, 3, 4]; track i) {
                            <app-area-card-skeleton />
                          }
                        </div>
                      } @else {
                        <div class="grid gap-2 grid-cols-1 xl:grid-cols-2">
                          @for (crag of visibleCrags(); track crag.slug) {
                            <app-place-card
                              kind="crag"
                              [item]="crag"
                              [showAreaName]="false"
                            />
                          } @empty {
                            <app-empty-state
                              class="col-span-full"
                              icon="@tui.layout-grid"
                            />
                          }
                          @if (hasMoreCrags()) {
                            <div class="col-span-full flex justify-center">
                              <app-infinite-scroll-trigger
                                (intersect)="showMoreCrags()"
                              />
                            </div>
                          }
                        </div>
                      }
                    </div>
                  </div>
                }
                @if (loadedTabs().has(2)) {
                  <div
                    [hidden]="currentTab !== 2"
                    [class.hidden]="currentTab !== 2"
                  >
                    @let details = areaDetail();
                    @let hasAccess =
                      canEditAsAdmin ||
                      canAreaAdmin ||
                      details?.is_public ||
                      details?.purchased;
                    @let isSecret =
                      !hasAccess &&
                      details &&
                      !details.is_public &&
                      (details.price === null || details.price === 0);

                    @if (!isSecret) {
                      @if (hasAccess && outdoorData.areaTopos().length > 0) {
                        <app-topos-offline-bar
                          class="block mb-3"
                          [topos]="outdoorData.areaTopos()"
                          [scopeKey]="'area:' + area.slug"
                        />
                      }
                      @if (outdoorData.areaToposLoading()) {
                        <div
                          class="grid gap-2 grid-cols-1 xl:grid-cols-2"
                          aria-busy="true"
                        >
                          @for (i of [1, 2, 3, 4]; track i) {
                            <app-topo-card-skeleton />
                          }
                        </div>
                      } @else {
                        <div class="grid gap-2 grid-cols-1 xl:grid-cols-2">
                          @for (t of visibleAreaTopos(); track t.id) {
                            <app-topo-card
                              [topo]="t"
                              (selected)="
                                hasAccess ? navigateToTopo(t) : buyTopo()
                              "
                            />
                          } @empty {
                            <app-empty-state
                              class="col-span-full"
                              icon="@tui.image"
                            />
                          }
                          @if (hasMoreAreaTopos()) {
                            <div class="col-span-full flex justify-center">
                              <app-infinite-scroll-trigger
                                (intersect)="showMoreAreaTopos()"
                              />
                            </div>
                          }
                        </div>
                      }
                    } @else {
                      <div
                        class="flex flex-col items-center justify-center p-8 text-center gap-2"
                      >
                        <tui-icon
                          icon="@tui.lock"
                          class="text-4xl opacity-50"
                        />
                        <p class="text-sm font-semibold opacity-70">
                          {{ 'topos.restricted' | translate }}
                        </p>
                        <p class="text-xs opacity-50">
                          {{ 'topos.restrictedMessage' | translate }}
                        </p>
                      </div>
                    }
                  </div>
                }
                @if (loadedTabs().has(3)) {
                  <div
                    [hidden]="currentTab !== 3"
                    [class.hidden]="currentTab !== 3"
                  >
                    @if (
                      accumulatedAscents().length === 0 && !ascentsLoading()
                    ) {
                      <app-empty-state icon="@tui.route" />
                    } @else {
                      <app-ascents-feed
                        [ascents]="accumulatedAscents()"
                        [isLoading]="ascentsLoading()"
                        [hasMore]="hasMoreAscents()"
                        [showRoute]="true"
                        [showArea]="false"
                        (loadMore)="loadMoreAscents()"
                      />
                    }
                  </div>
                }
              } @else if (outdoorData.areasListLoading()) {
                <app-detail-page-skeleton
                  contentKind="outdoor-routes"
                  [showLocation]="true"
                  [tabsCount]="layoutService.isNotDesktop() ? 4 : 3"
                />
              } @else {
                <app-offline-not-cached fallbackUrl="/area" />
              }
            </div>
          </tui-scrollbar>
        </div>

        <!-- Right Column: Ascents Sidebar (desktop only) -->
        @if (outdoorData.selectedArea(); as area) {
          @if (!layoutService.isNotDesktop()) {
            <div
              class="hidden lg:flex lg:w-[420px] xl:w-[460px] 2xl:w-[500px] shrink-0 min-w-0 lg:h-full flex-col"
            >
              <div class="flex flex-col w-full lg:h-full min-w-0 lg:min-h-0">
                <app-area-revenue-panel
                  [areaId]="area.id"
                  [areaName]="area.name"
                  [isPaywalled]="!isPublic()"
                  [areaPrice]="areaDetail()?.price || 0"
                  [isPurchased]="!!areaDetail()?.purchased"
                  [toposCount]="area.topos_count || 0"
                  class="mb-6 block"
                />
                <tui-scrollbar class="w-full lg:flex-1 lg:min-h-0">
                  <div class="w-full min-w-0 px-4 lg:px-0 lg:pr-4 pb-6">
                    <app-ascents-feed
                      [ascents]="accumulatedAscents()"
                      [isLoading]="ascentsLoading()"
                      [hasMore]="hasMoreAscents()"
                      [showRoute]="true"
                      [showArea]="false"
                      (loadMore)="loadMoreAscents()"
                    />
                  </div>
                </tui-scrollbar>
              </div>
            </div>
          }
        } @else if (
          outdoorData.areasListLoading() && !layoutService.isNotDesktop()
        ) {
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
                    [showArea]="false"
                  />
                </div>
              </tui-scrollbar>
            </div>
          </div>
        }
      </section>
    </tui-scrollbar>
  `,
  host: { class: 'flex flex-col w-full h-full min-h-0 lw-two-col-scroll-host' },
})
export class AreaComponent {
  protected readonly authState = inject(AuthStateService);
  protected readonly outdoorData = inject(OutdoorDataService);
  protected readonly filterState = inject(FilterStateService);
  protected readonly languageService = inject(LanguageService);
  protected readonly layoutService = inject(LayoutService);
  protected readonly mapData = inject(MapDataService);
  protected readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly queryParams = toSignal(this.route.queryParams);
  private readonly routesService = inject(RoutesService);
  protected readonly toast = inject(ToastService);
  protected readonly isBrowser = inject(IS_BROWSER);
  protected readonly areas = inject(AreasService);
  protected readonly cragsService = inject(CragsService);
  private readonly donationsService = inject(AreaDonationsService);
  protected readonly supabase = inject(SupabaseService);
  private readonly appDialogs = inject(AppDialogsService);
  protected readonly translate = inject(TranslateService);
  protected readonly filtersService = inject(FiltersService);
  private readonly seo = inject(SeoService);
  protected readonly userProfiles = inject(UserProfilesService);
  private readonly cache = inject(CacheService);
  private readonly eightAnuService = inject(EightAnuService);
  private readonly visitedAreasService = inject(VisitedAreasService);

  areaSlug: InputSignal<string> = input.required<string>();
  readonly query: WritableSignal<string> = signal('');
  protected readonly userSearchQuery = signal('');
  protected readonly selectedAdminUser = signal<UserProfileBasicDto | null>(
    null,
  );
  readonly selectedGradeRange = this.filterState.areaListGradeRange;
  readonly selectedCategories = this.filterState.areaListCategories;
  readonly selectedShade = this.filterState.areaListShade;
  readonly selectedShowClimbed = this.filterState.areaListShowClimbed;

  protected readonly activeTabIndex = signal(0);
  protected readonly loadedTabs = signal<Set<number>>(new Set([0]));
  protected readonly hasAnyCrags = signal(false);

  protected readonly routeQuery = signal('');
  protected readonly areaRouteCragKind = signal<ClimbingKind>(
    ClimbingKinds.SPORT,
  );

  private readonly ascentsPage = signal(0);
  protected readonly accumulatedAscents = signal<FeedItem[]>([]);
  private readonly cachedAscents = createCachedResource<
    { areaId: number; page: number } | null,
    FeedItem[]
  >({
    params: () => {
      const area = this.outdoorData.selectedArea();
      if (!area) return null;
      return { areaId: area.id, page: this.ascentsPage() };
    },
    isBrowser: this.isBrowser,
    cacheKey: (p) => (p ? CACHE_KEYS.areaAscents(p.areaId, p.page) : null),
    fetcher: async (p) => {
      if (!p || !this.isBrowser) return [];
      await this.supabase.whenReady();
      const from = p.page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      const limit = Math.max(0, to - from + 1);
      const { data: ascentIdRows, error: ascentIdsError } =
        await this.supabase.client.rpc('get_area_route_ascent_ids', {
          p_area_id: p.areaId,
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
                  crag:crags!inner(id, slug, name, area_id, area:areas(slug, name))
                )
              `,
              )
              .in('id', ascentIds)
              .order('date', { ascending: false })
              .order('id', { ascending: false });

      if (error) {
        console.error('[AreaComponent] Error fetching ascents:', error);
        throw error;
      }

      return hydrateOutdoorAscentsFeed(this.supabase.client, data);
    },
    cache: this.cache,
    fallbackValue: [],
    logTag: 'AreaComponent',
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

  readonly hasActiveFilters = computed(() =>
    hasActiveAreaFilters({
      gradeRange: this.selectedGradeRange(),
      categories: this.selectedCategories(),
      shade: this.selectedShade(),
    }),
  );

  protected readonly hasTopos = computed(() => {
    return (this.outdoorData.selectedArea()?.topos_count ?? 0) > 0;
  });

  private readonly cachedAreaDetail = createCachedResource<
    number | null,
    AreaDetail | null
  >({
    params: () => this.outdoorData.selectedArea()?.id ?? null,
    isBrowser: this.isBrowser,
    cacheKey: (id) => (id ? CACHE_KEYS.areaDetail(id) : null),
    fetcher: async (id) => {
      if (!id) return null;
      const { data, error } = await this.areas.getById(id);
      if (error) {
        console.error('[AreaComponent] Error fetching area detail:', error);
        throw error;
      }
      return data as AreaDetail | null;
    },
    cache: this.cache,
    fallbackValue: null,
    logTag: 'AreaComponent',
  });
  protected readonly areaDetailResource = this.cachedAreaDetail.resource;
  protected readonly areaDetailLoading = this.cachedAreaDetail.showSkeleton;
  protected readonly areaDetail = this.cachedAreaDetail.signal;

  protected readonly canEditAsAdmin = computed(() =>
    this.authState.canEditAsAdmin(),
  );

  protected readonly canEditArea = computed(() => this.authState.canEditArea());

  protected readonly canCreateAreaRoute = computed(() => {
    const area = this.outdoorData.selectedArea();
    return !!area;
  });

  protected readonly isPublic = computed(
    () => this.areaDetail()?.is_public ?? true,
  );

  protected readonly areaWarning = computed(() => {
    const detail = this.areaDetail();
    if (!detail) return '';
    const lang = this.languageService.selectedLanguage();
    const primary = lang === 'es' ? detail.warning_es : detail.warning_en;
    const fallback = lang === 'es' ? detail.warning_en : detail.warning_es;
    return primary?.trim() || fallback?.trim() || '';
  });

  protected readonly headerActions = computed<SectionHeaderAction[]>(() => {
    const area = this.outdoorData.selectedArea();
    if (!area) return [];

    const actions: SectionHeaderAction[] = [];
    const isAdmin = this.authState.isAdmin();
    const canAreaAdmin = this.authState.isAreaAdminOf(area.id);
    const canEdit = this.authState.checkAreaEditPermissionDirect(area);
    const userId = this.authState.userProfile()?.id;

    if (canEdit) {
      if (!this.isPublic()) {
        actions.push({
          label: 'areas.manageAccess',
          icon: '@tui.users',
          appearance: 'neutral',
          action: () => this.openAccessManager(),
        });
      }
      actions.push({
        label: 'edit',
        icon: '@tui.square-pen',
        appearance: 'neutral',
        action: () => this.openEditArea(),
      });
      actions.push({
        label: 'sectors.unifyTitle',
        icon: '@tui.blend',
        appearance: 'neutral',
        action: () => this.cragsService.openUnifyCrags(),
      });
      if (isAdmin) {
        actions.push({
          label: 'delete',
          icon: '@tui.trash',
          appearance: 'negative',
          action: () => this.deleteArea(),
        });
      }
    } else if (
      userId &&
      !canAreaAdmin &&
      !this.authState.pendingAdminRequestAreaIds().has(area.id)
    ) {
      actions.push({
        label: 'adminRequests.button',
        icon: '@tui.shield-alert',
        appearance: 'secondary',
        action: () => this.requestAdmin(),
      });
    }

    return actions;
  });

  private readonly cachedAllRoutes = createCachedResource<
    { areaId: number; userId: string | null } | null,
    RouteItem[]
  >({
    params: () => {
      const area = this.outdoorData.selectedArea();
      if (!area) return null;
      return { areaId: area.id, userId: this.supabase.authUserId() };
    },
    isBrowser: this.isBrowser,
    cacheKey: (p) => (p ? CACHE_KEYS.areaRoutes(p.areaId, p.userId) : null),
    fetcher: async (p) => {
      if (!p || !this.isBrowser) return [];
      await this.supabase.whenReady();
      const { data, error } = await this.supabase.client.rpc(
        'get_outdoor_routes',
        { p_area_id: p.areaId },
      );

      if (error) {
        console.error('[AreaComponent] Error fetching routes:', error);
        throw error;
      }
      return (Array.isArray(data) ? data : []) as unknown as RouteItem[];
    },
    cache: this.cache,
    fallbackValue: [],
    logTag: 'AreaComponent',
  });
  protected readonly allRoutesResource = this.cachedAllRoutes.resource;
  protected readonly allRoutes = this.cachedAllRoutes.signal;
  protected readonly allRoutesLoading = this.cachedAllRoutes.showSkeleton;

  protected readonly hasActiveRouteFilters = computed(() => {
    const [lo, hi] = this.selectedGradeRange();
    const gradeActive = !(lo === 0 && hi === ORDERED_GRADE_VALUES.length - 1);
    return (
      gradeActive ||
      this.selectedCategories().length > 0 ||
      !this.selectedShowClimbed()
    );
  });

  protected readonly filteredAreaRoutes = computed(() => {
    const query = this.routeQuery();
    const gradeRange = this.selectedGradeRange();
    const categories = this.selectedCategories();
    const showClimbed = this.selectedShowClimbed();
    const allList = this.allRoutes();

    return filterRoutes(allList, {
      query,
      gradeRange,
      categories,
      showClimbed,
    });
  });

  protected readonly areaEightAnuResource = resource({
    params: () => {
      const q = this.routeQuery().trim();
      const allMatchesCount = this.filteredAreaRoutes().length;
      const area = this.outdoorData.selectedArea();

      if (q.length >= 2 && area && allMatchesCount === 0) {
        return { q, areaSlug: area.slug };
      }
      return null;
    },
    loader: async ({ params }): Promise<SearchRouteItem[]> => {
      if (!params) return [];
      const results = await this.eightAnuService.searchRoutes(params.q);

      const existingSlugs = new Set(
        this.allRoutes().flatMap((r) => r.eight_anu_route_slugs || []),
      );
      const existingLocalSlugs = new Set(this.allRoutes().map((r) => r.slug));

      return results.filter((item) => {
        const itemSlug = slugify(item.zlaggableName);
        return (
          !existingLocalSlugs.has(itemSlug) && !existingSlugs.has(itemSlug)
        );
      });
    },
  });

  protected readonly mappedAreaAnuResults = computed(() => {
    return (this.areaEightAnuResource.value() || [])
      .slice(0, 3)
      .map((item) => ({
        ...item,
        _grade: gradeToVerticalLife(item.difficulty),
      }));
  });

  private readonly cachedAscentsCount = createCachedResource<
    number | null,
    number
  >({
    params: () => this.outdoorData.selectedArea()?.id ?? null,
    isBrowser: this.isBrowser,
    cacheKey: (id) => (id ? CACHE_KEYS.areaAscentsCount(id) : null),
    fetcher: async (id) => {
      if (!id || !this.isBrowser) return 0;
      await this.supabase.whenReady();
      const { data: count, error: countError } = await this.supabase.client.rpc(
        'get_area_route_ascents_count',
        { p_area_id: id },
      );
      if (countError) {
        console.error(
          '[AreaComponent] Error fetching ascents count:',
          countError,
        );
        throw countError;
      }
      return count ?? 0;
    },
    cache: this.cache,
    fallbackValue: 0,
    logTag: 'AreaComponent',
  });
  protected readonly ascentsCountResource = this.cachedAscentsCount.resource;
  protected readonly ascentsCount = this.cachedAscentsCount.signal;

  protected readonly segmentedTabs = computed(() => {
    const tabs: number[] = [0, 1];
    if (this.hasTopos()) tabs.push(2);
    if (this.layoutService.isNotDesktop()) {
      tabs.push(3);
    }
    return tabs;
  });

  readonly filteredCrags = computed(() => {
    const query = this.query();
    const [minIdx, maxIdx] = this.selectedGradeRange();
    const list = this.outdoorData.cragsList();

    const textMatches = (c: (typeof list)[number]) =>
      matchesQuery(c.name, query) || matchesQuery(c.slug, query);

    const gradeMatches = (c: (typeof list)[number]) => {
      const grades = normalizeRoutesByGrade(c.grades);
      return isGradeRangeOverlap(grades, minIdx, maxIdx);
    };

    const categories = this.selectedCategories();
    const kindMatches = (c: (typeof list)[number]) => {
      if (!categories.length) return true;
      const idxToKind: Record<number, string> = {
        0: ClimbingKinds.SPORT,
        1: ClimbingKinds.BOULDER,
        2: ClimbingKinds.MULTIPITCH,
      };
      const allowedKinds = categories.map((i) => idxToKind[i]).filter(Boolean);
      return c.climbing_kind?.some((k) => allowedKinds.includes(k));
    };

    const shadeKeys = this.selectedShade();
    const shadeMatches = (c: (typeof list)[number]) => {
      if (!shadeKeys.length) return true;
      return shadeKeys.some((key) => {
        switch (key) {
          case 'shade_morning':
            return c.shade_morning;
          case 'shade_afternoon':
            return c.shade_afternoon;
          case 'shade_all_day':
            return c.shade_all_day;
          case 'sun_all_day':
            return c.sun_all_day;
          default:
            return true;
        }
      });
    };

    return list.filter(
      (c) =>
        textMatches(c) && gradeMatches(c) && kindMatches(c) && shadeMatches(c),
    );
  });

  protected readonly crags = computed(() => this.filteredCrags());
  protected readonly cragsWithAreaSlug = computed(() => {
    const slug = this.areaSlug();
    return this.filteredCrags().map((crag) => ({ ...crag, area_slug: slug }));
  });
  private readonly cragsPageSize = 16;
  private readonly cragsVisibleLimit = signal(16);
  protected readonly visibleCrags = computed(() =>
    this.cragsWithAreaSlug().slice(0, this.cragsVisibleLimit()),
  );
  protected readonly hasMoreCrags = computed(
    () => this.cragsWithAreaSlug().length > this.cragsVisibleLimit(),
  );
  protected showMoreCrags(): void {
    this.cragsVisibleLimit.update((v) => v + this.cragsPageSize);
  }

  private readonly areaToposPageSize = 12;
  private readonly areaToposVisibleLimit = signal(12);
  protected readonly visibleAreaTopos = computed(() =>
    this.outdoorData.areaTopos().slice(0, this.areaToposVisibleLimit()),
  );
  protected readonly hasMoreAreaTopos = computed(
    () => this.outdoorData.areaTopos().length > this.areaToposVisibleLimit(),
  );
  protected showMoreAreaTopos(): void {
    this.areaToposVisibleLimit.update((v) => v + this.areaToposPageSize);
  }

  protected readonly cragsCount = computed(() => this.filteredCrags().length);
  protected readonly areaToposCount = computed(() =>
    this.outdoorData
      .cragsList()
      .reduce((acc, c) => acc + (c.topos_count || 0), 0),
  );

  protected readonly areaAdminsResource = resource({
    params: () => this.outdoorData.selectedArea()?.id,
    loader: async ({ params: areaId }) => {
      if (!areaId) return [];
      await this.supabase.whenReady();

      const { data: mappings, error: mappingError } = await this.supabase.client
        .from('area_admins')
        .select('user_id')
        .eq('area_id', areaId);

      if (mappingError || !mappings?.length) {
        if (mappingError) {
          console.error(
            '[AreaComponent] Error fetching area admin mappings:',
            mappingError,
          );
        }
        return [];
      }

      const userIds = mappings.map((m) => m.user_id);
      const { data: profiles, error: profilesError } =
        await this.supabase.client
          .from('user_profiles')
          .select('id, name, avatar')
          .in('id', userIds);

      if (profilesError) {
        console.error(
          '[AreaComponent] Error fetching admin profiles:',
          profilesError,
        );
        return [];
      }

      return mappings.map((m) => ({
        user_id: m.user_id,
        user: profiles.find((p) => p.id === m.user_id) || {
          id: m.user_id,
          name: 'Unknown',
          avatar: null,
        },
      }));
    },
  });

  protected readonly areaAdmins = computed(
    () => this.areaAdminsResource.value() ?? [],
  );

  protected readonly foundUsersResource = resource({
    params: () => this.userSearchQuery().trim(),
    loader: async ({ params: query }) => {
      if (query.length < 2) return [];
      return await this.userProfiles.searchUsers(query);
    },
  });

  protected readonly foundUsers = computed(
    () => this.foundUsersResource.value() ?? [],
  );

  private readonly cachedAreaCenter = createCachedResource<
    number | null,
    { latitude: number; longitude: number } | null
  >({
    params: () => this.outdoorData.selectedArea()?.id ?? null,
    isBrowser: this.isBrowser,
    cacheKey: (id) => (id ? CACHE_KEYS.areaCenter(id) : null),
    fetcher: async (id) => {
      if (!id) return null;
      await this.supabase.whenReady();
      const { data, error } = await this.supabase.client
        .from('crags')
        .select('latitude, longitude')
        .eq('area_id', id)
        .not('latitude', 'is', null)
        .not('longitude', 'is', null);
      if (error) {
        console.error('[AreaComponent] Error fetching area center:', error);
        throw error;
      }
      if (!data?.length) return null;
      const avgLat = data.reduce((s, c) => s + c.latitude!, 0) / data.length;
      const avgLng = data.reduce((s, c) => s + c.longitude!, 0) / data.length;
      return { latitude: avgLat, longitude: avgLng };
    },
    cache: this.cache,
    fallbackValue: null,
    logTag: 'AreaComponent',
  });
  protected readonly areaCenterResource = this.cachedAreaCenter.resource;
  protected readonly areaCenter = this.cachedAreaCenter.signal;

  private readonly cachedAreaParkings = createCachedResource<
    { areaId: number | null; crags: CragListItem[] },
    ParkingDto[]
  >({
    params: () => ({
      areaId: this.outdoorData.selectedArea()?.id ?? null,
      crags: this.outdoorData.cragsList(),
    }),
    isBrowser: this.isBrowser,
    cacheKey: ({ areaId }) => (areaId ? CACHE_KEYS.areaParkings(areaId) : null),
    fetcher: async ({ crags }) => {
      if (!crags?.length || !this.isBrowser) return [];
      await this.supabase.whenReady();
      const cragIds = crags.map((c) => c.id);
      const { data, error } = await this.supabase.client
        .from('crag_parkings')
        .select('parking:parkings(*)')
        .in('crag_id', cragIds);
      if (error) {
        console.error('[AreaComponent] Error fetching parkings:', error);
        throw error;
      }
      if (!data) return [];
      const unique = [
        ...new Map(data.map((cp) => [cp.parking.id, cp.parking])).values(),
      ];
      return unique as ParkingDto[];
    },
    cache: this.cache,
    fallbackValue: [],
    logTag: 'AreaComponent',
  });
  protected readonly areaParkingsResource = this.cachedAreaParkings.resource;
  protected readonly areaParkings = this.cachedAreaParkings.signal;

  protected readonly stringifyUser = (u: UserProfileBasicDto) => u.name || '';

  constructor() {
    effect(() => {
      if (this.donationsService.purchaseVersion() > 0) {
        untracked(() => this.areaDetailResource.reload());
      }
    });

    effect(() => {
      if (this.areas.areaUpdatedVersion() > 0) {
        untracked(() => this.areaDetailResource.reload());
      }
    });

    effect(() => {
      const crags = this.outdoorData.cragsList();
      untracked(() => {
        this.hasAnyCrags.set(crags.length > 0);
      });
    });

    effect(() => {
      const slug = this.areaSlug();
      this.outdoorData.selectArea(slug);
      untracked(() => {
        this.ascentsPage.set(0);
        this.accumulatedAscents.set([]);
        this.cragsVisibleLimit.set(this.cragsPageSize);
        this.areaToposVisibleLimit.set(this.areaToposPageSize);
        const currentTab = this.segmentedTabs()[this.activeTabIndex()] ?? 0;
        this.loadedTabs.set(new Set([currentTab]));
      });
    });

    effect(() => {
      this.filteredCrags();
      untracked(() => this.cragsVisibleLimit.set(this.cragsPageSize));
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
      const tabs = this.segmentedTabs();
      if (this.activeTabIndex() >= tabs.length && tabs.length > 0) {
        this.activeTabIndex.set(0);
      }
    });

    effect(() => {
      const params = this.queryParams();
      const tabs = this.segmentedTabs();
      if (!params || !tabs.length) return;

      const tab = params['tab'];
      if (tab === 'crags' && tabs.includes(1)) {
        this.activeTabIndex.set(tabs.indexOf(1));
      } else if (tab === 'topos' && tabs.includes(2)) {
        this.activeTabIndex.set(tabs.indexOf(2));
      } else if (tab === 'routes' && tabs.includes(0)) {
        this.activeTabIndex.set(tabs.indexOf(0));
      } else if (tab === 'ascents' && tabs.includes(3)) {
        this.activeTabIndex.set(tabs.indexOf(3));
      }
    });

    effect(() => {
      if (!this.isBrowser) return;
      const loading = this.outdoorData.areasListResource.isLoading();
      const area = this.outdoorData.selectedArea();
      if (!loading && !area) {
        if (!navigator.onLine) return;
        this.router.navigateByUrl('/page-not-found');
      }
    });

    effect(() => {
      const area = this.outdoorData.selectedArea();
      const slug = this.areaSlug();
      if (!area) return;
      const cragsCount = this.filteredCrags().length;
      const description = this.translate.instant('seo.description');
      this.seo.setPage({
        title: area.name,
        description: `${area.name} – ${cragsCount} ${this.translate.instant('crags').toLowerCase()}. ${description}`,
        canonicalUrl: `https://climbeast.com/area/${slug}`,
      });
    });

    effect(() => {
      const area = this.outdoorData.selectedArea();
      if (area) {
        this.visitedAreasService.addVisitedArea({
          id: area.id,
          name: area.name,
          slug: area.slug,
        });
      }
    });
  }

  loadMoreAscents(): void {
    if (this.ascentsResource.isLoading()) return;
    if (!this.hasMoreAscents()) return;
    this.ascentsPage.update((p) => p + 1);
  }

  onQuery(v: string) {
    this.query.set(v);
  }

  openFilters(): void {
    this.filtersService.openFilters();
  }

  protected openRouteFilters(): void {
    this.filtersService.openFilters({ showShade: false, showClimbed: true });
  }

  protected async importAreaRoute(item: SearchRouteItem): Promise<void> {
    try {
      const routeSlug = slugify(item.zlaggableName);

      const existingLocal = this.allRoutes().find((r) => r.slug === routeSlug);
      if (existingLocal) {
        return;
      }

      const existingAnuSlugs = new Set(
        this.allRoutes().flatMap((r) => r.eight_anu_route_slugs || []),
      );
      if (existingAnuSlugs.has(routeSlug)) {
        return;
      }

      const area = this.outdoorData.selectedArea();
      if (!area) return;

      const allCrags = this.crags();
      const firstCrag = allCrags.length > 0 ? allCrags[0] : null;
      const cragId = firstCrag?.id;

      if (!cragId) {
        this.toast.error('routes.noCrag');
        return;
      }

      const grade = gradeToVerticalLife(item.difficulty);

      await this.routesService.openRouteForm({
        cragId,
        routeData: {
          id: 0,
          crag_id: cragId,
          name: item.zlaggableName,
          slug: '',
          grade,
          climbing_kind: ClimbingKinds.SPORT,
          height: null,
          eight_anu_route_slugs: [routeSlug],
        },
      });
    } catch (e) {
      handleErrorToast(e, this.toast);
    }
  }

  protected async openCreateAreaRoute(searchQuery?: string): Promise<void> {
    const area = this.outdoorData.selectedArea();
    if (!area) return;

    const allCrags = this.crags();
    const firstCrag = allCrags.length > 0 ? allCrags[0] : null;

    await this.routesService.openRouteForm({
      cragId: firstCrag?.id,
      routeData: searchQuery
        ? {
            id: 0,
            crag_id: firstCrag?.id,
            name: searchQuery,
            slug: slugify(searchQuery),
            grade: 0,
            climbing_kind: ClimbingKinds.SPORT,
          }
        : undefined,
    });
  }

  onToggleLike(): void {
    if (!this.isBrowser) return;
    const area = this.outdoorData.selectedArea();
    if (!area) return;
    void this.areas.toggleAreaLike(area.id);
  }

  async deleteArea(): Promise<void> {
    const area = this.outdoorData.selectedArea();
    if (!area) return;
    if (!this.isBrowser) return;

    const confirmed = await this.appDialogs.confirm({
      labelKey: 'areas.deleteTitle',
      contentKey: 'areas.deleteConfirm',
      contentParams: { name: area.name },
      yesKey: 'delete',
      appearance: 'primary-destructive',
    });
    if (!confirmed) return;
    try {
      await this.areas.delete(area.id);
      await this.router.navigateByUrl('/area');
    } catch (error) {
      console.error('[AreaComponent] Error deleting area:', error);
      handleErrorToast(error, this.toast);
    }
  }

  openEditArea(): void {
    const area = this.outdoorData.selectedArea();
    if (!area) return;
    const detail = this.areaDetail();
    this.areas.openAreaForm({
      areaData: {
        id: area.id,
        name: area.name,
        slug: area.slug,
        warning_es: detail?.warning_es,
        warning_en: detail?.warning_en,
      },
    });
  }

  openAccessManager(): void {
    const area = this.outdoorData.selectedArea();
    if (!area) return;
    this.areas.openAreaAccessManager(area.id, area.name);
  }

  openCreateCrag(): void {
    const current = this.outdoorData.selectedArea();
    if (!current) return;
    this.cragsService.openCragForm({ areaId: current.id });
  }

  openCreateRoute(): void {
    const area = this.outdoorData.selectedArea();
    this.routesService.openRouteForm({ areaId: area?.id });
  }

  async viewOnMap(): Promise<void> {
    const area = this.outdoorData.selectedArea();
    if (!area) return;

    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client
      .from('crags')
      .select(
        'latitude, longitude, crag_parkings(parking:parkings(latitude, longitude))',
      )
      .eq('area_id', area.id);

    const points: [number, number][] = [];
    for (const c of data ?? []) {
      if (c.latitude != null && c.longitude != null) {
        points.push([c.latitude, c.longitude]);
      }
      for (const cp of c.crag_parkings ?? []) {
        const p = cp.parking;
        if (p && p.latitude != null && p.longitude != null) {
          points.push([p.latitude, p.longitude]);
        }
      }
    }

    if (error || points.length === 0) {
      void this.router.navigateByUrl('/explore');
      return;
    }

    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;

    for (const [lat, lng] of points) {
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
    }

    this.mapData.selectedMapCragItem.set(null);
    this.mapData.selectedMapParkingItem.set(null);
    this.mapData.selectedMapIndoorItem.set(null);
    this.mapData.mapBounds.set({
      south_west_latitude: minLat,
      south_west_longitude: minLng,
      north_east_latitude: maxLat,
      north_east_longitude: maxLng,
    });

    void this.router.navigateByUrl('/explore');
  }

  async requestAdmin(): Promise<void> {
    const area = this.outdoorData.selectedArea();
    if (!area) return;
    if (!this.isBrowser) return;

    const confirmed = await this.appDialogs.confirm({
      labelKey: 'adminRequests.confirmTitle',
      contentKey: 'adminRequests.confirmMessage',
      yesKey: 'accept',
      appearance: 'primary',
    });

    if (!confirmed) return;

    const success = await this.areas.requestAreaAdmin(area.id);
    if (success) {
      this.authState.pendingAdminRequestsResource.reload();
    }
  }

  async addAdmin(user: UserProfileBasicDto): Promise<void> {
    const areaId = this.outdoorData.selectedArea()?.id;
    if (!areaId) return;

    const { error } = await this.supabase.client
      .from('area_admins')
      .insert({ area_id: areaId, user_id: user.id });

    if (error) {
      if (error.code === '23505') {
        this.toast.info('adminRequests.alreadyRequested');
      } else {
        console.error('[AreaComponent] Error adding admin:', error);
        this.toast.error('errors.unexpected');
      }
      return;
    }

    this.toast.success('messages.toasts.adminAdded');
    this.areaAdminsResource.reload();
    if (user.id === this.supabase.authUserId()) {
      this.cache.remove(CACHE_KEYS.adminAreas(user.id));
      this.supabase.adminAreasResource.reload();
    }
    this.userSearchQuery.set('');
  }

  async removeAdmin(userId: string): Promise<void> {
    const areaId = this.outdoorData.selectedArea()?.id;
    if (!areaId) return;

    const { error } = await this.supabase.client
      .from('area_admins')
      .delete()
      .eq('area_id', areaId)
      .eq('user_id', userId);

    if (error) {
      console.error('[AreaComponent] Error removing admin:', error);
      this.toast.error('errors.unexpected');
      return;
    }

    this.toast.success('messages.toasts.adminRemoved');
    this.areaAdminsResource.reload();
    if (userId === this.supabase.authUserId()) {
      this.cache.remove(CACHE_KEYS.adminAreas(userId));
      this.supabase.adminAreasResource.reload();
    }
  }

  protected onAdminSelected(
    user: UserProfileBasicDto | null,
    inputEl?: HTMLInputElement,
  ): void {
    if (!user) return;
    void this.addAdmin(user);
    this.userSearchQuery.set('');
    this.selectedAdminUser.set(user);
    setTimeout(() => {
      this.selectedAdminUser.set(null);
      if (inputEl) {
        inputEl.value = '';
        inputEl.blur();
      }
    });
  }

  navigateToTopo(topo: { id: number | string; crag_slug: string }): void {
    const area = this.outdoorData.selectedArea();
    if (!area) return;

    void this.router.navigate([
      '/area',
      area.slug,
      topo.crag_slug,
      'topo',
      topo.id,
    ]);
  }

  viewFirstTopo(): void {
    const topos = this.outdoorData.areaTopos();
    if (!topos || topos.length === 0) return;
    const area = this.outdoorData.selectedArea();
    if (!area) return;

    const firstTopo = topos[0];
    this.navigateToTopo(firstTopo);
  }

  buyTopo(): void {
    const area = this.areaDetail();
    if (!area) return;

    this.donationsService.openDonationDialog(area.id, area.name, {
      areaPrice: area.price,
      isPurchased: !!area.purchased,
      toposCount: this.areaToposCount(),
      topos: this.outdoorData.areaTopos(),
      initialAmount: area.price,
    });
  }
}
