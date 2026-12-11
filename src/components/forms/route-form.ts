import { Location } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  InputSignal,
  resource,
  signal,
  Signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { form, FormField, required, submit } from '@angular/forms/signals';

import { TuiIdentityMatcher } from '@taiga-ui/cdk';
import { type TuiDialogContext } from '@taiga-ui/core';
import {
  TuiButton,
  TuiDataList,
  TuiError,
  TuiFilterByInputPipe,
  TuiInput,
  TuiLabel,
  TuiScrollbar,
} from '@taiga-ui/core';
import {
  TuiChevron,
  TuiDataListWrapper,
  TuiHideSelectedPipe,
  TuiInputChip,
  TuiInputNumber,
  TuiComboBox,
  TuiSelect,
} from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { AuthStateService } from '../../services/auth-state.service';
import { RoutesService } from '../../services/routes.service';
import { SlugService } from '../../services/slug.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { UnsavedChangesService } from '../../services/unsaved-changes.service';

import {
  ClimbingKind,
  ClimbingKinds,
  AreaDto,
  CragDto,
  EquipperDto,
  RouteDto,
  VERTICAL_LIFE_GRADES,
  GRADE_NUMBER_TO_LABEL,
} from '../../models';

import { handleErrorToast, slugify } from '../../utils';

import { IS_BROWSER } from '../../app/is-browser';

import { CounterComponent } from '../ui/counter';

interface MinimalRoute {
  id?: number;
  crag_id?: number;
  name: string;
  slug?: string;
  grade?: number;
  climbing_kind?: ClimbingKind;
  height?: number | null;
  eight_anu_route_slugs?: string[] | null;
}

interface RouteFormModel {
  name: string;
  area: AreaDto | null;
  crag: CragDto | null;
  slug: string;
  grade: number;
  climbing_kind: ClimbingKind;
  height: number | null;
  equippers: (EquipperDto | string)[];
  eight_anu_route_slugs: string[];
}

