import { Component, computed, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';

import {
  TuiButton,
  type TuiDialogContext,
  TuiIcon,
  TuiScrollbar,
} from '@taiga-ui/core';
import { TuiRange, TuiSwitch } from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe } from '@ngx-translate/core';

import { map, startWith } from 'rxjs';

import { GradeRangeSelectorComponent } from '../ui/grade-range-selector';

import { ORDERED_GRADE_VALUES } from '../../models';

import { clamp } from '../../utils';

export interface TopoFilterDialogData {
  mode: 'indoor' | 'outdoor';
  gradeRange: [number, number];
  movesRange?: [number, number];
  maxPossibleMoves?: number;
  heightRange?: [number, number];
  maxPossibleHeight?: number;
  showClimbed: boolean;
}

export interface TopoFilterDialogResult {
  gradeRange: [number, number];
  movesRange?: [number, number];
  heightRange?: [number, number];
  showClimbed: boolean;
  cleared?: boolean;
}

@Component({
  selector: 'app-topo-filter-dialog',
  imports: [
    GradeRangeSelectorComponent,
    ReactiveFormsModule,
    TranslatePipe,
    TuiButton,
    TuiIcon,
    TuiRange,
    TuiScrollbar,
    TuiSwitch,
  ],
  template: `
    <form class="lw-form-sheet" [formGroup]="form">
      <tui-scrollbar class="lw-form-sheet-body">
        <div class="flex flex-col divide-y divide-(--tui-border-normal)/70">
          <!-- Grade Range -->
          <section class="flex flex-col gap-3 py-4 first:pt-1 last:pb-1">
            <div class="flex flex-col gap-0.5">
              <div class="flex items-center gap-2">
                <tui-icon
                  icon="@tui.trending-up"
                  class="text-base! text-(--tui-text-secondary) shrink-0"
                />
                <h3 class="m-0 text-sm font-semibold text-(--tui-text-primary)">
                  {{ 'filters.section.gradeRange.title' | translate }}
                </h3>
              </div>
              <p
                class="m-0 text-xs text-(--tui-text-secondary) leading-relaxed"
              >
                {{ 'filters.section.gradeRange.description' | translate }}
              </p>
            </div>
            <app-grade-range-selector
              rangeId="topo-grade-range"
              [value]="gradeRangeSignal()"
              (valueChange)="onGradeRangeChange($event)"
            />
          </section>

          <!-- Moves Range (indoor) / Height Range (outdoor) -->
          @if (isIndoor) {
            @if (hasMovesData) {
              <section class="flex flex-col gap-2 py-4 first:pt-1 last:pb-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-semibold text-sm">{{
                    'moves' | translate
                  }}</span>
                  <span
                    class="text-xs font-semibold px-2 py-0.5 rounded-full bg-(--tui-background-neutral-1) tabular-nums"
                  >
                    {{ selectedMinMoves() }} - {{ selectedMaxMoves() }}
                  </span>
                </div>
                <tui-range
                  id="topo-moves-range"
                  [style.--tui-thumb-size.rem]="0.75"
                  [min]="0"
                  [max]="maxPossibleMoves"
                  [step]="1"
                  [segments]="movesSegments"
                  [attr.aria-label]="'moves' | translate"
                  formControlName="movesRange"
                />
                <div
                  class="flex justify-between text-xs opacity-50 px-0.5 tabular-nums"
                >
                  <span>0</span>
                  <span>{{ maxPossibleMoves }}</span>
                </div>
              </section>
            }
          } @else {
            @if (hasHeightData) {
              <section class="flex flex-col gap-2 py-4 first:pt-1 last:pb-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-semibold text-sm">{{
                    'height' | translate
                  }}</span>
                  <span
                    class="text-xs font-semibold px-2 py-0.5 rounded-full bg-(--tui-background-neutral-1) tabular-nums"
                  >
                    {{ selectedMinHeight() }}m - {{ selectedMaxHeight() }}m
                  </span>
                </div>
                <tui-range
                  id="topo-height-range"
                  [style.--tui-thumb-size.rem]="0.75"
                  [min]="0"
                  [max]="maxPossibleHeight"
                  [step]="1"
                  [segments]="heightSegments"
                  [attr.aria-label]="'height' | translate"
                  formControlName="heightRange"
                />
                <div
                  class="flex justify-between text-xs opacity-50 px-0.5 tabular-nums"
                >
                  <span>0m</span>
                  <span>{{ maxPossibleHeight }}m</span>
                </div>
              </section>
            }
          }

          <!-- Show Climbed -->
          <section class="py-4 first:pt-1 last:pb-1">
            <div class="flex items-center justify-between gap-4">
              <label
                for="topoFilterShowClimbed"
                class="flex flex-col gap-0.5 min-w-0 cursor-pointer"
              >
                <span class="text-sm font-medium text-(--tui-text-primary)">
                  {{ 'filters.showClimbed' | translate }}
                </span>
                <span class="text-xs text-(--tui-text-secondary) leading-snug">
                  {{ 'filters.showClimbed.hint' | translate }}
                </span>
              </label>
              <input
                id="topoFilterShowClimbed"
                tuiSwitch
                type="checkbox"
                formControlName="showClimbed"
                class="shrink-0"
                autocomplete="off"
              />
            </div>
          </section>
        </div>
      </tui-scrollbar>

      <!-- Footer Buttons -->
      <div class="lw-form-sheet-footer justify-between">
        <button
          appearance="secondary"
          size="m"
          tuiButton
          type="button"
          iconStart="@tui.rotate-ccw"
          (click.zoneless)="clear()"
        >
          {{ 'clear' | translate }}
        </button>
        <button
          appearance="primary"
          size="m"
          tuiButton
          type="submit"
          iconStart="@tui.check"
        >
          {{ 'apply' | translate }}
        </button>
      </div>
    </form>
  `,
  host: { '(submit.prevent)': 'apply()' },
})
export class TopoFilterDialogComponent {
  protected readonly context =
    injectContext<
      TuiDialogContext<TopoFilterDialogResult, TopoFilterDialogData>
    >();

