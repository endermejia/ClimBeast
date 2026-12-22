import { Component, computed, effect, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';

import {
  TuiButton,
  type TuiDialogContext,
  TuiIcon,
  TuiScrollbar,
} from '@taiga-ui/core';
import { TuiBadge, TuiSwitch } from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe } from '@ngx-translate/core';

import { map, startWith } from 'rxjs';

import { GradeRangeSelectorComponent } from '../ui/grade-range-selector';

import {
  AscentType,
  AscentTypes,
  CLIMBING_ICONS,
  ClimbingKind,
  ClimbingKinds,
  ORDERED_GRADE_VALUES,
} from '../../models';

import { clamp } from '../../utils';

export type ShadeFilterKey =
  'shade_morning' | 'shade_afternoon' | 'shade_all_day' | 'sun_all_day';

export interface FilterDialog {
  categories: number[]; // 0=Sport, 1=Boulder, 2=Multipitch
  gradeRange: [number, number]; // indices into ORDERED_GRADE_VALUES
  ascentTypes?: AscentType[]; // os, f, rp, attempt
  // Shade/sun filters (multi-selection); if empty/undefined, it doesn't filter
  selectedShade?: ShadeFilterKey[];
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
  readonly appearance: 'positive' | 'warning' | 'negative' | 'neutral';
}

const ASCENT_TYPE_CONFIGS: readonly AscentTypeFilterConfig[] = [
  {
    type: AscentTypes.OS,
    labelKey: 'ascentTypes.os',
    icon: '@tui.eye',
    appearance: 'positive',
  },
  {
    type: AscentTypes.F,
    labelKey: 'ascentTypes.f',
    icon: '@tui.zap',
    appearance: 'warning',
  },
  {
    type: AscentTypes.RP,
    labelKey: 'ascentTypes.rp',
    icon: '@tui.circle',
    appearance: 'negative',
  },
  {
    type: AscentTypes.ATTEMPT,
    labelKey: 'ascentTypes.attempt',
    icon: '@tui.circle-dashed',
    appearance: 'neutral',
  },
];

interface CategoryConfig {
  readonly id: number;
  readonly kind: ClimbingKind;
  readonly icon: string;
  readonly labelKey: string;
}

const CATEGORY_CONFIGS: readonly CategoryConfig[] = [
  {
    id: 0,
    kind: ClimbingKinds.SPORT,
    icon: CLIMBING_ICONS[ClimbingKinds.SPORT],
    labelKey: 'filters.types.sport',
  },
  {
    id: 1,
    kind: ClimbingKinds.BOULDER,
    icon: CLIMBING_ICONS[ClimbingKinds.BOULDER],
    labelKey: 'filters.types.boulder',
  },
  {
    id: 2,
    kind: ClimbingKinds.MULTIPITCH,
    icon: CLIMBING_ICONS[ClimbingKinds.MULTIPITCH],
    labelKey: 'filters.types.multipitch',
  },
];

interface ShadeOptionConfig {
  readonly key: ShadeFilterKey;
  readonly labelKey: string;
  readonly icon: string;
}

const SHADE_OPTION_CONFIGS: readonly ShadeOptionConfig[] = [
  {
    key: 'shade_morning',
    labelKey: 'filters.shade.morning',
    icon: '@tui.sunrise',
  },
  {
    key: 'shade_afternoon',
    labelKey: 'filters.shade.afternoon',
    icon: '@tui.sunset',
  },
  {
    key: 'shade_all_day',
    labelKey: 'filters.shade.allDay',
    icon: '@tui.cloud',
  },
  {
    key: 'sun_all_day',
    labelKey: 'filters.shade.noShade',
    icon: '@tui.sun',
  },
];

