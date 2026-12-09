import { LowerCasePipe, PercentPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';

import { TuiHint } from '@taiga-ui/core';
import { TuiProgress, TuiSkeleton } from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

import { RouteAscentWithExtras, UserAscentStatRecord } from '../../models';

export type AscentStyleRecord =
  | RouteAscentWithExtras
  | UserAscentStatRecord
  | { type?: string | null; ascent_type?: string | null };

@Component({
  selector: 'app-chart-ascents-by-style',
  imports: [
    LowerCasePipe,
    PercentPipe,
    TranslatePipe,
    TuiHint,
    TuiProgress,
    TuiSkeleton,
  ],
  host: { class: 'block w-full min-w-0' },
  template: `
    @if (loading()) {
      <div
        class="w-full max-w-sm mx-auto select-none flex flex-col gap-2 min-w-0"
        aria-busy="true"
      >
        <div class="relative w-full overflow-hidden rounded-full">
          <label tuiProgressLabel class="w-full block">
            <progress
              [max]="1"
              size="s"
              tuiProgressBar
              [tuiSkeleton]="true"
              [value]="0"
            ></progress>
          </label>
        </div>

        <div class="flex items-center justify-between text-xs px-1">
          <div class="flex items-center gap-1.5">
            <span
              class="w-2 h-2 rounded-full shrink-0 bg-(--tui-status-negative) opacity-40"
            ></span>
            <span
              [tuiSkeleton]="true"
              class="inline-block h-4 w-7 rounded-full"
            ></span>
          </div>
          <div class="flex items-center gap-1.5">
            <span
              class="w-2 h-2 rounded-full shrink-0 bg-(--tui-status-warning) opacity-40"
            ></span>
            <span
              [tuiSkeleton]="true"
              class="inline-block h-4 w-7 rounded-full"
            ></span>
          </div>
          <div class="flex items-center gap-1.5">
            <span
              class="w-2 h-2 rounded-full shrink-0 bg-(--tui-status-positive) opacity-40"
            ></span>
            <span
              [tuiSkeleton]="true"
              class="inline-block h-4 w-7 rounded-full"
            ></span>
          </div>
        </div>
      </div>
    } @else if (effectiveTotal() > 0) {
      <div
        class="w-full max-w-sm mx-auto select-none flex flex-col gap-2 min-w-0"
      >
        <!-- Stacked Taiga UI Progress Bar with interactive hover zones -->
        <div class="relative w-full overflow-hidden rounded-full">
          <label tuiProgressLabel class="w-full block">
            <progress
              [max]="effectiveTotal()"
              size="s"
              tuiProgressBar
              [style.color]="'var(--tui-status-positive)'"
              [value]="effectiveTotal()"
            ></progress>
            <progress
              [max]="effectiveTotal()"
              size="s"
              tuiProgressBar
              [style.color]="'var(--tui-status-warning)'"
              [value]="rpPlusFlash()"
            ></progress>
            <progress
              [max]="effectiveTotal()"
              size="s"
              tuiProgressBar
              [style.color]="'var(--tui-status-negative)'"
              [value]="effectiveRp()"
            ></progress>
          </label>

          <!-- Hover Overlay across bar segments -->
          <div class="absolute inset-0 flex">
            @if (effectiveRp() > 0) {
              <div
                class="h-full cursor-pointer transition-opacity hover:opacity-80"
                [style.width.%]="rpRatio() * 100"
                [tuiHint]="
                  ('ascentTypes.rp' | translate) +
                  ': ' +
                  effectiveRp() +
                  ' ' +
                  ((effectiveRp() === 1 ? 'ascent' : 'ascents')
                    | translate
                    | lowercase) +
                  ' (' +
                  (rpRatio() | percent: '1.0-0') +
                  ')'
                "
              ></div>
            }
            @if (effectiveFlash() > 0) {
              <div
                class="h-full cursor-pointer transition-opacity hover:opacity-80"
                [style.width.%]="flashRatio() * 100"
                [tuiHint]="
                  ('ascentTypes.f' | translate) +
                  ': ' +
                  effectiveFlash() +
                  ' ' +
                  ((effectiveFlash() === 1 ? 'ascent' : 'ascents')
                    | translate
                    | lowercase) +
                  ' (' +
                  (flashRatio() | percent: '1.0-0') +
                  ')'
                "
              ></div>
            }
            @if (effectiveOs() > 0) {
              <div
                class="h-full cursor-pointer transition-opacity hover:opacity-80"
                [style.width.%]="osRatio() * 100"
                [tuiHint]="
                  ('ascentTypes.os' | translate) +
                  ': ' +
                  effectiveOs() +
                  ' ' +
                  ((effectiveOs() === 1 ? 'ascent' : 'ascents')
                    | translate
                    | lowercase) +
                  ' (' +
                  (osRatio() | percent: '1.0-0') +
                  ')'
                "
              ></div>
            }
          </div>
        </div>

        <!-- Clean Legend: Colored dots + percentages (no label text, hover shows detail) -->
        <div class="flex items-center justify-between text-xs px-1">
          <!-- Redpoint -->
          <div
            class="flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-80"
            [class.opacity-40]="effectiveRp() === 0"
            [tuiHint]="
              ('ascentTypes.rp' | translate) +
              ': ' +
              effectiveRp() +
              ' ' +
              ((effectiveRp() === 1 ? 'ascent' : 'ascents')
                | translate
                | lowercase)
            "
          >
            <span
              class="w-2 h-2 rounded-full shrink-0 bg-(--tui-status-negative)"
            ></span>
            <span class="font-bold text-(--tui-text-primary)">
              {{ rpRatio() | percent: '1.0-0' }}
            </span>
          </div>

          <!-- Flash -->
          <div
            class="flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-80"
            [class.opacity-40]="effectiveFlash() === 0"
            [tuiHint]="
              ('ascentTypes.f' | translate) +
              ': ' +
              effectiveFlash() +
              ' ' +
              ((effectiveFlash() === 1 ? 'ascent' : 'ascents')
                | translate
                | lowercase)
            "
          >
            <span
              class="w-2 h-2 rounded-full shrink-0 bg-(--tui-status-warning)"
            ></span>
            <span class="font-bold text-(--tui-text-primary)">
              {{ flashRatio() | percent: '1.0-0' }}
            </span>
          </div>

          <!-- Onsight -->
          <div
            class="flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-80"
            [class.opacity-40]="effectiveOs() === 0"
            [tuiHint]="
              ('ascentTypes.os' | translate) +
              ': ' +
              effectiveOs() +
              ' ' +
              ((effectiveOs() === 1 ? 'ascent' : 'ascents')
                | translate
                | lowercase)
            "
          >
            <span
              class="w-2 h-2 rounded-full shrink-0 bg-(--tui-status-positive)"
            ></span>
            <span class="font-bold text-(--tui-text-primary)">
              {{ osRatio() | percent: '1.0-0' }}
            </span>
          </div>
        </div>
      </div>
    }
  `,
})
export class ChartAscentsByStyleComponent {
  ascents = input<readonly AscentStyleRecord[] | null | undefined>();
  loading = input(false);
  total = input<number>();
  rpCount = input<number>();
  flashCount = input<number>();
  osCount = input<number>();

  protected readonly parsedFromAscents = computed(() => {
    const list = this.ascents();
    if (!list) return null;

    let os = 0;
    let f = 0;
    let rp = 0;

    for (const ascent of list) {
      const type =
        'type' in ascent && ascent.type
          ? ascent.type
          : 'ascent_type' in ascent
            ? ascent.ascent_type
            : null;
      if (type === 'os' || type === 'onsight') os++;
      else if (type === 'f' || type === 'flash') f++;
      else if (type === 'rp' || type === 'redpoint') rp++;
    }

    return { total: os + f + rp, os, f, rp };
  });

  protected readonly effectiveTotal = computed(() => {
    const parsed = this.parsedFromAscents();
    if (parsed) return parsed.total;
    return (
      this.total() ??
      this.effectiveRp() + this.effectiveFlash() + this.effectiveOs()
    );
  });

  protected readonly effectiveRp = computed(() => {
    const parsed = this.parsedFromAscents();
    if (parsed) return parsed.rp;
    return this.rpCount() ?? 0;
  });

  protected readonly effectiveFlash = computed(() => {
    const parsed = this.parsedFromAscents();
    if (parsed) return parsed.f;
    return this.flashCount() ?? 0;
  });

  protected readonly effectiveOs = computed(() => {
    const parsed = this.parsedFromAscents();
    if (parsed) return parsed.os;
    return this.osCount() ?? 0;
  });

  // Reactive primitive computed signals to eliminate repeated inline arithmetic in DOM template bindings
  protected readonly rpRatio = computed(() => {
    const tot = this.effectiveTotal();
    return tot > 0 ? this.effectiveRp() / tot : 0;
  });

  protected readonly flashRatio = computed(() => {
    const tot = this.effectiveTotal();
    return tot > 0 ? this.effectiveFlash() / tot : 0;
  });

  protected readonly osRatio = computed(() => {
    const tot = this.effectiveTotal();
    return tot > 0 ? this.effectiveOs() / tot : 0;
  });

  protected readonly rpPlusFlash = computed(
    () => this.effectiveRp() + this.effectiveFlash(),
  );
}
