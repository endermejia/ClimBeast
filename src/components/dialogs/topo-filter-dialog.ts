import { Component, computed, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';

import {
  TuiButton,
  TuiCheckbox,
  type TuiDialogContext,
  type TuiKeySteps,
  TuiLink,
  TuiScrollbar,
} from '@taiga-ui/core';
import { TuiRange } from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe } from '@ngx-translate/core';
import { map, startWith } from 'rxjs';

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
    ReactiveFormsModule,
    TranslatePipe,
    TuiButton,
    TuiCheckbox,
    TuiLink,
    TuiRange,
    TuiScrollbar,
  ],
  template: `
    <form class="lw-form-sheet" [formGroup]="form">
      <tui-scrollbar class="lw-form-sheet-body">
        <div class="flex flex-col gap-4">
          <!-- Grade Range -->
          <section class="flex flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <span class="font-semibold text-sm">{{
                'grade' | translate
              }}</span>
              <span
                class="text-xs font-semibold px-2 py-0.5 rounded-full bg-(--tui-background-neutral-1) tabular-nums"
              >
                {{ selectedMinGradeLabel() }} - {{ selectedMaxGradeLabel() }}
              </span>
            </div>
            <tui-range
              id="topo-grade-range"
              [style.--tui-thumb-size.rem]="0.75"
              [min]="minGradeIndex"
              [max]="maxGradeIndex"
              [step]="1"
              [segments]="gradeSegments"
              [keySteps]="gradeKeySteps"
              [attr.aria-label]="'grade' | translate"
              formControlName="gradeRange"
            />
            <div
              class="hidden sm:flex justify-between text-xs opacity-60 px-0.5 mt-0.5"
            >
              @for (label of gradeTickLabels; track label; let i = $index) {
                <a
                  tuiLink
                  appearance="action-grayscale"
                  role="button"
                  tabindex="0"
                  (click.zoneless)="onGradeTickClick(gradeKeySteps[i][1])"
                  (keydown.enter)="onGradeTickClick(gradeKeySteps[i][1])"
                  >{{ label }}</a
                >
              }
            </div>
          </section>

          <!-- Moves Range (indoor) / Height Range (outdoor) -->
          @if (isIndoor) {
            @if (hasMovesData) {
              <section
                class="flex flex-col gap-2 pt-4 border-t border-(--tui-border-normal)"
              >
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
              <section
                class="flex flex-col gap-2 pt-4 border-t border-(--tui-border-normal)"
              >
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
          <section class="pt-4 border-t border-(--tui-border-normal)">
            <label
              class="flex items-center justify-between gap-3 cursor-pointer select-none"
            >
              <span class="text-sm font-medium">
                {{ 'filters.showClimbed' | translate }}
              </span>
              <input
                tuiCheckbox
                type="checkbox"
                formControlName="showClimbed"
              />
            </label>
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
          (click.zoneless)="clear()"
        >
          {{ 'clear' | translate }}
        </button>
        <button size="m" tuiButton type="submit">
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
  protected readonly gradeSegments = 8;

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

  protected readonly gradeKeySteps: TuiKeySteps = [
    [0, 0],
    ...Array.from({ length: this.gradeSegments - 1 }, (_, i) => {
      const percent = (100 / this.gradeSegments) * (i + 1);
      const idx = Math.round(this.maxGradeIndex * (percent / 100));
      return [percent, idx] satisfies [number, number];
    }),
    [100, this.maxGradeIndex],
  ];

  protected readonly gradeTickLabels: string[] = this.gradeKeySteps.map(
    ([, idx]: [number, number]) => ORDERED_GRADE_VALUES[idx] ?? '',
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

  protected readonly selectedMinGradeLabel: Signal<string> = computed(() => {
    const [lo] = this.gradeRangeSignal();
    return ORDERED_GRADE_VALUES[lo] ?? '';
  });

  protected readonly selectedMaxGradeLabel: Signal<string> = computed(() => {
    const [, hi] = this.gradeRangeSignal();
    return ORDERED_GRADE_VALUES[hi] ?? '';
  });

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

  protected onGradeTickClick(targetIdx: number): void {
    const current = (this.form.controls.gradeRange.value ?? [
      this.minGradeIndex,
      this.maxGradeIndex,
    ]) as [number, number];
    const [lo, hi] = current;
    const t = clamp(targetIdx, this.minGradeIndex, this.maxGradeIndex);
    const moveMin = Math.abs(t - lo) <= Math.abs(t - hi);
    const next: [number, number] = moveMin ? [t, hi] : [lo, t];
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
