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
import {
  form,
  FormField,
  required,
  min,
  max,
  submit,
} from '@angular/forms/signals';

import { TuiIdentityMatcher } from '@taiga-ui/cdk';
import { type TuiDialogContext } from '@taiga-ui/core';
import {
  TuiButton,
  TuiError,
  TuiFilterByInputPipe,
  TuiInput,
  TuiLabel,
  TuiScrollbar,
  TuiTextfield,
} from '@taiga-ui/core';
import {
  TuiTextarea,
  TuiInputChip,
  TuiChevron,
  TuiDataListWrapper,
  TuiComboBox,
  TuiSelect,
} from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe } from '@ngx-translate/core';

import { AuthStateService } from '../../services/auth-state.service';
import { CragsService } from '../../services/crags.service';
import { SlugService } from '../../services/slug.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { UnsavedChangesService } from '../../services/unsaved-changes.service';

import { AreaDto } from '../../models';

import { handleErrorToast, slugify } from '../../utils';

import { IS_BROWSER } from '../../app/is-browser';
import {
  CoordinatesFieldsComponent,
  CoordinatesValue,
} from '../location/coordinates-fields';
import { CounterComponent } from '../ui/counter';

interface MinimalCrag {
  id?: number;
  area_id?: number;
  name: string;
  slug?: string;
  latitude?: number | null;
  longitude?: number | null;
  approach?: number | null;
  description_es?: string | null;
  description_en?: string | null;
  warning_es?: string | null;
  warning_en?: string | null;
  eight_anu_sector_slugs?: string[];
}

interface CragFormModel {
  name: string;
  slug: string;
  latitude: number | null;
  longitude: number | null;
  approach: number | null;
  description_es: string;
  description_en: string;
  warning_es: string;
  warning_en: string;
  area: AreaDto | null;
  eight_anu_sector_slugs: string[] | null;
}

