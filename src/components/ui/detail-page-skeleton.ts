import { Component, computed, input } from '@angular/core';

import { TuiSkeleton } from '@taiga-ui/kit';

/**
 * Page-shaped skeleton for detail pages (area, crag, indoor center).
 *
 * Detail pages depend on their main entity being available before they can
 * render their real components, so the first load is represented with this
 * skeleton instead of a centered spinner.
 */
@Component({
  selector: 'app-detail-page-skeleton',
  imports: [TuiSkeleton],
  template: `
    <div class="flex flex-col gap-4 w-full min-w-0" aria-busy="true">
      <!-- Title + header actions -->
      <div class="flex items-center justify-between gap-3">
        <div
          [tuiSkeleton]="true"
          class="h-9 w-64 max-w-[60%] rounded-full"
        ></div>
        <div class="flex items-center gap-2">
          <div [tuiSkeleton]="true" class="h-9 w-9 rounded-full"></div>
          <div [tuiSkeleton]="true" class="h-9 w-9 rounded-full"></div>
        </div>
      </div>

      <!-- Meta actions + routes chart -->
      <div class="flex items-center justify-between gap-3">
        <div class="flex flex-wrap gap-2 min-w-0">
          <div [tuiSkeleton]="true" class="h-9 w-28 rounded-full"></div>
          <div [tuiSkeleton]="true" class="h-9 w-28 rounded-full"></div>
        </div>
        <div [tuiSkeleton]="true" class="h-28 w-28 rounded-full shrink-0"></div>
      </div>

      <!-- Segmented tabs -->
      <div [tuiSkeleton]="true" class="h-10 w-full max-w-md rounded-full"></div>

      <!-- Content rows / cards -->
      <div class="grid gap-2 grid-cols-1 xl:grid-cols-2">
        @for (i of skeletons(); track i) {
          <div [tuiSkeleton]="true" class="h-16 w-full rounded-3xl"></div>
        }
      </div>
    </div>
  `,
  host: { class: 'block w-full min-w-0' },
})
export class DetailPageSkeletonComponent {
  readonly rows = input(8);

  protected readonly skeletons = computed(() =>
    Array.from({ length: this.rows() }, (_, i) => i),
  );
}
