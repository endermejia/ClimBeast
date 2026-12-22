import { Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { TuiIcon, type TuiKeySteps, TuiLink } from '@taiga-ui/core';
import { TuiRange } from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

import { GradeComponent } from './avatar-grade';

import {
  ClimbingKind,
  ClimbingKinds,
  GRADE_NUMBER_TO_LABEL,
  LABEL_TO_VERTICAL_LIFE,
  ORDERED_GRADE_VALUES,
} from '../../models';

import { clamp } from '../../utils';

export const DEFAULT_GRADE_RANGE_VALUES: readonly number[] =
  ORDERED_GRADE_VALUES.slice(0, -1)
    .map((label) => LABEL_TO_VERTICAL_LIFE[label])
    .filter((n): n is number => n !== undefined);

interface GradeRangeTick {
  readonly index: number;
  readonly label: string;
}

@Component({
  selector: 'app-grade-range-selector',
  imports: [
    FormsModule,
    GradeComponent,
    TranslatePipe,
    TuiIcon,
    TuiLink,
    TuiRange,
  ],
  template: `
    <div class="flex flex-col gap-2">
      @if (compact()) {
        <div class="flex items-center justify-between gap-2">
          @if (label(); as text) {
            <span class="text-xs font-medium text-(--tui-text-secondary)">{{
              text
            }}</span>
          }
          <div class="flex items-center gap-1.5">
            <app-grade [grade]="minGradeNumber()" [kind]="kind()" size="s" />
            <tui-icon icon="@tui.arrow-right" class="text-xs! opacity-50" />
            <app-grade [grade]="maxGradeNumber()" [kind]="kind()" size="s" />
          </div>
        </div>
      } @else {
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="text-xs font-medium text-(--tui-text-secondary)">{{
              'filters.gradeRange.from' | translate
            }}</span>
            <app-grade [grade]="minGradeNumber()" [kind]="kind()" size="l" />
          </div>
          <div class="flex items-center gap-2">
            <span class="text-xs font-medium text-(--tui-text-secondary)">{{
              'filters.gradeRange.to' | translate
            }}</span>
            <app-grade [grade]="maxGradeNumber()" [kind]="kind()" size="l" />
          </div>
        </div>
      }

      <tui-range
        [id]="rangeId()"
        [style.--tui-thumb-size.rem]="0.75"
        [min]="0"
        [max]="maxIndex()"
        [step]="1"
        [segments]="segments()"
        [keySteps]="keySteps()"
        [attr.aria-label]="ariaLabel() || ('grade' | translate)"
        [ngModel]="sanitizedValue()"
        [ngModelOptions]="{ standalone: true }"
        (ngModelChange)="onRangeChange($event)"
      />

      @if (showTicks()) {
        <div class="hidden sm:flex flex-wrap justify-between gap-1 px-0.5">
          @for (tick of ticks(); track tick.index) {
            <a
              tuiLink
              appearance="action-grayscale"
              role="button"
              tabindex="0"
              (click.zoneless)="onTickClick(tick.index)"
              (keydown.enter)="onTickClick(tick.index)"
              >{{ tick.label }}</a
            >
          }
        </div>
      }
    </div>
  `,
})
export class GradeRangeSelectorComponent {
  readonly grades = input<readonly number[]>(DEFAULT_GRADE_RANGE_VALUES);
  readonly value = model<[number, number]>([
    0,
    DEFAULT_GRADE_RANGE_VALUES.length - 1,
  ]);
  readonly kind = input<ClimbingKind | null | undefined>(null);
  readonly compact = input<boolean>(false);
  readonly label = input<string | null>(null);
  readonly showTicks = input<boolean>(true);
  readonly rangeId = input<string>('grade-range');
  readonly ariaLabel = input<string>('');

  protected readonly maxIndex = computed(() =>
    Math.max(this.grades().length - 1, 0),
  );

  protected readonly sanitizedValue = computed<[number, number]>(() =>
    this.sanitize(this.value()),
  );

  protected readonly minGradeNumber = computed(
    () => this.grades()[this.sanitizedValue()[0]] ?? 0,
  );

  protected readonly maxGradeNumber = computed(
    () => this.grades()[this.sanitizedValue()[1]] ?? 0,
  );

  protected readonly segments = computed(() =>
    Math.min(8, Math.max(this.maxIndex(), 1)),
  );

  protected readonly keySteps = computed<TuiKeySteps>(() => {
    const maxIdx = this.maxIndex();
    if (maxIdx <= 0) {
      return [
        [0, 0],
        [100, 0],
      ];
    }
    const segs = this.segments();
    return [
      [0, 0],
      ...Array.from({ length: segs - 1 }, (_, i) => {
        const percent = (100 / segs) * (i + 1);
        const idx = Math.round(maxIdx * (percent / 100));
        return [percent, idx] satisfies [number, number];
      }),
      [100, maxIdx],
    ];
  });

  protected readonly ticks = computed<readonly GradeRangeTick[]>(() => {
    const grades = this.grades();
    const isBoulder = this.kind() === ClimbingKinds.BOULDER;
    return this.keySteps().map(([, idx]) => {
      const gradeNum = grades[idx];
      const raw =
        gradeNum !== undefined
          ? (GRADE_NUMBER_TO_LABEL[
              gradeNum as keyof typeof GRADE_NUMBER_TO_LABEL
            ] ?? '')
          : '';
      return {
        index: idx,
        label: isBoulder ? raw.toUpperCase() : raw,
      };
    });
  });

  protected onRangeChange(next: [number, number]): void {
    this.value.set(this.sanitize(next));
  }

  protected onTickClick(targetIdx: number): void {
    const [lo, hi] = this.sanitizedValue();
    const t = clamp(targetIdx, 0, this.maxIndex());
    const moveMin = Math.abs(t - lo) <= Math.abs(t - hi);
    const next: [number, number] = moveMin ? [t, hi] : [lo, t];
    this.value.set(this.sanitize(next));
  }

  private sanitize([a, b]: [number, number]): [number, number] {
    const maxIdx = this.maxIndex();
    const lo = clamp(Math.round(a), 0, maxIdx);
    const hi = clamp(Math.round(b), 0, maxIdx);
    return [Math.min(lo, hi), Math.max(lo, hi)];
  }
}
