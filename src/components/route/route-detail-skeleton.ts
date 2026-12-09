import { NgTemplateOutlet } from '@angular/common';
import { Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { TuiAvatar, TuiRating, TuiSkeleton } from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

import { AscentCardSkeletonComponent } from '../ascent/ascent-card-skeleton';
import { ChartAscentsByGradeComponent } from '../charts/chart-ascents-by-grade';
import { ChartAscentsByStyleComponent } from '../charts/chart-ascents-by-style';
import { SectionHeaderSkeletonComponent } from '../ui/section-header-skeleton';

/**
 * Page-shaped skeleton matching OutdoorRouteComponent and IndoorRouteComponent
 * on both mobile (single column) and desktop (left details + right ascents sidebar).
 */
@Component({
  selector: 'app-route-detail-skeleton',
  imports: [
    AscentCardSkeletonComponent,
    ChartAscentsByGradeComponent,
    ChartAscentsByStyleComponent,
    FormsModule,
    NgTemplateOutlet,
    SectionHeaderSkeletonComponent,
    TranslatePipe,
    TuiAvatar,
    TuiRating,
    TuiSkeleton,
  ],
  template: `
    <!-- Left Column: Route Details & Charts -->
    <div class="flex flex-col w-full lg:flex-1 min-w-0">
      <div class="flex flex-col gap-4 w-full min-w-0 px-4 lg:px-0 lg:pr-4 pb-6">
        <!-- Section Header: Breadcrumb + Title + Grade badge + header actions -->
        <app-section-header-skeleton
          [breadcrumbCount]="isIndoor() ? 2 : 3"
          [showLike]="!isIndoor()"
          [showTitleBadge]="true"
        />

        <!-- Chart and Stats Grid -->
        <div
          class="grid grid-cols-1 lg:grid-cols-2 gap-6"
          [class.mt-2]="!isIndoor()"
          [class.mt-6]="isIndoor()"
        >
          <!-- Charts -->
          <div class="flex flex-col gap-6 items-center w-full">
            <div class="flex flex-col gap-4 items-center justify-center w-full">
              <app-chart-ascents-by-grade
                [ascents]="[]"
                gradeLabel=""
                [loading]="true"
                class="w-full"
              />
              <app-chart-ascents-by-style [loading]="true" class="w-full" />
            </div>
          </div>

          <!-- Stats & Actions -->
          <div class="flex flex-col gap-6" [class.justify-center]="isIndoor()">
            <div class="flex flex-wrap justify-around gap-6">
              @if (!isIndoor()) {
                <!-- Height -->
                <div class="flex flex-col items-center">
                  <span
                    class="text-xs uppercase opacity-60 font-semibold tracking-wider mb-2"
                  >
                    {{ 'height' | translate }}
                  </span>
                  <div class="flex items-center gap-2">
                    <span
                      [tuiAvatar]="'@tui.arrow-up-right'"
                      size="s"
                      appearance="secondary"
                    ></span>
                    <span
                      [tuiSkeleton]="true"
                      class="inline-block h-7 w-12 rounded-full"
                    ></span>
                  </div>
                </div>
              }

              <!-- Climbing Kind -->
              <div class="flex flex-col items-center">
                <span
                  class="text-xs uppercase opacity-60 font-semibold tracking-wider mb-2"
                >
                  {{ 'climbing_kind' | translate }}
                </span>
                <div class="flex items-center gap-2">
                  <span
                    [tuiAvatar]="'@tui.mountain'"
                    size="s"
                    appearance="secondary"
                  ></span>
                  <span
                    [tuiSkeleton]="true"
                    class="inline-block h-7 w-24 rounded-full"
                  ></span>
                </div>
              </div>

              @if (!isIndoor()) {
                <!-- Rating -->
                <div class="flex flex-col items-center">
                  <span
                    class="text-xs uppercase opacity-60 font-semibold tracking-wider mb-2"
                  >
                    {{ 'rating' | translate }}
                  </span>
                  <div class="flex items-center gap-2">
                    <tui-rating
                      [max]="5"
                      [ngModel]="0"
                      [readOnly]="true"
                      [style.font-size.rem]="1.5"
                    />
                    <span
                      [tuiSkeleton]="true"
                      class="inline-block h-7 w-9 rounded-full"
                    ></span>
                  </div>
                </div>
              } @else {
                <!-- Color -->
                <div class="flex flex-col items-center">
                  <span
                    class="text-xs uppercase opacity-60 font-semibold tracking-wider mb-2"
                  >
                    {{ 'color' | translate }}
                  </span>
                  <div class="flex items-center gap-2">
                    <span
                      [tuiSkeleton]="true"
                      class="w-5 h-5 rounded-full block shrink-0"
                    ></span>
                    <span
                      [tuiSkeleton]="true"
                      class="inline-block h-7 w-20 rounded-full"
                    ></span>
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
        @for (card of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]; track card) {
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