@Component({
  selector: 'app-route-form',
  imports: [
    CounterComponent,
    FormField,
    FormsModule,
    TranslatePipe,
    TuiButton,
    TuiChevron,
    TuiComboBox,
    TuiDataList,
    TuiDataListWrapper,
    TuiError,
    TuiFilterByInputPipe,
    TuiHideSelectedPipe,
    TuiInput,
    TuiInputChip,
    TuiInputNumber,
    TuiLabel,
    TuiScrollbar,
    TuiSelect,
  ],
  template: `
    <form class="lw-form-sheet" (submit.zoneless)="onSubmit($event)">
      <tui-scrollbar class="lw-form-sheet-body">
        <div class="flex flex-col gap-4">
          <tui-textfield
            tuiChevron
            [stringify]="areaStringify"
            [identityMatcher]="areaIdentityMatcher"
          >
            <label tuiLabel for="area">
              {{ 'area' | translate }}
            </label>
            <input
              tuiComboBox
              id="area"
              [ngModel]="model().area"
              (ngModelChange)="onAreaChange($event)"
              name="area"
              autocomplete="off"
            />
            <tui-data-list-wrapper
              *tuiDropdown
              new
              [items]="areaOptions.value() || [] | tuiFilterByInput"
            />
          </tui-textfield>

          @if (cragOptions.value()?.length || model().crag) {
            <tui-textfield
              tuiChevron
              [stringify]="cragStringify"
              [identityMatcher]="cragIdentityMatcher"
            >
              <label tuiLabel for="crag">
                {{ 'crag' | translate }}
              </label>
              <input
                tuiComboBox
                id="crag"
                [ngModel]="model().crag"
                (ngModelChange)="onCragChange($event)"
                name="crag"
                autocomplete="off"
              />
              <tui-data-list-wrapper
                *tuiDropdown
                new
                [items]="cragOptions.value() || [] | tuiFilterByInput"
              />
            </tui-textfield>
          }

          <tui-textfield>
            <label tuiLabel for="name">{{ 'routes.name' | translate }}</label>
            <input
              tuiInput
              id="name"
              [formField]="routeForm.name"
              autocomplete="off"
            />
          </tui-textfield>

          @if (authState.isAdmin()) {
            <tui-textfield>
              <label tuiLabel for="slug">{{ 'slug' | translate }}</label>
              <input
                tuiInput
                id="slug"
                [formField]="routeForm.slug"
                type="text"
                autocomplete="off"
              />
            </tui-textfield>
            @if (routeForm.slug().invalid() && routeForm.slug().touched()) {
              <tui-error [error]="'errors.required' | translate" />
            }
          }

          <tui-textfield
            multi
            tuiChevron
            [stringify]="equipperStringify"
            [identityMatcher]="equipperIdentityMatcher"
          >
            <label tuiLabel for="equippers">
              {{ 'equippers' | translate }}
            </label>
            <input
              tuiInputChip
              id="equippers"
              [ngModel]="model().equippers"
              (ngModelChange)="onEquippersChange($event)"
              name="equippers"
              [placeholder]="'select' | translate"
              autocomplete="off"
            />
            <tui-input-chip *tuiItem />
            <tui-data-list *tuiDropdown>
              @for (
                item of allEquippers.value() || []
                  | tuiHideSelected
                  | tuiFilterByInput;
                track item.name
              ) {
                <button tuiOption new [value]="item">
                  {{ item.name }}
                </button>
              }
            </tui-data-list>
          </tui-textfield>

          <tui-textfield tuiChevron [stringify]="kindStringify">
            <label tuiLabel for="kind">
              {{ 'climbing_kind' | translate }}
            </label>
            <input
              tuiSelect
              id="kind"
              [ngModel]="model().climbing_kind"
              (ngModelChange)="onKindChange($event)"
              name="climbing_kind"
              autocomplete="off"
            />
            <tui-data-list-wrapper *tuiDropdown new [items]="kindOptions" />
          </tui-textfield>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="flex items-center gap-2">
              <button
                tuiIconButton
                type="button"
                size="m"
                appearance="secondary"
                iconStart="@tui.minus"
                class="rounded-full! shrink-0"
                (click)="changeGrade(-1)"
              >
                -
              </button>
              <tui-textfield
                tuiChevron
                [stringify]="gradeStringify"
                class="grow min-w-0"
              >
                <label tuiLabel for="grade">{{ 'grade' | translate }}</label>
                <input
                  tuiSelect
                  id="grade"
                  [ngModel]="model().grade"
                  (ngModelChange)="onGradeChange($event)"
                  name="grade"
                  autocomplete="off"
                />
                <tui-data-list-wrapper
                  *tuiDropdown
                  new
                  [items]="gradeOptions"
                />
              </tui-textfield>
              <button
                tuiIconButton
                type="button"
                size="m"
                appearance="secondary"
                iconStart="@tui.plus"
                class="rounded-full! shrink-0"
                (click)="changeGrade(1)"
              >
                +
              </button>
            </div>

            <app-counter
              [ngModel]="model().height"
              (ngModelChange)="onHeightChange($event)"
              name="height"
              label="routes.height"
              suffix="m"
            />
          </div>

          @if (isEdit()) {
            <tui-textfield multi class="block">
              <label tuiLabel for="eight-anu-slugs">
                {{ 'import8a.slugs' | translate }}
              </label>
              <input
                tuiInputChip
                id="eight-anu-slugs"
                [ngModel]="model().eight_anu_route_slugs"
                (ngModelChange)="onRouteSlugsChange($event)"
                name="eight_anu_route_slugs"
                autocomplete="off"
              />
              <tui-input-chip *tuiItem />
            </tui-textfield>
          }
        </div>
      </tui-scrollbar>

      <div class="lw-form-sheet-footer">
        <button
          tuiButton
          size="m"
          appearance="flat"
          type="button"
          (click.zoneless)="goBack()"
        >
          {{ 'cancel' | translate }}
        </button>
        <button
          [disabled]="
            routeForm.name().invalid() ||
            !model().crag ||
            routeForm().submitting()
          "
          tuiButton
          size="m"
          appearance="primary"
          type="submit"
        >
          {{ (isEdit() ? 'save' : 'create') | translate }}
        </button>
      </div>
    </form>
  `,
  host: { class: 'block w-full' },
})
export class RouteFormComponent {
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly routes = inject(RoutesService);
  protected readonly authState = inject(AuthStateService);
  private readonly supabase = inject(SupabaseService);
  private readonly slugService = inject(SlugService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);
  private readonly location = inject(Location);
  private readonly unsavedChanges = inject(UnsavedChangesService);

