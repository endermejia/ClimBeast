import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  TuiSortDirection,
  TuiTable,
  TuiTableTbody,
  TuiTableThGroup,
  TuiTableTh,
  TuiTableTr,
  TuiTableTd,
  TuiTableHead,
  TuiTableCell,
} from '@taiga-ui/addon-table';
import type { TuiTableSortChange } from '@taiga-ui/addon-table';
import type { TuiComparator } from '@taiga-ui/addon-table/types';
import { TuiButton, TuiHint, TuiScrollbar } from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { AscentsService } from '../../services/ascents.service';
import { RoutesService } from '../../services/routes.service';

import { type TopoRouteWithRoute } from '../../models';

import { TableSorterPipe } from '../../pipes';

import { ButtonAscentTypeComponent } from '../ascent/button-ascent-type';
import { PaywallComponent } from '../paywall/paywall';
import { RouteAscentActionMenuComponent } from '../route/route-ascent-action-menu';
import { GradeComponent } from '../ui/avatar-grade';
import { EmptyStateComponent } from '../ui/empty-state';
import { FootRuleHintComponent } from './foot-rule-hint';
import type { TopoRouteRow } from './topo.types';

@Component({
  selector: 'app-topo-routes-table',
  host: {
    class: 'flex flex-col w-full h-full min-w-0 min-h-0 overflow-hidden',
  },
  styles: `
    :host {
      isolation: isolate;
      z-index: 0;
    }
    :host tui-scrollbar {
      overflow-x: hidden !important;
    }
    :host tui-scrollbar ::ng-deep > .t-content {
      min-inline-size: 0 !important;
      max-inline-size: 100% !important;
      overflow-x: clip !important;
    }
    thead[tuiThead] th {
      position: sticky;
      top: 0;
      z-index: 30;
      background: var(--tui-background-base);
    }
    thead[tuiThead] th ::ng-deep .t-sort {
      max-width: 100%;
      min-width: 0;
    }
    @media (max-width: 767.98px) {
      table[tuiTable] {
        border-inline: none;
        border-radius: 0;
      }
      table[tuiTable] th[tuiTh],
      table[tuiTable] td[tuiTd] {
        border-inline: none;
        border-radius: 0;
      }
      table[tuiTable] th[tuiTh]:first-child,
      table[tuiTable] td[tuiTd]:first-child {
        padding-inline-start: 0.75rem;
      }
      table[tuiTable] th[tuiTh]:last-child,
      table[tuiTable] td[tuiTd]:last-child {
        padding-inline-end: 0.75rem;
      }
      table[tuiTable] th[data-col='grade'],
      table[tuiTable] td[data-col='grade'] {
        padding-inline: 0.375rem;
      }
      table[tuiTable] th[data-col='grade']:first-child,
      table[tuiTable] td[data-col='grade']:first-child {
        padding-inline-start: 0.75rem;
        padding-inline-end: 0.375rem;
      }
      table[tuiTable] th[data-col='actions']:last-child,
      table[tuiTable] td[data-col='actions']:last-child {
        padding-inline-start: 0.25rem;
        padding-inline-end: 0.75rem;
      }
    }
  `,
  imports: [
    ButtonAscentTypeComponent,
    EmptyStateComponent,
    FootRuleHintComponent,
    GradeComponent,
    PaywallComponent,
    RouteAscentActionMenuComponent,
    RouterLink,
    TableSorterPipe,
    TranslatePipe,
    TuiButton,
    TuiHint,
    TuiScrollbar,
    TuiSkeleton,
    TuiTable,
    TuiTableTbody,
    TuiTableThGroup,
    TuiTableTh,
    TuiTableTr,
    TuiTableTd,
    TuiTableHead,
    TuiTableCell,
  ],
  template: `
    <div
      class="w-full h-full min-w-0 min-h-0 overflow-hidden focus:outline-none"
      tabindex="0"
      (keydown)="onTableKeyDown($event)"
    >
      <tui-scrollbar #scrollbar class="w-full h-full min-h-0 min-w-0">
        @if (hasAccess()) {
          @let sortedData = sortedTableData();
          @let visibleCols = visibleColumns();
          @let mobile = isMobile();
          @if (loading() || sortedData.length > 0) {
            <div class="w-full min-w-0 max-w-full overflow-x-clip md:pr-3">
              <table
                tuiTable
                [size]="mobile ? 's' : 'm'"
                class="w-full table-fixed"
                [columns]="visibleCols"
                [direction]="direction()"
                [sorter]="sorter()"
                (sortChange)="onSortChange($event)"
              >
                <thead tuiThead>
                  <tr tuiThGroup>
                    @for (col of visibleCols; track col) {
                      <th
                        *tuiHead="col"
                        tuiTh
                        [attr.data-col]="col"
                        [sorter]="col | tableSorter"
                        [class.text-center]="
                          col === 'actions' || col === 'index'
                        "
                        [class.w-12!]="col === 'index'"
                        [class.w-13!]="col === 'actions' && mobile"
                        [class.w-16!]="col === 'actions' && !mobile"
                        [class.w-18!]="col === 'grade' && mobile"
                        [class.w-20!]="col === 'grade' && !mobile"
                      >
                        <div
                          class="flex items-center gap-1 w-full min-w-0"
                          [class.justify-center]="
                            col === 'actions' || col === 'index'
                          "
                        >
                          @switch (col) {
                            @case ('index') {
                              #
                            }
                            @case ('name') {
                              {{ 'routes.name' | translate }}
                            }
                            @case ('grade') {
                              <span class="whitespace-nowrap shrink-0">{{
                                'gradeShort' | translate
                              }}</span>
                            }
                            @case ('height') {
                              {{ 'routes.height' | translate }}
                            }
                            @case ('moves') {
                              {{ 'movesShort' | translate }}
                            }
                          }
                        </div>
                      </th>
                    }
                  </tr>
                </thead>
                <tbody tuiTbody [attr.aria-busy]="loading() || null">
                  @if (loading()) {
                    @for (rowIdx of skeletonRowItems(); track rowIdx) {
                      <tr tuiTr>
                        @for (col of visibleCols; track col) {
                          <td *tuiCell="col" tuiTd [attr.data-col]="col">
                            @switch (col) {
                              @case ('index') {
                                <div
                                  [tuiSkeleton]="true"
                                  class="h-4 w-5 rounded-full mx-auto"
                                ></div>
                              }
                              @case ('grade') {
                                <div
                                  [tuiSkeleton]="true"
                                  class="h-6 w-10 rounded-full"
                                ></div>
                              }
                              @case ('actions') {
                                <div class="flex justify-center">
                                  <button
                                    tuiIconButton
                                    type="button"
                                    tabindex="-1"
                                    aria-hidden="true"
                                    [size]="mobile ? 's' : 'm'"
                                    [tuiSkeleton]="true"
                                    class="pointer-events-none"
                                  >
                                    &nbsp;
                                  </button>
                                </div>
                              }
                              @default {
                                <div
                                  [tuiSkeleton]="true"
                                  class="h-4 w-3/4 max-w-44 rounded-full"
                                ></div>
                              }
                            }
                          </td>
                        }
                      </tr>
                    }
                  } @else {
                    @for (
                      item of sortedData;
                      track item._ref.topo_id + '-' + item._ref.route_id;
                      let i = $index
                    ) {
                      @let bgSubtle =
                        ascentInfo()[
                          item._ref.route.own_ascent?.type || 'default'
                        ]?.backgroundSubtle;
                      @let rowBg =
                        item.climbed
                          ? bgSubtle && bgSubtle !== 'transparent'
                            ? bgSubtle
                            : 'var(--tui-status-positive-pale)'
                          : item.project
                            ? 'var(--tui-status-info-pale)'
                            : '';
                      @let isSelected =
                        item._ref.route_id === selectedRouteId();
                      <tr
                        #routeRow
                        tuiTr
                        [id]="
                          'route-row-' +
                          item._ref.topo_id +
                          '-' +
                          item._ref.route_id
                        "
                        [class.outline-2]="isSelected"
                        [class.outline-[var(--tui-border-focus)]]="isSelected"
                        [class.-outline-offset-1]="isSelected"
                        [style.background]="rowBg"
                        [style.--row-bg]="rowBg || null"
                        class="group cursor-pointer"
                        (mouseenter)="
                          hoveredRouteIdChange.emit(item._ref.route_id)
                        "
                        (mouseleave)="hoveredRouteIdChange.emit(null)"
                        (click)="selectRoute(item._ref.route_id)"
                      >
                        @for (col of visibleCols; track col) {
                          <td
                            *tuiCell="col"
                            tuiTd
                            [attr.data-col]="col"
                            [class.text-right]="col === 'actions'"
                          >
                            @switch (col) {
                              @case ('index') {
                                <div tuiCell size="m" class="justify-center">
                                  {{ item.index + 1 }}
                                </div>
                              }
                              @case ('name') {
                                <div
                                  tuiCell
                                  size="m"
                                  class="h-full min-w-0 w-full"
                                >
                                  <div
                                    class="flex flex-col min-w-0 w-full flex-1"
                                  >
                                    <div
                                      class="flex items-center gap-x-1.5 min-w-0 max-w-full"
                                    >
                                      <span
                                        class="font-bold! text-base text-left min-w-0 max-w-full"
                                        [class.truncate]="mobile"
                                        [class.break-words]="!mobile"
                                      >
                                        {{ item.name }}
                                      </span>
                                      @if (isSelected) {
                                        <a
                                          tuiIconButton
                                          [routerLink]="item.link"
                                          iconStart="@tui.arrow-up-right"
                                          appearance="flat-grayscale"
                                          size="xs"
                                          [tuiHint]="'view' | translate"
                                          (click.zoneless)="
                                            $event.stopPropagation()
                                          "
                                        >
                                          {{ 'view' | translate }}
                                        </a>
                                      }
                                    </div>
                                    @let showHeight =
                                      !visibleCols.includes('height') &&
                                      !!item.height;
                                    @let showMoves =
                                      !visibleCols.includes('moves') &&
                                      isIndoor() &&
                                      item.moves !== undefined;
                                    @let showCrag =
                                      hasMultipleCrags() &&
                                      !!item._ref.route.crag_name;
                                    @if (
                                      showCrag ||
                                      showHeight ||
                                      showMoves ||
                                      (isIndoor() && item._ref.path)
                                    ) {
                                      <div
                                        class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs opacity-75 mt-0.5 min-w-0"
                                      >
                                        @if (showCrag) {
                                          <span class="truncate">{{
                                            item._ref.route.crag_name
                                          }}</span>
                                        }
                                        @if (
                                          showCrag && (showHeight || showMoves)
                                        ) {
                                          <span class="opacity-50">·</span>
                                        }
                                        @if (showHeight) {
                                          <span>{{ item.height }}m</span>
                                        }
                                        @if (showHeight && showMoves) {
                                          <span class="opacity-50">·</span>
                                        }
                                        @if (showMoves) {
                                          <span
                                            >{{ item.moves }}
                                            {{ 'moves' | translate }}</span
                                          >
                                        }
                                        @if (isIndoor()) {
                                          <app-foot-rule-hint
                                            [path]="item._ref.path"
                                            [metadata]="
                                              item._ref.route.generated_metadata
                                            "
                                          />
                                        }
                                      </div>
                                    }
                                  </div>
                                </div>
                              }
                              @case ('grade') {
                                <div tuiCell size="m">
                                  <app-grade
                                    [grade]="item.grade"
                                    [kind]="item._ref.route.climbing_kind"
                                  />
                                </div>
                              }
                              @case ('height') {
                                <div tuiCell size="m" class="justify-center">
                                  {{ item.height ? item.height + 'm' : '-' }}
                                </div>
                              }
                              @case ('moves') {
                                <div tuiCell size="m" class="justify-center">
                                  {{ item.moves ?? '-' }}
                                </div>
                              }
                              @case ('actions') {
                                <div
                                  tuiCell
                                  size="m"
                                  class="flex items-center justify-end gap-1 shrink-0 whitespace-nowrap"
                                >
                                  @let ownAscent = item._ref.route.own_ascent;
                                  @let isAttemptProject =
                                    ownAscent?.type === 'attempt' &&
                                    item.project;
                                  @let showAscentBtn =
                                    ownAscent && !isAttemptProject;
                                  @if (showAscentBtn) {
                                    <app-button-ascent-type
                                      [size]="mobile ? 's' : 'm'"
                                      [type]="ownAscent!.type"
                                      [active]="true"
                                      class="cursor-pointer"
                                      [tuiHint]="'ascent.view' | translate"
                                      (click.zoneless)="
                                        onViewAscent(ownAscent!);
                                        $event.stopPropagation()
                                      "
                                    />
                                  } @else if (isIndoor()) {
                                    <button
                                      tuiIconButton
                                      type="button"
                                      [size]="mobile ? 's' : 'm'"
                                      appearance="neutral"
                                      iconStart="@tui.circle-plus"
                                      [tuiHint]="'ascent.new' | translate"
                                      (click.zoneless)="
                                        onLogAscent(item._ref);
                                        $event.stopPropagation()
                                      "
                                    >
                                      {{ 'ascent.new' | translate }}
                                    </button>
                                  } @else {
                                    <app-route-ascent-action-menu
                                      [size]="mobile ? 's' : 'm'"
                                      [isAttemptProject]="!!isAttemptProject"
                                      [isProject]="!!item.project"
                                      [hasOwnAscent]="!!ownAscent"
                                      [canToggleProject]="true"
                                      [open]="
                                        openActionId() === item._ref.route_id
                                      "
                                      (openChange)="
                                        openActionId.set(
                                          $event ? item._ref.route_id : null
                                        )
                                      "
                                      (viewAscent)="onViewAscent(ownAscent!)"
                                      (logAscent)="onLogAscent(item._ref)"
                                      (toggleProject)="onToggleProject(item)"
                                    />
                                  }
                                </div>
                              }
                            }
                          </td>
                        }
                      </tr>
                    }
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <app-empty-state icon="@tui.route" />
          }
        } @else {
          <div class="flex h-full items-center justify-center p-4">
            <app-paywall
              [areaId]="areaId()"
              [price]="areaPrice()"
              [hideTitle]="true"
            />
          </div>
        }
      </tui-scrollbar>
    </div>
  `,
})
export class TopoRoutesTableComponent {
  private readonly ascentsService = inject(AscentsService);
  private readonly routesService = inject(RoutesService);

