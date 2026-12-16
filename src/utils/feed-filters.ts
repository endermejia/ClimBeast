import {
  AscentType,
  ClimbingKind,
  ClimbingKinds,
  HomeFeedFilter,
  HomeFeedFilters,
  LABEL_TO_VERTICAL_LIFE,
  ORDERED_GRADE_VALUES,
} from '../models';

/**
 * Options for applying feed filters to a Supabase query.
 */
export interface FeedFilterOptions {
  /** Current feed filter (following, all, favorite_areas, etc.) */
  filter: HomeFeedFilter | string;
  /** Current user ID */
  userId: string;
  /** Categories selected (0 = sport, 1 = boulder, 2 = multipitch) */
  categories: number[];
  /** Ascent types selected (os, f, rp, attempt) */
  ascentTypes?: AscentType[];
  /** Grade range [minIdx, maxIdx] */
  gradeRange: [number, number];
  /** IDs of followed users */
  followedIds: string[];
  /** IDs of liked areas */
  likedAreaIds: number[];
  /** IDs of liked crags */
  likedCragIds: number[];
  /** IDs of liked routes */
  likedRouteIds: number[];
}

/**
 * Result of applying filters - indicates if the query should proceed
 * and what early return value to use if not.
 */
export interface FeedFilterResult<T> {
  /** Whether to proceed with the query */
  shouldProceed: boolean;
  /** Early return value if shouldProceed is false */
  earlyReturn: T;
}

function getFollowingUserIds(options: FeedFilterOptions): string[] {
  return Array.from(
    new Set([...options.followedIds, options.userId].filter(Boolean)),
  );
}

/**
 * Checks if the filter should proceed based on the filter type and available data.
 * Returns early return value if the query should be skipped.
 */
export function shouldProceedWithFilter<T>(
  filter: HomeFeedFilter | string,
  options: FeedFilterOptions,
  emptyReturnValue: T,
): FeedFilterResult<T> {
  if (
    filter === HomeFeedFilters.FOLLOWING &&
    getFollowingUserIds(options).length === 0
  ) {
    return { shouldProceed: false, earlyReturn: emptyReturnValue };
  }

  if (
    filter === HomeFeedFilters.FAVORITE_AREAS &&
    options.likedAreaIds.length === 0
  ) {
    return { shouldProceed: false, earlyReturn: emptyReturnValue };
  }

  if (
    filter === HomeFeedFilters.FAVORITE_CRAGS &&
    options.likedCragIds.length === 0
  ) {
    return { shouldProceed: false, earlyReturn: emptyReturnValue };
  }

  if (
    filter === HomeFeedFilters.FAVORITE_ROUTES &&
    options.likedRouteIds.length === 0
  ) {
    return { shouldProceed: false, earlyReturn: emptyReturnValue };
  }

  return { shouldProceed: true, earlyReturn: emptyReturnValue };
}

/**
 * Applies user filter to a Supabase query builder.
 * Excludes current user for favorite-based filters, and includes followed users + self for 'following'.
 */
export function applyUserFilter<
  T extends {
    in(column: string, values: unknown[]): T;
    neq(column: string, value: unknown): T;
  },
>(query: T, options: FeedFilterOptions, userFilterColumn = 'user_id'): T {
  let q = query;

  // Exclude own ascents for favorite-based filters (keep own ascents in 'all' and 'following')
  if (
    options.filter !== HomeFeedFilters.ALL &&
    options.filter !== HomeFeedFilters.FOLLOWING
  ) {
    q = q.neq(userFilterColumn, options.userId);
  }

  // Apply specific filter
  switch (options.filter) {
    case HomeFeedFilters.FOLLOWING:
      q = q.in(userFilterColumn, getFollowingUserIds(options));
      break;
    case HomeFeedFilters.FAVORITE_AREAS:
      q = q.in('routes.crags.area_id', options.likedAreaIds);
      break;
    case HomeFeedFilters.FAVORITE_CRAGS:
      q = q.in('routes.crag_id', options.likedCragIds);
      break;
    case HomeFeedFilters.FAVORITE_ROUTES:
      q = q.in('route_id', options.likedRouteIds);
      break;
  }

  return q;
}

/**
 * Applies user filter for indoor queries (simplified version).
 */
export function applyIndoorUserFilter<
  T extends {
    in(column: string, values: unknown[]): T;
    neq(column: string, value: unknown): T;
  },
>(query: T, options: FeedFilterOptions, userFilterColumn = 'user_id'): T {
  let q = query;

  if (
    options.filter !== HomeFeedFilters.ALL &&
    options.filter !== HomeFeedFilters.FOLLOWING
  ) {
    q = q.neq(userFilterColumn, options.userId);
  }

  if (options.filter === HomeFeedFilters.FOLLOWING) {
    q = q.in(userFilterColumn, getFollowingUserIds(options));
  }

  return q;
}

/**
 * Applies climbing kind/category filter to a query.
 */
export function applyCategoryFilter<
  T extends { in(column: string, values: unknown[]): T },
>(
  query: T,
  categories: number[],
  column = 'route.climbing_kind',
  includeMultipitch = true,
): T {
  if (categories.length === 0) return query;

  const kindsArray: ClimbingKind[] = [];
  if (categories.includes(0)) kindsArray.push(ClimbingKinds.SPORT);
  if (categories.includes(1)) kindsArray.push(ClimbingKinds.BOULDER);
  if (includeMultipitch && categories.includes(2))
    kindsArray.push(ClimbingKinds.MULTIPITCH);

  if (kindsArray.length === 0) {
    return query.in(column, ['__none__']);
  }
  return query.in(column, kindsArray);
}

/**
 * Applies grade range filter to a query.
 */
export function applyGradeFilter<
  T extends { in(column: string, values: unknown[]): T },
>(query: T, gradeRange: [number, number], column = 'route.grade'): T {
  const [loIdx, hiIdx] = gradeRange;
  if (loIdx === 0 && hiIdx === ORDERED_GRADE_VALUES.length - 1) {
    return query; // Full range selected, no filter needed
  }

  const allowedLabels = ORDERED_GRADE_VALUES.slice(loIdx, hiIdx + 1);
  const allowedDbGrades = allowedLabels
    .map((label) => LABEL_TO_VERTICAL_LIFE[label])
    .filter((g): g is number => g !== undefined);

  // Ensure projects (0) are always rendered for partial ranges
  if (!allowedDbGrades.includes(0)) {
    allowedDbGrades.push(0);
  }

  return query.in(column, allowedDbGrades);
}

/**
 * Applies ascent type filter (os, f, rp, attempt) to a query.
 */
export function applyAscentTypeFilter<
  T extends { in(column: string, values: unknown[]): T },
>(query: T, ascentTypes: AscentType[] = [], column = 'type'): T {
  if (ascentTypes.length === 0) return query;
  return query.in(column, ascentTypes);
}