@Component({
  selector: 'app-crag-form',
  imports: [
    CoordinatesFieldsComponent,
    CounterComponent,
    FormField,
    FormsModule,
    TranslatePipe,
    TuiButton,
    TuiChevron,
    TuiComboBox,
    TuiDataListWrapper,
    TuiError,
    TuiFilterByInputPipe,
    TuiInput,
    TuiInputChip,
    TuiLabel,
    TuiScrollbar,
    TuiSelect,
    TuiTextarea,
    TuiTextfield,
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

          <tui-textfield>
            <label tuiLabel for="crag-name">{{ 'name' | translate }}</label>
            <input
              tuiInput
              id="crag-name"
              [formField]="cragForm.name"
              type="text"
              autocomplete="off"
            />
          </tui-textfield>
          @if (cragForm.name().invalid() && cragForm.name().touched()) {
            <tui-error [error]="'errors.required' | translate" />
          }

          @if (isEdit() || authState.isAdmin()) {
            <tui-textfield>
              <label tuiLabel for="crag-slug">{{ 'slug' | translate }}</label>
              <input
                tuiInput
                id="crag-slug"
                [formField]="cragForm.slug"
                type="text"
                autocomplete="off"
              />
            </tui-textfield>
            @if (cragForm.slug().invalid() && cragForm.slug().touched()) {
              <tui-error [error]="'errors.required' | translate" />
            }
          }

          <app-coordinates-fields
            [latitude]="model().latitude"
            [longitude]="model().longitude"
            (coordinatesChange)="onCoordinatesChange($event)"
            rowClass="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            <app-counter
              [ngModel]="model().approach"
              (ngModelChange)="onApproachChange($event)"
              name="approach"
              label="approach"
              suffix="min."
            />
          </app-coordinates-fields>

          <tui-textfield>
            <label tuiLabel for="desc-es">{{
              'description_es' | translate
            }}</label>
            <textarea
              tuiTextarea
              id="desc-es"
              [ngModel]="model().description_es"
              (ngModelChange)="updateField('description_es', $event)"
              name="description_es"
            ></textarea>
          </tui-textfield>

          <tui-textfield>
            <label tuiLabel for="desc-en">{{
              'description_en' | translate
            }}</label>
            <textarea
              tuiTextarea
              id="desc-en"
              [ngModel]="model().description_en"
              (ngModelChange)="updateField('description_en', $event)"
              name="description_en"
            ></textarea>
          </tui-textfield>

          <tui-textfield>
            <label tuiLabel for="warn-es">{{ 'warning_es' | translate }}</label>
            <textarea
              tuiTextarea
              id="warn-es"
              [ngModel]="model().warning_es"
              (ngModelChange)="updateField('warning_es', $event)"
              name="warning_es"
            ></textarea>
          </tui-textfield>

          <tui-textfield>
            <label tuiLabel for="warn-en">{{ 'warning_en' | translate }}</label>
            <textarea
              tuiTextarea
              id="warn-en"
              [ngModel]="model().warning_en"
              (ngModelChange)="updateField('warning_en', $event)"
              name="warning_en"
            ></textarea>
          </tui-textfield>

          @if (isEdit()) {
            <tui-textfield multi class="block">
              <label tuiLabel for="eight-anu-slugs">
                {{ 'import8a.slugs' | translate }}
              </label>
              <input
                tuiInputChip
                id="eight-anu-slugs"
                [ngModel]="model().eight_anu_sector_slugs"
                (ngModelChange)="onSlugsChange($event)"
                name="eight_anu_sector_slugs"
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
            cragForm.name().invalid() ||
            (isEdit() && cragForm.slug().invalid()) ||
            (!cragForm.name().dirty() && !isEdit()) ||
            cragForm().submitting()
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
export class CragFormComponent {
  protected readonly authState = inject(AuthStateService);
  private readonly crags = inject(CragsService);

  private readonly supabase = inject(SupabaseService);
  private readonly slugService = inject(SlugService);
  private readonly isBrowser = inject(IS_BROWSER);

  private readonly location = inject(Location);
  private readonly toast = inject(ToastService);
  private readonly unsavedChanges = inject(UnsavedChangesService);
  private readonly _dialogCtx: TuiDialogContext<
    string | boolean | null,
    { areaId?: number; cragData?: MinimalCrag }
  > | null = (() => {
    try {
      return injectContext<
        TuiDialogContext<
          string | boolean | null,
          { areaId?: number; cragData?: MinimalCrag }
        >
      >();
    } catch {
      return null;
    }
  })();

  private hasManualEdits = false;
  private readonly unsavedGuard = this.unsavedChanges.register(
    () => this.cragForm().dirty() || this.hasManualEdits,
    { dialogContext: this._dialogCtx },
  );

  // Alternative inputs for embedded or route use (edit/create)
  areaId: InputSignal<number | undefined> = input<number | undefined>(
    undefined,
  );
  cragData: InputSignal<MinimalCrag | undefined> = input<
    MinimalCrag | undefined
  >(undefined);

  private readonly dialogAreaId = this._dialogCtx?.data?.areaId;
  private readonly dialogCragData = this._dialogCtx?.data?.cragData;

  private readonly effectiveAreaId: Signal<number | undefined> = computed(
    () => this.dialogAreaId ?? this.areaId(),
  );
  private readonly effectiveCragData: Signal<MinimalCrag | undefined> =
    computed(() => this.dialogCragData ?? this.cragData());

  readonly isEdit: Signal<boolean> = computed(
    () => !!this.effectiveCragData()?.id,
  );

  model = signal<CragFormModel>({
    name: '',
    slug: '',
    latitude: null,
    longitude: null,
    approach: null,
    description_es: '',
    description_en: '',
    warning_es: '',
    warning_en: '',
    area: null,
    eight_anu_sector_slugs: [],
  });

  cragForm = form<CragFormModel>(this.model, (schemaPath) => {
    required(schemaPath.name);
    required(schemaPath.area);
    required(schemaPath.slug, {
      when: () => this.isEdit(),
    });
    min(schemaPath.latitude, -90);
    max(schemaPath.latitude, 90);
    min(schemaPath.longitude, -180);
    max(schemaPath.longitude, 180);
    min(schemaPath.approach, 0);
  });

  private editingId: number | null = null;

  private isInitialized = false;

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

  protected readonly areaStringify = (area: AreaDto): string => area.name;

  protected readonly areaIdentityMatcher: TuiIdentityMatcher<AreaDto> = (
    a,
    b,
  ) => a.id === b.id;

  onAreaChange(area: AreaDto | null): void {
    this.model.update((m) => ({ ...m, area }));
  }

  constructor() {
    // Prefill in edit mode
    effect(() => {
      const data = this.effectiveCragData();
      const initialAreaId = this.effectiveAreaId();
      const options = this.areaOptions.value();

      if (this.isInitialized) return;

      // Wait for options to be available if we need to match an area
      if (!options?.length) return;

      untracked(() => {
        if (!this.model().area) {
          if (initialAreaId) {
            const selectedArea = options.find((a) => a.id === initialAreaId);
            if (selectedArea) {
              this.model.update((m) => ({ ...m, area: selectedArea }));
            }
          }
        }
      });

      if (!data) {
        this.isInitialized = true;
        return;
      }

      this.editingId = data.id || null;

      const currentSlugs = untracked(() => this.model().eight_anu_sector_slugs);

      this.model.set({
        name: data.name ?? '',
        slug: data.slug ?? '',
        latitude: data.latitude ?? null,
        longitude: data.longitude ?? null,
        approach: data.approach ?? null,
        description_es: data.description_es ?? '',
        description_en: data.description_en ?? '',
        warning_es: data.warning_es ?? '',
        warning_en: data.warning_en ?? '',
        area: this.model().area,
        eight_anu_sector_slugs:
          data.eight_anu_sector_slugs || currentSlugs || [],
      });

      if (data.area_id) {
        const selectedArea = options.find((a) => a.id === data.area_id);
        if (selectedArea) {
          untracked(() => {
            this.model.update((m) => ({ ...m, area: selectedArea }));
          });
        }
      }

      if (data.id) {
        this.fetchFullCragData(data.id);
      }

      this.isInitialized = true;
    });

    // Synchronous auto-slug preview update
    effect(() => {
      if (this.isEdit()) return;
      const name = this.model().name;
      if (!name) return;

      const generatedSlug = slugify(name);
      untracked(() => {
        const currentSlug = this.model().slug;
        if (currentSlug !== generatedSlug) {
          this.model.update((m) => ({ ...m, slug: generatedSlug }));
        }
      });
    });
  }

  protected updateField<K extends keyof CragFormModel>(
    field: K,
    val: CragFormModel[K],
  ): void {
    this.model.update((m) => ({ ...m, [field]: val }));
  }

  private async fetchFullCragData(id: number) {
    const { data, error } = await this.crags.getById(id);
    if (data && !error) {
      this.model.update((m) => ({
        ...m,
        eight_anu_sector_slugs: data.eight_anu_sector_slugs || [],
      }));
    }
  }

  async onSubmit(event?: Event): Promise<void> {
    event?.preventDefault();
    event?.stopPropagation();

    submit(this.cragForm, async () => {
      const value = this.model();
      const name = value.name;

      let finalSlug = value.slug;
      if (!this.isEdit() || !finalSlug) {
        const baseSlug = slugify(name || 'sector');
        finalSlug = await this.slugService.getUniqueSlug(
          'crags',
          baseSlug,
          value.area?.slug || undefined,
        );
      }

      const base = {
        name,
        slug: finalSlug,
        latitude: value.latitude,
        longitude: value.longitude,
        approach: value.approach,
        description_es: value.description_es,
        description_en: value.description_en,
        warning_es: value.warning_es,
        warning_en: value.warning_en,
        eight_anu_sector_slugs: value.eight_anu_sector_slugs,
      };

      try {
        if (this.isEdit()) {
          if (this.editingId == null) return;
          await this.crags.update(this.editingId, {
            ...base,
            area_id: value.area?.id,
          });
        } else {
          const area_id = value.area?.id;
          if (!area_id) return; // area required to create
          await this.crags.create({ area_id, ...base, slug: value.slug });
        }
        this.unsavedGuard.markClean();
        if (this._dialogCtx) {
          this._dialogCtx.completeWith(
            this.isEdit() ? value.slug || true : true,
          );
        } else {
          void this.goBack();
        }
      } catch (error) {
        console.error('[CragFormComponent] Error submitting crag:', error);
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

  onSlugsChange(slugs: string[] | null): void {
    this.hasManualEdits = true;
    this.model.update((m) => ({ ...m, eight_anu_sector_slugs: slugs }));
  }

  onCoordinatesChange({ latitude, longitude }: CoordinatesValue): void {
    this.hasManualEdits = true;
    this.model.update((m) => ({ ...m, latitude, longitude }));
  }

  onApproachChange(value: number | null): void {
    this.hasManualEdits = true;
    this.model.update((m) => ({ ...m, approach: value }));
  }
}