  protected readonly ascentInfo = this.ascentsService.ascentInfo;

  sortedTableData = input.required<TopoRouteRow[]>();
  loading = input(false);
  skeletonRows = input(10);
  columns = input.required<string[]>();

  protected readonly skeletonRowItems = computed(() =>
    Array.from({ length: this.skeletonRows() }, (_, i) => i),
  );
  isMobile = input(false);
  selectedRouteId = input<string | number | null>(null);
  hasAccess = input(false);
  isIndoor = input(false);
  direction = input<TuiSortDirection>(TuiSortDirection.Asc);
  sorter = input.required<TuiComparator<TopoRouteRow>>();
  topoId = input.required<string | number>();
  areaId = input(0);
  areaPrice = input(0);

  protected readonly openActionId = signal<string | number | null>(null);
  protected readonly visibleColumns = computed(() =>
    this.columns().filter((c) => c !== 'height' && c !== 'moves'),
  );
  protected readonly hasMultipleCrags = computed(() => {
    if (this.isIndoor()) return false;
    const cragIds = new Set<number>();
    for (const row of this.sortedTableData()) {
      const cid = row._ref.route.crag_id;
      if (cid !== undefined) {
        cragIds.add(cid);
        if (cragIds.size > 1) return true;
      }
    }
    return false;
  });

