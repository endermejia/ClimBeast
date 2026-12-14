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

import { AreasService } from '../../services/areas.service';
import { AuthStateService } from '../../services/auth-state.service';
import { CragsService } from '../../services/crags.service';
import { RoutesService } from '../../services/routes.service';
import { SlugService } from '../../services/slug.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { UnsavedChangesService } from '../../services/unsaved-changes.service';

import {
  AreaDto,
  ClimbingKind,
  ClimbingKinds,
  CragDto,
  EightAnuRouteImportHint,
  EquipperDto,
  GRADE_NUMBER_TO_LABEL,
  RouteDto,
  VERTICAL_LIFE_GRADES,
} from '../../models';

import {
  findMatchingArea,
  findMatchingCrag,
  handleErrorToast,
  slugify,
} from '../../utils';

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
              [items]="areaSelectItems() | tuiFilterByInput"
            />
          </tui-textfield>
          @if (isDraftArea()) {
            <p class="text-xs opacity-70 -mt-2">
              {{ 'routes.willCreateArea' | translate }}
            </p>
          }

          @if (cragSelectItems().length || model().crag) {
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
                [items]="cragSelectItems() | tuiFilterByInput"
              />
            </tui-textfield>
            @if (isDraftCrag()) {
              <p class="text-xs opacity-70 -mt-2">
                {{ 'routes.willCreateCrag' | translate }}
              </p>
            }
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
  private static readonly DRAFT_NEW_AREA_ID = -1;
  private static readonly DRAFT_NEW_CRAG_ID = -1;

  private readonly isBrowser = inject(IS_BROWSER);
  private readonly areas = inject(AreasService);
  private readonly crags = inject(CragsService);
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
    {
      cragId?: number;
      areaId?: number;
      routeData?: MinimalRoute;
      eightAnuHint?: EightAnuRouteImportHint;
    }
  > | null = (() => {
    try {
      return injectContext<
        TuiDialogContext<
          string | boolean | null,
          {
            cragId?: number;
            areaId?: number;
            routeData?: MinimalRoute;
            eightAnuHint?: EightAnuRouteImportHint;
          }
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
  eightAnuHint: InputSignal<EightAnuRouteImportHint | undefined> = input<
    EightAnuRouteImportHint | undefined
  >(undefined);

  private readonly dialogCragId = this._dialogCtx?.data?.cragId;
  private readonly dialogAreaId = this._dialogCtx?.data?.areaId;
  private readonly dialogRouteData = this._dialogCtx?.data?.routeData;
  private readonly dialogEightAnuHint = this._dialogCtx?.data?.eightAnuHint;

  private readonly effectiveCragId: Signal<number | undefined> = computed(
    () => this.dialogCragId ?? this.cragId(),
  );
  private readonly effectiveAreaId: Signal<number | undefined> = computed(
    () => this.dialogAreaId ?? this.areaId(),
  );
  private readonly effectiveRouteData: Signal<MinimalRoute | undefined> =
    computed(() => this.dialogRouteData ?? this.routeData());
  private readonly effectiveEightAnuHint: Signal<
    EightAnuRouteImportHint | undefined
  > = computed(() => this.dialogEightAnuHint ?? this.eightAnuHint());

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
  private isEightAnuAreaApplied = false;
  private isEightAnuCragApplied = false;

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
      const rows: AreaDto[] = [];
      const pageSize = 1000;
      for (let from = 0; ; from += pageSize) {
        const { data } = await this.supabase.client
          .from('areas')
          .select('*')
          .order('name')
          .range(from, from + pageSize - 1);
        if (!data?.length) break;
        rows.push(...(data as AreaDto[]));
        if (data.length < pageSize) break;
      }
      return rows;
    },
  });

  protected readonly cragOptions = resource<CragDto[], number | null>({
    params: () => {
      const id = this.model().area?.id;
      return id && id > 0 ? id : null;
    },
    loader: async ({ params: areaId }) => {
      await this.supabase.whenReady();
      if (!this.isBrowser || !areaId) return [];

      // 2. Get all crags of that area
      const { data: crags } = await this.supabase.client
        .from('crags')
        .select('id, name, slug, eight_anu_sector_slugs')
        .eq('area_id', areaId)
        .order('name');

      return (crags as CragDto[]) || [];
    },
  });

  protected readonly draftArea = computed<AreaDto | null>(() => {
    const hint = this.effectiveEightAnuHint();
    if (!hint?.areaName) return null;
    return {
      id: RouteFormComponent.DRAFT_NEW_AREA_ID,
      name: hint.areaName,
      slug: hint.areaSlug || slugify(hint.areaName),
      eight_anu_crag_slugs: hint.areaSlug ? [hint.areaSlug] : [],
      created_at: '',
      is_public: true,
      price: 0,
      user_creator_id: null,
      warning_en: null,
      warning_es: null,
    };
  });

  protected readonly draftCrag = computed<CragDto | null>(() => {
    const hint = this.effectiveEightAnuHint();
    if (!hint?.cragName) return null;
    return {
      id: RouteFormComponent.DRAFT_NEW_CRAG_ID,
      area_id: this.model().area?.id ?? RouteFormComponent.DRAFT_NEW_AREA_ID,
      name: hint.cragName,
      slug: hint.cragSlug || slugify(hint.cragName),
      eight_anu_sector_slugs: hint.cragSlug ? [hint.cragSlug] : [],
      approach: null,
      created_at: '',
      description_en: null,
      description_es: null,
      latitude: null,
      longitude: null,
      user_creator_id: null,
      warning_en: null,
      warning_es: null,
    };
  });

  protected readonly isDraftArea = computed(
    () => this.model().area?.id === RouteFormComponent.DRAFT_NEW_AREA_ID,
  );

  protected readonly isDraftCrag = computed(
    () => this.model().crag?.id === RouteFormComponent.DRAFT_NEW_CRAG_ID,
  );

  protected readonly areaSelectItems = computed<AreaDto[]>(() => {
    const existing = this.areaOptions.value() || [];
    const draft = this.draftArea();
    if (!draft) return existing;
    const hint = this.effectiveEightAnuHint();
    if (
      hint &&
      findMatchingArea(existing, hint.areaName, hint.areaSlug) !== null
    ) {
      return existing;
    }
    return [draft, ...existing];
  });

  protected readonly cragSelectItems = computed<CragDto[]>(() => {
    const existing = this.cragOptions.value() || [];
    const draft = this.draftCrag();
    if (!draft || !this.model().area) return existing;
    const hint = this.effectiveEightAnuHint();
    if (
      hint &&
      !this.isDraftArea() &&
      findMatchingCrag(existing, hint.cragName, hint.cragSlug) !== null
    ) {
      return existing;
    }
    return [draft, ...existing];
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
      this.hasManualEdits = true;
      const nextCrag =
        area?.id === RouteFormComponent.DRAFT_NEW_AREA_ID
          ? this.draftCrag()
          : null;
      this.model.update((m) => ({ ...m, area, crag: nextCrag }));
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

    // 4. Resolve 8a.nu import hint against existing areas (or prefill a new draft area + crag)
    effect(() => {
      const hint = this.effectiveEightAnuHint();
      if (!hint || this.isEightAnuAreaApplied || this.isEdit()) return;
      if (this.areaOptions.status() !== 'resolved') return;

      const areas = this.areaOptions.value() || [];
      const currentArea = untracked(() => this.model().area);
      if (currentArea) {
        this.isEightAnuAreaApplied = true;
        return;
      }

      const matchedArea = findMatchingArea(areas, hint.areaName, hint.areaSlug);
      this.isEightAnuAreaApplied = true;

      if (matchedArea) {
        untracked(() => {
          this.model.update((m) => ({ ...m, area: matchedArea }));
        });
      } else {
        const draftArea = untracked(() => this.draftArea());
        const draftCrag = untracked(() => this.draftCrag());
        this.isEightAnuCragApplied = true;
        untracked(() => {
          this.model.update((m) => ({
            ...m,
            area: draftArea,
            crag: draftCrag,
          }));
        });
      }
    });

    // 5. Once an existing area matched from 8a.nu hint, resolve its crag (or prefill a new draft crag)
    effect(() => {
      const hint = this.effectiveEightAnuHint();
      if (
        !hint ||
        !this.isEightAnuAreaApplied ||
        this.isEightAnuCragApplied ||
        this.isEdit()
      ) {
        return;
      }

      const currentArea = this.model().area;
      if (!currentArea || currentArea.id <= 0) return;
      if (this.cragOptions.status() !== 'resolved') return;

      const crags = this.cragOptions.value() || [];
      const currentCrag = untracked(() => this.model().crag);
      if (currentCrag) {
        this.isEightAnuCragApplied = true;
        return;
      }

      const matchedCrag = findMatchingCrag(crags, hint.cragName, hint.cragSlug);
      const nextCrag = matchedCrag ?? untracked(() => this.draftCrag());
      this.isEightAnuCragApplied = true;

      if (nextCrag) {
        untracked(() => {
          this.model.update((m) => ({ ...m, crag: nextCrag }));
        });
      }
    });
  }

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    submit(this.routeForm, async () => {
      const {
        area,
        crag,
        name,
        slug,
        grade,
        climbing_kind,
        height,
        equippers,
        eight_anu_route_slugs,
      } = this.model();
      if (!crag) return;

      try {
        let resolvedAreaId = area?.id ?? null;
        let resolvedCragId = crag.id;

        if (area && area.id === RouteFormComponent.DRAFT_NEW_AREA_ID) {
          const uniqueAreaSlug = await this.slugService.getUniqueSlug(
            'areas',
            slugify(area.name),
          );
          const createdArea = await this.areas.create({
            name: area.name,
            slug: uniqueAreaSlug,
            eight_anu_crag_slugs: area.eight_anu_crag_slugs ?? [],
          });
          if (!createdArea) return;
          resolvedAreaId = createdArea.id;
        }

        if (crag.id === RouteFormComponent.DRAFT_NEW_CRAG_ID) {
          if (!resolvedAreaId || resolvedAreaId <= 0) return;
          const uniqueCragSlug = await this.slugService.getUniqueSlug(
            'crags',
            slugify(crag.name),
          );
          const createdCrag = await this.crags.create({
            area_id: resolvedAreaId,
            name: crag.name,
            slug: uniqueCragSlug,
            eight_anu_sector_slugs: crag.eight_anu_sector_slugs ?? [],
          });
          if (!createdCrag) return;
          resolvedCragId = createdCrag.id;
        }

        if (!resolvedCragId || resolvedCragId <= 0) return;

        let result: RouteDto | null = null;
        if (this.isEdit() && this.editingId) {
          result = await this.routes.update(this.editingId, {
            crag_id: resolvedCragId,
            name,
            slug,
            grade,
            climbing_kind,
            height,
            eight_anu_route_slugs,
          });
        } else {
          result = await this.routes.create({
            crag_id: resolvedCragId,
            name,
            slug: slug || slugify(name),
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
