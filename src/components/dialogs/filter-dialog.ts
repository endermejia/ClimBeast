import {
  Component,
  computed,
  effect,
  inject,
  signal,
  Signal,
  WritableSignal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
} from '@angular/forms';

import { type TuiBooleanHandler } from '@taiga-ui/cdk';
import {
  TuiButton,
  TuiCheckbox,
  type TuiDialogContext,
  TuiIcon,
  type TuiKeySteps,
  TuiLink,
  TuiScrollbar,
} from '@taiga-ui/core';
import { TuiFilter, TuiRange } from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { map, merge, startWith } from 'rxjs';

import {
  AscentType,
  AscentTypes,
  ClimbingKind,
  ClimbingKinds,
  ORDERED_GRADE_VALUES,
} from '../../models';

import { clamp } from '../../utils';

import { ClimbingKindIconComponent } from '../ui/climbing-kind-icon';

export interface FilterDialog {
  categories: number[]; // 0=Sport, 1=Boulder, 2=Multipitch
  gradeRange: [number, number]; // indices into ORDERED_GRADE_VALUES
  ascentTypes?: AscentType[]; // os, f, rp, attempt
  // Shade/sun filters (multi-selection); if empty/undefined, it doesn't filter
  selectedShade?: (
    'shade_morning' | 'shade_afternoon' | 'shade_all_day' | 'sun_all_day'
  )[];
  indoor?: boolean;
  outdoor?: boolean;
  toposOnly?: boolean;
  // Optional flags to control visibility from the caller
  showCategories?: boolean;
  showAscentTypes?: boolean;
  showShade?: boolean;
  showGradeRange?: boolean;
  showIndoorOutdoor?: boolean;
  showIndoorAscents?: boolean;
  showIndoorAscentsValue?: boolean;
  showToposOnly?: boolean;
  showClimbed?: boolean;
  showClimbedValue?: boolean;
}

interface AscentTypeFilterConfig {
  readonly type: AscentType;
  readonly labelKey: string;
  readonly icon: string;
}

const ASCENT_TYPE_CONFIGS: readonly AscentTypeFilterConfig[] = [
  { type: AscentTypes.OS, labelKey: 'ascentTypes.os', icon: '@tui.eye' },
  { type: AscentTypes.F, labelKey: 'ascentTypes.f', icon: '@tui.zap' },
  { type: AscentTypes.RP, labelKey: 'ascentTypes.rp', icon: '@tui.circle' },
  {
    type: AscentTypes.ATTEMPT,
    labelKey: 'ascentTypes.attempt',
    icon: '@tui.circle-dashed',
  },
];

interface CategoryConfig {
  readonly id: number;
  readonly kind: ClimbingKind;
  readonly labelKey: string;
}

const CATEGORY_CONFIGS: readonly CategoryConfig[] = [
  { id: 0, kind: ClimbingKinds.SPORT, labelKey: 'filters.types.sport' },
  { id: 1, kind: ClimbingKinds.BOULDER, labelKey: 'filters.types.boulder' },
  {
    id: 2,
    kind: ClimbingKinds.MULTIPITCH,
    labelKey: 'filters.types.multipitch',
  },
];