  private readonly scrollbar = viewChild('scrollbar', {
    read: ElementRef<HTMLElement>,
  });

  selectedRouteIdChange = output<string | number | null>();
  hoveredRouteIdChange = output<string | number | null>();
  sortChange = output<TuiTableSortChange<TopoRouteRow>>();

  constructor() {
    effect(() => {
      const routeId = this.selectedRouteId();
      if (!routeId) return;
      queueMicrotask(() => {
        const row = document.getElementById(
          `route-row-${this.topoId()}-${routeId}`,
        );
        if (!row) return;
        const scrollbarEl = this.scrollbar()?.nativeElement;
        if (scrollbarEl) {
          const rowRect = row.getBoundingClientRect();
          const containerRect = scrollbarEl.getBoundingClientRect();
          const targetTop =
            scrollbarEl.scrollTop +
            (rowRect.top - containerRect.top) -
            containerRect.height / 2 +
            rowRect.height / 2;
          scrollbarEl.scrollTo?.({ top: targetTop, behavior: 'smooth' });
        } else {
          row.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
      });
    });
  }

  protected selectRoute(routeId: string | number): void {
    const isCurrent =
      this.selectedRouteId() === routeId ||
      String(this.selectedRouteId()) === String(routeId);
    if (isCurrent && this.isIndoor()) return;
    this.selectedRouteIdChange.emit(isCurrent ? null : routeId);
  }

  protected onSortChange(event: TuiTableSortChange<TopoRouteRow>): void {
    this.sortChange.emit(event);
  }

  protected onLogAscent(tr: TopoRouteWithRoute): void {
    void firstValueFrom(
      this.ascentsService.openAscentForm({
        routeId: tr.route.id,
        routeName: tr.route.name,
        grade: tr.route.grade,
        climbingKind: tr.route.climbing_kind,
        isIndoor: this.isIndoor(),
      }),
      { defaultValue: undefined },
    );
  }

  protected onViewAscent(
    ascent: NonNullable<TopoRouteRow['_ref']['route']['own_ascent']>,
  ): void {
    this.ascentsService.viewAscent(ascent.id);
  }

  protected async onToggleProject(item: TopoRouteRow): Promise<void> {
    const routeToSync = {
      ...item._ref.route,
      id: item._ref.route.id as number,
      project: !!item._ref.route.project,
    };
    await this.routesService.toggleRouteProject(
      item._ref.route_id as number,
      routeToSync,
    );
  }

  protected onTableKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable
    )
      return;
    if (['ArrowUp', 'ArrowDown'].includes(event.key)) {
      const data = this.sortedTableData();
      if (data.length === 0) return;
      const step = event.key === 'ArrowUp' ? -1 : 1;
      const currentId = this.selectedRouteId();
      let nextIndex = 0;
      if (currentId) {
        const currentIndex = data.findIndex(
          (item) =>
            item?._ref?.route_id === currentId ||
            String(item?._ref?.route_id) === String(currentId),
        );
        if (currentIndex !== -1) {
          nextIndex = (currentIndex + step + data.length) % data.length;
        }
      }
      const nextItem = data[nextIndex];
      if (nextItem?._ref) {
        this.selectedRouteIdChange.emit(nextItem._ref.route_id);
        event.preventDefault();
      }
    }
  }
}
