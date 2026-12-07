import { NgTemplateOutlet } from '@angular/common';
import { Component, input } from '@angular/core';

import { TuiSkeleton } from '@taiga-ui/kit';

import { AscentCardSkeletonComponent } from '../ascent/ascent-card-skeleton';
import { ChartAscentsByGradeComponent } from '../charts/chart-ascents-by-grade';

/**
 * Page-shaped skeleton matching OutdoorRouteComponent and IndoorRouteComponent
 * on both mobile (single column) and desktop (left details + right ascents sidebar).
 */
@Component({
  selector: 'app-route-detail-skeleton',
  imports: [
    AscentCardSkeletonComponent,
    ChartAscentsByGradeComponent,
    NgTemplateOutlet,
    TuiSkeleton,
  ],
  template: `
    <!-- Left Column: Route Details & Charts -->
    <div class="flex flex-col w-full lg:flex-1 min-w-0">
      <div class="flex flex-col gap-4 w-full min-w-0 px-4 lg:px-0 lg:pr-4 pb-6">
        <!-- Section Header: Grade badge + Route title + header actions -->
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0 grow">
            <div
              [tuiSkeleton]="true"
              class="w-11 h-11 rounded-full shrink-0"
            ></div>
            <div
              [tuiSkeleton]="true"
              class="h-8 w-52 max-w-[65%] rounded-full"
            ></div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            @if (!isIndoor()) {
              <div [tuiSkeleton]="true" class="h-9 w-9 rounded-full"></div>
            }
            <div [tuiSkeleton]="true" class="h-9 w-9 rounded-full"></div>
          </div>
        </div>

        <!-- Chart and Stats Grid -->
        <div class="mt-2 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <!-- Charts -->
          <div class="flex flex-col gap-4 items-center justify-center w-full">
            <app-chart-ascents-by-grade
              [ascents]="[]"
              gradeLabel=""
              [tuiSkeleton]="true"
              class="w-full"
            />
            <div class="w-full max-w-sm mx-auto flex flex-col gap-2">
              <div [tuiSkeleton]="true" class="h-2.5 w-full rounded-full"></div>
              <div class="flex items-center justify-between gap-2">
                <div [tuiSkeleton]="true" class="h-3 w-16 rounded-full"></div>
                <div [tuiSkeleton]="true" class="h-3 w-16 rounded-full"></div>
                <div [tuiSkeleton]="true" class="h-3 w-16 rounded-full"></div>
              </div>
            </div>
          </div>

          <!-- Stats & Actions -->
          <div class="flex flex-col gap-6 justify-center">
            <div class="flex flex-wrap justify-around gap-6">
              @for (stat of isIndoor() ? [1, 2] : [1, 2, 3]; track stat) {
                <div class="flex flex-col items-center gap-2">
                  <div [tuiSkeleton]="true" class="h-3 w-14 rounded-full"></div>
                  <div class="flex items-center gap-2">
                    <div
                      [tuiSkeleton]="true"
                      class="w-7 h-7 rounded-full"
                    ></div>
                    <div
                      [tuiSkeleton]="true"
                      class="h-6 w-16 rounded-full"
                    ></div>
                  </div>
                </div>
              }
            </div>

            <!-- Action Buttons -->
            <div
              class="flex flex-col gap-3 justify-center w-full max-w-sm mx-auto"
            >
              <div [tuiSkeleton]="true" class="h-11 w-full rounded-xl"></div>
              @if (!isIndoor()) {
                <div [tuiSkeleton]="true" class="h-11 w-full rounded-xl"></div>
              }
            </div>
          </div>
        </div>

        <!-- Ascents Section (Mobile only) -->
        <div class="lg:hidden mt-6">
          <ng-container *ngTemplateOutlet="ascentsSkeleton" />
        </div>
      </div>
    </div>

    <!-- Right Column: Ascents Sidebar (Desktop only) -->
    <div
      class="hidden lg:flex lg:w-[420px] xl:w-[460px] 2xl:w-[500px] shrink-0 min-w-0 flex-col"
    >
      <div class="w-full min-w-0 lg:pr-4 pb-6">
        <ng-container *ngTemplateOutlet="ascentsSkeleton" />
      </div>
    </div>

    <ng-template #ascentsSkeleton>
      <div [tuiSkeleton]="true" class="h-7 w-36 rounded-full mb-4"></div>
      <div class="flex flex-col gap-4">
        @for (card of [1, 2, 3]; track card) {
          <app-ascent-card-skeleton [showRoute]="false" />
        }
      </div>
    </ng-template>
  `,
  host: {
    class: 'flex flex-col lg:flex-row gap-6 w-full min-w-0',
    'aria-busy': 'true',
  },
})
export class RouteDetailSkeletonComponent {
  readonly isIndoor = input(false);
}