  private readonly _dialogCtx: TuiDialogContext<
    string | boolean | null,
    { cragId?: number; areaId?: number; routeData?: MinimalRoute }
  > | null = (() => {
    try {
      return injectContext<
        TuiDialogContext<
          string | boolean | null,
          { cragId?: number; areaId?: number; routeData?: MinimalRoute }
        >
      >();
    } catch {
      return null;
    }
  })();

  private hasManualEdits = false;
  private readonly unsavedGuard = this.unsavedChanges.register(
    () => this.routeForm().dirty() || this.hasManualEdits,
    { dialogContext: this._dialogCtx },
  );

  cragId: InputSignal<number | undefined> = input<number | undefined>(
    undefined,
  );
  areaId: InputSignal<number | undefined> = input<number | undefined>(
    undefined,
  );
  routeData: InputSignal<MinimalRoute | undefined> = input<
    MinimalRoute | undefined
  >(undefined);

  private readonly dialogCragId = this._dialogCtx?.data?.cragId;
  private readonly dialogAreaId = this._dialogCtx?.data?.areaId;
  private readonly dialogRouteData = this._dialogCtx?.data?.routeData;

  private readonly effectiveCragId: Signal<number | undefined> = computed(
    () => this.dialogCragId ?? this.cragId(),
  );
  private readonly effectiveAreaId: Signal<number | undefined> = computed(
    () => this.dialogAreaId ?? this.areaId(),
  );
  private readonly effectiveRouteData: Signal<MinimalRoute | undefined> =
    computed(() => this.dialogRouteData ?? this.routeData());

  readonly isEdit: Signal<boolean> = computed(() => {
    const data = this.effectiveRouteData();
    return !!data?.id && data.id > 0;
  });

  model = signal<RouteFormModel>({
    name: '',
    area: null,
    crag: null,
    slug: '',
    grade: 23,
    climbing_kind: ClimbingKinds.SPORT,
    height: 25,
    equippers: [],
    eight_anu_route_slugs: [],
  });

  routeForm = form<RouteFormModel>(this.model, (path) => {
    required(path.name);
    required(path.area);
    required(path.crag);
    required(path.grade);
    required(path.climbing_kind);
    // Add additional validation if needed
  });

  private editingId: number | null = null;
  private isInitialized = false;
  private isInitialCragApplied = false;

  protected readonly gradeOptions: readonly number[] = Object.keys(
    GRADE_NUMBER_TO_LABEL,
  )
    .map(Number)
    .sort((a, b) => a - b);
  protected readonly gradeStringify = (grade: number): string =>
    grade === 0
      ? this.translate.instant('project')
      : GRADE_NUMBER_TO_LABEL[grade as VERTICAL_LIFE_GRADES] || '';

  protected readonly kindOptions: readonly ClimbingKind[] =
    Object.values(ClimbingKinds);
  protected readonly kindStringify = (kind: ClimbingKind): string =>
    this.translate.instant(`climbingKinds.${kind}`);

  protected readonly areaStringify = (area: AreaDto): string => area.name;

  protected readonly areaIdentityMatcher: TuiIdentityMatcher<AreaDto> = (
    a,
    b,
  ) => a.id === b.id;

  protected readonly cragStringify = (crag: CragDto): string => crag.name;

  protected readonly cragIdentityMatcher: TuiIdentityMatcher<CragDto> = (
    a,
    b,
  ) => a.id === b.id;

  protected readonly areaOptions = resource<AreaDto[], undefined>({
    loader: async () => {
      await this.supabase.whenReady();
      if (!this.isBrowser) return [];
      const { data } = await this.supabase.client
        .from('areas')
        .select('*')
        .order('name');
      return (data as AreaDto[]) || [];
    },
  });

  protected readonly cragOptions = resource<CragDto[], number | null>({
    params: () => this.model().area?.id ?? null,
    loader: async ({ params: areaId }) => {
      await this.supabase.whenReady();
      if (!this.isBrowser || !areaId) return [];

      // 2. Get all crags of that area
      const { data: crags } = await this.supabase.client
        .from('crags')
        .select('id, name')
        .eq('area_id', areaId)
        .order('name');

      return (crags as CragDto[]) || [];
    },
  });

