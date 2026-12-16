import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  computed,
  signal,
  viewChild,
  input,
  effect,
  untracked,
} from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';

import { TuiDay } from '@taiga-ui/cdk';
import {
  TuiButton,
  TuiDataList,
  TuiDialogService,
  TuiScrollbar,
} from '@taiga-ui/core';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';

import { TranslateService, TranslatePipe } from '@ngx-translate/core';

import { Subject, firstValueFrom } from 'rxjs';

import { AppNotificationsService } from '../../services/app-notifications.service';
import { AscentsService } from '../../services/ascents.service';
import { AuthStateService } from '../../services/auth-state.service';
import { CacheService } from '../../services/cache.service';
import { CartService } from '../../services/cart.service';
import { DesnivelService } from '../../services/desnivel.service';
import { FavoritesDataService } from '../../services/favorites-data.service';
import { FilterStateService } from '../../services/filter-state.service';
import { FollowsService } from '../../services/follows.service';
import { HomeFeedStateService } from '../../services/home-feed-state.service';
import { LayoutService } from '../../services/layout.service';
import { LocalStorage } from '../../services/local-storage';
import { MessagingService } from '../../services/messaging.service';
import { ScrollService } from '../../services/scroll.service';
import { SupabaseService } from '../../services/supabase.service';
import {
  VisitedAreasService,
  VisitedArea,
} from '../../services/visited-areas.service';
import {
  VisitedCragsService,
  VisitedCrag,
} from '../../services/visited-crags.service';
import {
  VisitedIndoorCentersService,
  VisitedIndoorCenter,
} from '../../services/visited-indoor-centers.service';

import { AscentsFeedComponent } from '../../components/ascent/ascents-feed';

import { HomeFilterBarComponent } from '../../components/dashboard/home-filter-bar';
import { HomeNewsGridComponent } from '../../components/dashboard/home-news-grid';

import { HomeNewsSidebarComponent } from '../../components/dashboard/home-news-sidebar';
import {
  HomeRecentPlacesComponent,
  UnifiedActiveItem,
} from '../../components/dashboard/home-recent-places';