@Component({
  selector: 'app-filter-dialog',
  imports: [
    ClimbingKindIconComponent,
    FormsModule,
    ReactiveFormsModule,
    TranslatePipe,
    TuiButton,
    TuiCheckbox,
    TuiFilter,
    TuiIcon,
    TuiLink,
    TuiRange,
    TuiScrollbar,
  ],
  template: `
    <form class="lw-form-sheet" [formGroup]="form">
      <tui-scrollbar class="lw-form-sheet-body">
        <div class="flex flex-col gap-5">
          @if (showIndoorOutdoor) {
            <section>
              <tui-filter
                formControlName="indoorOutdoor"
                size="l"
                [items]="indoorOutdoorItems()"
                [disabledItemHandler]="ioDisabledHandler"
              />
            </section>
          }

          @if (showCategories) {
            <section>
              <tui-filter
                formControlName="filters"
                size="l"
                [items]="categoryIndices"
                [content]="climbingKindContent"
              />
              <ng-template #climbingKindContent let-index>
                <span class="inline-flex items-center gap-1.5">
                  <app-climbing-kind-icon
                    [kind]="categoryKinds[index]"
                    [showHint]="false"
                  />
                  <span>{{ categoryLabels()[index] }}</span>
                </span>
              </ng-template>
            </section>
          }

          @if (showAscentTypes) {
            <section>
              <tui-filter
                formControlName="ascentTypes"
                size="l"
                [items]="ascentTypeValues"
                [content]="ascentTypeContent"
              />
              <ng-template #ascentTypeContent let-type>
                <span class="inline-flex items-center gap-1.5">
                  <tui-icon [icon]="ascentTypeIcons[type]" class="text-base!" />
                  <span>{{ ascentTypeLabels()[type] }}</span>
                </span>
              </ng-template>
            </section>
          }

          @if (showGradeRange) {
            <section>
              <div class="flex flex-wrap gap-2 justify-between">
                <span class="font-medium">{{ selectedMinLabel() }}</span>
                <span class="font-medium">{{ selectedMaxLabel() }}</span>
              </div>
              <tui-range
                id="grade-range"
                [style.--tui-thumb-size.rem]="0.75"
                [min]="minIndex"
                [max]="maxIndex"
                [step]="1"
                [segments]="segments"
                [keySteps]="keySteps"
                formControlName="gradeRange"
              />

              <div class="hidden sm:flex flex-wrap gap-2 justify-between">
                @for (label of tickLabels; track label; let i = $index) {
                  <a
                    tuiLink
                    appearance="action-grayscale"
                    role="button"
                    tabindex="0"
                    (click.zoneless)="onTickClick(keySteps[i][1])"
                    (keydown.enter)="onTickClick(keySteps[i][1])"
                    >{{ label }}</a
                  >
                }
              </div>
            </section>
          }

          @if (showIndoorAscents) {
            <section class="flex flex-col gap-3">
              <label class="flex items-center gap-2">
                <input
                  tuiCheckbox
                  type="checkbox"
                  formControlName="showIndoorAscents"
                />
                <span>{{ 'indoor.showIndoorAscents' | translate }}</span>
              </label>
            </section>
          }

          @if (showToposOnly) {
            <section class="flex flex-col gap-3">
              <label class="flex items-center gap-2">
                <input
                  tuiCheckbox
                  type="checkbox"
                  formControlName="toposOnly"
                />
                <span>{{ 'filters.toposOnly' | translate }}</span>
              </label>
            </section>
          }

          @if (showClimbed) {
            <section class="flex flex-col gap-3">
              <label class="flex items-center gap-2">
                <input
                  tuiCheckbox
                  type="checkbox"
                  formControlName="showClimbed"
                />
                <span>{{ 'filters.showClimbed' | translate }}</span>
              </label>
            </section>
          }

          @if (showShade) {
            <section>
              <tui-filter
                formControlName="shade"
                size="l"
                [items]="shadeItems()"
              />
            </section>
          }
        </div>
      </tui-scrollbar>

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
  host: { '(submit.prevent)': 'submit()' },
})
export class FilterDialogComponent {
  private readonly translate = inject(TranslateService);
  protected readonly context =
    injectContext<TuiDialogContext<FilterDialog, FilterDialog>>();

  // i18n tick to recompute signals when language/translation changes
  private readonly _i18nTick: WritableSignal<number> = signal(0);

  protected readonly showCategories = this.context.data?.showCategories ?? true;
  protected readonly showAscentTypes =
    this.context.data?.showAscentTypes ?? false;
  protected readonly showShade = this.context.data?.showShade ?? true;
  protected readonly showGradeRange = this.context.data?.showGradeRange ?? true;
  protected readonly showIndoorOutdoor =
    this.context.data?.showIndoorOutdoor ?? false;
  protected readonly showIndoorAscents =
    this.context.data?.showIndoorAscents ?? false;
  protected readonly showToposOnly = this.context.data?.showToposOnly ?? false;
  protected readonly showClimbed = this.context.data?.showClimbed ?? false;

  // Category items and kinds for TuiFilter
  protected readonly categoryIndices = CATEGORY_CONFIGS.map((c) => c.id);
  protected readonly categoryKinds = CATEGORY_CONFIGS.map((c) => c.kind);
  readonly categoryLabels: Signal<readonly string[]> = computed(() => {
    // read to establish dependency
    this._i18nTick();
    return CATEGORY_CONFIGS.map((c) => this.translate.instant(c.labelKey));
  });

  // Ascent type items and icons for TuiFilter
  protected readonly ascentTypeValues: readonly AscentType[] =
    ASCENT_TYPE_CONFIGS.map((c) => c.type);
  protected readonly ascentTypeIcons: Record<string, string> =
    Object.fromEntries(ASCENT_TYPE_CONFIGS.map((c) => [c.type, c.icon]));
  readonly ascentTypeLabels: Signal<Record<string, string>> = computed(() => {
    this._i18nTick();
    return Object.fromEntries(
      ASCENT_TYPE_CONFIGS.map((c) => [
        c.type,
        this.translate.instant(c.labelKey),
      ]),
    );
  });

  // Items for shade filter (no-op for now) as a signal
  readonly shadeItems: Signal<string[]> = computed(() => {
    this._i18nTick();
    return [
      this.translate.instant('filters.shade.morning'),
      this.translate.instant('filters.shade.afternoon'),
      this.translate.instant('filters.shade.allDay'),
      this.translate.instant('filters.shade.noShade'),
    ];
  });

  readonly indoorOutdoorItems: Signal<string[]> = computed(() => {
    this._i18nTick();
    return [
      this.translate.instant('outdoor.button'),
      this.translate.instant('indoor.button'),
    ];
  });

  protected readonly ioDisabledHandler: TuiBooleanHandler<string> = (
    item: string,
  ) => {
    const selected = this.form.controls.indoorOutdoor.value ?? [];
    return selected.length === 1 && selected[0] === item;
  };

  // Reactive form for types (and shade placeholder)
  protected readonly form = new FormGroup({
    filters: new FormControl<number[]>([]),
    ascentTypes: new FormControl<AscentType[]>([]),
    shade: new FormControl<string[]>([]),
    indoorOutdoor: new FormControl<string[]>([]),
    gradeRange: new FormControl<[number, number]>([0, 0], {
      nonNullable: true,
    }),
    showIndoorAscents: new FormControl<boolean>(false, { nonNullable: true }),
    toposOnly: new FormControl<boolean>(false, { nonNullable: true }),
    showClimbed: new FormControl<boolean>(true, { nonNullable: true }),
  });

  // Bounds for indices
  protected readonly minIndex = 0;
  protected readonly maxIndex = ORDERED_GRADE_VALUES.length - 2; // exclude last item ('?') from range filter

  // Grades range state as signal (mirror of form control)
  protected readonly gradeRange: Signal<[number, number]>;

  // Key steps and tick labels for the range (more segments)
  protected readonly segments = 8; // increase visual segments for finer guidance
  protected readonly keySteps: TuiKeySteps = [
    [0, 0],
    ...Array.from({ length: this.segments - 1 }, (_, i) => {
      const percent = (100 / this.segments) * (i + 1);
      const idx = Math.round(this.maxIndex * (percent / 100));
      return [percent, idx] satisfies [number, number];
    }),
    [100, this.maxIndex],
  ];
  protected readonly tickLabels: string[] = this.keySteps.map(
    ([, idx]) => ORDERED_GRADE_VALUES[idx] ?? '',
  );

  // React to i18n changes
  private readonly langUpdateTrigger = toSignal(
    merge(
      this.translate.onLangChange,
      this.translate.onDefaultLangChange,
      this.translate.onTranslationChange,
    ),
  );

  constructor() {
    const d = this.context.data;
    if (d) {
      if (Array.isArray(d.categories)) {
        this.form.patchValue({
          filters: d.categories,
        });
      }
      if (Array.isArray(d.ascentTypes)) {
        this.form.patchValue({
          ascentTypes: d.ascentTypes,
        });
      }

      if (Array.isArray(d.selectedShade) && d.selectedShade.length) {
        const shadeNow = this.shadeItems();
        const indexByKey: Record<string, number> = {
          shade_morning: 0,
          shade_afternoon: 1,
          shade_all_day: 2,
          sun_all_day: 3,
        };
        const selectedLabels = d.selectedShade
          .map((k) => shadeNow[indexByKey[k] ?? -1])
          .filter(Boolean);
        this.form.patchValue({
          shade: selectedLabels,
          toposOnly: selectedLabels.length > 0 || (d.toposOnly ?? false),
        });
      }
      if (Array.isArray(d.gradeRange) && d.gradeRange.length === 2) {
        const sanitized = this.sanitizeRange(d.gradeRange as [number, number]);
        this.form.patchValue({ gradeRange: sanitized });
      }
      if (d.showIndoorAscentsValue !== undefined) {
        this.form.patchValue({ showIndoorAscents: d.showIndoorAscentsValue });
      }
      if (d.showClimbedValue !== undefined) {
        this.form.patchValue({ showClimbed: d.showClimbedValue });
      }
      if (
        d.toposOnly !== undefined &&
        (!d.selectedShade || !d.selectedShade.length)
      ) {
        this.form.patchValue({ toposOnly: d.toposOnly });
      }

      if (d.showIndoorOutdoor) {
        const ioNow = this.indoorOutdoorItems();
        const selectedIO: string[] = [];
        if (d.outdoor === true) selectedIO.push(ioNow[0]);
        if (d.indoor === true) selectedIO.push(ioNow[1]);
        // Default to both selected when neither is explicitly set
        if (selectedIO.length === 0) {
          selectedIO.push(ioNow[0], ioNow[1]);
        }
        this.form.patchValue({ indoorOutdoor: selectedIO });
      }
    }

    // Auto-enable toposOnly when any shade is selected
    const shadeChanges = toSignal(this.form.controls.shade.valueChanges, {
      initialValue: this.form.controls.shade.value,
    });
    const toposOnlyChanges = toSignal(
      this.form.controls.toposOnly.valueChanges,
      {
        initialValue: this.form.controls.toposOnly.value,
      },
    );

    effect(() => {
      const shade = shadeChanges();
      if (shade && shade.length > 0 && !this.form.controls.toposOnly.value) {
        this.form.controls.toposOnly.setValue(true);
      }
    });

    effect(() => {
      const topos = toposOnlyChanges();
      if (!topos && (this.form.controls.shade.value?.length ?? 0) > 0) {
        this.form.controls.shade.setValue([]);
      }
    });

    // React to i18n changes
    effect(() => {
      this.langUpdateTrigger();
      this._i18nTick.update((v) => v + 1);
    });

    const grCtrl = this.form.controls.gradeRange;
    const initial = grCtrl.value;
    const sanitizedInitial = this.sanitizeRange(initial);
    if (
      grCtrl.value[0] !== sanitizedInitial[0] ||
      grCtrl.value[1] !== sanitizedInitial[1]
    ) {
      grCtrl.setValue(sanitizedInitial, { emitEvent: false });
    }

    // React to grade range changes
    this.gradeRange = toSignal(
      grCtrl.valueChanges.pipe(
        startWith(grCtrl.value),
        map((v) => this.sanitizeRange(v ?? [this.minIndex, this.maxIndex])),
      ),
      { initialValue: sanitizedInitial },
    ) as Signal<[number, number]>;
  }

  private sanitizeRange([a, b]: [number, number]): [number, number] {
    const lo = clamp(Math.round(a), this.minIndex, this.maxIndex);
    const hi = clamp(Math.round(b), this.minIndex, this.maxIndex);
    return [Math.min(lo, hi), Math.max(lo, hi)];
  }

  protected onTickClick(targetIdx: number): void {
    const grCtrl = this.form.get('gradeRange') as FormControl<
      [number, number] | null
    >;
    const current = (grCtrl.value ?? [this.minIndex, this.maxIndex]) as [
      number,
      number,
    ];
    const [lo, hi] = current;
    const t = clamp(targetIdx, this.minIndex, this.maxIndex);
    // Move the nearest thumb to the clicked tick
    const moveMin = Math.abs(t - lo) <= Math.abs(t - hi);
    const next: [number, number] = moveMin ? [t, hi] : [lo, t];
    grCtrl.setValue(this.sanitizeRange(next));
  }

  protected readonly selectedMinLabel: Signal<string> = computed(() => {
    const [lo] = this.sanitizeRange(this.gradeRange());
    return ORDERED_GRADE_VALUES[lo] ?? '';
  });

  protected readonly selectedMaxLabel: Signal<string> = computed(() => {
    const [, hi] = this.sanitizeRange(this.gradeRange());
    return ORDERED_GRADE_VALUES[hi] ?? '';
  });

  protected submit(): void {
    const categories = this.form.value.filters ?? [];

    const selectedShadeLabels = this.form.value.shade ?? [];
    const shadeNow = this.shadeItems();
    const selectedShade: NonNullable<FilterDialog['selectedShade']> =
      selectedShadeLabels
        .map((label) => shadeNow.findIndex((s) => s === label))
        .map((idx) =>
          idx === 0
            ? 'shade_morning'
            : idx === 1
              ? 'shade_afternoon'
              : idx === 2
                ? 'shade_all_day'
                : idx === 3
                  ? 'sun_all_day'
                  : undefined,
        )
        .filter((v): v is Exclude<typeof v, undefined> => !!v);

    const selectedIO = this.form.value.indoorOutdoor ?? [];
    const ioNow = this.indoorOutdoorItems();
    const outdoor = selectedIO.includes(ioNow[0]);
    const indoor = selectedIO.includes(ioNow[1]);

    const rawGradeRange = this.sanitizeRange(
      (this.form.value.gradeRange as [number, number]) ?? [
        this.minIndex,
        this.maxIndex,
      ],
    );

    const payload: FilterDialog = {
      categories: categories.length ? categories : [],
      ascentTypes: this.form.value.ascentTypes?.length
        ? this.form.value.ascentTypes
        : [],
      gradeRange: [
        rawGradeRange[0],
        rawGradeRange[1] >= this.maxIndex
          ? ORDERED_GRADE_VALUES.length - 1
          : rawGradeRange[1],
      ],
      selectedShade,
      indoor,
      outdoor,
      toposOnly:
        (this.form.value.toposOnly ?? false) || selectedShade.length > 0,
      showCategories: this.context.data?.showCategories,
      showAscentTypes: this.context.data?.showAscentTypes,
      showShade: this.context.data?.showShade,
      showGradeRange: this.context.data?.showGradeRange,
      showIndoorOutdoor: this.context.data?.showIndoorOutdoor,
      showIndoorAscents: this.context.data?.showIndoorAscents,
      showIndoorAscentsValue: this.form.value.showIndoorAscents ?? false,
      showToposOnly: this.context.data?.showToposOnly,
      showClimbed: this.context.data?.showClimbed,
      showClimbedValue: this.form.value.showClimbed ?? true,
    };
    this.context.completeWith(payload);
  }

  protected clear(): void {
    const ioNow = this.indoorOutdoorItems();
    this.form.reset({
      filters: [],
      ascentTypes: [],
      shade: [],
      gradeRange: [this.minIndex, this.maxIndex],
      indoorOutdoor: this.showIndoorOutdoor ? [ioNow[0], ioNow[1]] : [],
      showIndoorAscents: false,
      toposOnly: false,
      showClimbed: true,
    });
    this.context.completeWith({
      categories: [],
      ascentTypes: [],
      gradeRange: [this.minIndex, ORDERED_GRADE_VALUES.length - 1],
      selectedShade: [],
      indoor: false,
      outdoor: false,
      toposOnly: false,
      showCategories: this.context.data?.showCategories,
      showAscentTypes: this.context.data?.showAscentTypes,
      showShade: this.context.data?.showShade,
      showGradeRange: this.context.data?.showGradeRange,
      showIndoorOutdoor: this.context.data?.showIndoorOutdoor,
      showIndoorAscents: this.context.data?.showIndoorAscents,
      showIndoorAscentsValue: false,
      showToposOnly: this.context.data?.showToposOnly,
      showClimbed: this.context.data?.showClimbed,
      showClimbedValue: true,
    });
  }
}