  protected readonly isIndoor =
    (this.context.data?.mode ?? 'indoor') === 'indoor';

  protected readonly minGradeIndex = 0;
  protected readonly maxGradeIndex = ORDERED_GRADE_VALUES.length - 2;

  protected readonly hasMovesData =
    this.isIndoor && (this.context.data?.maxPossibleMoves ?? 0) > 0;
  protected readonly maxPossibleMoves = Math.max(
    this.context.data?.maxPossibleMoves ?? 0,
    1,
  );
  protected readonly movesSegments = Math.min(
    Math.max(this.maxPossibleMoves, 1),
    10,
  );

  protected readonly hasHeightData =
    !this.isIndoor && (this.context.data?.maxPossibleHeight ?? 0) > 0;
  protected readonly maxPossibleHeight = Math.max(
    this.context.data?.maxPossibleHeight ?? 0,
    1,
  );
  protected readonly heightSegments = Math.min(
    Math.max(this.maxPossibleHeight, 1),
    10,
  );

  protected readonly form = new FormGroup({
    gradeRange: new FormControl<[number, number]>(
      this.sanitizeGradeRange(
        this.context.data?.gradeRange ?? [
          this.minGradeIndex,
          this.maxGradeIndex,
        ],
      ),
      { nonNullable: true },
    ),
    movesRange: new FormControl<[number, number]>(
      this.sanitizeRange(
        this.context.data?.movesRange ?? [0, this.maxPossibleMoves],
        this.maxPossibleMoves,
      ),
      { nonNullable: true },
    ),
    heightRange: new FormControl<[number, number]>(
      this.sanitizeRange(
        this.context.data?.heightRange ?? [0, this.maxPossibleHeight],
        this.maxPossibleHeight,
      ),
      { nonNullable: true },
    ),
    showClimbed: new FormControl<boolean>(
      this.context.data?.showClimbed ?? true,
      { nonNullable: true },
    ),
  });