  protected readonly equipperStringify = (
    item: EquipperDto | string,
  ): string => (typeof item === 'string' ? item : item.name);

  protected readonly equipperIdentityMatcher: TuiIdentityMatcher<
    EquipperDto | string
  > = (a, b) => {
    if (a === b) return true;
    if (typeof a === 'string' || typeof b === 'string') return a === b;
    return a.id === b.id;
  };

  protected readonly allEquippers = resource<EquipperDto[], undefined>({
    loader: async () => {
      await this.supabase.whenReady();
      if (!this.isBrowser) return [];
      const { data } = await this.supabase.client
        .from('equippers')
        .select('*')
        .order('name');
      return (data as EquipperDto[]) || [];
    },
  });

  changeGrade(delta: number): void {
    const current = this.model().grade;
    const currentIndex = this.gradeOptions.indexOf(current);
    if (currentIndex === -1) return;

    const nextIndex = currentIndex + delta;
    if (nextIndex >= 0 && nextIndex < this.gradeOptions.length) {
      this.model.update((m) => ({ ...m, grade: this.gradeOptions[nextIndex] }));
    }
  }

  onAreaChange(area: AreaDto | null): void {
    const current = this.model();
    if (current.area?.id !== area?.id) {
      this.model.update((m) => ({ ...m, area, crag: null }));
    }
  }

  protected readonly targetCragAreaIdResource = resource({
    params: () => {
      const initialCragId = this.effectiveCragId();
      const inputCragId = this.effectiveRouteData()?.crag_id;
      const directAreaId = this.effectiveAreaId();
      return { cragId: inputCragId ?? initialCragId, directAreaId };
    },
    loader: async ({ params }) => {
      if (params.directAreaId) return params.directAreaId;
      if (!params.cragId) return null;
      await this.supabase.whenReady();
      if (!this.isBrowser) return null;
      const { data: crag } = await this.supabase.client
        .from('crags')
        .select('area_id')
        .eq('id', params.cragId)
        .maybeSingle();
      return crag?.area_id ?? null;
    },
  });

  protected readonly routeEquippersResource = resource({
    params: () => this.effectiveRouteData()?.id,
    loader: async ({ params: routeId }) => {
      if (!routeId) return [];
      return (await this.routes.getRouteEquippers(routeId)) || [];
    },
  });

  protected readonly autoSlugResource = resource({
    params: () => {
      if (this.isEdit()) return null;
      const name = this.model().name;
      const crag = this.model().crag;
      if (!name) return null;
      return { baseSlug: slugify(name), cragSlug: crag?.slug || undefined };
    },
    loader: async ({ params }) => {
      if (!params) return null;
      return this.slugService.getUniqueSlug(
        'routes',
        params.baseSlug,
        params.cragSlug,
      );
    },
  });

  protected readonly fullRouteDataResource = resource({
    params: () => {
      const data = this.effectiveRouteData();
      return data?.id ? data.id : null;
    },
    loader: async ({ params: routeId }) => {
      if (!routeId) return null;
      const { data, error } = await this.routes.getById(routeId);
      if (error || !data) return null;
      return data;
    },
  });

