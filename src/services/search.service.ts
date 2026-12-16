import { inject, Injectable } from '@angular/core';

import { TranslateService } from '@ngx-translate/core';
import { catchError, from, Observable, of, switchMap } from 'rxjs';

import { EightAnuService } from './eight-anu.service';
import { SupabaseService } from './supabase.service';

import {
  ClimbingKind,
  ClimbingKinds,
  GRADE_NUMBER_TO_LABEL,
  SearchAreaItem,
  SearchCragItem,
  SearchData,
  SearchItem,
  SearchRouteItem,
  VERTICAL_LIFE_GRADES,
} from '../models';

import {
  gradeToNumber,
  normalizeSearchText,
  rankSearchItems,
  SEARCH_GROUP_PAGE_SIZE,
  sortSearchGroups,
} from '../utils';

interface DbArea {
  title: string;
  href: string;
  icon: string;
}

interface DbCrag {
  title: string;
  subtitle: string;
  href: string;
  icon: string;
}

interface DbTopo {
  title: string;
  subtitle: string;
  href: string;
  icon: string;
}

interface DbRoute {
  title: string;
  subtitle: string;
  href: string;
  icon: string;
  difficulty: number;
  climbing_kind: ClimbingKind;
  ascent_count?: number;
}

interface DbUser {
  title: string;
  href: string;
  icon: string;
}

interface DbIndoor {
  title: string;
  href: string;
  icon: string;
  subtitle: string;
}

interface DbSearchResponse {
  areas?: DbArea[];
  crags?: DbCrag[];
  topos?: DbTopo[];
  routes?: DbRoute[];
  users?: DbUser[];
  indoors?: DbIndoor[];
}

interface CountAgg {
  count: number;
}

function extractAggCount(agg: unknown): number {
  if (Array.isArray(agg) && agg.length > 0) {
    const first = agg[0] as Partial<CountAgg> | null;
    if (typeof first?.count === 'number') return first.count;
  }
  return 0;
}