  protected readonly gradeRangeSignal: Signal<[number, number]> = toSignal(
    this.form.controls.gradeRange.valueChanges.pipe(
      startWith(this.form.controls.gradeRange.value),
      map((v) =>
        this.sanitizeGradeRange(v ?? [this.minGradeIndex, this.maxGradeIndex]),
      ),
    ),
    { initialValue: this.form.controls.gradeRange.value },
  );

  protected readonly movesRangeSignal: Signal<[number, number]> = toSignal(
    this.form.controls.movesRange.valueChanges.pipe(
      startWith(this.form.controls.movesRange.value),
      map((v) =>
        this.sanitizeRange(
          v ?? [0, this.maxPossibleMoves],
          this.maxPossibleMoves,
        ),
      ),
    ),
    { initialValue: this.form.controls.movesRange.value },
  );

  protected readonly heightRangeSignal: Signal<[number, number]> = toSignal(
    this.form.controls.heightRange.valueChanges.pipe(
      startWith(this.form.controls.heightRange.value),
      map((v) =>
        this.sanitizeRange(
          v ?? [0, this.maxPossibleHeight],
          this.maxPossibleHeight,
        ),
      ),
    ),
    { initialValue: this.form.controls.heightRange.value },
  );

  protected readonly selectedMinMoves: Signal<number> = computed(
    () => this.movesRangeSignal()[0],
  );

  protected readonly selectedMaxMoves: Signal<number> = computed(
    () => this.movesRangeSignal()[1],
  );

  protected readonly selectedMinHeight: Signal<number> = computed(
    () => this.heightRangeSignal()[0],
  );

  protected readonly selectedMaxHeight: Signal<number> = computed(
    () => this.heightRangeSignal()[1],
  );

  protected onGradeRangeChange(next: [number, number]): void {
    this.form.controls.gradeRange.setValue(this.sanitizeGradeRange(next));
  }

  protected clear(): void {
    this.form.reset({
      gradeRange: [this.minGradeIndex, this.maxGradeIndex],
      movesRange: [0, this.maxPossibleMoves],
      heightRange: [0, this.maxPossibleHeight],
      showClimbed: true,
    });
    this.context.completeWith({
      gradeRange: [this.minGradeIndex, this.maxGradeIndex],
      movesRange: this.isIndoor ? [0, 100] : undefined,
      heightRange: !this.isIndoor ? [0, 1000] : undefined,
      showClimbed: true,
      cleared: true,
    });
  }

  protected apply(): void {
    this.context.completeWith({
      gradeRange: this.sanitizeGradeRange(this.form.controls.gradeRange.value),
      movesRange: this.hasMovesData
        ? this.sanitizeRange(
            this.form.controls.movesRange.value,
            this.maxPossibleMoves,
          )
        : undefined,
      heightRange: this.hasHeightData
        ? this.sanitizeRange(
            this.form.controls.heightRange.value,
            this.maxPossibleHeight,
          )
        : undefined,
      showClimbed: this.form.controls.showClimbed.value,
    });
  }

  private sanitizeGradeRange([a, b]: [number, number]): [number, number] {
    const lo = clamp(Math.round(a), this.minGradeIndex, this.maxGradeIndex);
    const hi = clamp(Math.round(b), this.minGradeIndex, this.maxGradeIndex);
    return [Math.min(lo, hi), Math.max(lo, hi)];
  }

  private sanitizeRange(
    [a, b]: [number, number],
    max: number,
  ): [number, number] {
    const lo = clamp(Math.round(a), 0, max);
    const hi = clamp(Math.round(b), 0, max);
    return [Math.min(lo, hi), Math.max(lo, hi)];
  }
}
