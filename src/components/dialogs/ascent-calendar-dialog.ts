import { DatePipe, LowerCasePipe } from '@angular/common';
import { Component, computed, inject, resource, signal } from '@angular/core';

import { TuiDay, TuiBooleanHandler, TuiMonth } from '@taiga-ui/cdk';
import {
  TuiCalendar,
  TuiDialogContext,
  TuiIcon,
  TuiMarkerHandler,
  TuiScrollbar,
} from '@taiga-ui/core';
import { TuiBadge } from '@taiga-ui/kit';
import { TuiHeader } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe } from '@ngx-translate/core';

import { AscentsService } from '../../services/ascents.service';
import { LanguageService } from '../../services/language.service';

import {
  AscentType,
  UserAscentStatRecord,
  UserProfileBasicDto,
  RouteAscentWithExtras,
} from '../../models';

import { AscentCountDirective } from '../../directives/ascent-count.directive';
import { CalendarMonthPickerDirective } from '../../directives/calendar-month-picker.directive';

import { AscentCardComponent } from '../ascent/ascent-card';
import { AscentCardSkeletonComponent } from '../ascent/ascent-card-skeleton';

/** Data passed when opening the dialog. */
export interface AscentCalendarDialogData {
  userId: string;
  user?: UserProfileBasicDto;
  initialDate?: string | null;
}

/** Lightweight marker entry from the initial dates-only fetch. */
interface AscentDateMarker {
  date: string;
  type: string;
}

@Component({
  selector: 'app-ascent-calendar-dialog',
  imports: [
    AscentCardComponent,
    AscentCardSkeletonComponent,
    AscentCountDirective,
    CalendarMonthPickerDirective,
    DatePipe,
    LowerCasePipe,
    TranslatePipe,
    TuiBadge,
    TuiCalendar,
    TuiHeader,
    TuiIcon,
    TuiScrollbar,
  ],
  template: `
    <div class="flex flex-col gap-0 max-h-[85dvh] -m-4">
      <div
        class="p-2 flex flex-col items-center border-b border-(--tui-border-normal)"
      >
        <tui-calendar
          appCalendarMonthPicker
          [month]="displayedMonth()"
          [value]="selectedDay()"
          [markerHandler]="markerHandler()"
          [disabledItemHandler]="disabledItemHandler()"
          (dayClick)="onDayClick($event)"
          (monthChange)="onMonthChange($event)"
          class="max-w-full! tui-calendar-compact"
        />
      </div>

      <div class="flex-1 overflow-hidden flex flex-col">
        <header
          tuiHeader
          class="px-3 py-2 flex items-center justify-between border-b border-(--tui-border-normal)"
        >
          <span class="font-bold text-base">
            {{
              selectedDay().toLocalNativeDate()
                | date
                  : 'longDate'
                  : undefined
                  : languageService.selectedLanguage()
            }}
          </span>
          <span
            tuiBadge
            appearance="neutral"
            size="s"
            class="font-bold opacity-60"
          >
            <span [appAscentCount]="ascentsForSelectedDay().length"></span>
            {{ 'ascents' | translate | lowercase }}
          </span>
        </header>

        <tui-scrollbar class="flex-1 overflow-x-hidden!">
          <div class="flex flex-col gap-2 px-4 py-2">
            @if (monthResource.isLoading()) {
              <div class="flex flex-col gap-2" aria-busy="true">
                @for (i of [1, 2]; track i) {
                  <app-ascent-card-skeleton />
                }
              </div>
            } @else {
              @for (ascent of cardDataForSelectedDay(); track ascent.id) {
                <app-ascent-card
                  [data]="ascent"
                  [showUser]="false"
                  [showDate]="false"
                />
              } @empty {
                <div
                  class="py-16 text-center flex flex-col items-center gap-2 opacity-30"
                >
                  <tui-icon icon="@tui.calendar" class="text-5xl" />
                  <span class="font-medium">{{
                    'statistics.noData' | translate
                  }}</span>
                </div>
              }
            }
          </div>
        </tui-scrollbar>
      </div>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }
    `,
  ],
})
export class AscentCalendarDialogComponent {
  protected readonly languageService = inject(LanguageService);
  private readonly ascentsService = inject(AscentsService);
  protected readonly context =
    injectContext<TuiDialogContext<void, AscentCalendarDialogData>>();

  private readonly userId = this.context.data.userId;
  private readonly user = this.context.data.user ?? null;

  private readonly initialDay: TuiDay = (() => {
    const raw = this.context.data.initialDate;
    if (raw) {
      const parsed = new Date(raw);
      if (!Number.isNaN(parsed.getTime())) {
        return TuiDay.fromLocalNativeDate(parsed);
      }
    }
    return TuiDay.currentLocal();
  })();

  /** Current day selected by the user. */
  readonly selectedDay = signal<TuiDay>(this.initialDay);

  /** Month currently shown in the calendar widget. */
  readonly displayedMonth = signal<TuiMonth>(
    new TuiMonth(this.initialDay.year, this.initialDay.month),
  );

