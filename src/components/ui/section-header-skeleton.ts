import { Component, computed, inject, input } from '@angular/core';

import { TuiItem } from '@taiga-ui/cdk';
import { TuiBreadcrumbs, TuiSkeleton } from '@taiga-ui/kit';

import { LayoutService } from '../../services/layout.service';

const BREADCRUMB_WIDTHS = ['w-14', 'w-20', 'w-24', 'w-20'];

/**
 * Skeleton matching `app-section-header`:
 * - Top row: real `tui-breadcrumbs` (size="l") on the left + action buttons on the right
 * - Bottom row: h1 title (+ optional titleInfo badge/grade)
 */
@Component({
  selector: 'app-section-header-skeleton',
  imports: [TuiBreadcrumbs, TuiItem, TuiSkeleton],
  template: `
    <header class="flex flex-col w-full" aria-busy="true">
      <!-- Top row: Breadcrumb + Actions -->
      <div class="flex flex-wrap items-start justify-between gap-3">
        @if (breadcrumbCount() > 0) {
          <tui-breadcrumbs
            size="l"
            [itemsLimit]="
              layoutService.isMobile() && breadcrumbCount() > 1 ? 2 : 1
            "
            ngSkipHydration
          >
            @for (widthClass of breadcrumbItems(); track $index) {
              <span
                *tuiItem
                [tuiSkeleton]="true"
                class="block h-3.5 rounded-full"
                [class]="widthClass"
              ></span>
            }
          </tui-breadcrumbs>
        }

        <div class="flex flex-wrap items-center gap-2 shrink-0 ms-auto">
          @if (showLike()) {
            <div [tuiSkeleton]="true" class="h-8 w-8 rounded-full"></div>
          }
          @if (showActions()) {
            <div [tuiSkeleton]="true" class="h-8 w-8 rounded-full"></div>
          }
        </div>
      </div>

      <!-- Bottom row: Title + optional badge -->
      <div
        class="text-2xl font-bold flex gap-x-2 items-center w-full min-w-0 min-h-8"
      >
        <div
          [tuiSkeleton]="true"
          class="h-7 w-56 max-w-[65%] rounded-full"
        ></div>
        @if (showTitleBadge()) {
          <div
            [tuiSkeleton]="true"
            class="h-8 w-12 rounded-full shrink-0"
          ></div>
        }
      </div>
    </header>
  `,
  host: { class: 'block w-full min-w-0' },
})
export class SectionHeaderSkeletonComponent {
  protected readonly layoutService = inject(LayoutService);

  readonly breadcrumbCount = input(2);
  readonly showLike = input(true);
  readonly showActions = input(true);
  readonly showTitleBadge = input(false);

  protected readonly breadcrumbItems = computed(() =>
    Array.from(
      { length: this.breadcrumbCount() },
      (_, i) => BREADCRUMB_WIDTHS[i % BREADCRUMB_WIDTHS.length],
    ),
  );
}