function sanitizePostgrestPattern(raw: string): string {
  return raw
    .replace(/[,()%*\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildNameOrFilter(query: string, column = 'name'): string {
  const cleaned = sanitizePostgrestPattern(query);
  const tokens = normalizeSearchText(query)
    .split(' ')
    .map(sanitizePostgrestPattern)
    .filter((t) => t.length >= 2);

  const patterns = new Set<string>();
  if (cleaned.length >= 2) patterns.add(cleaned);
  for (const tok of tokens) patterns.add(tok);

  if (patterns.size === 0) {
    return `${column}.ilike.%${cleaned}%`;
  }
  return Array.from(patterns)
    .map((p) => `${column}.ilike.%${p}%`)
    .join(',');
}

@Injectable({
  providedIn: 'root',
})
export class SearchService {
  private readonly supabase = inject(SupabaseService);
  private readonly translate = inject(TranslateService);
  private readonly eightAnu = inject(EightAnuService);

  search(query: string): Observable<SearchData | null> {
    const trimmedQuery = query.trim();
    if (trimmedQuery.length < 2) return of(null);

    return from(
      this.supabase.getClient().then((client) =>
        Promise.all([
          client.rpc('search_items_fuzzy', {
            p_query: trimmedQuery,
          }),
          this.eightAnu.searchUnified(trimmedQuery, ['0', '1', '3']),
          client
            .from('equippers')
            .select('id, name, description')
            .or(buildNameOrFilter(trimmedQuery))
            .limit(15),
        ]),
      ),
    ).pipe(
      switchMap(([dbResponse, eightAnuItems, equippersResponse]) =>
        from(
          this.buildRankedSearchData(
            trimmedQuery,
            dbResponse.data as DbSearchResponse | null,
            eightAnuItems ?? [],
            equippersResponse?.data ?? [],
          ),
        ),
      ),
      catchError((err: Error) => {
        console.error('[SearchService] Search error', err);
        return of({} as SearchData);
      }),
    );
  }

  private buildIndoorAvatarUrl(avatarUrl: string | null | undefined): string {
    if (!avatarUrl) return '@tui.dumbbell';
    if (avatarUrl.startsWith('http://') || avatarUrl.startsWith('https://')) {
      return avatarUrl;
    }
    return (
      this.supabase.getPublicUrl('indoor-centers', avatarUrl) || '@tui.dumbbell'
    );
  }

  private async fetchRouteAscentCounts(
    routes: readonly DbRoute[],
  ): Promise<Map<string, number>> {
    const countMap = new Map<string, number>();
    if (routes.length === 0) return countMap;

    const outdoorSlugs = new Set<string>();
    const indoorSlugs = new Set<string>();

    for (const r of routes) {
      if (typeof r.ascent_count === 'number') {
        countMap.set(r.href, r.ascent_count);
        continue;
      }
      const parts = (r.href || '').split('/').filter(Boolean);
      if (parts[0] === 'area' && parts.length === 4) {
        outdoorSlugs.add(parts[3]);
      } else if (
        parts[0] === 'indoor' &&
        parts[2] === 'route' &&
        parts.length === 4
      ) {
        indoorSlugs.add(parts[3]);
      }
    }

    if (outdoorSlugs.size === 0 && indoorSlugs.size === 0) {
      return countMap;
    }

    const client = await this.supabase.getClient();
    const promises: Promise<void>[] = [];

    if (outdoorSlugs.size > 0) {
      promises.push(
        Promise.resolve(
          client
            .from('routes')
            .select(
              'slug, crag:crags(slug, area:areas(slug)), ascents:route_ascents(count)',
            )
            .in('slug', Array.from(outdoorSlugs)),
        ).then(({ data }) => {
          for (const row of data ?? []) {
            const crag = row.crag as {
              slug?: string;
              area?: { slug?: string } | null;
            } | null;
            const areaSlug = crag?.area?.slug;
            const cragSlug = crag?.slug;
            if (areaSlug && cragSlug) {
              const href = `/area/${areaSlug}/${cragSlug}/${row.slug}`;
              countMap.set(href, extractAggCount(row.ascents));
            }
          }
        }),
      );
    }

    if (indoorSlugs.size > 0) {
      promises.push(
        Promise.resolve(
          client
            .from('indoor_routes')
            .select(
              'slug, center:indoor_centers(slug), ascents:indoor_ascents(count)',
            )
            .in('slug', Array.from(indoorSlugs)),
        ).then(({ data }) => {
          for (const row of data ?? []) {
            const center = row.center as { slug?: string } | null;
            if (center?.slug) {
              const href = `/indoor/${center.slug}/route/${row.slug}`;
              countMap.set(href, extractAggCount(row.ascents));
            }
          }
        }),
      );
    }

    await Promise.all(promises);
    return countMap;
  }

  private async buildRankedSearchData(
    trimmedQuery: string,
    dbData: DbSearchResponse | null,
    eightAnuItems: readonly (
      SearchAreaItem | SearchCragItem | SearchRouteItem
    )[],
    equippers: readonly {
      id: number;
      name: string;
      description: string | null;
    }[],
  ): Promise<SearchData> {
    const rawGroups: { key: string; items: SearchItem[] }[] = [];

    // Process Areas
    const areas = dbData?.areas || [];
    if (areas.length > 0) {
      rawGroups.push({
        key: 'areas',
        items: areas.map((a) => ({
          title: a.title,
          href: a.href,
          icon: a.icon,
        })),
      });
    }

    // Process Crags
    const crags = dbData?.crags || [];
    if (crags.length > 0) {
      rawGroups.push({
        key: 'crags',
        items: crags.map((c) => ({
          title: c.title,
          subtitle: c.subtitle,
          href: c.href,
          icon: c.icon,
        })),
      });
    }

    // Process Topos
    const topos = dbData?.topos || [];
    if (topos.length > 0) {
      rawGroups.push({
        key: 'topos',
        items: topos.map((t) => ({
          title: t.title,
          subtitle: t.subtitle,
          href: t.href,
          icon: t.icon || '@tui.image',
          type: 'topo',
        })),
      });
    }

    // Process Routes (enriched with ascent counts for secondary sort)
    const routes = dbData?.routes || [];
    if (routes.length > 0) {
      const ascentCounts = await this.fetchRouteAscentCounts(routes);
      rawGroups.push({
        key: 'routes',
        items: routes.map((r) => ({
          title: r.title,
          subtitle: r.subtitle,
          href: r.href,
          icon: r.icon,
          difficulty:
            GRADE_NUMBER_TO_LABEL[r.difficulty as VERTICAL_LIFE_GRADES],
          grade: r.difficulty,
          climbing_kind: r.climbing_kind,
          ascentCount: ascentCounts.get(r.href) ?? 0,
        })),
      });
    }

    // Process Users
    const users = dbData?.users || [];
    if (users.length > 0) {
      rawGroups.push({
        key: 'users',
        items: users.map((u) => ({
          title: u.title,
          href: u.href,
          icon: this.supabase.buildAvatarUrl(u.icon) || u.title[0],
          type: 'user',
        })),
      });
    }

    // Process Indoor Centers
    const indoors = dbData?.indoors || [];
    if (indoors.length > 0) {
      rawGroups.push({
        key: 'indoor.title',
        items: indoors.map((i) => ({
          title: i.title,
          href: i.href,
          icon: this.buildIndoorAvatarUrl(i.icon),
          type: 'indoor',
          subtitle: i.subtitle,
        })),
      });
    }

    // Process Equippers
    if (equippers.length > 0) {
      rawGroups.push({
        key: 'equippers',
        items: equippers.map((eq) => ({
          title: eq.name,
          subtitle: eq.description || undefined,
          href: `/equipper/${eq.id}`,
          icon: '@tui.hammer',
          type: 'equipper',
        })),
      });
    }

    // Rank items within each group and order groups by highest match score
    const sortedGroups = sortSearchGroups(rawGroups, trimmedQuery);
    const results: SearchData = {};
    for (const group of sortedGroups) {
      results[group.key] = group.items;
    }

    const hasSearchResults =
      areas.length > 0 ||
      crags.length > 0 ||
      topos.length > 0 ||
      routes.length > 0 ||
      users.length > 0 ||
      indoors.length > 0 ||
      equippers.length > 0;
    const hasAnyResults = hasSearchResults || eightAnuItems.length > 0;

    if (!hasAnyResults || areas.length === 0) {
      const anuArea = eightAnuItems.find(
        (i): i is SearchAreaItem => i.type === 0,
      );
      const fallbackAreas: SearchItem[] = [
        ...(anuArea && !hasSearchResults
          ? [
              {
                title: `${this.translate.instant('import')} ${anuArea.areaName}`,
                subtitle: anuArea.countryName,
                href: '',
                icon: '@tui.download',
                type: 'import-area',
                data: anuArea,
              } as SearchItem,
            ]
          : []),
        ...(!hasAnyResults
          ? [
              {
                title: this.translate.instant('areas.newTitle'),
                href: '',
                icon: '@tui.plus',
                type: 'create-area',
              } as SearchItem,
            ]
          : []),
      ];
      if (fallbackAreas.length > 0) {
        results['areas'] = fallbackAreas;
      }
    }

    if (!hasAnyResults || crags.length === 0) {
      const anuCrag = eightAnuItems.find(
        (i): i is SearchCragItem => i.type === 1,
      );
      const fallbackCrags: SearchItem[] = [
        ...(anuCrag && !hasSearchResults
          ? [
              {
                title: `${this.translate.instant('import')} ${anuCrag.cragName}`,
                subtitle: `${anuCrag.areaName}, ${anuCrag.countryName}`,
                href: '',
                icon: '@tui.download',
                type: 'import-crag',
                data: anuCrag,
              } as SearchItem,
            ]
          : []),
        ...(!hasAnyResults
          ? [
              {
                title: this.translate.instant('crags.newTitle'),
                href: '',
                icon: '@tui.plus',
                type: 'create-crag',
              } as SearchItem,
            ]
          : []),
      ];
      if (fallbackCrags.length > 0) {
        results['crags'] = fallbackCrags;
      }
    }

    // Routes: show create/import when < 3 results or no exact match
    const lowerQuery = trimmedQuery.toLowerCase();
    const hasExactRoute =
      routes.length > 0 &&
      routes.some((r) => r.title.toLowerCase() === lowerQuery);
    if (routes.length < 3 || !hasExactRoute) {
      const anuRoute = eightAnuItems.find(
        (i): i is SearchRouteItem => i.type === 3,
      );
      const fallbackRoutes: SearchItem[] = [
        ...(anuRoute && !hasSearchResults
          ? [
              {
                title: `${this.translate.instant('import')} ${anuRoute.zlaggableName}`,
                subtitle: `${anuRoute.cragName}, ${anuRoute.areaName}`,
                href: '',
                icon: '@tui.download',
                type: 'import-route',
                data: anuRoute,
                grade: gradeToNumber(anuRoute.difficulty),
                climbing_kind:
                  anuRoute.category === 0
                    ? ClimbingKinds.SPORT
                    : ClimbingKinds.BOULDER,
              } as SearchItem,
            ]
          : []),
        ...(!hasAnyResults
          ? [
              {
                title: this.translate.instant('routes.newTitle'),
                href: '',
                icon: '@tui.plus',
                type: 'create-route',
              } as SearchItem,
            ]
          : []),
      ];
      if (fallbackRoutes.length > 0) {
        results['routes'] = [...(results['routes'] || []), ...fallbackRoutes];
      }
    }

    return results;
  }

  /**
   * Fetches additional search results for a specific category group, ranked by
   * match relevance (and ascent count descending for routes) while deduplicating
   * against items already shown.
   */
  async loadMoreForGroup(
    groupKey: string,
    query: string,
    existingHrefs: ReadonlySet<string>,
    pageSize = SEARCH_GROUP_PAGE_SIZE,
  ): Promise<{ items: SearchItem[]; hasMore: boolean }> {
    const trimmedQuery = query.trim();
    if (trimmedQuery.length < 2) return { items: [], hasMore: false };

    const client = await this.supabase.getClient();
    const filter = buildNameOrFilter(trimmedQuery);
    const fetchLimit = Math.min(200, existingHrefs.size + pageSize + 40);
    let candidates: SearchItem[] = [];
    let rawCount = 0;

    if (groupKey === 'areas') {
      const { data } = await client
        .from('areas')
        .select('name, slug')
        .or(filter)
        .limit(fetchLimit);
      rawCount = data?.length ?? 0;
      candidates = (data ?? []).map((a) => ({
        title: a.name,
        href: `/area/${a.slug}`,
        icon: '@tui.map',
      }));
    } else if (groupKey === 'crags') {
      const { data } = await client
        .from('crags')
        .select('name, slug, area:areas(name, slug)')
        .or(filter)
        .limit(fetchLimit);
      rawCount = data?.length ?? 0;
      candidates = (data ?? [])
        .map((c) => {
          const area = c.area as { name?: string; slug?: string } | null;
          if (!area?.slug) return null;
          return {
            title: c.name,
            subtitle: area.name || '',
            href: `/area/${area.slug}/${c.slug}`,
            icon: '@tui.mountain',
          } as SearchItem;
        })
        .filter((x): x is SearchItem => x !== null);
    } else if (groupKey === 'topos') {
      const { data } = await client
        .from('topos')
        .select('id, name, crag:crags(name, slug, area:areas(name, slug))')
        .or(filter)
        .limit(fetchLimit);
      rawCount = data?.length ?? 0;
      candidates = (data ?? [])
        .map((t) => {
          const crag = t.crag as {
            name?: string;
            slug?: string;
            area?: { name?: string; slug?: string } | null;
          } | null;
          if (!crag?.slug || !crag.area?.slug) return null;
          return {
            title: t.name,
            subtitle: [crag.name, crag.area.name].filter(Boolean).join(', '),
            href: `/area/${crag.area.slug}/${crag.slug}/topo/${t.id}`,
            icon: '@tui.image',
            type: 'topo',
          } as SearchItem;
        })
        .filter((x): x is SearchItem => x !== null);
    } else if (groupKey === 'routes') {
      const { data } = await client
        .from('routes')
        .select(
          'name, slug, grade, climbing_kind, crag:crags(name, slug, area:areas(name, slug)), ascents:route_ascents(count)',
        )
        .or(filter)
        .limit(fetchLimit);
      rawCount = data?.length ?? 0;
      candidates = (data ?? [])
        .map((r) => {
          const crag = r.crag as {
            name?: string;
            slug?: string;
            area?: { name?: string; slug?: string } | null;
          } | null;
          if (!crag?.slug || !crag.area?.slug) return null;
          return {
            title: r.name,
            subtitle: [crag.name, crag.area.name].filter(Boolean).join(', '),
            href: `/area/${crag.area.slug}/${crag.slug}/${r.slug}`,
            icon: '@tui.route',
            difficulty: GRADE_NUMBER_TO_LABEL[r.grade as VERTICAL_LIFE_GRADES],
            grade: r.grade,
            climbing_kind: r.climbing_kind as ClimbingKind,
            ascentCount: extractAggCount(r.ascents),
          } as SearchItem;
        })
        .filter((x): x is SearchItem => x !== null);
    } else if (groupKey === 'users') {
      const { data } = await client
        .from('user_profiles')
        .select('id, name, avatar')
        .or(filter)
        .limit(fetchLimit);
      rawCount = data?.length ?? 0;
      candidates = (data ?? []).map((u) => ({
        title: u.name,
        href: `/profile/${u.id}`,
        icon: this.supabase.buildAvatarUrl(u.avatar) || u.name[0],
        type: 'user',
      }));
    } else if (groupKey === 'indoor.title') {
      const { data } = await client
        .from('indoor_centers')
        .select('name, slug, avatar_url, city')
        .or(filter)
        .limit(fetchLimit);
      rawCount = data?.length ?? 0;
      candidates = (data ?? []).map((i) => ({
        title: i.name,
        subtitle: i.city || '',
        href: `/indoor/${i.slug}`,
        icon: this.buildIndoorAvatarUrl(i.avatar_url),
        type: 'indoor',
      }));
    } else if (groupKey === 'equippers') {
      const { data } = await client
        .from('equippers')
        .select('id, name, description')
        .or(filter)
        .limit(fetchLimit);
      rawCount = data?.length ?? 0;
      candidates = (data ?? []).map((eq) => ({
        title: eq.name,
        subtitle: eq.description || undefined,
        href: `/equipper/${eq.id}`,
        icon: '@tui.hammer',
        type: 'equipper',
      }));
    }

    const ranked = rankSearchItems(candidates, trimmedQuery, {
      isRoute: groupKey === 'routes',
    });
    const unseen = ranked.filter(
      (item) => item.href && !existingHrefs.has(item.href),
    );
    const items = unseen.slice(0, pageSize);
    const hasMore =
      unseen.length > pageSize || (rawCount >= fetchLimit && items.length > 0);
    return { items, hasMore };
  }
}