function deduplicateFeedItems(items: FeedItem[]): FeedItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key =
      item.kind === 'news'
        ? `news-${item.id || item.link}`
        : item.route && 'center_slug' in item.route && item.route.center_slug
          ? `indoor-${item.id}`
          : `outdoor-${item.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

import {
  FilterDialog,
  FilterDialogComponent,
} from '../../components/dialogs/filter-dialog';

import {
  ActiveArea,
  ActiveCrag,
  ActiveIndoorCenter,
  AscentWithRouteJoin,
  FeedItem,
  HomeFeedFilter,
  HomeFeedFilters,
  IndoorAscentRaw,
  IndoorAscentWithRouteJoin,
  NewsItem,
  isGradeRangeActive,
  RouteAscentFeedItem,
  RouteAscentRaw,
  RouteAscentWithExtras,
  UserProfileBasicDto,
} from '../../models';

import { CACHE_KEYS, STORAGE_KEYS } from '../../constants';
import { AscentDatePipe } from '../../pipes';
import {
  createCachedResource,
  onSignalEvent,
  reactToObservable,
} from '../../utils';
import {
  applyAscentTypeFilter,
  applyCategoryFilter,
  applyGradeFilter,
  applyIndoorUserFilter,
  applyUserFilter,
  FeedFilterOptions,
} from '../../utils/feed-filters';

import { IS_BROWSER } from '../../app/is-browser';

@Component({
  selector: 'app-home',
  imports: [
    AscentDatePipe,
    AscentsFeedComponent,
    HomeFilterBarComponent,
    HomeNewsGridComponent,
    HomeNewsSidebarComponent,
    HomeRecentPlacesComponent,
    TranslatePipe,
    TuiButton,
    TuiDataList,
    TuiScrollbar,
  ],
  template: `
    <div class="flex w-full max-w-[1600px] mx-auto h-full overflow-hidden">
      <!-- Main Content Area (Header + Ascents Feed) -->
      <div class="relative flex-1 min-w-0 h-full">
        @if (homeFeedState.hasNewPosts()) {
          <div
            class="absolute bottom-8 left-1/2 -translate-x-1/2 pointer-events-none w-full flex justify-center z-20 px-4"
          >
            <button
              type="button"
              tuiButton
              size="s"
              appearance="floating"
              iconStart="@tui.arrow-up"
              class="pointer-events-auto"
              (click.zoneless)="refreshFromTop()"
            >
              {{ 'feed.newPosts' | translate }}
            </button>
          </div>
        }
        <tui-scrollbar
          #feedScrollbar
          class="w-full h-full"
          (scroll.zoneless)="onFeedScroll($event)"
        >
          <div class="flex flex-col pb-32 px-4 sm:px-6 lg:px-8">
            <!-- Unified Header: Filter + Crags -->
            <div
              class="flex flex-col -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8"
            >
              <!-- Filter Bar -->
              <app-home-filter-bar
                [followsLoaded]="followsLoaded()"
                [showFilterDropdown]="
                  followedIds().size > 0 ||
                  favoritesData.likedAreaIds().length > 0 ||
                  favoritesData.likedCragIds().length > 0 ||
                  favoritesData.likedRouteIds().length > 0
                "
                [feedFilterDropdown]="feedFilterDropdown"
                [feedFilter]="feedFilter()"
                [filterLabels]="filterLabels"
                [filterCount]="filterOptions().length"
                [(dropdownOpen)]="dropdownOpen"
                [hasActiveFilters]="hasActiveFilters()"
                [isAdmin]="authState.isAdmin()"
                [cartTotalItems]="cart.totalItems()"
                [unreadNotificationsCount]="notificationsService.unreadCount()"
                (openFilters)="openFilters()"
                (openNotifications)="openNotifications()"
              />

              <!-- Crags Row (when not in news mode) -->
              @if (feedFilter() !== HomeFeedFilters.NEWS) {
                <app-home-recent-places
                  [followsLoaded]="followsLoaded()"
                  [isLoading]="
                    activeCragsResource.showSkeleton() ||
                    activeIndoorCentersResource.showSkeleton() ||
                    activeAreasResource.showSkeleton()
                  "
                  [items]="activeItems()"
                />
              }
            </div>

            <!-- Main Content (Feed or News) -->
            <main class="flex flex-col gap-4 min-w-0 mt-4">
              @if (feedFilter() === HomeFeedFilters.NEWS) {
                <app-home-news-grid
                  [newsLoading]="newsLoading()"
                  [newsItems]="newsItems()"
                  [newsHasMore]="newsHasMore()"
                  [newsLoadingMore]="newsLoadingMore()"
                  (loadMoreNews)="loadMoreNews()"
                />
              } @else {
                @if (feedAnchorDate(); as anchorDate) {
                  <div class="flex items-center gap-2 mt-2">
                    <button
                      type="button"
                      size="s"
                      tuiButton
                      appearance="secondary"
                      iconStart="@tui.calendar"
                      iconEnd="@tui.x"
                      (click)="clearDateAnchor()"
                    >
                      {{ anchorDate | ascentDate }}
                    </button>
                  </div>
                }
                <!-- Ascents Feed -->
                <app-ascents-feed
                  [ascents]="ascents()"
                  [isLoading]="isLoading()"
                  [hasMore]="hasMore()"
                  [columns]="2"
                  [groupByDate]="true"
                  [groupByUser]="true"
                  [enableDateNavigation]="true"
                  [minDate]="oldestAscentDate()"
                  (dateSelected)="onDateSelected($event)"
                  (loadMore)="loadMore()"
                />
              }
            </main>
          </div>
        </tui-scrollbar>
      </div>

      <!-- Right Sidebar (News) - Completely OUTSIDE the main scrollbar -->
      @if (feedFilter() !== HomeFeedFilters.NEWS) {
        <app-home-news-sidebar
          [newsLoading]="newsLoading()"
          [newsItems]="newsItems()"
          [newsHasMore]="newsHasMore()"
          [newsLoadingMore]="newsLoadingMore()"
          (loadMoreNews)="loadMoreNews()"
        />
      }
    </div>

    <ng-template #feedFilterDropdown>
      <tui-data-list size="l">
        @for (option of filterOptions(); track option) {
          <button tuiOption new (click)="setFilter(option)">
            {{ filterLabels[option] | translate }}
          </button>
        }
      </tui-data-list>
    </ng-template>
  `,
  host: {
    class: 'flex flex-1 flex-col min-h-0',
  },
})
export class HomeComponent {
  protected readonly HomeFeedFilters = HomeFeedFilters;
  protected readonly ascentsService = inject(AscentsService);
  protected readonly authState = inject(AuthStateService);
  protected readonly cart = inject(CartService);
  protected readonly favoritesData = inject(FavoritesDataService);
  protected readonly filterState = inject(FilterStateService);
  protected readonly homeFeedState = inject(HomeFeedStateService);
  protected readonly layoutService = inject(LayoutService);
  protected readonly notificationsService = inject(AppNotificationsService);
  protected readonly messagingService = inject(MessagingService);
  protected readonly supabase = inject(SupabaseService);
  private readonly cache = inject(CacheService);
  private readonly desnivelService = inject(DesnivelService);
  private readonly dialogs = inject(TuiDialogService);
  private readonly followsService = inject(FollowsService);
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly router = inject(Router);
  private readonly scrollService = inject(ScrollService);
  private readonly storage = inject(LocalStorage);
  private readonly translate = inject(TranslateService);
  private readonly visitedCragsService = inject(VisitedCragsService);
  private readonly visitedIndoorCentersService = inject(
    VisitedIndoorCentersService,
  );
  private readonly visitedAreasService = inject(VisitedAreasService);

  private readonly STORAGE_KEY = STORAGE_KEYS.homeFeedFilter;

  protected readonly scrollbar = viewChild<
    ElementRef<HTMLElement>,
    ElementRef<HTMLElement>
  >('feedScrollbar', { read: ElementRef });

  readonly roomId = input<string | undefined>();
  readonly ascent = input<string | undefined>();
  readonly ascentId = input<string | undefined>();
  protected readonly followedIds = signal<Set<string>>(new Set());
  protected readonly followsLoaded = signal(false);

  protected readonly activeCragsResource = createCachedResource<
    void,
    ActiveCrag[]
  >({
    isBrowser: this.isBrowser,
    cacheKey: () => CACHE_KEYS.activeCrags,
    fetcher: () => this.fetchActiveCrags(),
    cache: this.cache,
    fallbackValue: [],
    logTag: 'Home',
  });

  protected readonly activeCrags = computed(() => {
    const visited = this.visitedCragsService.visitedCrags();
    const active = this.activeCragsResource.signal();

    const merged: (VisitedCrag | ActiveCrag)[] = [...visited];
    const visitedIds = new Set(visited.map((c) => c.id));

    for (const c of active) {
      if (!visitedIds.has(c.id)) {
        merged.push(c);
      }
    }

    return merged;
  });

  protected readonly activeIndoorCentersResource = createCachedResource<
    void,
    ActiveIndoorCenter[]
  >({
    isBrowser: this.isBrowser,
    cacheKey: () => CACHE_KEYS.activeIndoorCenters,
    fetcher: () => this.fetchActiveIndoorCenters(),
    cache: this.cache,
    fallbackValue: [],
    logTag: 'Home',
  });

  protected readonly activeIndoorCenters = computed(() => {
    const visited = this.visitedIndoorCentersService.visitedCenters();
    const active = this.activeIndoorCentersResource.signal();

    const merged: (VisitedIndoorCenter | ActiveIndoorCenter)[] = [...visited];
    const visitedIds = new Set(visited.map((c) => c.id));

    for (const c of active) {
      if (!visitedIds.has(c.id)) {
        merged.push(c);
      }
    }

    return merged;
  });

  protected readonly activeAreasResource = createCachedResource<
    void,
    ActiveArea[]
  >({
    isBrowser: this.isBrowser,
    cacheKey: () => CACHE_KEYS.activeAreas,
    fetcher: () => this.fetchActiveAreas(),
    cache: this.cache,
    fallbackValue: [],
    logTag: 'Home',
  });

  protected readonly activeAreas = computed(() => {
    const visited = this.visitedAreasService.visitedAreas();
    const active = this.activeAreasResource.signal();

    const merged: (VisitedArea | ActiveArea)[] = [...visited];
    const visitedIds = new Set(visited.map((a) => a.id));

    for (const a of active) {
      if (!visitedIds.has(a.id)) {
        merged.push(a);
      }
    }

    return merged;
  });

  protected readonly activeItems = computed<UnifiedActiveItem[]>(() => {
    const crags = this.activeCrags();
    const centers = this.activeIndoorCenters();
    const areas = this.activeAreas();

    const likedCragIds = new Set(this.favoritesData.likedCragIds());
    const likedCenterIds = new Set(this.favoritesData.likedIndoorCenterIds());
    const likedAreaIds = new Set(this.favoritesData.likedAreaIds());

    const allItems: UnifiedActiveItem[] = [
      ...crags.map((c) => ({
        name: c.name,
        link: ['/area', c.area_slug, c.slug] as string[],
        visitedAt: 'visitedAt' in c ? (c.visitedAt ?? 0) : 0,
        liked: likedCragIds.has(c.id),
      })),
      ...centers.map((c) => ({
        name: c.name,
        link: ['/indoor', c.slug] as string[],
        visitedAt: 'visitedAt' in c ? (c.visitedAt ?? 0) : 0,
        liked: likedCenterIds.has(c.id),
      })),
      ...areas.map((a) => ({
        name: a.name,
        link: ['/area', a.slug] as string[],
        visitedAt: 'visitedAt' in a ? (a.visitedAt ?? 0) : 0,
        liked: likedAreaIds.has(a.id),
      })),
    ];

    // Sort by visitedAt descending (most recent first)
    allItems.sort((a, b) => b.visitedAt - a.visitedAt);

    return allItems;
  });

  protected readonly feedFilter = signal<HomeFeedFilter>(
    (this.storage.getItem(this.STORAGE_KEY) as HomeFeedFilter) ||
      HomeFeedFilters.FOLLOWING,
  );

  protected readonly saveFilterEffect = effect(() => {
    const currentFilter = this.feedFilter();
    const options = this.filterOptions();
    if (!options.includes(currentFilter)) {
      this.feedFilter.set(HomeFeedFilters.FOLLOWING);
    } else {
      this.storage.setItem(this.STORAGE_KEY, currentFilter);
    }
  });
  protected dropdownOpen = signal(false);

  protected readonly filterLabels: Record<HomeFeedFilter, string> = {
    [HomeFeedFilters.FOLLOWING]: 'following',
    [HomeFeedFilters.ALL]: 'all',
    [HomeFeedFilters.NEWS]: 'news',
    [HomeFeedFilters.FAVORITE_AREAS]: 'likedAreas',
    [HomeFeedFilters.FAVORITE_CRAGS]: 'likedCrags',
    [HomeFeedFilters.FAVORITE_ROUTES]: 'likedRoutes',
  };

  protected readonly filterOptions = computed(() => {
    const options: HomeFeedFilter[] = [
      HomeFeedFilters.FOLLOWING,
      HomeFeedFilters.ALL,
      HomeFeedFilters.NEWS,
    ];
    if (this.favoritesData.likedAreaIds().length > 0) {
      options.push(HomeFeedFilters.FAVORITE_AREAS);
    }
    if (this.favoritesData.likedCragIds().length > 0) {
      options.push(HomeFeedFilters.FAVORITE_CRAGS);
    }
    if (this.favoritesData.likedRouteIds().length > 0) {
      options.push(HomeFeedFilters.FAVORITE_ROUTES);
    }
    return options;
  });

  protected setFilter(filter: HomeFeedFilter) {
    this.feedFilter.set(filter);
    this.dropdownOpen.set(false);
  }

  protected readonly hasActiveFilters = computed(() => {
    const gradeActive = isGradeRangeActive(this.filterState.feedGradeRange());
    const categoriesActive = this.filterState.feedCategories().length > 0;
    const ascentTypesActive = this.filterState.feedAscentTypes().length > 0;
    const indoorAscents = this.filterState.feedShowIndoorAscents();
    return (
      gradeActive || categoriesActive || ascentTypesActive || indoorAscents
    );
  });

  private lastScrollTop = 0;
  private isActiveOnHome = true;
  private pendingRefreshOnAttach = false;
  private restoredFromSnapshot = false;
  private pendingRestoreScrollTop: number | null = null;
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    if (this.isBrowser) {
      const seedFollowedIds = this.cache.get<string[] | undefined>(
        CACHE_KEYS.followedIds,
        undefined,
      );
      if (Array.isArray(seedFollowedIds)) {
        this.followedIds.set(new Set(seedFollowedIds));
        this.followsLoaded.set(true);
      }

      // First try to restore full in-memory snapshot from previous visit to /home
      // so we don't re-fetch or lose scroll position.
      const saved = this.homeFeedState.snapshot();
      const expectedKey = saved
        ? this.computeFilterKey(saved.feedAnchorDate)
        : null;
      if (
        saved &&
        saved.ascents.length > 0 &&
        saved.filterKey === expectedKey
      ) {
        this.ascents.set(saved.ascents);
        this.isLoading.set(false);
        this.hasMore.set(saved.hasMore);
        this.outdoorPage = saved.outdoorPage;
        this.indoorPage = saved.indoorPage;
        this.newsFeedPage = saved.newsFeedPage;
        this.outdoorHasMore = saved.outdoorHasMore;
        this.indoorHasMore = saved.indoorHasMore;
        this.newsFeedHasMore = saved.newsFeedHasMore;
        this.feedAnchorDate.set(saved.feedAnchorDate);
        if (saved.newsItems.length > 0) {
          this.newsItems.set(saved.newsItems);
          this.newsPage = saved.newsPage;
          this.newsHasMore.set(saved.newsHasMore);
          this.newsLoading.set(false);
          this.newsSeeded = true;
        }
        this.restoredFromSnapshot = true;
        this.lastScrollTop = saved.scrollTop;
        this.pendingRestoreScrollTop = saved.scrollTop;
        // Prevent ScrollService's generic rAF loop from fighting our exact restore.
        this.scrollService.clearScroll('/home');
        this.prefetchAscentPhotos(saved.ascents);
      } else {
        // Stale-while-revalidate: paint immediately from cached data on first visit.
        const filter = this.feedFilter();
        const showIndoor = this.filterState.feedShowIndoorAscents();
        const isMobile = this.layoutService.isMobile();
        const showNews =
          isMobile &&
          (filter === HomeFeedFilters.ALL ||
            (filter === HomeFeedFilters.FOLLOWING &&
              this.followsService.followNews()));
        const seedOutdoor = this.cache.get<FeedItem[] | undefined>(
          CACHE_KEYS.homeFeed(filter, 0),
          undefined,
        );
        const seedIndoor = showIndoor
          ? this.cache.get<FeedItem[] | undefined>(
              CACHE_KEYS.homeFeedIndoor(filter, 0),
              undefined,
            )
          : undefined;
        const seedNewsFeed = showNews
          ? this.cache.get<NewsItem[] | undefined>(
              CACHE_KEYS.homeFeedNews(1),
              undefined,
            )
          : undefined;

        const combinedSeed = [
          ...(seedOutdoor ?? []),
          ...(seedIndoor ?? []),
          ...(seedNewsFeed ?? []),
        ];

        if (combinedSeed.length > 0) {
          const seeded = deduplicateFeedItems(combinedSeed).sort((a, b) => {
            const dateA = a.date ? new Date(a.date).getTime() : 0;
            const dateB = b.date ? new Date(b.date).getTime() : 0;
            return dateB - dateA;
          });
          this.ascents.set(seeded);
          this.isLoading.set(false);
          this.feedSeeded = true;
          this.prefetchAscentPhotos(seeded);
        }

        const seedNews = this.cache.get<NewsItem[] | undefined>(
          CACHE_KEYS.homeNews,
          undefined,
        );
        if (seedNews && seedNews.length > 0) {
          this.newsItems.set(seedNews);
          this.newsLoading.set(false);
          this.newsSeeded = true;
        }
      }

      afterNextRender(() => {
        this.restoreSnapshotScroll();
      });

      // Background check for new posts (polling + tab visibility)
      const pollId = window.setInterval(() => {
        if (this.isActiveOnHome && document.visibilityState === 'visible') {
          void this.checkForNewPosts();
        }
      }, 60_000);

      const onVisibilityChange = () => {
        if (this.isActiveOnHome && document.visibilityState === 'visible') {
          void this.checkForNewPosts();
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);

      reactToObservable(this.router.events, (event) => {
        if (event instanceof NavigationStart && this.isActiveOnHome) {
          const el = this.scrollbar()?.nativeElement;
          if (el) {
            this.lastScrollTop = el.scrollTop;
          }
        } else if (event instanceof NavigationEnd) {
          const path = event.urlAfterRedirects.split('?')[0].split('#')[0];
          const nowHome = path === '/home';
          if (nowHome && !this.isActiveOnHome) {
            this.isActiveOnHome = true;
            this.scrollService.clearScroll('/home');
            if (this.pendingRefreshOnAttach) {
              this.pendingRefreshOnAttach = false;
              this.refreshFromTop();
            } else {
              this.restoreReattachedScroll();
              void this.checkForNewPosts();
            }
          } else if (!nowHome && this.isActiveOnHome) {
            this.isActiveOnHome = false;
          }
        }
      });

      this.destroyRef.onDestroy(() => {
        window.clearInterval(pollId);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        this.saveCurrentSnapshot();
      });
    }

    effect(() => {
      this.followsService.followChange();
      if (this.isBrowser) {
        void this.loadFollowedIds();
      }
    });
    if (!this.restoredFromSnapshot || this.newsItems().length === 0) {
      void this.loadNews();
    }
    if (this.isBrowser) {
      void this.loadOldestAscentDate();
    }
    this.destroyRef.onDestroy(() => this.loadMore$.complete());

    effect(() => {
      const id = this.roomId();
      if (id && this.isBrowser) {
        void this.openChat(id);
      }
    });

    effect(() => {
      const id = this.ascent() || this.ascentId();
      if (id && this.isBrowser) {
        this.openAscent(id);
      }
    });

    let lastScrollSeq = this.scrollService.scrollToTopSeq();
    effect(() => {
      const seq = this.scrollService.scrollToTopSeq();
      if (seq !== lastScrollSeq) {
        lastScrollSeq = seq;
        if (this.isActiveOnHome) {
          this.refreshFromTop();
        }
      }
    });

    onSignalEvent(this.ascentsService.ascentDeleted, (id) => {
      this.ascents.update((items) =>
        items.filter((item) => String(item.id) !== String(id)),
      );
    });

    onSignalEvent(
      this.ascentsService.ascentUpdated,
      async ({ id, changes }) => {
        const updated = await this.ascentsService.getAscentById(id);
        this.ascents.update((items) => {
          const updatedList = items.map((item) =>
            String(item.id) === String(id)
              ? ({
                  ...item,
                  ...(updated || changes),
                  kind: 'ascent',
                } as FeedItem)
              : item,
          );
          return updatedList.sort((a, b) => {
            const dateA = a.date ? new Date(a.date).getTime() : 0;
            const dateB = b.date ? new Date(b.date).getTime() : 0;
            return dateB - dateA;
          });
        });
      },
    );

    onSignalEvent(this.ascentsService.ascentCreated, () => {
      if (this.isActiveOnHome) {
        this.resetFeed();
      } else {
        this.pendingRefreshOnAttach = true;
      }
    });

    effect(() => {
      if (!this.followsLoaded()) return;

      // Track filter dependencies
      const filter = this.feedFilter();
      this.followedIds();
      this.filterState.feedCategories();
      this.filterState.feedAscentTypes();
      this.filterState.feedGradeRange();
      this.filterState.feedShowIndoorAscents();
      this.followsService.followNews();
      this.layoutService.isMobile();

      if (filter === HomeFeedFilters.FAVORITE_AREAS) {
        this.favoritesData.likedAreaIds();
      } else if (filter === HomeFeedFilters.FAVORITE_CRAGS) {
        this.favoritesData.likedCragIds();
      } else if (filter === HomeFeedFilters.FAVORITE_ROUTES) {
        this.favoritesData.likedRouteIds();
      }

      untracked(() => {
        if (this.restoredFromSnapshot) {
          this.restoredFromSnapshot = false;
          // Check in the background whether newer posts exist since we left /home.
          void this.checkForNewPosts();
          return;
        }
        this.fetchVersion.set(0);
        this.resetFeed(this.feedSeeded ? { preserve: true } : undefined);
        this.feedSeeded = false;
      });
    });

    reactToObservable(this.loadMore$, () => {
      void this.fetchNextPage();
    });
  }

  private outdoorPage = 0;
  private indoorPage = 0;
  private newsFeedPage = 1;
  private outdoorHasMore = true;
  private indoorHasMore = true;
  private newsFeedHasMore = true;
  private feedSeeded = false;

  private resetFeed(opts?: { preserve?: boolean }) {
    this.fetchVersion.set(this.fetchVersion() + 1);
    const preserve = opts?.preserve === true && this.ascents().length > 0;
    if (!preserve) {
      this.ascents.set([]);
      this.isLoading.set(true);
    }
    this.outdoorPage = 0;
    this.indoorPage = 0;
    this.newsFeedPage = 1;
    this.outdoorHasMore = true;
    this.indoorHasMore = true;
    this.newsFeedHasMore = true;
    this.hasMore.set(true);
    this.loadMore$.next();
  }

  private async fetchNewsForFeed(page: number): Promise<NewsItem[]> {
    if (!this.isBrowser) return [];
    const cacheKey = CACHE_KEYS.homeFeedNews(page);
    try {
      const posts = await this.desnivelService.getLatestPosts(6, page);
      if (posts && posts.length > 0) {
        this.storage.setItem(cacheKey, JSON.stringify(posts));
      }
      return posts;
    } catch (e: unknown) {
      console.warn('[Home] fetchNewsForFeed error/offline, trying cache', e);
      const cached = this.storage.getItem(cacheKey);
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        } catch {
          console.error('[Home] News cache parse error');
        }
      }
      return [];
    }
  }

  private async fetchNextPage() {
    const version = this.fetchVersion();
    const filter = this.feedFilter();
    const showIndoorAscents = this.filterState.feedShowIndoorAscents();
    const isMobile = this.layoutService.isMobile();
    const anchorDate = this.feedAnchorDate();
    const showNews =
      !anchorDate &&
      isMobile &&
      (filter === HomeFeedFilters.ALL ||
        (filter === HomeFeedFilters.FOLLOWING &&
          this.followsService.followNews()));

    const shouldFetchOutdoor = this.outdoorHasMore;
    const shouldFetchIndoor = showIndoorAscents && this.indoorHasMore;
    const shouldFetchNews = showNews && this.newsFeedHasMore;

    const willFetchOutdoor = shouldFetchOutdoor && this.outdoorHasMore;
    const willFetchIndoor = shouldFetchIndoor && this.indoorHasMore;
    const willFetchNews = shouldFetchNews && this.newsFeedHasMore;
    const isPageZero =
      (willFetchOutdoor ? this.outdoorPage === 0 : true) &&
      (willFetchIndoor ? this.indoorPage === 0 : true) &&
      (willFetchNews ? this.newsFeedPage === 1 : true);

    if (!willFetchOutdoor && !willFetchIndoor && !willFetchNews) {
      this.hasMore.set(false);
      this.isLoading.set(false);
      return;
    }

    const promises: Promise<FeedItem[]>[] = [];
    if (willFetchOutdoor) {
      promises.push(this.fetchAscents(this.outdoorPage, filter));
    }
    if (willFetchIndoor) {
      promises.push(this.fetchIndoorAscents(this.indoorPage, filter));
    }
    if (willFetchNews) {
      promises.push(this.fetchNewsForFeed(this.newsFeedPage));
    }
    const results: FeedItem[][] = [];
    try {
      results.push(...(await Promise.all(promises)));
    } catch (e) {
      // Offline / network failure: never leave the feed in a loading state.
      console.warn('[Home] feed page fetch failed', e);
      this.hasMore.set(false);
      this.isLoading.set(false);
      return;
    }
    if (this.fetchVersion() !== version) return;

    let outdoorResult: (RouteAscentWithExtras & { kind: 'ascent' })[] = [];
    let indoorResult: (RouteAscentWithExtras & { kind: 'ascent' })[] = [];
    let newsResult: NewsItem[] = [];

    let idx = 0;
    if (willFetchOutdoor) {
      outdoorResult = (results[idx++] ?? []) as (RouteAscentWithExtras & {
        kind: 'ascent';
      })[];
      if (outdoorResult.length < 10) {
        this.outdoorHasMore = false;
      } else {
        this.outdoorPage++;
      }
    }
    if (willFetchIndoor) {
      indoorResult = (results[idx++] ?? []) as (RouteAscentWithExtras & {
        kind: 'ascent';
      })[];
      if (indoorResult.length < 10) {
        this.indoorHasMore = false;
      } else {
        this.indoorPage++;
      }
    }
    if (willFetchNews) {
      newsResult = (results[idx++] ?? []) as NewsItem[];
      if (newsResult.length < 6) {
        this.newsFeedHasMore = false;
      } else {
        this.newsFeedPage++;
      }
    }

    const newAscents: FeedItem[] = [
      ...outdoorResult,
      ...indoorResult,
      ...newsResult,
    ];

    const remainingMore =
      (shouldFetchOutdoor && this.outdoorHasMore) ||
      (shouldFetchIndoor && this.indoorHasMore) ||
      (shouldFetchNews && this.newsFeedHasMore);
    this.hasMore.set(remainingMore);

    if (isPageZero) {
      // First page fetch: swap the seeded cache for fresh data.
      this.ascents.set(
        deduplicateFeedItems(newAscents).sort((a, b) => {
          const dateA = a.date ? new Date(a.date).getTime() : 0;
          const dateB = b.date ? new Date(b.date).getTime() : 0;
          return dateB - dateA;
        }),
      );
    } else {
      this.ascents.update((current) => {
        const merged = deduplicateFeedItems([...current, ...newAscents]);
        return merged.sort((a, b) => {
          const dateA = a.date ? new Date(a.date).getTime() : 0;
          const dateB = b.date ? new Date(b.date).getTime() : 0;
          return dateB - dateA;
        });
      });
    }
    this.isLoading.set(false);
  }

  private async loadFollowedIds() {
    if (!this.isBrowser) {
      return;
    }
    const cacheKey = CACHE_KEYS.followedIds;
    try {
      await this.supabase.whenReady();
      const ids = await this.followsService.getFollowedIds();
      const currentIds = this.followedIds();
      const unchanged =
        currentIds.size === ids.length && ids.every((id) => currentIds.has(id));
      if (!unchanged) {
        this.followedIds.set(new Set(ids));
      }
      this.storage.setItem(cacheKey, JSON.stringify(ids));
      if (ids.length === 0) {
        this.feedFilter.set(HomeFeedFilters.ALL);
      }
    } catch (error: unknown) {
      console.error('Error loading followed ids:', error);
      // Offline fallback: try to restore from cache
      try {
        const cached = this.storage.getItem(cacheKey);
        if (cached) {
          const ids = JSON.parse(cached) as string[];
          this.followedIds.set(new Set(ids));
        } else {
          this.feedFilter.set(HomeFeedFilters.ALL);
        }
      } catch {
        this.feedFilter.set(HomeFeedFilters.ALL);
      }
    } finally {
      this.followsLoaded.set(true);
    }
  }

  private async fetchActiveCrags(): Promise<ActiveCrag[]> {
    if (!this.isBrowser) return [];

    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client
      .from('route_ascents')
      .select(
        `
        route:routes!inner(
          crag:crags(
            id, name, slug, area:areas(slug)
          )
        )
      `,
      )
      .order('date', { ascending: false })
      .limit(30);

    if (error) throw error;

    const cragsMap = new Map<number, ActiveCrag>();
    const typedData = data as AscentWithRouteJoin[] | null;

    typedData?.forEach((d) => {
      const route = d.route;
      const rawCrag = route?.crag;
      const c = Array.isArray(rawCrag) ? rawCrag[0] : rawCrag;
      if (c && !cragsMap.has(c.id)) {
        const rawArea = c.area;
        const area = Array.isArray(rawArea) ? rawArea[0] : rawArea;
        cragsMap.set(c.id, {
          id: c.id,
          name: c.name,
          slug: c.slug,
          area_slug: area?.slug ?? '',
        });
      }
    });

    return Array.from(cragsMap.values()).slice(0, 8);
  }

  private async fetchActiveIndoorCenters(): Promise<ActiveIndoorCenter[]> {
    if (!this.isBrowser) return [];

    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client
      .from('indoor_ascents')
      .select(
        `
        route:indoor_routes(
          center:indoor_centers(
            id, name, slug
          )
        )
      `,
      )
      .order('date', { ascending: false })
      .limit(30);

    if (error) throw error;

    const centersMap = new Map<string, ActiveIndoorCenter>();

    (data ?? []).forEach((d: Record<string, unknown>) => {
      const route = d['route'] as Record<string, unknown> | null;
      const center = route?.['center'] as Record<string, unknown> | null;
      if (center && !centersMap.has(center['id'] as string)) {
        centersMap.set(center['id'] as string, {
          id: center['id'] as string,
          name: center['name'] as string,
          slug: center['slug'] as string,
        });
      }
    });

    return Array.from(centersMap.values()).slice(0, 8);
  }

  private async fetchActiveAreas(): Promise<ActiveArea[]> {
    if (!this.isBrowser) return [];

    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client
      .from('route_ascents')
      .select(
        `
        route:routes!inner(
          crag:crags(
            area:areas(
              id, name, slug
            )
          )
        )
      `,
      )
      .order('date', { ascending: false })
      .limit(30);

    if (error) throw error;

    const areasMap = new Map<number, ActiveArea>();
    const typedData = data as AscentWithRouteJoin[] | null;

    typedData?.forEach((d) => {
      const route = d.route;
      const rawCrag = route?.crag;
      const c = Array.isArray(rawCrag) ? rawCrag[0] : rawCrag;
      if (c) {
        const rawArea = c.area;
        const area = Array.isArray(rawArea) ? rawArea[0] : rawArea;
        if (area && !areasMap.has(area.id)) {
          areasMap.set(area.id, {
            id: area.id,
            name: area.name,
            slug: area.slug,
          });
        }
      }
    });

    return Array.from(areasMap.values()).slice(0, 8);
  }

  // Desnivel News (completely independent lifecycle & skeleton)
  private newsPage = 1;
  private newsSeeded = false;
  protected readonly newsItems = signal<NewsItem[]>([]);
  protected readonly newsLoading = signal(true);
  protected readonly newsLoadingMore = signal(false);
  protected readonly newsHasMore = signal(true);

  // Infinite Scroll & Async Pipe for Ascents
  private readonly loadMore$ = new Subject<void>();
  private readonly fetchVersion = signal(0);
  protected readonly isLoading = signal(true);
  protected readonly hasMore = signal(true);
  protected readonly ascents = signal<FeedItem[]>([]);
  protected readonly oldestAscentDate = signal<string | null>(null);
  protected readonly feedAnchorDate = signal<string | null>(null);

  protected onDateSelected(date: string): void {
    const today = TuiDay.currentLocal();
    const todayStr = `${today.year}-${String(today.month + 1).padStart(2, '0')}-${String(today.day).padStart(2, '0')}`;

    if (date === todayStr) {
      if (this.feedAnchorDate() !== null) {
        this.clearDateAnchor();
      } else {
        this.scrollToTop();
      }
      return;
    }

    this.feedAnchorDate.set(date);
    this.resetFeed();
    this.scrollToTop();
  }

  protected clearDateAnchor(): void {
    this.feedAnchorDate.set(null);
    this.resetFeed();
    this.scrollToTop();
  }

  private async loadOldestAscentDate(): Promise<void> {
    if (!this.isBrowser) return;
    await this.supabase.whenReady();

    const [{ data: oldestOutdoor }, { data: oldestIndoor }] = await Promise.all(
      [
        this.supabase.client
          .from('route_ascents')
          .select('date')
          .not('date', 'is', null)
          .order('date', { ascending: true })
          .limit(1)
          .maybeSingle(),
        this.supabase.client
          .from('indoor_ascents')
          .select('date')
          .not('date', 'is', null)
          .order('date', { ascending: true })
          .limit(1)
          .maybeSingle(),
      ],
    );

    const candidates = [oldestOutdoor?.date, oldestIndoor?.date]
      .filter((d): d is string => Boolean(d))
      .map((d) => d.substring(0, 10))
      .sort();

    this.oldestAscentDate.set(candidates[0] ?? null);
  }

  private async loadNews(): Promise<void> {
    if (!this.isBrowser) {
      this.newsLoading.set(false);
      return;
    }
    if (!this.newsSeeded) {
      this.newsLoading.set(true);
    }
    this.newsPage = 1;
    this.newsHasMore.set(true);
    try {
      const posts = await this.desnivelService.getLatestPosts(12, 1);
      this.newsItems.set(posts);
      this.cache.set(CACHE_KEYS.homeNews, posts);
      if (posts.length < 12) {
        this.newsHasMore.set(false);
      }
    } catch (e: unknown) {
      console.warn('[Home] loadNews error', e);
      if (!this.newsSeeded) {
        this.newsItems.set([]);
        this.newsHasMore.set(false);
      }
    } finally {
      this.newsLoading.set(false);
    }
  }

  protected async loadMoreNews(): Promise<void> {
    if (this.newsLoadingMore() || !this.newsHasMore() || !this.isBrowser)
      return;
    this.newsLoadingMore.set(true);
    const nextPage = this.newsPage + 1;
    try {
      const newPosts = await this.desnivelService.getLatestPosts(12, nextPage);
      if (newPosts.length === 0) {
        this.newsHasMore.set(false);
      } else {
        this.newsPage = nextPage;
        if (newPosts.length < 12) {
          this.newsHasMore.set(false);
        }
        let addedCount = 0;
        this.newsItems.update((current) => {
          const seen = new Set(current.map((n) => n.id));
          const filtered = newPosts.filter((n) => !seen.has(n.id));
          addedCount = filtered.length;
          return [...current, ...filtered];
        });
        if (addedCount === 0) {
          this.newsHasMore.set(false);
        }
      }
    } catch (e: unknown) {
      console.warn('[Home] loadMoreNews error', e);
      this.newsHasMore.set(false);
    } finally {
      this.newsLoadingMore.set(false);
    }
  }

  private buildFeedFilterOptions(
    filter: HomeFeedFilter,
    userId: string,
  ): FeedFilterOptions {
    return {
      filter,
      userId,
      categories: this.filterState.feedCategories(),
      ascentTypes: this.filterState.feedAscentTypes(),
      gradeRange: this.filterState.feedGradeRange(),
      followedIds: Array.from(this.followedIds()),
      likedAreaIds: this.favoritesData.likedAreaIds(),
      likedCragIds: this.favoritesData.likedCragIds(),
      likedRouteIds: this.favoritesData.likedRouteIds(),
    };
  }

  private shouldSkipFeedQuery(
    filterOptions: FeedFilterOptions,
    isIndoor: boolean,
  ): boolean {
    const { filter } = filterOptions;
    if (
      filter === HomeFeedFilters.FOLLOWING &&
      filterOptions.followedIds.length === 0 &&
      !filterOptions.userId
    ) {
      return true;
    }

    if (isIndoor) {
      // Indoor queries don't support favorite_areas/favorite_crags/favorite_routes
      if (
        filter === HomeFeedFilters.FAVORITE_CRAGS ||
        filter === HomeFeedFilters.FAVORITE_ROUTES ||
        filter === HomeFeedFilters.FAVORITE_AREAS
      ) {
        return true;
      }
      // If categories are filtered and do not include Sport (0) or Boulder (1), no indoor ascents can match
      if (
        filterOptions.categories.length > 0 &&
        !filterOptions.categories.includes(0) &&
        !filterOptions.categories.includes(1)
      ) {
        return true;
      }
      return false;
    }

    if (
      filter === HomeFeedFilters.FAVORITE_AREAS &&
      filterOptions.likedAreaIds.length === 0
    ) {
      return true;
    }
    if (
      filter === HomeFeedFilters.FAVORITE_CRAGS &&
      filterOptions.likedCragIds.length === 0
    ) {
      return true;
    }
    if (
      filter === HomeFeedFilters.FAVORITE_ROUTES &&
      filterOptions.likedRouteIds.length === 0
    ) {
      return true;
    }
    return false;
  }

  private readCachedAscents(
    cacheKey: string,
    anchorDate: string | null,
    label: string,
  ): (RouteAscentWithExtras & { kind: 'ascent' })[] {
    const cached = !anchorDate ? this.storage.getItem(cacheKey) : null;
    if (!cached) return [];
    try {
      const parsed = JSON.parse(cached) as
        (RouteAscentWithExtras & { kind: 'ascent' })[] | null;
      return parsed && parsed.length > 0 ? parsed : [];
    } catch {
      console.error(`[Home] ${label} cache parse error`);
      return [];
    }
  }

  private async fetchIndoorAscents(
    page: number,
    filter: HomeFeedFilter = this.feedFilter(),
  ): Promise<(RouteAscentWithExtras & { kind: 'ascent' })[]> {
    if (!this.isBrowser) return [];
    await this.supabase.whenReady();
    const userId = this.supabase.authUserId();
    if (!userId) return [];

    const size = 10;
    const fromIdx = page * size;
    const toIdx = fromIdx + size - 1;

    const filterOptions = this.buildFeedFilterOptions(filter, userId);
    if (this.shouldSkipFeedQuery(filterOptions, true)) {
      return [];
    }

    let countQuery = this.supabase.client
      .from('indoor_ascents')
      .select('*', { count: 'exact', head: true });
    const anchorDate = this.feedAnchorDate();
    if (anchorDate) {
      countQuery = countQuery.lte('date', anchorDate);
    }
    countQuery = applyIndoorUserFilter(countQuery, filterOptions);
    countQuery = applyCategoryFilter(
      countQuery,
      filterOptions.categories,
      'route.climbing_kind',
      false,
    );
    countQuery = applyGradeFilter(
      countQuery,
      filterOptions.gradeRange,
      'route.grade',
    );
    countQuery = applyAscentTypeFilter(countQuery, filterOptions.ascentTypes);
    let query = this.supabase.client.from('indoor_ascents').select(
      `
          *,
          user:user_profiles(*),
          route:indoor_routes!inner(
            *,
            center:indoor_centers!inner(*)
          )
        `,
    );

    query = applyIndoorUserFilter(query, filterOptions);
    if (anchorDate) {
      query = query.lte('date', anchorDate);
    }
    query = applyCategoryFilter(
      query,
      filterOptions.categories,
      'route.climbing_kind',
      false,
    );
    query = applyGradeFilter(query, filterOptions.gradeRange, 'route.grade');
    query = applyAscentTypeFilter(query, filterOptions.ascentTypes);

    const cacheKey = CACHE_KEYS.homeFeedIndoor(filter, page);

    try {
      // Inside the try: if the count query fails (offline) we fall through to
      // the cache fallback below instead of aborting the whole feed.
      const { count, error: countError } = await countQuery;
      if (countError) throw countError;
      if (fromIdx >= (count ?? 0)) return [];

      const { data: ascents, error } = await query
        .order('date', { ascending: false })
        .order('id', { ascending: false })
        .range(fromIdx, toIdx)
        .overrideTypes<IndoorAscentRaw[]>();

      if (error) throw error;
      if (!ascents || ascents.length === 0) return [];

      const result = ascents.map((a) => {
        const { route, user, ...ascentRest } = a;
        let mappedRoute: RouteAscentWithExtras['route'] = undefined;
        if (route) {
          const typedRoute = route as IndoorAscentWithRouteJoin['route'];
          const center = typedRoute?.center;
          const { center: _center, ...routeFields } = typedRoute ?? {};
          mappedRoute = {
            ...routeFields,
            center_slug: center?.slug,
            center_name: center?.name,
            crag_slug: center?.slug,
            crag_name: center?.name,
            liked: false,
            project: false,
          } as unknown as RouteAscentWithExtras['route'];
        }
        return {
          ...ascentRest,
          comment:
            a.notes ??
            ((ascentRest as Record<string, unknown>)['comment'] as
              string | null | undefined) ??
            null,
          kind: 'ascent' as const,
          user: user
            ? { id: user.id, name: user.name, avatar: user.avatar }
            : undefined,
          route: mappedRoute,
        } as unknown as RouteAscentFeedItem;
      });

      if (!anchorDate) {
        this.storage.setItem(cacheKey, JSON.stringify(result));
      }
      this.prefetchAscentPhotos(result);
      return result;
    } catch (e: unknown) {
      console.warn('[Home] fetchIndoorAscents error/offline, trying cache', e);
      return this.readCachedAscents(cacheKey, anchorDate, 'Indoor');
    }
  }

  private async fetchAscents(
    page: number,
    filter: HomeFeedFilter = this.feedFilter(),
  ): Promise<(RouteAscentWithExtras & { kind: 'ascent' })[]> {
    if (!this.isBrowser) return [];
    await this.supabase.whenReady();
    const userId = this.supabase.authUserId();
    if (!userId) return [];

    const size = 10;
    const fromIdx = page * size;
    const toIdx = fromIdx + size - 1;

    const filterOptions = this.buildFeedFilterOptions(filter, userId);
    if (this.shouldSkipFeedQuery(filterOptions, false)) {
      return [];
    }

    let countQuery = this.supabase.client
      .from('route_ascents')
      .select('*, route:routes!inner(*, crag:crags!inner(area_id))', {
        count: 'exact',
        head: true,
      });
    const anchorDate = this.feedAnchorDate();
    if (anchorDate) {
      countQuery = countQuery.lte('date', anchorDate);
    }
    countQuery = applyUserFilter(countQuery, filterOptions);
    countQuery = applyCategoryFilter(
      countQuery,
      filterOptions.categories,
      'route.climbing_kind',
      true,
    );
    countQuery = applyGradeFilter(
      countQuery,
      filterOptions.gradeRange,
      'grade',
    );
    countQuery = applyAscentTypeFilter(countQuery, filterOptions.ascentTypes);
    let query = this.supabase.client.from('route_ascents').select(
      `
          *,
          route:routes!inner(
            *,
            crag:crags!inner(
              *,
              area:areas!inner(slug, name)
            )
          )
        `,
    );

    query = applyUserFilter(query, filterOptions);
    if (anchorDate) {
      query = query.lte('date', anchorDate);
    }
    query = applyCategoryFilter(
      query,
      filterOptions.categories,
      'route.climbing_kind',
      true,
    );
    query = applyGradeFilter(query, filterOptions.gradeRange, 'grade');
    query = applyAscentTypeFilter(query, filterOptions.ascentTypes);

    const cacheKey = CACHE_KEYS.homeFeed(filter, page);

    try {
      // Inside the try: if the count query fails (offline) we fall through to
      // the cache fallback below instead of aborting the whole feed.
      const { count, error: countError } = await countQuery;
      if (countError) throw countError;
      if (fromIdx >= (count ?? 0)) return [];

      const { data: ascents, error } = await query
        .order('date', { ascending: false })
        .order('id', { ascending: false })
        .range(fromIdx, toIdx)
        .overrideTypes<RouteAscentRaw[]>();

      if (error) throw error;

      if (!ascents || ascents.length === 0) {
        return [];
      }

      // Fetch user profiles separately (no FK between route_ascents and user_profiles)
      const userIds = [
        ...new Set(ascents.map((a) => a.user_id).filter(Boolean)),
      ];
      let profileMap = new Map<string, UserProfileBasicDto>();
      if (userIds.length > 0) {
        const { data: profiles } = await this.supabase.client
          .from('user_profiles')
          .select('id, name, avatar')
          .in('id', userIds);
        if (profiles) {
          profileMap = new Map(profiles.map((p) => [p.id, p]));
        }
      }

      const result = ascents.map((a) => {
        const { route, user_id, ...ascentRest } = a;
        let mappedRoute: RouteAscentWithExtras['route'] = undefined;
        if (route) {
          const crag = route.crag;
          const area = crag?.area;
          mappedRoute = {
            ...route,
            crag_slug: crag?.slug,
            crag_name: crag?.name,
            area_slug: area?.slug,
            area_name: area?.name,
            liked: false,
            project: false,
          };
        }
        return {
          ...ascentRest,
          user_id,
          kind: 'ascent' as const,
          user: profileMap.get(user_id) ?? undefined,
          route: mappedRoute,
        } as unknown as RouteAscentFeedItem;
      });

      if (!anchorDate) {
        this.storage.setItem(cacheKey, JSON.stringify(result));
      }
      this.prefetchAscentPhotos(result);
      return result;
    } catch (e: unknown) {
      console.warn('[Home] fetchAscents error/offline, trying cache', e);
      return this.readCachedAscents(cacheKey, anchorDate, 'Outdoor');
    }
  }

  private prefetchAscentPhotos(items: readonly FeedItem[]): void {
    const paths = items
      .filter((item): item is RouteAscentFeedItem => item.kind === 'ascent')
      .map((item) => item.photo_path)
      .filter((p): p is string => Boolean(p));
    if (paths.length > 0) {
      void this.supabase.prefetchAscentSignedUrls(paths);
    }
  }

  loadMore() {
    if (this.isBrowser && !this.isLoading() && this.hasMore()) {
      this.isLoading.set(true);
      this.loadMore$.next();
    }
  }

  async openFilters() {
    const data: FilterDialog = {
      categories: this.filterState.feedCategories(),
      ascentTypes: this.filterState.feedAscentTypes(),
      gradeRange: this.filterState.feedGradeRange(),
      showCategories: true,
      showAscentTypes: true,
      showGradeRange: true,
      showShade: false,
      showIndoorOutdoor: false,
      showIndoorAscents: true,
      showIndoorAscentsValue: this.filterState.feedShowIndoorAscents(),
    };

    const result = await firstValueFrom(
      this.dialogs.open<FilterDialog>(
        new PolymorpheusComponent(FilterDialogComponent),
        {
          label: this.translate.instant('filters'),
          size: 'l',
          data,
          dismissible: false,
        },
      ),
      { defaultValue: null },
    );

    if (!result) return;
    this.filterState.feedCategories.set(result.categories ?? []);
    this.filterState.feedAscentTypes.set(result.ascentTypes ?? []);
    if (result.gradeRange) {
      this.filterState.feedGradeRange.set(result.gradeRange);
    }
    if (result.showIndoorAscentsValue !== undefined) {
      this.filterState.feedShowIndoorAscents.set(result.showIndoorAscentsValue);
    }
  }

  protected openNotifications(): void {
    this.notificationsService.openNotifications();
  }

  protected async openChat(roomId?: string): Promise<void> {
    this.messagingService.openChatDialog({ roomId });

    // Clean up URL after closing
    if (this.roomId()) {
      void this.router.navigate(['/home'], { replaceUrl: true });
    }
  }

  protected openAscent(ascentId?: string): void {
    if (!ascentId) return;
    this.ascentsService.viewAscent(ascentId);

    // Clean up URL after opening
    if (this.ascent() || this.ascentId()) {
      void this.router.navigate(['/home'], { replaceUrl: true });
    }
  }

  protected onFeedScroll(event: Event): void {
    const target = event.target as HTMLElement | null;
    if (target) {
      this.lastScrollTop = target.scrollTop;
    }
  }

  protected refreshFromTop(): void {
    this.homeFeedState.clear();
    this.lastScrollTop = 0;
    this.pendingRestoreScrollTop = null;
    this.scrollToTop();
    if (this.feedAnchorDate() !== null) {
      this.feedAnchorDate.set(null);
    }
    this.resetFeed({ preserve: true });
    void this.loadNews();
  }

  private computeFilterKey(
    anchorDate: string | null = this.feedAnchorDate(),
  ): string {
    const filter = this.feedFilter();
    const extra =
      filter === HomeFeedFilters.FAVORITE_AREAS
        ? this.favoritesData.likedAreaIds().join(',')
        : filter === HomeFeedFilters.FAVORITE_CRAGS
          ? this.favoritesData.likedCragIds().join(',')
          : filter === HomeFeedFilters.FAVORITE_ROUTES
            ? this.favoritesData.likedRouteIds().join(',')
            : '';
    return [
      filter,
      this.filterState.feedCategories().join(','),
      this.filterState.feedAscentTypes().join(','),
      this.filterState.feedGradeRange().join('-'),
      this.filterState.feedShowIndoorAscents() ? '1' : '0',
      this.followsService.followNews() ? '1' : '0',
      this.layoutService.isMobile() ? '1' : '0',
      anchorDate ?? '',
      extra,
    ].join('|');
  }

  private saveCurrentSnapshot(): void {
    const items = this.ascents();
    if (items.length === 0) return;

    const currentScrollTop =
      this.scrollbar()?.nativeElement.scrollTop || this.lastScrollTop;

    this.homeFeedState.save({
      filterKey: this.computeFilterKey(),
      ascents: items,
      outdoorPage: this.outdoorPage,
      indoorPage: this.indoorPage,
      newsFeedPage: this.newsFeedPage,
      outdoorHasMore: this.outdoorHasMore,
      indoorHasMore: this.indoorHasMore,
      newsFeedHasMore: this.newsFeedHasMore,
      hasMore: this.hasMore(),
      feedAnchorDate: this.feedAnchorDate(),
      newsItems: this.newsItems(),
      newsPage: this.newsPage,
      newsHasMore: this.newsHasMore(),
      scrollTop: currentScrollTop,
      savedAt: Date.now(),
    });
  }

  private restoreReattachedScroll(): void {
    const target = this.lastScrollTop;
    const apply = () => {
      const el = this.scrollbar()?.nativeElement;
      if (el) {
        el.scrollTop = target;
      }
    };
    apply();
    if (typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(apply);
    }
  }

  private restoreSnapshotScroll(): void {
    const target = this.pendingRestoreScrollTop;
    this.pendingRestoreScrollTop = null;
    if (target == null || target <= 0) return;

    const el = this.scrollbar()?.nativeElement;
    if (!el) return;

    el.scrollTop = target;
    // One extra frame in case deferred card heights settle right after paint.
    if (Math.abs(el.scrollTop - target) > 2) {
      requestAnimationFrame(() => {
        const currentEl = this.scrollbar()?.nativeElement;
        if (currentEl) {
          currentEl.scrollTop = target;
        }
      });
    }
  }

  private async checkForNewPosts(): Promise<void> {
    if (
      !this.isBrowser ||
      this.isLoading() ||
      this.homeFeedState.hasNewPosts() ||
      this.feedAnchorDate() !== null ||
      this.feedFilter() === HomeFeedFilters.NEWS
    ) {
      return;
    }

    const loadedAscents = this.ascents().filter(
      (item): item is RouteAscentFeedItem => item.kind === 'ascent',
    );
    if (loadedAscents.length === 0) return;

    try {
      await this.supabase.whenReady();
      const userId = this.supabase.authUserId();
      if (!userId) return;

      const filter = this.feedFilter();
      const filterOptions = this.buildFeedFilterOptions(filter, userId);

      const loadedOutdoorIds = new Set<string>();
      const loadedIndoorIds = new Set<string>();
      let newestLoadedDate = '';

      for (const item of loadedAscents) {
        const isIndoor = Boolean(
          item.route && 'center_slug' in item.route && item.route.center_slug,
        );
        if (isIndoor) {
          loadedIndoorIds.add(String(item.id));
        } else {
          loadedOutdoorIds.add(String(item.id));
        }
        if (item.date && item.date > newestLoadedDate) {
          newestLoadedDate = item.date;
        }
      }

      // Check latest outdoor ascent matching current filters
      if (!this.shouldSkipFeedQuery(filterOptions, false)) {
        let query = this.supabase.client
          .from('route_ascents')
          .select(
            'id, date, route:routes!inner(climbing_kind, crag:crags!inner(area_id))',
          );
        query = applyUserFilter(query, filterOptions);
        query = applyCategoryFilter(
          query,
          filterOptions.categories,
          'route.climbing_kind',
          true,
        );
        query = applyGradeFilter(query, filterOptions.gradeRange, 'grade');
        query = applyAscentTypeFilter(query, filterOptions.ascentTypes);

        const { data } = await query
          .order('date', { ascending: false })
          .order('id', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (
          data &&
          !loadedOutdoorIds.has(String(data.id)) &&
          (!newestLoadedDate || (data.date ?? '') >= newestLoadedDate)
        ) {
          this.homeFeedState.hasNewPosts.set(true);
          return;
        }
      }

      // Check latest indoor ascent if indoor ascents are enabled
      if (
        this.filterState.feedShowIndoorAscents() &&
        !this.shouldSkipFeedQuery(filterOptions, true)
      ) {
        let indoorQuery = this.supabase.client
          .from('indoor_ascents')
          .select('id, date, route:indoor_routes!inner(climbing_kind, grade)');
        indoorQuery = applyIndoorUserFilter(indoorQuery, filterOptions);
        indoorQuery = applyCategoryFilter(
          indoorQuery,
          filterOptions.categories,
          'route.climbing_kind',
          false,
        );
        indoorQuery = applyGradeFilter(
          indoorQuery,
          filterOptions.gradeRange,
          'route.grade',
        );
        indoorQuery = applyAscentTypeFilter(
          indoorQuery,
          filterOptions.ascentTypes,
        );

        const { data: indoorData } = await indoorQuery
          .order('date', { ascending: false })
          .order('id', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (
          indoorData &&
          !loadedIndoorIds.has(String(indoorData.id)) &&
          (!newestLoadedDate || (indoorData.date ?? '') >= newestLoadedDate)
        ) {
          this.homeFeedState.hasNewPosts.set(true);
        }
      }
    } catch {
      // Offline / transient network error — ignore silently.
    }
  }

  private scrollToTop() {
    if (this.scrollbar()?.nativeElement) {
      this.scrollbar()!.nativeElement.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }
}