  constructor() {
    // 1. If we have a target crag ID, ensure we find its area and set it
    effect(() => {
      const areaId = this.targetCragAreaIdResource.value();
      const areaOptions = this.areaOptions.value();

      if (!areaId || !areaOptions?.length) return;

      const currentArea = untracked(() => this.model().area);
      if (currentArea) return;

      const area = areaOptions.find((a) => a.id === areaId);
      if (area) {
        untracked(() => {
          this.model.update((m) => ({ ...m, area }));
        });
      }
    });

    // 2. Prefill model data and handle late crag selection
    effect(() => {
      const data = this.effectiveRouteData();
      const initialCragId = this.effectiveCragId();
      const targetCragId = data?.crag_id ?? initialCragId;
      const cragOptionsList = this.cragOptions.value();

      // Handle prefill only once
      if (!this.isInitialized) {
        untracked(() => {
          if (data) {
            this.editingId = data.id || null;
            this.model.update((m) => ({
              ...m,
              name: data.name,
              slug: data.slug || '',
              grade: data.grade ?? m.grade,
              climbing_kind: data.climbing_kind ?? m.climbing_kind,
              height: data.height ?? null,
              eight_anu_route_slugs:
                data.eight_anu_route_slugs || m.eight_anu_route_slugs || [],
            }));
            this.isInitialized = true;
          }
        });
      }

      // Sync full route data from resource
      const fullRouteData = this.fullRouteDataResource.value();
      if (fullRouteData) {
        untracked(() => {
          this.model.update((m) => ({
            ...m,
            eight_anu_route_slugs: fullRouteData.eight_anu_route_slugs || [],
          }));
        });
      }

      // Sync equippers from resource
      const equippers = this.routeEquippersResource.value();
      if (equippers && equippers.length > 0) {
        untracked(() => {
          this.model.update((m) => ({ ...m, equippers }));
        });
      }

      // Handle crag object selection once area is set and cragOptions are loaded
      if (
        targetCragId &&
        cragOptionsList?.length &&
        !this.isInitialCragApplied
      ) {
        const currentCrag = untracked(() => this.model().crag);
        if (!currentCrag || currentCrag.id === targetCragId) {
          const selectedCrag = cragOptionsList.find(
            (c) => c.id === targetCragId,
          );
          if (selectedCrag) {
            untracked(() => {
              this.model.update((m) => ({ ...m, crag: selectedCrag }));
            });
            this.isInitialCragApplied = true;
          }
        }
      }
    });

    // 3. Auto-slug generation
    effect(() => {
      const uniqueSlug = this.autoSlugResource.value();
      if (!uniqueSlug) return;
      untracked(() => {
        const currentSlug = this.model().slug;
        if (currentSlug !== uniqueSlug) {
          this.model.update((m) => ({ ...m, slug: uniqueSlug }));
        }
      });
    });
  }

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    submit(this.routeForm, async () => {
      const {
        crag,
        name,
        slug,
        grade,
        climbing_kind,
        height,
        equippers,
        eight_anu_route_slugs,
      } = this.model();
      const crag_id = crag?.id;
      if (!crag_id) return;

      try {
        let result: RouteDto | null = null;
        if (this.isEdit() && this.editingId) {
          result = await this.routes.update(this.editingId, {
            crag_id,
            name,
            slug,
            grade,
            climbing_kind,
            height,
            eight_anu_route_slugs,
          });
        } else {
          result = await this.routes.create({
            crag_id,
            name,
            slug,
            grade,
            climbing_kind,
            height,
            eight_anu_route_slugs,
          });
        }

        if (result) {
          await this.routes.setRouteEquippers(result.id, equippers);
          this.unsavedGuard.markClean();
          if (this._dialogCtx) {
            this._dialogCtx.completeWith(result.slug || true);
          }
        }
      } catch (error) {
        console.error('[RouteFormComponent] Error submitting route:', error);
        handleErrorToast(error, this.toast);
      }
    });
  }

  async goBack(): Promise<void> {
    if (!(await this.unsavedGuard.confirmIfDirty())) return;
    if (this._dialogCtx) {
      this._dialogCtx.$implicit.complete();
    } else {
      this.location.back();
    }
  }

  onHeightChange(height: number | null): void {
    this.hasManualEdits = true;
    this.model.update((m) => ({ ...m, height }));
  }

  onCragChange(crag: CragDto | null): void {
    this.hasManualEdits = true;
    this.model.update((m) => ({ ...m, crag }));
  }

  onEquippersChange(equippers: (EquipperDto | string)[]): void {
    this.hasManualEdits = true;
    this.model.update((m) => ({ ...m, equippers }));
  }

  onKindChange(climbing_kind: ClimbingKind): void {
    this.hasManualEdits = true;
    this.model.update((m) => ({ ...m, climbing_kind }));
  }

  onGradeChange(grade: number): void {
    this.hasManualEdits = true;
    this.model.update((m) => ({ ...m, grade }));
  }

  onRouteSlugsChange(eight_anu_route_slugs: string[]): void {
    this.hasManualEdits = true;
    this.model.update((m) => ({ ...m, eight_anu_route_slugs }));
  }
}