@Component({
  selector: 'app-filter-dialog',
  imports: [
    GradeRangeSelectorComponent,
    ReactiveFormsModule,
    TranslatePipe,
    TuiBadge,
    TuiButton,
    TuiIcon,
    TuiScrollbar,
    TuiSwitch,
  ],
  template: `
    <form class="lw-form-sheet" [formGroup]="form">
      <tui-scrollbar class="lw-form-sheet-body">
        <div class="flex flex-col divide-y divide-(--tui-border-normal)/70">
          <!-- Environment (Outdoor / Indoor) -->
          @if (showIndoorOutdoor) {
            <section class="flex flex-col gap-3 py-4 first:pt-1 last:pb-1">
              <div class="flex flex-col gap-0.5">
                <div class="flex items-center gap-2">
                  <tui-icon
                    icon="@tui.compass"
                    class="text-base! text-(--tui-text-secondary) shrink-0"
                  />
                  <h3
                    class="m-0 text-sm font-semibold text-(--tui-text-primary)"
                  >
                    {{ 'filters.section.environment.title' | translate }}
                  </h3>
                </div>
                <p
                  class="m-0 text-xs text-(--tui-text-secondary) leading-relaxed"
                >
                  {{ 'filters.section.environment.description' | translate }}
                </p>
              </div>
              <div class="flex flex-wrap gap-1.5">
                <button
                  tuiButton
                  type="button"
                  size="s"
                  iconStart="@tui.mountain"
                  [appearance]="outdoorSelected() ? 'primary' : 'outline'"
                  [disabled]="isOutdoorDisabled()"
                  [attr.aria-pressed]="outdoorSelected()"
                  data-environment="outdoor"
                  (click.zoneless)="toggleEnvironment('outdoor')"
                >
                  {{ 'outdoor.button' | translate }}
                </button>
                <button
                  tuiButton
                  type="button"
                  size="s"
                  iconStart="@tui.warehouse"
                  [appearance]="indoorSelected() ? 'primary' : 'outline'"
                  [disabled]="isIndoorDisabled()"
                  [attr.aria-pressed]="indoorSelected()"
                  data-environment="indoor"
                  (click.zoneless)="toggleEnvironment('indoor')"
                >
                  {{ 'indoor.button' | translate }}
                </button>
              </div>
            </section>
          }

          <!-- Climbing Disciplines / Categories -->
          @if (showCategories) {
            <section class="flex flex-col gap-3 py-4 first:pt-1 last:pb-1">
              <div class="flex flex-col gap-0.5">
                <div class="flex items-center gap-2">
                  <tui-icon
                    icon="@tui.layers"
                    class="text-base! text-(--tui-text-secondary) shrink-0"
                  />
                  <h3
                    class="m-0 text-sm font-semibold text-(--tui-text-primary)"
                  >
                    {{ 'filters.section.categories.title' | translate }}
                  </h3>
                </div>
                <p
                  class="m-0 text-xs text-(--tui-text-secondary) leading-relaxed"
                >
                  {{ 'filters.section.categories.description' | translate }}
                </p>
              </div>
              <div class="flex flex-wrap gap-1.5">
                @for (cfg of categoryConfigs; track cfg.id) {
                  @let active = selectedCategoryMap()[cfg.id];
                  <button
                    tuiButton
                    type="button"
                    size="s"
                    [appearance]="active ? 'primary' : 'outline'"
                    [iconStart]="cfg.icon"
                    [attr.aria-pressed]="active"
                    [attr.data-category]="cfg.id"
                    (click.zoneless)="toggleCategory(cfg.id)"
                  >
                    {{ cfg.labelKey | translate }}
                  </button>
                }
              </div>
            </section>
          }

          <!-- Ascent Styles (ascent-form style) -->
          @if (showAscentTypes) {
            <section class="flex flex-col gap-3 py-4 first:pt-1 last:pb-1">
              <div class="flex flex-col gap-0.5">
                <div class="flex items-center gap-2">
                  <tui-icon
                    icon="@tui.award"
                    class="text-base! text-(--tui-text-secondary) shrink-0"
                  />
                  <h3
                    class="m-0 text-sm font-semibold text-(--tui-text-primary)"
                  >
                    {{ 'filters.section.ascentTypes.title' | translate }}
                  </h3>
                </div>
                <p
                  class="m-0 text-xs text-(--tui-text-secondary) leading-relaxed"
                >
                  {{ 'filters.section.ascentTypes.description' | translate }}
                </p>
              </div>
              <div class="grid grid-cols-4 gap-2">
                @for (cfg of ascentTypeConfigs; track cfg.type) {
                  @let active = selectedAscentTypeMap()[cfg.type];
                  <div class="flex flex-col items-center gap-1.5">
                    <button
                      tuiIconButton
                      type="button"
                      size="l"
                      [appearance]="active ? cfg.appearance : 'neutral'"
                      [tuiAppearanceMode]="active ? 'checked' : null"
                      [iconStart]="cfg.icon"
                      [attr.aria-pressed]="active"
                      [attr.aria-label]="cfg.labelKey | translate"
                      [attr.data-ascent-type]="cfg.type"
                      (click.zoneless)="toggleAscentType(cfg.type)"
                    >
                      {{ cfg.labelKey | translate }}
                    </button>
                    <span
                      class="text-xs font-medium text-center cursor-pointer select-none"
                      [class.text-(--tui-text-primary)]="active"
                      [class.text-(--tui-text-secondary)]="!active"
                      (click.zoneless)="toggleAscentType(cfg.type)"
                    >
                      {{ cfg.labelKey | translate }}
                    </span>
                  </div>
                }
              </div>
            </section>
          }

          <!-- Grade Range -->
          @if (showGradeRange) {
            <section class="flex flex-col gap-3 py-4 first:pt-1 last:pb-1">
              <div class="flex items-start justify-between gap-3">
                <div class="flex flex-col gap-0.5 min-w-0">
                  <div class="flex items-center gap-2">
                    <tui-icon
                      icon="@tui.trending-up"
                      class="text-base! text-(--tui-text-secondary) shrink-0"
                    />
                    <h3
                      class="m-0 text-sm font-semibold text-(--tui-text-primary)"
                    >
                      {{ 'filters.section.gradeRange.title' | translate }}
                    </h3>
                  </div>
                  <p
                    class="m-0 text-xs text-(--tui-text-secondary) leading-relaxed"
                  >
                    {{ 'filters.section.gradeRange.description' | translate }}
                  </p>
                </div>
                @if (!isGradeNarrowed()) {
                  <span tuiBadge size="s" appearance="neutral" class="shrink-0">
                    {{ 'all' | translate }}
                  </span>
                }
              </div>

              <app-grade-range-selector
                rangeId="grade-range"
                [value]="gradeRange()"
                (valueChange)="onGradeRangeChange($event)"
              />
            </section>
          }

          <!-- Sun & Shade -->
          @if (showShade) {
            <section class="flex flex-col gap-3 py-4 first:pt-1 last:pb-1">
              <div class="flex flex-col gap-0.5">
                <div class="flex items-center gap-2">
                  <tui-icon
                    icon="@tui.sun"
                    class="text-base! text-(--tui-text-secondary) shrink-0"
                  />
                  <h3
                    class="m-0 text-sm font-semibold text-(--tui-text-primary)"
                  >
                    {{ 'filters.section.shade.title' | translate }}
                  </h3>
                </div>
                <p
                  class="m-0 text-xs text-(--tui-text-secondary) leading-relaxed"
                >
                  {{ 'filters.section.shade.description' | translate }}
                </p>
              </div>
              <div class="grid grid-cols-2 gap-2">
                @for (opt of shadeConfigs; track opt.key) {
                  @let active = selectedShadeMap()[opt.key];
                  <button
                    tuiButton
                    type="button"
                    size="s"
                    class="lw-button-wrap"
                    [appearance]="active ? 'primary' : 'outline'"
                    [iconStart]="opt.icon"
                    [attr.aria-pressed]="active"
                    [attr.data-shade]="opt.key"
                    (click.zoneless)="toggleShade(opt.key)"
                  >
                    {{ opt.labelKey | translate }}
                  </button>
                }
              </div>
            </section>
          }

          <!-- Display Options (user-profile-config style switches) -->
          @if (hasOptionsSection) {
            <section class="flex flex-col gap-2 py-4 first:pt-1 last:pb-1">
              <div class="flex items-center gap-2">
                <tui-icon
                  icon="@tui.sliders-horizontal"
                  class="text-base! text-(--tui-text-secondary) shrink-0"
                />
                <h3 class="m-0 text-sm font-semibold text-(--tui-text-primary)">
                  {{ 'filters.section.options.title' | translate }}
                </h3>
              </div>

              <div
                class="flex flex-col divide-y divide-(--tui-border-normal)/50"
              >
                @if (showClimbed) {
                  <div
                    class="flex items-center justify-between gap-4 py-3 first:pt-1.5 last:pb-0.5"
                  >
                    <label
                      for="filterShowClimbed"
                      class="flex flex-col gap-0.5 min-w-0 cursor-pointer"
                    >
                      <span
                        class="text-sm font-medium text-(--tui-text-primary)"
                      >
                        {{ 'filters.showClimbed' | translate }}
                      </span>
                      <span
                        class="text-xs text-(--tui-text-secondary) leading-snug"
                      >
                        {{ 'filters.showClimbed.hint' | translate }}
                      </span>
                    </label>
                    <input
                      id="filterShowClimbed"
                      tuiSwitch
                      type="checkbox"
                      formControlName="showClimbed"
                      class="shrink-0"
                      autocomplete="off"
                    />
                  </div>
                }

                @if (showToposOnly) {
                  <div
                    class="flex items-center justify-between gap-4 py-3 first:pt-1.5 last:pb-0.5"
                  >
                    <label
                      for="filterToposOnly"
                      class="flex flex-col gap-0.5 min-w-0 cursor-pointer"
                    >
                      <span
                        class="text-sm font-medium text-(--tui-text-primary)"
                      >
                        {{ 'filters.toposOnly' | translate }}
                      </span>
                      <span
                        class="text-xs text-(--tui-text-secondary) leading-snug"
                      >
                        {{ 'filters.toposOnly.hint' | translate }}
                      </span>
                    </label>
                    <input
                      id="filterToposOnly"
                      tuiSwitch
                      type="checkbox"
                      formControlName="toposOnly"
                      class="shrink-0"
                      autocomplete="off"
                    />
                  </div>
                }

                @if (showIndoorAscents) {
                  <div
                    class="flex items-center justify-between gap-4 py-3 first:pt-1.5 last:pb-0.5"
                  >
                    <label
                      for="filterShowIndoorAscents"
                      class="flex flex-col gap-0.5 min-w-0 cursor-pointer"
                    >
                      <span
                        class="text-sm font-medium text-(--tui-text-primary)"
                      >
                        {{ 'indoor.showIndoorAscents' | translate }}
                      </span>
                      <span
                        class="text-xs text-(--tui-text-secondary) leading-snug"
                      >
                        {{ 'filters.showIndoorAscents.hint' | translate }}
                      </span>
                    </label>
                    <input
                      id="filterShowIndoorAscents"
                      tuiSwitch
                      type="checkbox"
                      formControlName="showIndoorAscents"
                      class="shrink-0"
                      autocomplete="off"
                    />
                  </div>
                }
              </div>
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
  host: { '(submit.prevent)': 'submit()' },
})
export class FilterDialogComponent {
  protected readonly context =
    injectContext<TuiDialogContext<FilterDialog, FilterDialog>>();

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
  protected readonly hasOptionsSection =
    this.showClimbed || this.showToposOnly || this.showIndoorAscents;

  protected readonly categoryConfigs = CATEGORY_CONFIGS;
  protected readonly ascentTypeConfigs = ASCENT_TYPE_CONFIGS;
  protected readonly shadeConfigs = SHADE_OPTION_CONFIGS;

  protected readonly minIndex = 0;
  protected readonly maxIndex = ORDERED_GRADE_VALUES.length - 2; // exclude last item ('?') from range filter

  protected readonly form = new FormGroup({
    filters: new FormControl<number[]>([], { nonNullable: true }),
    ascentTypes: new FormControl<AscentType[]>([], { nonNullable: true }),
    shade: new FormControl<ShadeFilterKey[]>([], { nonNullable: true }),
    outdoor: new FormControl<boolean>(true, { nonNullable: true }),
    indoor: new FormControl<boolean>(true, { nonNullable: true }),
    gradeRange: new FormControl<[number, number]>([0, this.maxIndex], {
      nonNullable: true,
    }),
    showIndoorAscents: new FormControl<boolean>(false, { nonNullable: true }),
    toposOnly: new FormControl<boolean>(false, { nonNullable: true }),
    showClimbed: new FormControl<boolean>(true, { nonNullable: true }),
  });

  protected readonly selectedCategories: Signal<number[]>;
  protected readonly selectedAscentTypes: Signal<AscentType[]>;
  protected readonly selectedShades: Signal<ShadeFilterKey[]>;
  protected readonly outdoorSelected: Signal<boolean>;
  protected readonly indoorSelected: Signal<boolean>;
  protected readonly gradeRange: Signal<[number, number]>;

  protected readonly selectedCategoryMap = computed<Record<number, boolean>>(
    () => {
      const selected = this.selectedCategories();
      return Object.fromEntries(
        CATEGORY_CONFIGS.map((c) => [c.id, selected.includes(c.id)]),
      );
    },
  );

  protected readonly selectedAscentTypeMap = computed<Record<string, boolean>>(
    () => {
      const selected = this.selectedAscentTypes();
      return Object.fromEntries(
        ASCENT_TYPE_CONFIGS.map((c) => [c.type, selected.includes(c.type)]),
      );
    },
  );

  protected readonly selectedShadeMap = computed<
    Record<ShadeFilterKey, boolean>
  >(() => {
    const selected = this.selectedShades();
    return {
      shade_morning: selected.includes('shade_morning'),
      shade_afternoon: selected.includes('shade_afternoon'),
      shade_all_day: selected.includes('shade_all_day'),
      sun_all_day: selected.includes('sun_all_day'),
    };
  });

  protected readonly isOutdoorDisabled = computed(
    () => this.outdoorSelected() && !this.indoorSelected(),
  );

  protected readonly isIndoorDisabled = computed(
    () => this.indoorSelected() && !this.outdoorSelected(),
  );

  protected readonly isGradeNarrowed = computed(() => {
    const [lo, hi] = this.sanitizeRange(this.gradeRange());
    return lo > this.minIndex || hi < this.maxIndex;
  });

  constructor() {
    const d = this.context.data;
    if (d) {
      if (Array.isArray(d.categories)) {
        this.form.controls.filters.setValue([...d.categories]);
      }
      if (Array.isArray(d.ascentTypes)) {
        this.form.controls.ascentTypes.setValue([...d.ascentTypes]);
      }
      if (Array.isArray(d.selectedShade) && d.selectedShade.length) {
        this.form.patchValue({
          shade: [...d.selectedShade],
          toposOnly: true,
        });
      }
      if (Array.isArray(d.gradeRange) && d.gradeRange.length === 2) {
        this.form.controls.gradeRange.setValue(
          this.sanitizeRange(d.gradeRange),
        );
      }
      if (d.showIndoorAscentsValue !== undefined) {
        this.form.controls.showIndoorAscents.setValue(d.showIndoorAscentsValue);
      }
      if (d.showClimbedValue !== undefined) {
        this.form.controls.showClimbed.setValue(d.showClimbedValue);
      }
      if (
        d.toposOnly !== undefined &&
        (!d.selectedShade || !d.selectedShade.length)
      ) {
        this.form.controls.toposOnly.setValue(d.toposOnly);
      }
      if (d.showIndoorOutdoor) {
        const hasExplicit = d.outdoor || d.indoor;
        this.form.patchValue({
          outdoor: hasExplicit ? !!d.outdoor : true,
          indoor: hasExplicit ? !!d.indoor : true,
        });
      }
    }

    this.selectedCategories = toSignal(
      this.form.controls.filters.valueChanges,
      { initialValue: this.form.controls.filters.value },
    );
    this.selectedAscentTypes = toSignal(
      this.form.controls.ascentTypes.valueChanges,
      { initialValue: this.form.controls.ascentTypes.value },
    );
    this.selectedShades = toSignal(this.form.controls.shade.valueChanges, {
      initialValue: this.form.controls.shade.value,
    });
    this.outdoorSelected = toSignal(this.form.controls.outdoor.valueChanges, {
      initialValue: this.form.controls.outdoor.value,
    });
    this.indoorSelected = toSignal(this.form.controls.indoor.valueChanges, {
      initialValue: this.form.controls.indoor.value,
    });

    const toposOnlyChanges = toSignal(
      this.form.controls.toposOnly.valueChanges,
      { initialValue: this.form.controls.toposOnly.value },
    );

    // Auto-enable toposOnly when any shade is selected
    effect(() => {
      if (
        this.selectedShades().length > 0 &&
        !this.form.controls.toposOnly.value
      ) {
        this.form.controls.toposOnly.setValue(true);
      }
    });

    // Clear shade selection when toposOnly is turned off
    effect(() => {
      if (!toposOnlyChanges() && this.form.controls.shade.value.length > 0) {
        this.form.controls.shade.setValue([]);
      }
    });

    const grCtrl = this.form.controls.gradeRange;
    const sanitizedInitial = this.sanitizeRange(grCtrl.value);
    if (
      grCtrl.value[0] !== sanitizedInitial[0] ||
      grCtrl.value[1] !== sanitizedInitial[1]
    ) {
      grCtrl.setValue(sanitizedInitial, { emitEvent: false });
    }

    this.gradeRange = toSignal(
      grCtrl.valueChanges.pipe(
        startWith(grCtrl.value),
        map((v) => this.sanitizeRange(v ?? [this.minIndex, this.maxIndex])),
      ),
      { initialValue: sanitizedInitial },
    );
  }

  protected toggleEnvironment(target: 'outdoor' | 'indoor'): void {
    const outdoor = this.form.controls.outdoor.value;
    const indoor = this.form.controls.indoor.value;
    if (target === 'outdoor') {
      if (outdoor && !indoor) return;
      this.form.controls.outdoor.setValue(!outdoor);
    } else {
      if (indoor && !outdoor) return;
      this.form.controls.indoor.setValue(!indoor);
    }
  }

  protected toggleCategory(id: number): void {
    const current = this.form.controls.filters.value;
    const next = current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id];
    this.form.controls.filters.setValue(next);
  }

  protected toggleAscentType(type: AscentType): void {
    const current = this.form.controls.ascentTypes.value;
    const next = current.includes(type)
      ? current.filter((item) => item !== type)
      : [...current, type];
    this.form.controls.ascentTypes.setValue(next);
  }

  protected toggleShade(key: ShadeFilterKey): void {
    const current = this.form.controls.shade.value;
    const next = current.includes(key)
      ? current.filter((item) => item !== key)
      : [...current, key];
    this.form.controls.shade.setValue(next);
  }

  protected onGradeRangeChange(next: [number, number]): void {
    this.form.controls.gradeRange.setValue(this.sanitizeRange(next));
  }

  private sanitizeRange([a, b]: [number, number]): [number, number] {
    const lo = clamp(Math.round(a), this.minIndex, this.maxIndex);
    const hi = clamp(Math.round(b), this.minIndex, this.maxIndex);
    return [Math.min(lo, hi), Math.max(lo, hi)];
  }

  protected submit(): void {
    const selectedShade = this.form.controls.shade.value;
    const rawGradeRange = this.sanitizeRange(
      this.form.controls.gradeRange.value,
    );

    const payload: FilterDialog = {
      categories: [...this.form.controls.filters.value],
      ascentTypes: [...this.form.controls.ascentTypes.value],
      gradeRange: [
        rawGradeRange[0],
        rawGradeRange[1] >= this.maxIndex
          ? ORDERED_GRADE_VALUES.length - 1
          : rawGradeRange[1],
      ],
      selectedShade: [...selectedShade],
      indoor: this.showIndoorOutdoor ? this.form.controls.indoor.value : false,
      outdoor: this.showIndoorOutdoor
        ? this.form.controls.outdoor.value
        : false,
      toposOnly: this.form.controls.toposOnly.value || selectedShade.length > 0,
      showCategories: this.context.data?.showCategories,
      showAscentTypes: this.context.data?.showAscentTypes,
      showShade: this.context.data?.showShade,
      showGradeRange: this.context.data?.showGradeRange,
      showIndoorOutdoor: this.context.data?.showIndoorOutdoor,
      showIndoorAscents: this.context.data?.showIndoorAscents,
      showIndoorAscentsValue: this.form.controls.showIndoorAscents.value,
      showToposOnly: this.context.data?.showToposOnly,
      showClimbed: this.context.data?.showClimbed,
      showClimbedValue: this.form.controls.showClimbed.value,
    };
    this.context.completeWith(payload);
  }

  protected clear(): void {
    this.form.reset({
      filters: [],
      ascentTypes: [],
      shade: [],
      gradeRange: [this.minIndex, this.maxIndex],
      outdoor: true,
      indoor: true,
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
