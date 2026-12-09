import { Component, computed, inject, input } from '@angular/core';

import { TuiSegmented, TuiSkeleton } from '@taiga-ui/kit';

import { LayoutService } from '../../services/layout.service';

import { AreaCardSkeletonComponent } from '../area/area-card-skeleton';
import { AreaRevenuePanelComponent } from '../area/area-revenue-panel';
import { ChartRoutesByGradeComponent } from '../charts/chart-routes-by-grade';
import { IndoorRoutesTableComponent } from '../route/indoor-routes-table';
import { OutdoorRoutesTableComponent } from '../route/outdoor-routes-table';
import { SectionHeaderSkeletonComponent } from './section-header-skeleton';

/**
 * Page-shaped skeleton for detail pages (area, crag, indoor center).
 *
 * Detail pages depend on their main entity being available before they can
 * render their real components, so the first load is represented with this
 * skeleton instead of a centered spinner.
 */
@Component({
  selector: 'app-detail-page-skeleton',
  imports: [
    AreaCardSkeletonComponent,
    AreaRevenuePanelComponent,
    ChartRoutesByGradeComponent,
    IndoorRoutesTableComponent,
    OutdoorRoutesTableComponent,
    SectionHeaderSkeletonComponent,
    TuiSegmented,
    TuiSkeleton,
  ],
  template: `
    <div class="flex flex-col gap-4 w-full min-w-0" aria-busy="true">
      <!-- Breadcrumb + Title + header actions -->
      <app-section-header-skeleton [breadcrumbCount]="breadcrumbCount()" />

      <!-- Meta actions + routes chart -->
      <div class="flex items-center justify-between gap-3">
        <div class="flex flex-wrap gap-2 min-w-0">
          <div [tuiSkeleton]="true" class="h-9 w-28 rounded-full"></div>
          <div [tuiSkeleton]="true" class="h-9 w-28 rounded-full"></div>
        </div>
        @if (showChart()) {
          <app-chart-routes-by-grade class="ml-auto shrink-0" [grades]="{}" />
        }
      </div>

      @if (showRevenuePanel() && layoutService.isNotDesktop()) {
        <app-area-revenue-panel [loading]="true" />
      }

      <!-- Segmented tabs -->
      <div class="w-full overflow-x-auto pb-1">
        <tui-segmented
          [size]="layoutService.isMobile() ? 's' : 'm'"
          class="w-max min-w-full"
          [activeItemIndex]="0"
        >
          @for (tab of tabItems(); track tab) {
            <button type="button" class="grow shrink-0 pointer-events-none">
              <span
                [tuiSkeleton]="true"
                class="inline-block h-4 w-16 rounded-full"
              ></span>
            </button>
          }
        </tui-segmented>
      </div>

      <!-- Content rows / cards -->
      @switch (contentKind()) {
        @case ('outdoor-routes') {
          <div class="flex flex-col gap-2">
            <div class="flex justify-end">
              <div [tuiSkeleton]="true" class="h-8 w-24 rounded-full"></div>
            </div>
            <div class="flex items-end gap-2 py-2">
              <div [tuiSkeleton]="true" class="grow h-14 rounded-2xl"></div>
              <div
                [tuiSkeleton]="true"
                class="h-14 w-14 shrink-0 rounded-2xl"
              ></div>
            </div>
            <app-outdoor-routes-table
              [data]="[]"
              [loading]="true"
              [showLocation]="showLocation()"
            />
          </div>
        }
        @case ('indoor-routes') {
          <div class="flex flex-col gap-2">
            <div class="flex items-end gap-2 py-2">
              <div [tuiSkeleton]="true" class="grow h-14 rounded-2xl"></div>
              <div
                [tuiSkeleton]="true"
                class="h-14 w-14 shrink-0 rounded-2xl"
              ></div>
            </div>
            <app-indoor-routes-table [data]="[]" [loading]="true" />
          </div>
        }
        @default {
          <div class="grid gap-2 grid-cols-1 xl:grid-cols-2">
            @for (i of skeletons(); track i) {
              <app-area-card-skeleton />
            }
          </div>
        }
      }
    </div>
  `,
  host: { class: 'block w-full min-w-0' },
})
export class DetailPageSkeletonComponent {
  protected readonly layoutService = inject(LayoutService);

  readonly rows = input(8);
  readonly showChart = input(true);
  readonly showRevenuePanel = input(true);
  readonly breadcrumbCount = input(1);
  readonly tabsCount = input(3);
  readonly showLocation = input(false);
  readonly contentKind = input<'cards' | 'outdoor-routes' | 'indoor-routes'>(
    'cards',
  );

  protected readonly skeletons = computed(() =>
    Array.from({ length: this.rows() }, (_, i) => i),
  );

  protected readonly tabItems = computed(() =>
    Array.from({ length: this.tabsCount() }, (_, i) => i),
  );
}
