import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { TuiIcon, TuiLink, TuiTitle } from '@taiga-ui/core';
import { TuiCardLarge, TuiHeader } from '@taiga-ui/layout';

import { TranslatePipe } from '@ngx-translate/core';

import { FavoritesDataService } from '../../services/favorites-data.service';

import { ChartRoutesByGradeComponent } from '../charts/chart-routes-by-grade';

import { AmountByEveryGrade } from '../../models';

import { TopoChipComponent } from './topo-chip';

export type PlaceCardKind = 'area' | 'crag' | 'indoor';

const MAX_VISIBLE_AREA_CRAGS = 3;
const MAX_VISIBLE_TOPOS = 3;

export interface PlaceCardItem {
  id?: string | number;
  name: string;
  slug: string;
  liked?: boolean;
  grades?: AmountByEveryGrade | null;
  routes_count?: number;
  crags_count?: number;
  crags?:
    | {
        id: string | number;
        name: string;
        slug: string;
        ascents_count?: number;
      }[]
    | null;
  topos_count?: number;
  topos?:
    | {
        id: string | number;
        name: string;
        slug?: string;
        crag_slug?: string;
      }[]
    | null;
  area_name?: string;
  area_slug?: string;
  approach?: number;
  city?: string | null;
}

@Component({
  selector: 'app-place-card',
  imports: [
    ChartRoutesByGradeComponent,
    RouterLink,
    TopoChipComponent,
    TranslatePipe,
    TuiCardLarge,
    TuiHeader,
    TuiIcon,
    TuiLink,
    TuiTitle,
  ],
  template: `
    <div
      tuiCardLarge
      [appearance]="appearance()"
      class="w-full h-full flex flex-col gap-0!"
    >
      <header tuiHeader>
        <h2 tuiTitle class="font-bold! whitespace-normal! min-w-0">
          @if (place(); as p) {
            <span class="flex flex-wrap items-baseline gap-x-1.5">
              <a
                tuiLink
                [routerLink]="titleLink()"
                class="font-bold! text-2xl! text-(--tui-text-primary)! whitespace-normal!"
              >
                {{ p.data.name }}
              </a>
              @if (p.kind === 'crag' && showAreaName() && p.data.area_name) {
                <a
                  tuiLink
                  appearance="action-grayscale"
                  [routerLink]="areaOnlyLink()"
                  class="font-bold! text-base! text-(--tui-text-secondary)! whitespace-normal!"
                >
                  ({{ p.data.area_name }})
                </a>
              }
              @if (p.kind === 'indoor' && p.data.city) {
                <a
                  tuiLink
                  appearance="action-grayscale"
                  [routerLink]="['/indoor']"
                  [queryParams]="{ q: p.data.city }"
                  class="font-bold! text-base! text-(--tui-text-secondary)! whitespace-normal!"
                >
                  ({{ p.data.city }})
                </a>
              }
            </span>
          } @else {
            <ng-content select="[title]" />
          }
        </h2>

        <aside tuiAccessories>
          <ng-content select="[titleActions]" />
          @if (showLiked()) {
            <tui-icon
              icon="@tui.heart"
              class="shrink-0"
              [attr.aria-label]="'favorite' | translate"
              style="font-size: 1.5rem; color: var(--tui-background-accent-2)"
            />
          }
        </aside>

        <div tuiSubtitle class="truncate">
          <ng-content select="[subtitle]" />
        </div>
      </header>

      <section class="grow flex flex-col justify-center py-2">
        <div class="grid grid-cols-[1fr_auto] gap-2 sm:gap-4 items-stretch">
          <div class="flex flex-col justify-center min-w-0">
            @if (place(); as p) {
              <div class="flex flex-col gap-1">
                @if (p.kind === 'area' && visibleCrags().length) {
                  <div class="flex flex-col gap-0.5 min-w-0">
                    <ul
                      class="list-disc pl-4 m-0 flex flex-col gap-0.5 min-w-0"
                    >
                      @for (crag of visibleCrags(); track crag.id) {
                        <li class="min-w-0">
                          <a
                            tuiLink
                            [routerLink]="['/area', p.data.slug, crag.slug]"
                            class="text-sm! text-(--tui-text-primary)! block truncate"
                          >
                            {{ crag.name }}
                          </a>
                        </li>
                      }
                    </ul>
                    @if (hasMoreCrags()) {
                      <a
                        tuiLink
                        appearance="action-grayscale"
                        [routerLink]="titleLink()"
                        [queryParams]="{ tab: 'crags' }"
                        class="text-xs! font-semibold! mt-0.5 w-fit"
                      >
                        {{ 'showMore' | translate }}
                      </a>
                    }
                  </div>
                }

                @if (p.kind === 'crag' && p.data.approach) {
                  <div class="flex items-center gap-2 text-xs opacity-60">
                    <tui-icon
                      icon="@tui.footprints"
                      [style.font-size.rem]="1"
                    />
                    <span>{{ p.data.approach }} min.</span>
                  </div>
                }

                @if (visibleTopos().length) {
                  <div class="flex flex-wrap items-center gap-1.5 pt-2 min-w-0">
                    @for (topo of visibleTopos(); track topo.id) {
                      <app-topo-chip
                        [name]="topo.name"
                        [link]="topo.link"
                        [queryParams]="topo.queryParams"
                      />
                    }
                    @if (hasMoreTopos()) {
                      <a
                        tuiLink
                        appearance="action-grayscale"
                        [routerLink]="titleLink()"
                        [queryParams]="{ tab: 'topos' }"
                        class="text-xs! font-semibold!"
                      >
                        {{ 'showMore' | translate }}
                      </a>
                    }
                  </div>
                }
              </div>
            } @else {
              <ng-content select="[content]" />
            }
          </div>
          <div class="flex items-center shrink-0">
            @if (place(); as p) {
              <app-chart-routes-by-grade
                [grades]="p.data.grades ?? {}"
                [routesLink]="titleLink()"
                [queryParams]="{ tab: 'routes' }"
              />
            } @else {
              <ng-content select="[extra]" />
            }
          </div>
        </div>
      </section>

      @if (hasFooter()) {
        <footer class="pt-2">
          <ng-content select="[footer]" />
        </footer>
      }
    </div>
  `,
  host: { class: 'block' },
})
export class PlaceCardComponent {
  appearance = input<string>('outline');
  liked = input<boolean>(false);
  hasFooter = input<boolean>(false);
  kind = input<PlaceCardKind | null>(null);
  showAreaName = input<boolean>(true);

