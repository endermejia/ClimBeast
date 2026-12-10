import { DatePipe, DecimalPipe } from '@angular/common';
import {
  Component,
  computed,
  ElementRef,
  effect,
  inject,
  input,
  signal,
  Signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';

import { TuiHint, TuiIcon, TuiScrollbar } from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

import { catchError, filter, map, of, switchMap } from 'rxjs';

import { LanguageService } from '../../services/language.service';
import { WeatherService } from '../../services/weather.service';

import { WeatherDay, WeatherHour } from '../../models';

import {
  CLIMBING_CONDITION_SCALE,
  ClimbingConditionStyle,
  ClimbingWindow,
  evaluateDailyClimbingCondition,
  evaluateHourlyClimbingCondition,
  evaluateRockDryness,
  findBestClimbingWindow,
  getClimbingConditionStyle,
  RockDrynessStyle,
} from '../../utils';

interface WeatherHourWithCondition extends WeatherHour {
  condition: ClimbingConditionStyle;
}

interface WeatherDayWithCondition extends Omit<WeatherDay, 'hourly'> {
  condition: ClimbingConditionStyle;
  rockDryness: RockDrynessStyle;
  bestWindow: ClimbingWindow | null;
  bestWindowLeftPct: number;
  bestWindowWidthPct: number;
  hourly: WeatherHourWithCondition[];
}

@Component({
  selector: 'app-weather-forecast',
  imports: [
    DatePipe,
    DecimalPipe,
    TranslatePipe,
    TuiHint,
    TuiIcon,
    TuiScrollbar,
    TuiSkeleton,
  ],
  template: `
    @if (loadFailed()) {
      <!-- Forecast could not be fetched (offline / network error) -->
      <div
        class="flex flex-col items-center justify-center gap-3 py-8 text-center"
      >
        <tui-icon icon="@tui.wifi-off" class="size-8 opacity-60" />
        <p class="text-sm opacity-70 m-0">
          {{ 'weather.unavailable' | translate }}
        </p>
      </div>
    } @else if (daysWithConditions(); as days) {
      <div class="flex flex-col gap-3.5">
        <h3
          class="text-sm font-semibold flex items-center gap-2 opacity-70 uppercase tracking-wider m-0 pr-10"
        >
          <tui-icon icon="@tui.cloud-sun" class="size-4!" />
          {{ 'weather.title' | translate }}
        </h3>

        <!-- Days Selection -->
        <tui-scrollbar
          class="pb-1"
          (touchstart)="$event.stopPropagation()"
          (touchmove)="$event.stopPropagation()"
          (touchend)="$event.stopPropagation()"
        >
          <div class="flex gap-2 px-1 pt-1 pb-3">
            @for (day of days; track day.date; let idx = $index) {
              <button
                type="button"
                (click)="selectedDayIdx.set(idx)"
                class="flex flex-col items-center gap-1 p-2.5 rounded-2xl border transition-all min-w-[68px] cursor-pointer hover:bg-(--tui-background-neutral-1-hover)"
                [class.bg-(--tui-background-neutral-1)]="
                  selectedDayIdx() === idx
                "
                [class.border-(--tui-text-primary)]="selectedDayIdx() === idx"
                [class.ring-1]="selectedDayIdx() === idx"
                [class.ring-(--tui-text-primary)]="selectedDayIdx() === idx"
                [class.shadow-xs]="selectedDayIdx() === idx"
                [class.bg-(--tui-background-base)]="selectedDayIdx() !== idx"
                [class.border-(--tui-border-normal)]="selectedDayIdx() !== idx"
                [class.opacity-75]="selectedDayIdx() !== idx"
              >
                <span
                  class="w-6 h-1 rounded-full shrink-0"
                  [class]="day.condition.barClass"
                ></span>
                <span class="text-xs opacity-70 capitalize">
                  {{
                    day.date
                      | date
                        : 'EEE'
                        : undefined
                        : languageService.selectedLanguage()
                  }}
                </span>
                <tui-icon [icon]="day.icon" class="size-7!" />
                <div class="flex flex-col items-center leading-tight">
                  <span class="font-bold text-sm">
                    {{ day.maxTemp | number: '1.0-0' }}°
                  </span>
                  <span class="text-xs opacity-60">
                    {{ day.minTemp | number: '1.0-0' }}°
                  </span>
                </div>
              </button>
            }
          </div>
        </tui-scrollbar>

        <!-- Selected Day Summary & Hourly Forecast -->
        @if (days[selectedDayIdx()]; as selectedDay) {
          @if (selectedDay.bestWindow; as window) {
            <div
              class="rounded-2xl border border-(--tui-border-normal) bg-(--tui-background-neutral-1)/40 p-3.5 flex flex-col gap-3"
            >
              <!-- Best Time to Climb Header -->
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-col">
                  <span
                    class="text-[11px] uppercase tracking-wider font-semibold opacity-65"
                  >
                    {{ 'weather.bestWindow' | translate }}
                  </span>
                  <span class="text-xl font-bold tracking-tight leading-tight">
                    @if (window.level === 'poor') {
                      {{ 'weather.noGoodWindow' | translate }}
                    } @else {
                      {{ window.startLabel }} – {{ window.endLabel }}
                    }
                  </span>
                </div>
                <span
                  class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold shrink-0"
                  [class]="window.condition.badgeClass"
                >
                  <span
                    class="w-2 h-2 rounded-full shrink-0"
                    [class]="window.condition.dotClass"
                  ></span>
                  <span>{{ window.condition.labelKey | translate }}</span>
                </span>
              </div>

              <!-- Compact 08:00 - 20:00 Timeline Bar -->
              <div class="flex flex-col gap-1.5">
                <div class="relative flex gap-0.5 h-3 w-full">
                  @for (
                    hour of selectedDay.hourly;
                    track hour.time;
                    let i = $index
                  ) {
                    <button
                      type="button"
                      class="flex-1 h-full rounded-[3px] border-0 p-0 cursor-pointer transition-opacity hover:opacity-85"
                      [class]="hour.condition.barClass"
                      [attr.aria-label]="hour.time | date: 'HH:mm'"
                      (click)="scrollToHour(i)"
                    ></button>
                  }
                  @if (
                    window.level !== 'poor' &&
                    selectedDay.bestWindowWidthPct > 0
                  ) {
                    <div
                      class="pointer-events-none absolute -inset-y-0.5 rounded-[5px] ring-2 ring-(--tui-text-primary)"
                      [style.left.%]="selectedDay.bestWindowLeftPct"
                      [style.width.%]="selectedDay.bestWindowWidthPct"
                    ></div>
                  }
                </div>

                <div
                  class="flex items-center justify-between text-[10px] opacity-60 tabular-nums"
                >
                  <span>08:00</span>
                  <span>11:00</span>
                  <span>14:00</span>
                  <span>17:00</span>
                  <span>20:00</span>
                </div>

                <div
                  class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] pt-0.5"
                >
                  @for (item of conditionScale; track item.level) {
                    <span class="inline-flex items-center gap-1 opacity-80">
                      <span
                        class="w-2 h-2 rounded-full shrink-0"
                        [class]="item.dotClass"
                      ></span>
                      <span>{{ item.labelKey | translate }}</span>
                    </span>
                  }
                  @if (window.level !== 'poor') {
                    <span class="inline-flex items-center gap-1 opacity-80">
                      <span
                        class="w-3 h-2 rounded-[2px] border border-(--tui-text-primary) shrink-0"
                      ></span>
                      <span>{{ 'weather.bestWindowLegend' | translate }}</span>
                    </span>
                  }
                </div>
              </div>

              <!-- 4 Key Condition Tiles -->
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div
                  class="rounded-xl border border-(--tui-border-normal) bg-(--tui-background-base) px-2.5 py-2 flex flex-col gap-0.5"
                >
                  <span class="text-[10px] uppercase tracking-wider opacity-60">
                    {{ 'weather.temp' | translate }}
                  </span>
                  <span class="text-sm font-bold tabular-nums">
                    {{ window.avgTemp | number: '1.0-0' }} °C
                  </span>
                </div>

                <div
                  class="rounded-xl border border-(--tui-border-normal) bg-(--tui-background-base) px-2.5 py-2 flex flex-col gap-0.5"
                >
                  <span class="text-[10px] uppercase tracking-wider opacity-60">
                    {{ 'weather.humidity' | translate }}
                  </span>
                  <span class="text-sm font-bold tabular-nums">
                    {{ window.avgHumidity | number: '1.0-0' }}%
                  </span>
                </div>

                <div
                  class="rounded-xl border border-(--tui-border-normal) bg-(--tui-background-base) px-2.5 py-2 flex flex-col gap-0.5"
                >
                  <span class="text-[10px] uppercase tracking-wider opacity-60">
                    {{ 'weather.rock' | translate }}
                  </span>
                  <span
                    class="text-sm font-bold inline-flex items-center gap-1.5"
                    [class]="selectedDay.rockDryness.textClass"
                  >
                    <span
                      class="w-2 h-2 rounded-full shrink-0"
                      [class]="selectedDay.rockDryness.dotClass"
                    ></span>
                    <span>{{
                      selectedDay.rockDryness.labelKey | translate
                    }}</span>
                  </span>
                </div>

                <div
                  class="rounded-xl border border-(--tui-border-normal) bg-(--tui-background-base) px-2.5 py-2 flex flex-col gap-0.5"
                >
                  <span class="text-[10px] uppercase tracking-wider opacity-60">
                    {{ 'weather.wind' | translate }}
                  </span>
                  <span
                    class="text-sm font-bold tabular-nums inline-flex items-center gap-1"
                  >
                    <span>{{ window.avgWind | number: '1.0-0' }} km/h</span>
                    <tui-icon
                      [icon]="window.windDirIcon"
                      class="size-3.5! opacity-70"
                    />
                  </span>
                </div>
              </div>
            </div>
          }

          <!-- Hourly Detail Strip (08:00 - 20:00) -->
          <tui-scrollbar
            #hourlyScroll
            class="pb-2"
            (touchstart)="$event.stopPropagation()"
            (touchmove)="$event.stopPropagation()"
            (touchend)="$event.stopPropagation()"
          >
            <div class="flex gap-2.5 px-1 pt-1 pb-3">
              @for (
                hour of selectedDay.hourly;
                track hour.time;
                let i = $index
              ) {
                <div
                  #hourItem
                  class="flex flex-col items-center min-w-[52px] min-h-[120px] p-1.5 rounded-xl transition-colors border hour-item select-none"
                  [class.bg-(--tui-background-neutral-1)]="
                    i === currentHourIndex()
                  "
                  [class.border-(--tui-text-primary)]="i === currentHourIndex()"
                  [class.bg-(--tui-background-base)]="i !== currentHourIndex()"
                  [class.border-(--tui-border-normal)]="
                    i !== currentHourIndex()
                  "
                >
                  <span
                    class="w-5 h-1 rounded-full shrink-0 mb-1"
                    [class]="hour.condition.barClass"
                  ></span>
                  <span class="text-[10px] opacity-60">
                    {{ hour.time | date: 'HH:mm' }}
                  </span>
                  <tui-icon [icon]="hour.icon" class="size-6!" />
                  <span class="text-xs font-medium">
                    {{ hour.temp | number: '1.0-0' }}°
                  </span>
                  <div
                    class="flex items-center gap-0.5"
                    [tuiHint]="'weather.humidity' | translate"
                  >
                    <tui-icon icon="@tui.droplet" class="size-3! opacity-70" />
                    <span class="text-[9px] opacity-70">
                      {{ hour.humidity }}%
                    </span>
                  </div>

                  @if (hour.precipProb > 0) {
                    <div
                      class="flex items-center gap-0.5"
                      [tuiHint]="'weather.precipitation' | translate"
                    >
                      <tui-icon
                        icon="@tui.cloud-rain"
                        class="size-3! text-blue-500"
                      />
                      <span class="text-[9px] text-blue-500 font-bold">
                        {{ hour.precipProb }}%
                      </span>
                    </div>
                  }

                  <div class="flex-1"></div>

                  <div
                    class="flex flex-col items-center gap-0.5"
                    [attr.aria-label]="
                      hour.windSpeed + ' km/h, ' + hour.windDir + '°'
                    "
                  >
                    <div
                      [tuiHint]="'weather.wind' | translate"
                      class="flex flex-col items-center gap-0.5"
                    >
                      <tui-icon
                        [icon]="hour.windDirIcon"
                        class="size-4! opacity-70"
                      />
                      <span class="text-[9px] opacity-70">
                        {{ hour.windSpeed | number: '1.0-0' }} km/h
                      </span>
                    </div>
                  </div>
                </div>
              }
            </div>
          </tui-scrollbar>
        }
      </div>
    } @else {
      <!-- Skeleton Loading State -->
      <div class="flex flex-col gap-3.5" aria-busy="true">
        <div class="flex items-center gap-2">
          <div [tuiSkeleton]="true" class="w-4 h-4 rounded-full"></div>
          <div [tuiSkeleton]="true" class="w-28 h-4 rounded-full"></div>
        </div>

        <!-- Days Skeleton -->
        <div class="flex gap-2 px-1 pt-1 pb-3 overflow-hidden">
          @for (i of [1, 2, 3, 4, 5, 6, 7]; track i) {
            <div
              class="flex flex-col items-center gap-1 p-2.5 rounded-2xl border border-(--tui-border-normal) min-w-[68px] bg-(--tui-background-base)"
            >
              <div [tuiSkeleton]="true" class="w-6 h-1 rounded-full"></div>
              <div
                [tuiSkeleton]="true"
                class="w-8 h-2 rounded-full opacity-70"
              ></div>
              <div [tuiSkeleton]="true" class="w-7 h-7 rounded-full"></div>
              <div class="flex flex-col items-center gap-1">
                <div [tuiSkeleton]="true" class="w-6 h-3 rounded-full"></div>
                <div
                  [tuiSkeleton]="true"
                  class="w-4 h-2 rounded-full opacity-60"
                ></div>
              </div>
            </div>
          }
        </div>

        <!-- Summary Card Skeleton -->
        <div
          class="rounded-2xl border border-(--tui-border-normal) p-3.5 flex flex-col gap-3"
        >
          <div class="flex items-center justify-between">
            <div class="flex flex-col gap-1.5">
              <div [tuiSkeleton]="true" class="w-24 h-2.5 rounded-full"></div>
              <div [tuiSkeleton]="true" class="w-32 h-5 rounded-full"></div>
            </div>
            <div [tuiSkeleton]="true" class="w-20 h-6 rounded-full"></div>
          </div>
          <div [tuiSkeleton]="true" class="w-full h-3 rounded-md"></div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            @for (k of [1, 2, 3, 4]; track k) {
              <div
                class="rounded-xl border border-(--tui-border-normal) px-2.5 py-2 flex flex-col gap-1.5"
              >
                <div [tuiSkeleton]="true" class="w-12 h-2 rounded-full"></div>
                <div [tuiSkeleton]="true" class="w-14 h-4 rounded-full"></div>
              </div>
            }
          </div>
        </div>

        <!-- Hourly Skeleton -->
        <div class="flex gap-2.5 px-1 pt-1 pb-3 overflow-hidden">
          @for (i of hoursSkeleton; track i) {
            <div
              class="flex flex-col items-center min-w-[52px] min-h-[120px] p-1.5 gap-1"
            >
              <div [tuiSkeleton]="true" class="w-5 h-1 rounded-full"></div>
              <div
                [tuiSkeleton]="true"
                class="w-6 h-2 rounded-full opacity-60"
              ></div>
              <div [tuiSkeleton]="true" class="w-6 h-6 rounded-full"></div>
              <div [tuiSkeleton]="true" class="w-4 h-3 rounded-full"></div>
              <div class="flex-1"></div>
              <div
                [tuiSkeleton]="true"
                class="w-8 h-2 rounded-full opacity-70"
              ></div>
            </div>
          }
        </div>
      </div>
    }
  `,
})
export class WeatherForecastComponent {
  private readonly weatherService = inject(WeatherService);
  protected readonly languageService = inject(LanguageService);
  protected readonly selectedDayIdx = signal(0);
  protected readonly hoursSkeleton = Array.from({ length: 13 }, (_, i) => i);
  protected readonly conditionScale = CLIMBING_CONDITION_SCALE;

  protected readonly hourlyScroll: Signal<ElementRef<HTMLElement> | undefined> =
    viewChild('hourlyScroll', { read: ElementRef });
  private readonly hourItems =
    viewChildren<ElementRef<HTMLElement>>('hourItem');

  coords = input.required<{ lat: number; lng: number }>();

  private readonly forecastResult = toSignal(
    toObservable(this.coords).pipe(
      filter((c) => !!c.lat && !!c.lng),
      switchMap((c) =>
        this.weatherService.getForecast(c.lat, c.lng).pipe(
          map((days): { days: WeatherDay[]; ok: boolean } => ({
            days,
            ok: true,
          })),
          // Offline / network failure: degrade instead of erroring, so the
          // dialog shows an "unavailable" message rather than an endless
          // skeleton (a toSignal error would also throw on read).
          catchError(() =>
            of({ days: [] as WeatherDay[], ok: false } as const),
          ),
        ),
      ),
    ),
  );

  /** Days of the forecast, or null while nothing has loaded yet. */
  readonly weather = computed(() => this.forecastResult()?.days ?? null);

  /** Forecast days enriched with fanatic climbing condition ratings, best 3h window & rock dryness. */
  protected readonly daysWithConditions = computed<
    WeatherDayWithCondition[] | null
  >(() => {
    const days = this.weather();
    if (!days) return null;

    return days.map((day) => {
      const daytimeHours = (day.hourly ?? []).filter((hour) => {
        const h = hour.time.getHours();
        return h >= 8 && h <= 20;
      });
      const bestWindow = findBestClimbingWindow(daytimeHours);
      const count = daytimeHours.length;
      const bestWindowLeftPct =
        bestWindow && count > 0 ? (bestWindow.startIdx / count) * 100 : 0;
      const bestWindowWidthPct =
        bestWindow && count > 0
          ? ((bestWindow.endIdx - bestWindow.startIdx + 1) / count) * 100
          : 0;

      return {
        ...day,
        condition: getClimbingConditionStyle(
          evaluateDailyClimbingCondition(day),
        ),
        rockDryness: evaluateRockDryness(day),
        bestWindow,
        bestWindowLeftPct,
        bestWindowWidthPct,
        hourly: daytimeHours.map((hour) => ({
          ...hour,
          condition: getClimbingConditionStyle(
            evaluateHourlyClimbingCondition(hour),
          ),
        })),
      };
    });
  });

  /** True when the last forecast request failed (e.g. offline). */
  protected readonly loadFailed = computed(
    () => this.forecastResult()?.ok === false,
  );

  /** Index of the current hour within the selected day's hourly forecast, or -1 if not today/out of range. */
  protected readonly currentHourIndex = computed<number>(() => {
    const days = this.daysWithConditions();
    const dayIdx = this.selectedDayIdx();
    const currentDay = days?.[dayIdx];
    if (!currentDay || !currentDay.hourly) return -1;

    const now = new Date();
    return currentDay.hourly.findIndex(
      (h) =>
        h.time.getHours() === now.getHours() &&
        h.time.getDate() === now.getDate() &&
        h.time.getMonth() === now.getMonth() &&
        h.time.getFullYear() === now.getFullYear(),
    );
  });

  constructor() {
    effect(() => {
      this.weather();
      this.selectedDayIdx();

      untracked(() => {
        setTimeout(() => {
          const currentIdx = this.currentHourIndex();
          if (currentIdx !== -1) {
            this.scrollToHour(currentIdx);
          } else {
            const best =
              this.daysWithConditions()?.[this.selectedDayIdx()]?.bestWindow;
            if (best) {
              this.scrollToHour(best.startIdx);
            } else {
              const el = this.hourlyScroll()?.nativeElement;
              if (el) {
                el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
              }
            }
          }
        }, 0);
      });
    });
  }

  protected scrollToHour(index: number): void {
    const el = this.hourlyScroll()?.nativeElement;
    const target = this.hourItems()[index]?.nativeElement;
    if (!el || !target) return;

    const elRect = el.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const scrollOffset =
      targetRect.left - elRect.left - elRect.width / 2 + targetRect.width / 2;
    el.scrollLeft += scrollOffset;
  }
}