  /** Current month being displayed (drives monthResource). */
  private readonly currentMonth = signal<{ year: number; month: number }>({
    year: this.initialDay.year,
    month: this.initialDay.month + 1, // 1-based
  });

  // ─── Lightweight all-time dates fetch (for markers) ──────────────────────

  private readonly datesResource = resource<AscentDateMarker[], string>({
    params: () => this.userId,
    loader: ({ params: uid }) => this.ascentsService.getUserAscentDates(uid),
  });

  private readonly datesByKey = computed<Map<string, string[]>>(() => {
    const map = new Map<string, string[]>();
    for (const { date, type } of this.datesResource.value() ?? []) {
      if (!date) continue;
      const key = TuiDay.fromLocalNativeDate(new Date(date)).toString();
      const types = map.get(key) ?? [];
      types.push(type);
      map.set(key, types);
    }
    return map;
  });

  // ─── Per-month full stat fetch (for agenda cards) ────────────────────────

  readonly monthResource = resource<
    UserAscentStatRecord[],
    { year: number; month: number; userId: string }
  >({
    params: () => ({ ...this.currentMonth(), userId: this.userId }),
    loader: ({ params }) =>
      this.ascentsService.getUserAscentsByMonth(
        params.userId,
        params.year,
        params.month,
      ),
  });

  private readonly ascentsByDate = computed<
    Map<string, UserAscentStatRecord[]>
  >(() => {
    const map = new Map<string, UserAscentStatRecord[]>();
    for (const a of this.monthResource.value() ?? []) {
      if (!a.ascent_date) continue;
      const key = TuiDay.fromLocalNativeDate(
        new Date(a.ascent_date),
      ).toString();
      const list = map.get(key) ?? [];
      list.push(a);
      map.set(key, list);
    }
    return map;
  });

  readonly ascentsForSelectedDay = computed<UserAscentStatRecord[]>(
    () => this.ascentsByDate().get(this.selectedDay().toString()) ?? [],
  );

  // ─── Map stat records → RouteAscentWithExtras for ascent-card ────────────

  /** Local display-only shape: only the fields ascent-card actually needs. */
  private buildCardItem(a: UserAscentStatRecord): RouteAscentWithExtras {
    const item: Pick<
      RouteAscentWithExtras,
      | 'id'
      | 'date'
      | 'type'
      | 'grade'
      | 'attempts'
      | 'private_ascent'
      | 'user_id'
      | 'user'
      | 'route'
    > &
      Partial<RouteAscentWithExtras> = {
      id: a.id,
      date: a.ascent_date,
      type: a.ascent_type as AscentType,
      grade: a.ascent_grade,
      attempts: a.attempts,
      private_ascent: a.private_ascent,
      user_id: this.user?.id ?? '',
      user: this.user ?? undefined,
      route: {
        id: 0,
        grade: a.route_grade,
        name: a.route_name,
        slug: a.route_slug,
        liked: false,
        project: false,
        crag_slug: a.crag_slug,
        crag_name: a.crag_name,
        area_slug: a.area_slug,
        area_name: a.area_name,
        crag: {
          id: 0,
          name: a.crag_name,
          slug: a.crag_slug,
          area: {
            id: 0,
            name: a.area_name,
            slug: a.area_slug,
          },
        },
      } as unknown as RouteAscentWithExtras['route'],
    };
    return item as unknown as RouteAscentWithExtras;
  }

  readonly cardDataForSelectedDay = computed<RouteAscentWithExtras[]>(() =>
    this.ascentsForSelectedDay().map((a) => this.buildCardItem(a)),
  );

  // ─── Calendar handlers ────────────────────────────────────────────────────

  // Both handlers are computed signals so TuiCalendar gets a new function
  // reference when datesResource loads, causing it to re-render the markers.
  readonly disabledItemHandler = computed<TuiBooleanHandler<TuiDay>>(() => {
    const map = this.datesByKey();
    return (day: TuiDay): boolean => !map.has(day.toString());
  });

  readonly markerHandler = computed<TuiMarkerHandler>(() => {
    const map = this.datesByKey();
    const colorFn = (t: string) => this.getAscentColor(t);
    return (day: TuiDay): [string] | [string, string] | [] => {
      const types = map.get(day.toString());
      if (!types?.length) return [];
      const colors = Array.from(new Set(types.map(colorFn)));
      return colors.slice(0, 2) as [string] | [string, string];
    };
  });

  onDayClick(day: TuiDay): void {
    this.selectedDay.set(day);
    // If the clicked day is in a different month, switch
    const { year, month: m1 } = this.currentMonth();
    if (day.year !== year || day.month + 1 !== m1) {
      this.displayedMonth.set(new TuiMonth(day.year, day.month));
      this.currentMonth.set({ year: day.year, month: day.month + 1 });
    }
  }

  onMonthChange(month: TuiMonth): void {
    this.displayedMonth.set(month);
    this.currentMonth.set({ year: month.year, month: month.month + 1 });
  }

  private getAscentColor(type: string): string {
    const t = (type || 'rp') as AscentType;
    return (
      this.ascentsService.ascentInfo()[t]?.background ||
      'var(--tui-status-negative)'
    );
  }
}
