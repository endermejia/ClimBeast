import { Component, computed, inject } from '@angular/core';

import { TuiAppearance, TuiIcon } from '@taiga-ui/core';
import { TuiSegmented, TuiSkeleton } from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

import { LayoutService } from '../../services/layout.service';

import { TopoCardSkeletonComponent } from '../topo/topo-card-skeleton';
import { SectionHeaderSkeletonComponent } from '../ui/section-header-skeleton';

const WEEK_DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

/**
 * Page-shaped skeleton matching `IndoorCenterComponent` (left column):
 * header, aspect-video gallery, schedule card, location button, segmented tabs,
 * and topos card grid.
 */
@Component({
  selector: 'app-indoor-center-skeleton',
  imports: [
    SectionHeaderSkeletonComponent,
    TopoCardSkeletonComponent,
    TranslatePipe,
    TuiAppearance,
    TuiIcon,
    TuiSegmented,
    TuiSkeleton,
  ],
  template: `
    <div class="flex flex-col gap-4 w-full min-w-0" aria-busy="true">
      <!-- Header -->
      <div class="mb-2">
        <app-section-header-skeleton [breadcrumbCount]="1" />
      </div>

      <!-- Gallery + Schedule + Description -->
      <div class="flex flex-col xl:flex-row xl:flex-wrap gap-4">
        <!-- Gallery -->
        <div
          [tuiSkeleton]="true"
          class="rounded-3xl aspect-video xl:flex-1 xl:self-start xl:order-1"
        ></div>

        <!-- Description -->
        <div class="flex flex-col gap-2 min-w-0 xl:order-3 xl:basis-full">
          <div [tuiSkeleton]="true" class="h-5 w-full rounded-full"></div>
          <div [tuiSkeleton]="true" class="h-5 w-3/4 rounded-full"></div>
        </div>

        <!-- Schedule + Location -->
        <div class="flex flex-col gap-4 xl:w-80 2xl:w-96 shrink-0 xl:order-2">
          <div
            tuiAppearance="flat-grayscale"
            class="p-4 rounded-3xl flex flex-col gap-4"
          >
            <h3 class="font-bold flex items-center gap-2">
              <tui-icon icon="@tui.clock" />
              {{ 'indoor.schedule' | translate }}
            </h3>

            <div class="flex flex-col gap-1 text-sm">
              @for (day of weekDays; track day) {
                <div
                  class="flex items-center justify-between gap-x-3 p-1 px-2.5 rounded-lg"
                >
                  <span class="capitalize whitespace-nowrap shrink-0">
                    {{ day | translate }}
                  </span>
                  <span
                    [tuiSkeleton]="true"
                    class="inline-block h-4 w-24 rounded-full ml-auto"
                  ></span>
                </div>
              }
            </div>
          </div>

          <div
            [tuiSkeleton]="true"
            class="h-9 w-32 rounded-full self-start"
          ></div>
        </div>
      </div>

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

      <!-- Topos grid -->
      <div class="mt-2 grid gap-2 grid-cols-1 xl:grid-cols-2">
        @for (i of [1, 2, 3, 4]; track i) {
          <app-topo-card-skeleton />
        }
      </div>
    </div>
  `,
  host: { class: 'block w-full min-w-0' },
})
export class IndoorCenterSkeletonComponent {
  protected readonly layoutService = inject(LayoutService);
  protected readonly weekDays = WEEK_DAYS;

  protected readonly tabItems = computed(() =>
    Array.from(
      { length: this.layoutService.isNotDesktop() ? 3 : 2 },
      (_, i) => i,
    ),
  );
}
