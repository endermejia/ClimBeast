import { Component } from '@angular/core';

import { TuiAppearance } from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';

import { ChartRoutesByGradeComponent } from '../charts/chart-routes-by-grade';

/**
 * Skeleton matching `app-topo-card` dimensions, used for first loads and
 * `@defer` placeholders so the grid does not jump when the real cards render.
 */
@Component({
  selector: 'app-topo-card-skeleton',
  imports: [ChartRoutesByGradeComponent, TuiAppearance, TuiSkeleton],
  template: `
    <div
      tuiAppearance="outline"
      class="p-6 rounded-3xl w-full flex flex-col gap-2"
      aria-busy="true"
    >
      <div [tuiSkeleton]="true" class="h-7 w-1/2 rounded-full"></div>
      <div [tuiSkeleton]="true" class="h-40 w-full rounded-xl"></div>
      <div class="flex items-center justify-between gap-2">
        <div [tuiSkeleton]="true" class="h-4 w-32 rounded-full"></div>
        <app-chart-routes-by-grade [grades]="{}" />
      </div>
    </div>
  `,
  host: { class: 'block w-full min-w-0' },
})
export class TopoCardSkeletonComponent {}