  item = input<PlaceCardItem | null, Partial<PlaceCardItem> | null>(null, {
    transform: (value) =>
      value
        ? ({
            ...value,
            liked: value.liked ?? false,
            grades: value.grades ?? {},
          } as PlaceCardItem)
        : null,
  });

  protected readonly place = computed(() => {
    const kind = this.kind();
    const data = this.item();
    return kind && data ? { kind, data } : null;
  });

  private readonly favoritesData = inject(FavoritesDataService);

  protected readonly showLiked = computed(() => {
    if (this.liked() || this.item()?.liked) return true;
    const kind = this.kind();
    const id = this.item()?.id;
    if (!kind || id == null) return false;
    if (kind === 'indoor') {
      return this.favoritesData.likedIndoorCenterIds().includes(String(id));
    }
    if (kind === 'area') {
      return this.favoritesData.likedAreaIds().includes(Number(id));
    }
    if (kind === 'crag') {
      return this.favoritesData.likedCragIds().includes(Number(id));
    }
    return false;
  });

  protected readonly titleLink = computed<(string | number)[]>(() => {
    const data = this.item();
    if (!data) return [];
    switch (this.kind()) {
      case 'crag':
        return ['/area', data.area_slug ?? '', data.slug];
      case 'indoor':
        return ['/indoor', data.slug];
      default:
        return ['/area', data.slug];
    }
  });

  protected readonly areaOnlyLink = computed<(string | number)[]>(() => [
    '/area',
    this.item()?.area_slug ?? '',
  ]);

  protected readonly visibleCrags = computed(() => {
    const crags = this.item()?.crags ?? [];
    const hasAscents = crags.some((c) => typeof c.ascents_count === 'number');
    const sorted = hasAscents
      ? [...crags].sort(
          (a, b) => (b.ascents_count ?? 0) - (a.ascents_count ?? 0),
        )
      : crags;
    return sorted.slice(0, MAX_VISIBLE_AREA_CRAGS);
  });

  protected readonly hasMoreCrags = computed(
    () => (this.item()?.crags?.length ?? 0) > MAX_VISIBLE_AREA_CRAGS,
  );

  protected readonly visibleTopos = computed(() => {
    const data = this.item();
    const kind = this.kind();
    if (!data?.topos?.length || !kind) {
      return [];
    }
    const topos =
      kind === 'area' && data.crags?.length
        ? this.sortAreaToposByCragAscents(data.topos, data.crags)
        : data.topos;
    return topos.slice(0, MAX_VISIBLE_TOPOS).map((topo) => {
      if (kind === 'indoor') {
        return {
          ...topo,
          link: ['/indoor', data.slug, 'topo', topo.id] as (string | number)[],
          queryParams: null as Record<string, string> | null,
        };
      }
      if (kind === 'crag') {
        return {
          ...topo,
          link: ['/area', data.area_slug ?? '', data.slug, 'topo', topo.id] as (
            string | number
          )[],
          queryParams: null as Record<string, string> | null,
        };
      }
      return {
        ...topo,
        link: (topo.crag_slug
          ? ['/area', data.slug, topo.crag_slug, 'topo', topo.id]
          : ['/area', data.slug]) as (string | number)[],
        queryParams: topo.crag_slug ? null : { tab: 'topos' },
      };
    });
  });

  private sortAreaToposByCragAscents(
    topos: NonNullable<PlaceCardItem['topos']>,
    crags: NonNullable<PlaceCardItem['crags']>,
  ): NonNullable<PlaceCardItem['topos']> {
    const hasAscents = crags.some((c) => typeof c.ascents_count === 'number');
    if (!hasAscents) {
      return topos;
    }
    const ascentsBySlug = new Map<string, number>(
      crags.map((crag) => [crag.slug, crag.ascents_count ?? 0]),
    );
    return [...topos].sort((a, b) => {
      const ascentsA = a.crag_slug
        ? (ascentsBySlug.get(a.crag_slug) ?? -1)
        : -1;
      const ascentsB = b.crag_slug
        ? (ascentsBySlug.get(b.crag_slug) ?? -1)
        : -1;
      return ascentsB - ascentsA;
    });
  }

  protected readonly hasMoreTopos = computed(
    () => (this.item()?.topos?.length ?? 0) > MAX_VISIBLE_TOPOS,
  );
}
