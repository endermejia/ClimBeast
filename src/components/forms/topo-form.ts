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

import { TuiIdentityMatcher, tuiIsString, TuiTime } from '@taiga-ui/cdk';
import { type TuiDialogContext } from '@taiga-ui/core';
import {
  TuiButton,
  TuiCell,
  TuiCheckbox,
  TuiDataList,
  TuiDialogService,
  TuiDropdown,
  TuiFilterByInputPipe,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiLoader,
  TuiOptGroup,
  TuiScrollbar,
  TuiTitle,
} from '@taiga-ui/core';
import {
  TuiChevron,
  TuiInputChip,
  TuiInputFiles,
  TuiInputTime,
  TuiMultiSelect,
} from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe } from '@ngx-translate/core';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { AuthStateService } from '../../services/auth-state.service';
import { CragRoutesDataService } from '../../services/crag-routes-data.service';
import { IndoorDataService } from '../../services/indoor-data.service';
import { IndoorService } from '../../services/indoor.service';
import { OutdoorDataService } from '../../services/outdoor-data.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { ToposService } from '../../services/topos.service';
import { UnsavedChangesService } from '../../services/unsaved-changes.service';

import {
  GRADE_NUMBER_TO_LABEL,
  IndoorCenterDto,
  IndoorRouteDto,
  IndoorTopoFormData,
  RouteDto,
  RouteWithExtras,
  SelectedRoute,
  TopoDetail,
  TopoDto,
  TopoInsertDto,
  TopoPath,
  topoPathToJson,
  TopoRouteWithRoute,
  TopoUpdateDto,
  VERTICAL_LIFE_GRADES,
  WallPanel,
} from '../../models';

import { ShadeInfoPipe } from '../../pipes';

import {
  generateThumbnail,
  handleErrorToast,
  openImageEditor,
  slugify,
} from '../../utils';

import { ImageEditorConfig } from '../dialogs/image-editor-dialog';

import { GradeComponent } from '../ui/avatar-grade';

@Component({
  selector: 'app-topo-form',
  imports: [
    FormField,
    FormsModule,
    GradeComponent,
    ShadeInfoPipe,
    TranslatePipe,
    TuiButton,
    TuiCell,
    TuiCheckbox,
    TuiChevron,
    TuiDataList,
    TuiDropdown,
    TuiFilterByInputPipe,
    TuiIcon,
    TuiInput,
    TuiInputChip,
    TuiInputFiles,
    TuiInputTime,
    TuiLabel,
    TuiLoader,
    TuiMultiSelect,
    TuiOptGroup,
    TuiScrollbar,
    TuiTitle,
  ],
  template: `
    <form class="lw-form-sheet relative" (submit.zoneless)="onSubmit($event)">
      <tui-scrollbar class="lw-form-sheet-body">
        <div class="flex flex-col gap-5">
          <!-- Section 1: Basic info & wall photo -->
          <section class="flex flex-col gap-4">
            <tui-textfield>
              <label tuiLabel for="name">{{ 'topos.name' | translate }}</label>
              <input
                tuiInput
                id="name"
                [formField]="topoForm.name"
                autocomplete="off"
              />
            </tui-textfield>

            @if (isIndoor()) {
              <section class="flex flex-col gap-3">
                <tui-textfield>
                  <label tuiLabel for="wallAngle">{{
                    'topos.wallAngle' | translate
                  }}</label>
                  <input
                    tuiInput
                    id="wallAngle"
                    type="number"
                    min="-35"
                    max="60"
                    step="1"
                    [ngModel]="wallAngleDegrees()"
                    (ngModelChange)="onWallAngleChange($event)"
                    [ngModelOptions]="{ standalone: true }"
                    autocomplete="off"
                  />
                </tui-textfield>
                <p class="text-xs opacity-70 m-0 px-1">
                  {{ 'topos.wallAngleHint' | translate }}
                </p>

                <div class="flex items-center justify-between px-1">
                  <p class="text-sm font-bold m-0">
                    {{ 'topos.wallPanels' | translate }}
                  </p>
                  <button
                    tuiButton
                    type="button"
                    size="xs"
                    appearance="secondary"
                    iconStart="@tui.plus"
                    (click)="addWallPanel()"
                  >
                    {{ 'topos.wallPanelAdd' | translate }}
                  </button>
                </div>
                @if (wallPanels().length > 0) {
                  <p class="text-xs opacity-70 m-0 px-1">
                    {{ 'topos.wallPanelZoneHint' | translate }}
                  </p>
                }
                @for (panel of wallPanels(); track $index) {
                  <div
                    class="rounded-xl border border-(--tui-border-normal) p-3 flex flex-col gap-2"
                  >
                    <div class="grid grid-cols-4 gap-2">
                      @for (field of panelZoneFields; track field) {
                        <tui-textfield>
                          <label tuiLabel>{{ field }} %</label>
                          <input
                            tuiInput
                            type="number"
                            min="0"
                            max="100"
                            step="1"
                            [ngModel]="panelPercent(panel, field)"
                            (ngModelChange)="
                              onPanelZoneChange($index, field, $event)
                            "
                            [ngModelOptions]="{ standalone: true }"
                            autocomplete="off"
                          />
                        </tui-textfield>
                      }
                    </div>
                    <div class="flex items-end gap-2">
                      <tui-textfield class="flex-1">
                        <label tuiLabel>{{
                          'topos.wallPanelAngle' | translate
                        }}</label>
                        <input
                          tuiInput
                          type="number"
                          min="-35"
                          max="60"
                          step="1"
                          [ngModel]="panel.angle_degrees"
                          (ngModelChange)="onPanelAngleChange($index, $event)"
                          [ngModelOptions]="{ standalone: true }"
                          autocomplete="off"
                        />
                      </tui-textfield>
                      <button
                        tuiButton
                        type="button"
                        size="s"
                        appearance="flat-destructive"
                        iconStart="@tui.trash"
                        (click)="removeWallPanel($index)"
                      >
                        {{ 'topos.wallPanelRemove' | translate }}
                      </button>
                    </div>
                    <div
                      class="relative h-16 rounded-lg bg-(--tui-background-neutral-1) overflow-hidden"
                    >
                      <div
                        class="absolute border-2 border-emerald-500 bg-emerald-500/20"
                        [style.left.%]="panel.x * 100"
                        [style.top.%]="panel.y * 100"
                        [style.width.%]="panel.w * 100"
                        [style.height.%]="panel.h * 100"
                      ></div>
                    </div>
                  </div>
                }
              </section>
            }

            @if (isIndoor() && !isEdit() && archiveSourceTopoId()) {
              <div class="flex items-center gap-2 px-1 text-xs opacity-75">
                <tui-icon icon="@tui.info" class="shrink-0" />
                <span>{{ 'topos.newVersionArchiveHint' | translate }}</span>
              </div>
            }

            <!-- Visibility indicator -->
            @let crag = outdoorDataService.cragDetail();
            @if (!isIndoor() && crag) {
              @let isSecret =
                !crag.is_public && (crag.price === null || crag.price === 0);
              <div class="flex items-center gap-2 px-1 text-xs opacity-75">
                <tui-icon
                  [icon]="
                    isSecret
                      ? '@tui.lock'
                      : crag.is_public
                        ? '@tui.globe'
                        : '@tui.credit-card'
                  "
                />
                <span>
                  {{
                    (isSecret
                      ? 'topos.visibility.secret'
                      : crag.is_public
                        ? 'topos.visibility.public'
                        : 'topos.visibility.paywalled'
                    ) | translate
                  }}
                </span>
              </div>
            }

            @if (!isIndoor()) {
              <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 items-center">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label class="flex items-center gap-2 cursor-pointer">
                    <input
                      tuiCheckbox
                      type="checkbox"
                      [formField]="topoForm.shade_morning"
                      autocomplete="off"
                    />
                    <tui-icon
                      [icon]="
                        (
                          { shade_morning: true, shade_afternoon: false }
                          | shadeInfo
                        )?.icon
                      "
                    />
                    {{ 'filters.shade.morning' | translate }}
                  </label>

                  <label class="flex items-center gap-2 cursor-pointer">
                    <input
                      tuiCheckbox
                      type="checkbox"
                      [formField]="topoForm.shade_afternoon"
                      autocomplete="off"
                    />
                    <tui-icon
                      [icon]="
                        (
                          { shade_morning: false, shade_afternoon: true }
                          | shadeInfo
                        )?.icon
                      "
                    />
                    {{ 'filters.shade.afternoon' | translate }}
                  </label>
                </div>

                <tui-textfield
                  [style.opacity]="showShadeChangeHour() ? '1' : '0.5'"
                >
                  <label tuiLabel for="shade_change_hour">{{
                    'topos.shadeChangeHour' | translate
                  }}</label>
                  <input
                    tuiInputTime
                    id="shade_change_hour"
                    autocomplete="off"
                    [ngModel]="shadeChangeHourTime()"
                    (ngModelChange)="onShadeChangeHourChange($event)"
                    name="shade_change_hour"
                    [disabled]="!showShadeChangeHour()"
                  />
                </tui-textfield>
              </div>
            }

            <section class="flex flex-col gap-2.5">
              <div class="flex items-center justify-between px-1">
                <p
                  class="text-xs font-bold uppercase tracking-wider opacity-65 m-0"
                >
                  {{ 'topos.wallPhotoLabel' | translate }}
                </p>
              </div>

              <input
                #replacePhotoInput
                type="file"
                accept="image/*"
                class="hidden"
                (change)="onReplacePhotoSelected($event)"
              />

              @if (
                !photoValue() &&
                (!effectiveTopoData()?.photo || isExistingPhotoDeleted())
              ) {
                <label tuiInputFiles>
                  <input
                    accept="image/*"
                    type="file"
                    tuiInputFiles
                    [ngModel]="null"
                    [ngModelOptions]="{ standalone: true }"
                    (change)="onReplacePhotoSelected($event)"
                    autocomplete="off"
                  />
                </label>
              } @else {
                @let activePreview = previewUrl() || existingPhotoUrl();
                <div
                  class="rounded-2xl border border-(--tui-border-normal) bg-(--tui-background-neutral-1)/30 overflow-hidden"
                >
                  <!-- Clean photo status bar (no raw storage paths) -->
                  <div
                    class="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-(--tui-border-normal)/60"
                  >
                    <div class="flex items-center gap-2 min-w-0">
                      <tui-icon
                        icon="@tui.circle-check"
                        class="text-base text-emerald-500 shrink-0"
                      />
                      <div class="min-w-0">
                        <p class="text-sm font-medium m-0 truncate">
                          @if (photoValue(); as file) {
                            {{ file.name }}
                          } @else {
                            {{ 'topos.photoLoaded' | translate }}
                          }
                        </p>
                        @if (photoMetaSummary(); as meta) {
                          <p class="text-xs opacity-65 m-0">{{ meta }}</p>
                        }
                      </div>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                      <button
                        tuiButton
                        type="button"
                        size="xs"
                        appearance="secondary"
                        iconStart="@tui.refresh-cw"
                        [disabled]="isSubmitting() || isUpdatingLegacy()"
                        (click.zoneless)="replacePhotoInput.click()"
                      >
                        {{ 'topos.replacePhoto' | translate }}
                      </button>
                      @if (photoValue()) {
                        <button
                          tuiButton
                          type="button"
                          size="xs"
                          appearance="flat"
                          iconStart="@tui.x"
                          [disabled]="isSubmitting() || isUpdatingLegacy()"
                          (click.zoneless)="removePhotoFile()"
                        >
                          {{ 'cancel' | translate }}
                        </button>
                      }
                    </div>
                  </div>

                  <!-- Panoramic wall preview -->
                  @if (activePreview) {
                    <div
                      class="relative group cursor-pointer bg-black/5"
                      (click.zoneless)="
                        photoValue()
                          ? editPhoto(photoValue()!)
                          : editPhoto(null, activePreview)
                      "
                    >
                      <img
                        [src]="activePreview"
                        class="w-full h-auto max-h-52 object-cover block"
                        [alt]="model().name || 'Wall photo'"
                        (load)="onPreviewImageLoad($event)"
                      />
                      <div
                        class="absolute inset-0 bg-black/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <span
                          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/70 text-white text-xs font-medium"
                        >
                          <tui-icon icon="@tui.crop" class="text-sm" />
                          {{ 'edit' | translate }}
                        </span>
                      </div>
                    </div>
                  }
                </div>
              }
            </section>
          </section>

          <!-- Section 2: Drawing & Route Editing Banner -->
          @if (
            (previewUrl() || existingPhotoUrl()) &&
            (model().selectedRoutes.length > 0 || isIndoor())
          ) {
            <section
              class="rounded-2xl border border-(--tui-border-normal) bg-(--tui-background-neutral-1)/45 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <p class="text-sm font-bold m-0">
                    {{ 'topos.drawBannerTitle' | translate }}
                  </p>
                  @if (routesCount() > 0) {
                    <span
                      class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-(--tui-background-neutral-2) opacity-85"
                    >
                      {{
                        'topos.routesCountBadge'
                          | translate: { count: routesCount() }
                      }}
                    </span>
                  }
                </div>
                <p class="text-xs opacity-70 m-0 mt-1">
                  {{ 'topos.drawBannerDesc' | translate }}
                </p>
              </div>
              <button
                tuiButton
                type="button"
                appearance="accent"
                size="m"
                class="shrink-0"
                [iconStart]="'/image/topo.svg'"
                [disabled]="isSubmitting() || isUpdatingLegacy()"
                (click.zoneless)="openPathEditor()"
              >
                {{ 'topos.openLineEditorAction' | translate }}
              </button>
            </section>
          }

          @if (!isIndoor() && availableCrags().length > 0) {
            <div class="mt-2">
              <tui-textfield
                multi
                tuiChevron
                [stringify]="stringifyCrag"
                [disabledItemHandler]="strings"
                [identityMatcher]="cragIdentityMatcher"
              >
                <label tuiLabel for="crags-select">{{
                  'crags' | translate
                }}</label>
                <input
                  tuiInputChip
                  id="crags-select"
                  autocomplete="off"
                  [ngModel]="model().selectedCrags"
                  (ngModelChange)="onSelectedCragsChange($event)"
                  name="selectedCrags"
                  [placeholder]="'select' | translate"
                />
                <tui-input-chip *tuiItem />
                <tui-data-list *tuiDropdown>
                  <tui-opt-group
                    [label]="'crags' | translate"
                    tuiMultiSelectGroup
                  >
                    @for (
                      cragOption of availableCrags() | tuiFilterByInput;
                      track cragOption.id
                    ) {
                      <button type="button" new tuiOption [value]="cragOption">
                        {{ cragOption.name }}
                      </button>
                    }
                  </tui-opt-group>
                </tui-data-list>
              </tui-textfield>
            </div>
          }

          @if (!isIndoor()) {
            <div class="mt-4">
              <div class="flex items-center justify-between mb-2">
                <h3 class="text-lg font-semibold">
                  {{ 'topos.manageRoutes' | translate }}
                </h3>
              </div>
              <tui-textfield
                multi
                tuiChevron
                [stringify]="stringifyRoute"
                [disabledItemHandler]="strings"
                [identityMatcher]="routeIdentityMatcher"
              >
                <label tuiLabel for="routes-select">{{
                  'routes' | translate
                }}</label>
                <input
                  tuiInputChip
                  id="routes-select"
                  autocomplete="off"
                  [ngModel]="model().selectedRoutes"
                  (ngModelChange)="onSelectedRoutesChange($event)"
                  name="selectedRoutes"
                  [placeholder]="'select' | translate"
                />
                <tui-input-chip *tuiItem />
                <tui-data-list *tuiDropdown>
                  <tui-opt-group
                    [label]="'routes' | translate"
                    tuiMultiSelectGroup
                  >
                    @for (
                      route of availableRoutes() | tuiFilterByInput;
                      track route.id
                    ) {
                      <button type="button" new tuiOption [value]="route">
                        <div tuiCell size="s">
                          <app-grade
                            [grade]="route.grade ?? 0"
                            [kind]="route.climbing_kind"
                          />
                          <div tuiTitle>
                            {{ route.name }}
                            @if (routeIdsInOtherTopos().has(route.id)) {
                              <tui-icon
                                icon="@tui.image"
                                class="text-xs opacity-50"
                                style="font-size: 0.85rem"
                              />
                            }
                          </div>
                        </div>
                      </button>
                    }
                  </tui-opt-group>
                </tui-data-list>
              </tui-textfield>
            </div>
          }

          @if (isIndoor() && isEdit()) {
            <div class="pt-3 flex flex-col gap-3">
              @if (existingPhotoUrl()) {
                <!-- AI Tools Section -->
                <section
                  class="rounded-2xl border border-(--tui-border-normal) bg-(--tui-background-neutral-1)/40 p-3.5 flex flex-col gap-3"
                >
                  <div class="flex items-center gap-1.5 px-0.5">
                    <tui-icon icon="@tui.sparkles" class="text-sm opacity-70" />
                    <p
                      class="text-xs font-bold uppercase tracking-wider opacity-65 m-0"
                    >
                      {{ 'autoRoutes.aiSectionTitle' | translate }}
                    </p>
                  </div>

                  <!-- Row 1: Hold tracking -->
                  <div
                    class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div class="min-w-0">
                      <p class="text-sm font-semibold m-0">
                        {{ 'autoRoutes.holdsSetupTitle' | translate }}
                      </p>
                      <p class="text-xs opacity-70 m-0 mt-0.5">
                        @if (hasTrackedHolds()) {
                          {{
                            'autoRoutes.holdsSetupTrackedDesc'
                              | translate
                                : {
                                    count:
                                      trackedHoldsResource.value()?.length ?? 0,
                                  }
                          }}
                        } @else {
                          {{ 'autoRoutes.holdsSetupDesc' | translate }}
                        }
                      </p>
                    </div>
                    <button
                      tuiButton
                      type="button"
                      size="s"
                      appearance="secondary"
                      iconStart="@tui.scan-search"
                      class="shrink-0"
                      [disabled]="isSubmitting() || isUpdatingLegacy()"
                      (click.zoneless)="openAiHoldsSetup()"
                    >
                      {{
                        (hasTrackedHolds()
                          ? 'autoRoutes.editHoldsAiAction'
                          : 'autoRoutes.enableAiAction'
                        ) | translate
                      }}
                    </button>
                  </div>

                  <!-- Row 2: Batch route generation (only after holds are tracked) -->
                  @if (hasTrackedHolds()) {
                    <div
                      class="pt-3 border-t border-(--tui-border-normal)/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div class="min-w-0">
                        <p class="text-sm font-semibold m-0">
                          {{ 'autoRoutes.generateBatchTitle' | translate }}
                        </p>
                        <p class="text-xs opacity-70 m-0 mt-0.5">
                          {{ 'autoRoutes.generateBatchDesc' | translate }}
                        </p>
                      </div>
                      <button
                        tuiButton
                        type="button"
                        size="s"
                        appearance="secondary"
                        iconStart="@tui.sparkles"
                        class="shrink-0"
                        [disabled]="isSubmitting() || isUpdatingLegacy()"
                        (click.zoneless)="openAutoGenerateRoutes()"
                      >
                        {{ 'autoRoutes.generateBatchAction' | translate }}
                      </button>
                    </div>
                  }
                </section>
              }

              <!-- Lifecycle & Version Management Section -->
              <section
                class="rounded-2xl border border-(--tui-border-normal) bg-(--tui-background-neutral-1)/40 p-3.5 flex flex-col gap-3"
              >
                <div class="flex items-center gap-1.5 px-0.5">
                  <tui-icon icon="@tui.layers" class="text-sm opacity-70" />
                  <p
                    class="text-xs font-bold uppercase tracking-wider opacity-65 m-0"
                  >
                    {{ 'topos.lifecycleSectionTitle' | translate }}
                  </p>
                </div>

                @if (canCreateTopo()) {
                  <div
                    class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div class="min-w-0">
                      <p class="text-sm font-semibold m-0">
                        {{ 'topos.createNewVersionTitle' | translate }}
                      </p>
                      <p class="text-xs opacity-70 m-0 mt-0.5">
                        {{ 'topos.createNewVersionDesc' | translate }}
                      </p>
                    </div>
                    <button
                      tuiButton
                      type="button"
                      size="s"
                      appearance="secondary"
                      iconStart="@tui.image-plus"
                      class="shrink-0"
                      [disabled]="isSubmitting() || isUpdatingLegacy()"
                      (click.zoneless)="createNewTopoVersion()"
                    >
                      {{ 'topos.createNewVersionAction' | translate }}
                    </button>
                  </div>
                }

                <div
                  class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  [class.pt-3]="canCreateTopo()"
                  [class.border-t]="canCreateTopo()"
                  [class.border-(--tui-border-normal)/60]="canCreateTopo()"
                >
                  <div class="min-w-0">
                    <p class="text-sm font-semibold m-0">
                      {{
                        (model().legacy
                          ? 'topos.unmarkAsLegacyTitle'
                          : 'topos.markAsLegacyTitle'
                        ) | translate
                      }}
                    </p>
                    <p class="text-xs opacity-70 m-0 mt-0.5">
                      {{
                        (model().legacy
                          ? 'topos.unmarkAsLegacyDesc'
                          : 'topos.markAsLegacyDesc'
                        ) | translate
                      }}
                    </p>
                  </div>
                  <button
                    tuiButton
                    type="button"
                    size="s"
                    class="shrink-0"
                    appearance="secondary"
                    [iconStart]="
                      model().legacy ? '@tui.archive-restore' : '@tui.archive'
                    "
                    [disabled]="isSubmitting() || isUpdatingLegacy()"
                    (click.zoneless)="toggleIndoorTopoLegacy()"
                  >
                    {{
                      (model().legacy
                        ? 'topos.unmarkAsLegacyAction'
                        : 'topos.markAsLegacyAction'
                      ) | translate
                    }}
                  </button>
                </div>
              </section>
            </div>
          }
        </div>
      </tui-scrollbar>

      <div class="lw-form-sheet-footer">
        @if (isEdit()) {
          <span class="hidden sm:inline text-xs opacity-60 mr-auto">
            {{ 'topos.saveChangesHint' | translate }}
          </span>
        }
        <button
          tuiButton
          size="m"
          appearance="flat"
          type="button"
          [disabled]="isSubmitting()"
          (click.zoneless)="goBack()"
        >
          {{ 'cancel' | translate }}
        </button>
        <button
          [disabled]="
            topoForm.name().invalid() ||
            topoForm.shade_change_hour().invalid() ||
            topoForm().submitting() ||
            isSubmitting()
          "
          tuiButton
          size="m"
          appearance="primary"
          type="submit"
        >
          {{ (isEdit() ? 'topos.saveChanges' : 'create') | translate }}
        </button>
      </div>

      @if (isSubmitting()) {
        <div
          class="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-(--tui-background-base)/70 backdrop-blur-[1px]"
          aria-busy="true"
        >
          <tui-loader size="xl" />
        </div>
      }
    </form>
  `,
  host: { class: 'flex grow min-h-0' },
})
export class TopoFormComponent {
  private readonly topos = inject(ToposService);
  protected readonly outdoorDataService = inject(OutdoorDataService);
  protected readonly indoorDataService = inject(IndoorDataService);
  private readonly cragRoutesData = inject(CragRoutesDataService);
  private readonly location = inject(Location);
  private readonly toast = inject(ToastService);
  private readonly appDialogs = inject(AppDialogsService);
  private readonly dialogs = inject(TuiDialogService);
  private readonly supabase = inject(SupabaseService);
  protected readonly indoor = inject(IndoorService);
  private readonly authState = inject(AuthStateService);
  private readonly unsavedChanges = inject(UnsavedChangesService);

  private readonly _dialogCtx: TuiDialogContext<
    string | boolean | null,
    {
      cragId?: number;
      topoData?: TopoDetail;
      outdoorData?: TopoDetail;
      initialRouteIds?: (number | string)[];
      type?: 'indoor' | 'outdoor';
      centerId?: string;
      center?: IndoorCenterDto;
      indoorTopoData?: IndoorTopoFormData;
      initialRoutes?: (IndoorRouteDto & { path?: TopoPath | null })[];
      initialName?: string;
      archiveSourceTopoId?: string;
    }
  > | null = (() => {
    try {
      return injectContext<
        TuiDialogContext<
          string | boolean | null,
          {
            cragId?: number;
            topoData?: TopoDetail;
            outdoorData?: TopoDetail;
            initialRouteIds?: (number | string)[];
            type?: 'indoor' | 'outdoor';
            centerId?: string;
            center?: IndoorCenterDto;
            indoorTopoData?: IndoorTopoFormData;
            initialRoutes?: (IndoorRouteDto & { path?: TopoPath | null })[];
            initialName?: string;
            archiveSourceTopoId?: string;
          }
        >
      >();
    } catch {
      return null;
    }
  })();

  cragId: InputSignal<number | undefined> = input<number | undefined>(
    undefined,
  );
  topoData: InputSignal<TopoDetail | undefined> = input<TopoDetail | undefined>(
    undefined,
  );

  typeInput = input<'indoor' | 'outdoor'>('outdoor');
  centerIdInput = input<string | undefined>(undefined);
  centerInput = input<IndoorCenterDto | null>(null);

  protected readonly type: Signal<'indoor' | 'outdoor'> = computed(
    () => this._dialogCtx?.data?.type ?? this.typeInput(),
  );

  protected readonly isIndoor: Signal<boolean> = computed(
    () => this.type() === 'indoor',
  );

  protected readonly centerId: Signal<string | undefined> = computed(
    () => this._dialogCtx?.data?.centerId ?? this.centerIdInput(),
  );

  protected readonly indoorCenterResource = resource({
    params: () => {
      if (!this.isIndoor()) return null;
      if (this._dialogCtx?.data?.center || this.centerInput()) return null;
      return this.centerId();
    },
    loader: async ({ params: centerId }) => {
      if (!centerId) return null;
      return await this.indoor.getCenterById(centerId);
    },
  });

  readonly effectiveCenter = computed<IndoorCenterDto | null>(() => {
    return (
      this._dialogCtx?.data?.center ??
      this.centerInput() ??
      this.indoorCenterResource.value() ??
      null
    );
  });

  readonly canCreateRoute = computed<boolean>(() => {
    if (!this.isIndoor()) return false;
    const center = this.effectiveCenter();
    if (center) {
      return this.authState.canCreateIndoorRoute(center);
    }
    const centerId = this.centerId();
    return centerId ? this.authState.canCreateIndoorInCenter(centerId) : false;
  });

  readonly canCreateTopo = computed<boolean>(() => {
    if (!this.isIndoor()) return false;
    const center = this.effectiveCenter();
    if (center) {
      return this.authState.canCreateIndoorTopo(center);
    }
    const centerId = this.centerId();
    return centerId ? this.authState.canCreateIndoorInCenter(centerId) : false;
  });

  protected readonly archiveSourceTopoId = computed<string | undefined>(
    () => this._dialogCtx?.data?.archiveSourceTopoId,
  );

  private readonly dialogCragId = this._dialogCtx?.data?.cragId;
  private readonly dialogTopoData = computed(() => {
    const data = this._dialogCtx?.data;
    if (!data) return undefined;
    if (data.type === 'indoor' && data.indoorTopoData) {
      return {
        id: data.indoorTopoData.id,
        name: data.indoorTopoData.name,
        photo: data.indoorTopoData.image_url || data.indoorTopoData.photo,
        legacy: data.indoorTopoData.legacy,
        center_id: data.centerId,
        topo_routes: (data.initialRoutes || []).map((r, idx) => ({
          route_id: r.id,
          number: idx + 1,
          path: r.path,
          route: r,
        })),
      } as unknown as TopoDetail;
    }
    return data.outdoorData || data.topoData;
  });
  private readonly initialRouteIds =
    this._dialogCtx?.data?.initialRouteIds ?? [];

  protected readonly effectiveCragId: Signal<number | undefined> = computed(
    () => this.dialogCragId ?? this.cragId(),
  );
  protected readonly effectiveTopoData: Signal<TopoDetail | undefined> =
    computed(() => this.dialogTopoData() ?? this.topoData());

  readonly isEdit: Signal<boolean> = computed(() => {
    if (this.isIndoor()) {
      return !!this._dialogCtx?.data?.indoorTopoData;
    }
    return !!this.effectiveTopoData();
  });

  model = signal<{
    name: string;
    photo: string | null;
    shade_morning: boolean;
    shade_afternoon: boolean;
    shade_change_hour: string | null;
    selectedCrags: { id: number; name: string; slug: string }[];
    selectedRoutes: SelectedRoute[];
    photoControl: File | null;
    legacy: boolean;
  }>({
    name: '',
    photo: null,
    shade_morning: false,
    shade_afternoon: false,
    shade_change_hour: null,
    selectedCrags: [],
    selectedRoutes: [],
    photoControl: null,
    legacy: false,
  });

  protected readonly wallAngleDegrees = signal<number | null>(null);
  protected readonly wallPanels = signal<WallPanel[]>([]);
  protected readonly panelZoneFields = ['x', 'y', 'w', 'h'] as const;
  private wallPanelsLoadedFor: string | null = null;

  protected onWallAngleChange(value: number | string | null): void {
    const parsed = value === null || value === '' ? null : Number(value);
    this.wallAngleDegrees.set(
      parsed === null || Number.isNaN(parsed)
        ? null
        : Math.max(-35, Math.min(60, parsed)),
    );
  }

  protected addWallPanel(): void {
    this.wallPanels.update((panels) => [
      ...panels,
      { x: 0, y: 0, w: 0.5, h: 1, angle_degrees: 15 },
    ]);
  }

  protected removeWallPanel(index: number): void {
    this.wallPanels.update((panels) => panels.filter((_, i) => i !== index));
  }

  protected panelPercent(
    panel: WallPanel,
    field: 'x' | 'y' | 'w' | 'h',
  ): number {
    return Math.round(panel[field] * 100);
  }

  protected onPanelZoneChange(
    index: number,
    field: 'x' | 'y' | 'w' | 'h',
    value: number | string | null,
  ): void {
    const parsed = Number(value);
    if (Number.isNaN(parsed)) return;
    const fraction = Math.max(0, Math.min(1, parsed / 100));
    this.wallPanels.update((panels) =>
      panels.map((panel, i) =>
        i === index ? { ...panel, [field]: fraction } : panel,
      ),
    );
  }

  protected onPanelAngleChange(
    index: number,
    value: number | string | null,
  ): void {
    const parsed = Number(value);
    if (Number.isNaN(parsed)) return;
    const angle = Math.max(-35, Math.min(60, parsed));
    this.wallPanels.update((panels) =>
      panels.map((panel, i) =>
        i === index ? { ...panel, angle_degrees: angle } : panel,
      ),
    );
  }

  topoForm = form(this.model, (path) => {
    required(path.name);
    required(path.shade_change_hour, {
      when: () => !this.isIndoor() && this.showShadeChangeHour(),
    });
  });

  protected readonly photoValue = computed(() => this.model().photoControl);
  protected readonly previewUrl = signal<string | null>(null);
  protected readonly isProcessingPhoto = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly isUpdatingLegacy = signal(false);
  protected readonly isExistingPhotoDeleted = signal(false);
  protected pendingPaths = signal<
    {
      routeId: number | string;
      path: TopoPath | null;
    }[]
  >([]);
  protected readonly pendingNewIndoorRouteIds = signal<string[]>([]);
  private isInitialized = false;

  protected readonly indoorRoutes = resource({
    params: () => {
      const data = this._dialogCtx?.data;
      return data?.type === 'indoor' && data.centerId ? data.centerId : null;
    },
    loader: async ({ params: centerId }) => {
      if (!centerId) return [];
      await this.supabase.whenReady();
      const { data, error } = await this.supabase.client
        .from('indoor_routes')
        .select('*')
        .eq('center_id', centerId);
      if (error) throw error;
      return data || [];
    },
  });

  protected readonly existingPhotoUrl = resource({
    params: () => {
      const data = this.effectiveTopoData();
      if (!data?.photo || this.isExistingPhotoDeleted()) return null;
      return {
        path: data.photo,
        isIndoor: this.isIndoor(),
        version: this.isIndoor()
          ? 1
          : this.outdoorDataService.topoPhotoVersion(),
      };
    },
    loader: async ({ params }) => {
      if (!params) return null;
      if (params.isIndoor) {
        return this.supabase.getPublicUrl('indoor-assets', params.path);
      }
      return await this.supabase.getTopoSignedUrl(params.path, params.version);
    },
  }).value;

  protected readonly showShadeChangeHour = computed(() => {
    const morning = this.model().shade_morning;
    const afternoon = this.model().shade_afternoon;
    return morning !== afternoon;
  });

  protected readonly availableCrags = computed<
    { id: number; name: string; slug: string }[]
  >(() => {
    if (this.isIndoor()) return [];
    return (this.outdoorDataService.cragsList?.() ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
    }));
  });

  protected readonly stringifyCrag = (crag: {
    id: number;
    name: string;
    slug: string;
  }): string => crag.name;

  protected readonly cragIdentityMatcher: TuiIdentityMatcher<{
    id: number;
    name: string;
    slug: string;
  }> = (a, b) => a.id === b.id;

  protected readonly multiCragRoutes = resource({
    params: () => {
      if (this.isIndoor()) return null;
      const selected = this.model().selectedCrags;
      const currentCragId = this.outdoorDataService.cragDetail()?.id;
      const ids = selected.map((c) => c.id);
      if (ids.length === 0) return null;
      if (ids.length === 1 && ids[0] === currentCragId) return null;
      return ids.slice().sort((a, b) => a - b);
    },
    loader: async ({ params: cragIds }) => {
      if (!cragIds?.length) return [];
      await this.supabase.whenReady();
      const { data, error } = await this.supabase.client
        .from('routes')
        .select('id, name, slug, grade, height, climbing_kind, crag_id')
        .in('crag_id', cragIds)
        .order('grade', { ascending: true })
        .order('name', { ascending: true });
      if (error) throw error;
      return (data ?? []) as SelectedRoute[];
    },
  });

  protected readonly availableRoutes = computed<SelectedRoute[]>(() => {
    if (this.isIndoor()) {
      return this.indoorRoutes.value() ?? [];
    }
    const selectedCrags = this.model().selectedCrags;
    const currentCragId = this.outdoorDataService.cragDetail()?.id;
    const needsMultiCrag =
      selectedCrags.length > 1 ||
      (selectedCrags.length === 1 && selectedCrags[0].id !== currentCragId);
    if (needsMultiCrag) {
      return this.multiCragRoutes.value() ?? [];
    }
    return this.cragRoutesData.cragRoutes() ?? [];
  });

  /** Route IDs that already appear in other topos of the same crag/center */
  protected readonly routeIdsInOtherTopos = computed(() => {
    if (this.isIndoor()) {
      const currentTopoId = this._dialogCtx?.data?.indoorTopoData?.id;
      const allRoutes = this.indoorRoutes.value() ?? [];
      const ids = new Set<string | number>();
      for (const r of allRoutes) {
        if (r.topo_id && r.topo_id !== currentTopoId) {
          ids.add(r.id);
        }
      }
      return ids;
    }
    const crag = this.outdoorDataService.cragDetail();
    const currentTopoId = this.effectiveTopoData()?.id;
    if (!crag?.topos) return new Set<number>();
    const ids = new Set<string | number>();
    for (const topo of crag.topos) {
      if (topo.id === currentTopoId) continue;
      for (const rid of topo.route_ids ?? []) {
        ids.add(rid);
      }
    }
    return ids;
  });

  protected readonly stringifyRoute = (route: SelectedRoute): string =>
    `${route.name} (${this.gradeStringify(route.grade ?? 0)})`;

  protected readonly routeIdentityMatcher: TuiIdentityMatcher<SelectedRoute> = (
    a,
    b,
  ) => a.id === b.id;

  protected gradeStringify(grade: number): string {
    return (
      GRADE_NUMBER_TO_LABEL[grade as VERTICAL_LIFE_GRADES] ||
      grade?.toString() ||
      ''
    );
  }

  protected readonly strings = tuiIsString;

  /** Converts the stored string (HH:MM) to TuiTime for TuiInputTime compatibility */
  protected readonly shadeChangeHourTime = computed(() => {
    const val = this.model().shade_change_hour;
    return val ? TuiTime.fromString(val) : null;
  });

  private hasManualEdits = false;
  private hasPersistedChanges = false;
  private readonly unsavedGuard = this.unsavedChanges.register(
    () =>
      this.topoForm().dirty() ||
      this.hasManualEdits ||
      this.pendingPaths().length > 0 ||
      this.pendingNewIndoorRouteIds().length > 0,
    { dialogContext: this._dialogCtx },
  );

  onShadeChangeHourChange(time: TuiTime | null): void {
    this.hasManualEdits = true;
    const val = time ? time.toString().slice(0, 5) : null;
    this.model.update((m) => ({ ...m, shade_change_hour: val }));
  }

  onPhotoControlChange(file: File | null): void {
    this.hasManualEdits = true;
    if (file && file.size > 50 * 1024 * 1024) {
      this.toast.error('topos.fileTooLarge');
      this.model.update((m) => ({ ...m, photoControl: null }));
      return;
    }
    this.model.update((m) => ({ ...m, photoControl: file }));
    if (file) {
      this.editPhoto(file);
    }
  }

  onSelectedCragsChange(
    crags: { id: number; name: string; slug: string }[],
  ): void {
    this.hasManualEdits = true;
    this.model.update((m) => ({ ...m, selectedCrags: crags }));
  }

  onSelectedRoutesChange(routes: RouteDto[]): void {
    this.hasManualEdits = true;
    this.model.update((m) => ({ ...m, selectedRoutes: routes }));
  }

  constructor() {
    effect(() => {
      const file = this.photoValue();
      if (file) {
        const reader = new FileReader();
        reader.onload = () => {
          this.previewUrl.set(reader.result as string);
        };
        reader.readAsDataURL(file);
      } else {
        this.previewUrl.set(null);
      }
    });

    // Eagerly initialize metadata fields for indoor topo editing
    // without waiting for availableRoutes (which may load slowly)
    effect(
      () => {
        if (!this.isIndoor()) return;
        const data = this._dialogCtx?.data?.indoorTopoData;
        if (data) {
          this.model.update((m) => ({
            ...m,
            name: data.name,
            photo: data.image_url || data.photo || null,
            legacy: data.legacy || false,
          }));
          this.wallAngleDegrees.set(data.wall_angle_degrees ?? null);
          if (this.wallPanelsLoadedFor !== data.id) {
            this.wallPanelsLoadedFor = data.id;
            void this.indoor
              .getWallPanels(data.id)
              .then((panels) => this.wallPanels.set(panels))
              .catch(() => undefined);
          }
          return;
        }
        const initialName = this._dialogCtx?.data?.initialName;
        if (initialName) {
          this.model.update((m) => ({
            ...m,
            name: initialName,
          }));
        }
      },
      { allowSignalWrites: true },
    );

    // Eagerly initialize metadata fields for outdoor topo editing
    effect(
      () => {
        if (this.isIndoor()) return;
        const data = this.effectiveTopoData();
        const crags = this.availableCrags();
        if (data) {
          const initialCrags =
            data.crags && data.crags.length > 0
              ? data.crags
              : data.crag
                ? [
                    {
                      id: data.crag.id,
                      name: data.crag.name,
                      slug: data.crag.slug,
                    },
                  ]
                : [];
          this.model.update((m) => ({
            ...m,
            name: data.name,
            photo: data.photo,
            shade_morning: data.shade_morning,
            shade_afternoon: data.shade_afternoon,
            shade_change_hour: data.shade_change_hour,
            selectedCrags:
              m.selectedCrags.length > 0 ? m.selectedCrags : initialCrags,
          }));
          return;
        }
        const cragId = this.effectiveCragId();
        if (cragId && crags.length > 0) {
          const match = crags.find((c) => c.id === cragId);
          if (match) {
            this.model.update((m) =>
              m.selectedCrags.length > 0 ? m : { ...m, selectedCrags: [match] },
            );
          }
        }
      },
      { allowSignalWrites: true },
    );

    effect(() => {
      const available = this.availableRoutes();
      if (!available.length || this.isInitialized) return;

      if (this.isIndoor()) {
        const data = this._dialogCtx?.data?.indoorTopoData;
        if (data) {
          const initialRoutes = this._dialogCtx?.data?.initialRoutes || [];
          this.model.update((m) => ({ ...m, selectedRoutes: initialRoutes }));
          this.isInitialized = true;
        } else if (this._dialogCtx?.data?.initialRoutes?.length) {
          const initialRoutes = this._dialogCtx?.data?.initialRoutes || [];
          this.model.update((m) => ({ ...m, selectedRoutes: initialRoutes }));
          this.isInitialized = true;
        }
      } else {
        const data = this.effectiveTopoData();
        if (data) {
          const sortedTopoRoutes = [...(data.topo_routes || [])].sort(
            (a, b) => a.number - b.number,
          );
          const seenIds = new Set<string | number>();
          const availableMap = new Map(available.map((r) => [r.id, r]));
          const selected: SelectedRoute[] = [];
          for (const tr of sortedTopoRoutes) {
            if (seenIds.has(tr.route_id)) continue;
            seenIds.add(tr.route_id);
            const found = availableMap.get(tr.route_id);
            if (found) {
              selected.push(found);
            } else if (tr.route) {
              selected.push(tr.route as unknown as SelectedRoute);
            }
          }

          this.model.update((m) => ({
            ...m,
            name: data.name,
            photo: data.photo,
            shade_morning: data.shade_morning,
            shade_afternoon: data.shade_afternoon,
            shade_change_hour: data.shade_change_hour,
            selectedRoutes: selected,
            photoControl: null,
            legacy: false,
          }));
          this.isInitialized = true;
        }

        if (!this.isInitialized && this.initialRouteIds.length) {
          const availableMap = new Map(available.map((r) => [r.id, r]));
          const selected = this.initialRouteIds
            .map((id) => availableMap.get(id))
            .filter((r): r is RouteWithExtras => !!r);
          this.model.update((m) => ({ ...m, selectedRoutes: selected }));
          this.isInitialized = true;
        }
      }
    });

    // Handle shade_change_hour reset
    effect(() => {
      const show = this.showShadeChangeHour();
      untracked(() => {
        if (!show && this.model().shade_change_hour !== null) {
          this.model.update((m) => ({ ...m, shade_change_hour: null }));
        }
      });
    });
  }

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.isSubmitting()) return;
    await submit(this.topoForm, async () => {
      this.isSubmitting.set(true);
      try {
        if (this.isIndoor()) {
          const centerId = this._dialogCtx?.data?.centerId;
          if (!centerId) return;

          try {
            const { name, photo, selectedRoutes, legacy } = this.model();
            const indoorTopoData = this._dialogCtx?.data?.indoorTopoData;

            let finalImageUrl = photo || '';
            const photoFile = this.model().photoControl;
            if (photoFile) {
              let thumbFile: File | undefined;
              try {
                const thumbResult = await generateThumbnail(photoFile);
                thumbFile = thumbResult.file;
              } catch (thumbErr) {
                console.warn(
                  '[TopoFormComponent] Could not generate thumbnail:',
                  thumbErr,
                );
              }
              const uploadedPath = await this.indoor.uploadAsset(
                centerId,
                photoFile,
                thumbFile,
              );
              if (uploadedPath) {
                finalImageUrl = uploadedPath;
              }
            }

            const payload = {
              center_id: centerId,
              name,
              image_url: finalImageUrl,
              climbing_kind: null,
              legacy: legacy || false,
              start_date: null,
              end_date: null,
              wall_angle_degrees: this.wallAngleDegrees(),
              user_creator_id:
                indoorTopoData?.user_creator_id ??
                this.supabase.authUserId() ??
                null,
            };

            let topoId: string | undefined;
            if (indoorTopoData) {
              await this.indoor.updateTopo(indoorTopoData.id, payload);
              topoId = indoorTopoData.id;
              this.toast.success('messages.toasts.topoUpdated');
            } else {
              const topo = await this.indoor.createTopo(payload);
              topoId = topo?.id;
              const archiveSourceTopoId = this.archiveSourceTopoId();
              if (topoId && archiveSourceTopoId) {
                await this.indoor.setTopoLegacy(archiveSourceTopoId, true);
              }
              this.toast.success('messages.toasts.topoCreated');
            }

            if (topoId) {
              await this.indoor.saveWallPanels(topoId, this.wallPanels());
              this.pendingNewIndoorRouteIds.set([]);
              const initialIds = this.initialRouteIds as string[];
              const currentIds = selectedRoutes.map((r) => r.id as string);

              // 1. Remove route associations that are no longer selected
              const removedIds = initialIds.filter(
                (id) => !currentIds.includes(id),
              );
              if (removedIds.length > 0) {
                await this.supabase.client
                  .from('indoor_topo_routes')
                  .delete()
                  .eq('topo_id', topoId)
                  .in('route_id', removedIds);
                const { error: unassignErr } = await this.supabase.client
                  .from('indoor_routes')
                  .update({ topo_id: null })
                  .in('id', removedIds)
                  .eq('topo_id', topoId);
                if (unassignErr) {
                  console.warn(
                    '[TopoFormComponent] Could not unassign indoor_routes.topo_id:',
                    unassignErr,
                  );
                }
              }

              // 2. Add or update route associations
              const upsertPromises = selectedRoutes.map((r, idx) => {
                const pendingEntry = this.pendingPaths().find(
                  (p) => String(p.routeId) === String(r.id),
                );
                const existingPath =
                  'path' in r
                    ? (r as { path?: TopoPath | null }).path || null
                    : null;
                const finalPath =
                  pendingEntry !== undefined ? pendingEntry.path : existingPath;
                return this.supabase.client.from('indoor_topo_routes').upsert({
                  topo_id: String(topoId),
                  route_id: String(r.id),
                  number: idx,
                  path: finalPath ? topoPathToJson(finalPath) : null,
                  user_creator_id: this.supabase.authUserId(),
                });
              });
              await Promise.all(upsertPromises);

              // 3. Associate all selected routes to this topo in indoor_routes table
              const routesToAssociate = selectedRoutes
                .filter((r) => ('topo_id' in r ? r.topo_id !== topoId : true))
                .map((r) => r.id as string);
              if (routesToAssociate.length > 0) {
                const { error: updateErr } = await this.supabase.client
                  .from('indoor_routes')
                  .update({ topo_id: topoId })
                  .in('id', routesToAssociate);
                if (updateErr) {
                  console.warn(
                    '[TopoFormComponent] Could not update indoor_routes.topo_id:',
                    updateErr,
                  );
                }
              }

              this.indoor.reloadCenterRoutes();
            }

            if (!indoorTopoData && topoId && finalImageUrl) {
              this.isSubmitting.set(false);
              const shouldGenerate = await this.appDialogs.confirm({
                labelKey: 'autoRoutes.suggestTitle',
                contentKey: 'autoRoutes.suggestConfirm',
                yesKey: 'autoRoutes.suggestAccept',
                noKey: 'autoRoutes.suggestLater',
                appearance: 'primary',
              });
              if (shouldGenerate) {
                const imageUrl = this.supabase.getPublicUrl(
                  'indoor-assets',
                  finalImageUrl,
                );
                await this.indoor.openAutoGenerateRoutesDialog({
                  centerId,
                  topoId,
                  topoName: name,
                  imageUrl,
                  defaultCount: 25,
                });
              }
            }

            this.unsavedGuard.markClean();
            if (this._dialogCtx) {
              this._dialogCtx.completeWith(
                !indoorTopoData && topoId ? topoId : true,
              );
            }
          } catch (e) {
            console.error(
              '[TopoFormComponent] Error submitting indoor topo:',
              e,
            );
            this.handleSubmitError(e);
          }
          return;
        }

        const crag_id = this.effectiveCragId();
        const selectedCragIds = this.model().selectedCrags.map((c) => c.id);
        const effectiveCragIds =
          selectedCragIds.length > 0
            ? selectedCragIds
            : crag_id
              ? [crag_id]
              : [];
        const primaryCragId =
          crag_id && effectiveCragIds.includes(crag_id)
            ? crag_id
            : effectiveCragIds[0];

        if (!primaryCragId && !this.isEdit()) return;

        const {
          name,
          photo,
          shade_morning,
          shade_afternoon,
          shade_change_hour,
        } = this.model();

        if (this.isEdit()) {
          const payload: TopoUpdateDto = {
            name,
            photo,
            shade_morning,
            shade_afternoon,
            shade_change_hour,
            crag_id: primaryCragId!,
          };

          try {
            const topo = await this.topos.update(
              this.effectiveTopoData()!.id,
              payload,
            );
            if (topo && effectiveCragIds.length > 0) {
              await this.topos.syncTopoCrags(topo.id, effectiveCragIds);
            }
            await this.handlePhotoUpload(topo);
            await this.handleTopoRoutes(topo);
            await this.handleTopoPaths(topo);
            this.outdoorDataService.cragsListResource.reload();
            this.outdoorDataService.cragDetailResource.reload();
            this.unsavedGuard.markClean();
            if (this._dialogCtx) {
              this._dialogCtx.completeWith(topo?.slug || true);
            }
          } catch (e) {
            this.handleSubmitError(e);
          }
        } else {
          const payload: TopoInsertDto = {
            name,
            photo,
            shade_morning,
            shade_afternoon,
            shade_change_hour,
            crag_id: primaryCragId!,
            slug:
              (this.outdoorDataService.selectedCragSlug() || '') +
              '-' +
              slugify(name),
          };

          try {
            const topo = await this.topos.create(payload);
            if (topo && effectiveCragIds.length > 0) {
              await this.topos.syncTopoCrags(topo.id, effectiveCragIds);
            }
            await this.handlePhotoUpload(topo);
            await this.handleTopoRoutes(topo);
            await this.handleTopoPaths(topo);
            this.outdoorDataService.cragsListResource.reload();
            this.outdoorDataService.cragDetailResource.reload();
            this.unsavedGuard.markClean();
            if (this._dialogCtx) {
              this._dialogCtx.completeWith(topo?.slug || true);
            }
          } catch (e) {
            this.handleSubmitError(e);
          }
        }
      } finally {
        this.isSubmitting.set(false);
      }
    });
  }

  private async handlePhotoUpload(topo: TopoDto | null): Promise<void> {
    const photoFile = this.model().photoControl;
    if (topo && photoFile) {
      await this.topos.uploadPhoto(topo.id, photoFile);
    }
  }

  private async handleTopoRoutes(topo: TopoDto | null): Promise<void> {
    if (!topo) return;

    const initial = new Set(this.initialRouteIds as number[]);
    const selectedRoutes = this.model().selectedRoutes;

    // 1. Remove routes that are no longer selected
    const removePromises: Promise<void>[] = [];
    for (const id of initial) {
      if (!selectedRoutes.some((r) => r.id === id)) {
        removePromises.push(this.topos.removeRoute(topo.id, id, false));
      }
    }
    await Promise.all(removePromises);

    // 2. Add or update routes with their current index as number
    const addUpdatePromises: Promise<void>[] = [];
    const processedRouteIds = new Set<number>();
    for (let i = 0; i < selectedRoutes.length; i++) {
      const route = selectedRoutes[i];
      const routeId = Number(route.id);
      if (processedRouteIds.has(routeId)) continue;
      processedRouteIds.add(routeId);

      if (!initial.has(routeId)) {
        addUpdatePromises.push(
          this.topos.addRoute(
            {
              topo_id: topo.id,
              route_id: routeId,
              number: i,
            },
            false,
          ),
        );
      } else {
        // Update existing route's number to reflect potential sorting
        addUpdatePromises.push(
          this.topos.updateRouteOrder(topo.id, routeId, i, false),
        );
      }
    }
    await Promise.all(addUpdatePromises);

    // One final reload for all topo routes changes
    this.outdoorDataService.topoDetailResource.reload();
  }

  private async handleTopoPaths(topo: TopoDto | null): Promise<void> {
    if (!topo) return;
    const paths = this.pendingPaths();
    if (!paths.length) return;

    await this.topos.bulkUpdateRoutePaths(
      topo.id,
      paths.map((p) => ({
        routeId: Number(p.routeId),
        path: p.path,
      })),
    );
    this.pendingPaths.set([]);
  }

  private handleSubmitError(e: unknown): void {
    const error = e as Error;
    console.error('[TopoFormComponent] Error submitting topo:', error);
    handleErrorToast(error, this.toast);
  }

  protected removePhotoFile(): void {
    if (this.isSubmitting()) return;
    this.model.update((m) => ({ ...m, photoControl: null }));
  }

  async editPhoto(
    file?: File | null,
    imageUrl?: string,
    event?: Event,
  ): Promise<void> {
    if (this.isSubmitting()) return;
    if (event) {
      const target = event.target as HTMLElement;
      if (target.closest('button')) {
        return;
      }
    }

    const data: ImageEditorConfig = {
      file: file ?? undefined,
      imageUrl: imageUrl ?? undefined,
      maintainAspectRatio: false,
      allowFree: true,
      imageQuality: 90,
      resizeToWidth: 2560,
      maxFileSize: 0,
    };

    if (!data.file && !data.imageUrl) {
      this.isProcessingPhoto.set(false);
      return;
    }

    const result = await openImageEditor(this.dialogs, data);

    // Reset processing flag
    this.isProcessingPhoto.set(false);

    if (result && result instanceof File) {
      this.model.update((m) => ({ ...m, photoControl: result }));

      // Trigger preview update (NO auto-cascade to path editor)
      const reader = new FileReader();
      reader.onload = () => {
        this.previewUrl.set(reader.result as string);
      };
      reader.readAsDataURL(result);
    } else {
      // User cancelled.
      // If we were auto-triggered by a fresh pick (model has it, but no preview yet), maybe clear it.
      // But if we're EDITING an existing one, keep it.
      if (!imageUrl && !file) {
        this.model.update((m) => ({ ...m, photoControl: null }));
      }
    }
  }

  protected async onDeleteExistingPhoto(): Promise<void> {
    if (this.isSubmitting()) return;
    if (this.isIndoor()) {
      const indoorTopo = this._dialogCtx?.data?.indoorTopoData;
      if (!indoorTopo) return;
      const confirmed = await this.appDialogs.confirm({
        labelKey: 'topos.deletePhotoTitle',
        contentKey: 'topos.deletePhotoConfirm',
        yesKey: 'delete',
        noKey: 'cancel',
        appearance: 'primary-destructive',
      });
      if (confirmed) {
        try {
          await this.indoor.updateTopo(indoorTopo.id, { image_url: '' });
          this.isExistingPhotoDeleted.set(true);
        } catch (e) {
          console.error('[TopoFormComponent] Error deleting photo', e);
          handleErrorToast(e, this.toast);
        }
      }
      return;
    }

    const data = this.effectiveTopoData();
    if (!data || !data.photo) return;

    const confirmed = await this.appDialogs.confirm({
      labelKey: 'topos.deletePhotoTitle',
      contentKey: 'topos.deletePhotoConfirm',
      yesKey: 'delete',
      noKey: 'cancel',
      appearance: 'primary-destructive',
    });

    if (confirmed) {
      try {
        await this.topos.deletePhoto(data.id);
        this.isExistingPhotoDeleted.set(true);
        // Reload topo in global state to reflect photo deletion
        this.outdoorDataService.topoDetailResource.reload();
      } catch (e) {
        console.error('[TopoFormComponent] Error deleting photo', e);
        handleErrorToast(e, this.toast);
      }
    }
  }

  async createNewIndoorRoute(): Promise<void> {
    const centerId = this.centerId();
    if (!centerId) return;

    const currentTopoId = this.isIndoor()
      ? this._dialogCtx?.data?.indoorTopoData?.id
      : undefined;

    const result = await this.indoor.openIndoorRouteForm(centerId, undefined, {
      hideTopo: true,
      defaultTopoId: currentTopoId,
    });
    if (result && typeof result === 'object') {
      const newRoute = result as IndoorRouteDto;
      this.pendingNewIndoorRouteIds.update((ids) => [...ids, newRoute.id]);
      this.model.update((m) => {
        const existing = m.selectedRoutes;
        if (existing.some((r) => r.id === newRoute.id)) return m;
        return {
          ...m,
          selectedRoutes: [...existing, newRoute],
        };
      });
      this.indoorRoutes.reload();
    }
  }

  protected async openPathEditor(overrideUrl?: string): Promise<void> {
    if (this.isSubmitting()) return;
    const topo = this.effectiveTopoData();
    const activeUrl =
      overrideUrl || this.previewUrl() || this.existingPhotoUrl();
    if (!activeUrl) return;

    const topoId = this.isIndoor()
      ? this._dialogCtx?.data?.indoorTopoData?.id
      : topo?.id != null
        ? String(topo.id)
        : undefined;

    const routes = (this.model().selectedRoutes || []).map((r, i) => {
      let existing: { number?: number; path?: TopoPath | null } | undefined;
      if (this.isIndoor()) {
        const initial = this._dialogCtx?.data?.initialRoutes || [];
        existing = initial.find((ir) => ir.id === r.id);
      } else {
        existing = this.effectiveTopoData()?.topo_routes?.find(
          (tr) => tr.route_id === r.id,
        );
      }

      const topo_id = this.isIndoor() ? topoId || '' : topo?.id || 0;
      const pendingEntry = this.pendingPaths().find(
        (p) => String(p.routeId) === String(r.id),
      );
      return {
        topo_id,
        route_id: this.isIndoor() ? r.id : Number(r.id),
        number: existing?.number ?? i,
        route: { ...r, own_ascent: null, project: false },
        path:
          pendingEntry !== undefined
            ? pendingEntry.path
            : (existing?.path ?? null),
      };
    });

    const result = await this.topos.openTopoPathEditor({
      imageUrl: activeUrl,
      topoRoutes: routes as TopoRouteWithRoute[],
      topoName:
        (this.isIndoor()
          ? this._dialogCtx?.data?.indoorTopoData?.name
          : topo?.name) || this.model().name,
      topoId,
      cragId: this.effectiveCragId(),
      standalone: false, // Don't save to DB directly, return the paths
      isIndoor: this.isIndoor(),
      centerId: this.centerId(),
      center: this.effectiveCenter() ?? undefined,
    });

    if (result && typeof result === 'object' && result.saved) {
      if (result.paths) {
        this.pendingPaths.set(result.paths);
      }
      let currentRoutes = this.model().selectedRoutes;
      if (result.newIndoorRoutes && result.newIndoorRoutes.length > 0) {
        this.pendingNewIndoorRouteIds.update((ids) => [
          ...ids,
          ...result.newIndoorRoutes!.map((r) => r.id),
        ]);
        const existingIds = new Set(currentRoutes.map((r) => String(r.id)));
        const toAdd = result.newIndoorRoutes.filter(
          (r) => !existingIds.has(String(r.id)),
        );
        if (toAdd.length > 0) {
          currentRoutes = [...currentRoutes, ...toAdd];
          this.model.update((m) => ({
            ...m,
            selectedRoutes: currentRoutes,
          }));
        }
      }
      if (result.newRoutes && result.newRoutes.length > 0) {
        const existingIds = new Set(currentRoutes.map((r) => String(r.id)));
        const toAdd = (result.newRoutes as SelectedRoute[]).filter(
          (r) => !existingIds.has(String(r.id)),
        );
        if (toAdd.length > 0) {
          currentRoutes = [...currentRoutes, ...toAdd];
          this.model.update((m) => ({
            ...m,
            selectedRoutes: currentRoutes,
          }));
        }
      }
      if (result.routeIds) {
        const sorted = result.routeIds
          .map((id) => currentRoutes.find((r) => String(r.id) === String(id)))
          .filter((r): r is SelectedRoute => r !== undefined);
        this.model.update((m) => ({ ...m, selectedRoutes: sorted }));
      }
    }
  }

  protected readonly previewDimensions = signal<{
    width: number;
    height: number;
  } | null>(null);

  protected readonly routesCount = computed(() => {
    const topoRoutes = this.effectiveTopoData()?.topo_routes?.length ?? 0;
    const selected = this.model().selectedRoutes.length;
    return Math.max(topoRoutes, selected);
  });

  protected readonly photoMetaSummary = computed(() => {
    const parts: string[] = [];
    const dims = this.previewDimensions();
    if (dims) {
      parts.push(`${dims.width} × ${dims.height}`);
    }
    const file = this.photoValue();
    if (file?.size) {
      parts.push(`${(file.size / (1024 * 1024)).toFixed(1)} MB`);
    }
    return parts.join(' · ') || null;
  });

  protected onPreviewImageLoad(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      this.previewDimensions.set({
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    }
  }

  protected onReplacePhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (file) {
      this.onPhotoControlChange(file);
    }
    if (input) {
      input.value = '';
    }
  }

  protected readonly trackedHoldsResource = resource({
    params: () => {
      if (!this.isIndoor() || !this.isEdit()) return null;
      const topoId = this._dialogCtx?.data?.indoorTopoData?.id;
      return topoId ? String(topoId) : null;
    },
    loader: async ({ params: topoId }) => {
      if (!topoId) return [];
      try {
        return await this.indoor.getTopoHolds(topoId);
      } catch {
        return [];
      }
    },
  });

  protected readonly hasTrackedHolds = computed(
    () => (this.trackedHoldsResource.value()?.length ?? 0) >= 4,
  );

  async openAiHoldsSetup(): Promise<void> {
    if (
      !this.isIndoor() ||
      !this.isEdit() ||
      this.isSubmitting() ||
      this.isUpdatingLegacy()
    )
      return;
    const centerId = this.centerId();
    const sourceTopo = this._dialogCtx?.data?.indoorTopoData;
    const imageUrl = this.existingPhotoUrl();
    if (!centerId || !sourceTopo?.id || !imageUrl) return;

    const existingPaths = (this.effectiveTopoData()?.topo_routes ?? [])
      .map((tr) => tr.path)
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    const savedHoldsCount = await this.indoor.openAutoGenerateRoutesDialog({
      centerId,
      topoId: String(sourceTopo.id),
      topoName: this.model().name.trim() || sourceTopo.name,
      imageUrl,
      existingPaths,
      nextRouteNumber: this.model().selectedRoutes.length,
      mode: 'holds-only',
    });

    if (savedHoldsCount > 0) {
      this.trackedHoldsResource.reload();
    }
  }

  async openAutoGenerateRoutes(): Promise<void> {
    if (
      !this.isIndoor() ||
      !this.isEdit() ||
      this.isSubmitting() ||
      this.isUpdatingLegacy() ||
      !this.hasTrackedHolds()
    )
      return;
    const centerId = this.centerId();
    const sourceTopo = this._dialogCtx?.data?.indoorTopoData;
    const imageUrl = this.existingPhotoUrl();
    if (!centerId || !sourceTopo?.id || !imageUrl) return;

    const existingPaths = (this.effectiveTopoData()?.topo_routes ?? [])
      .map((tr) => tr.path)
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    const createdCount = await this.indoor.openAutoGenerateRoutesDialog({
      centerId,
      topoId: String(sourceTopo.id),
      topoName: this.model().name.trim() || sourceTopo.name,
      imageUrl,
      existingPaths,
      nextRouteNumber: this.model().selectedRoutes.length,
      defaultCount: 25,
      mode: 'routes-only',
    });

    if (createdCount > 0) {
      this.indoor.invalidateTopoCache(sourceTopo.id);
      this.indoor.reloadCenterRoutes();
    }
  }

  async createNewTopoVersion(): Promise<void> {
    if (
      !this.isIndoor() ||
      !this.isEdit() ||
      this.isSubmitting() ||
      this.isUpdatingLegacy()
    )
      return;
    const centerId = this.centerId();
    const sourceTopo = this._dialogCtx?.data?.indoorTopoData;
    if (!centerId || !sourceTopo) return;
    if (!(await this.unsavedGuard.confirmIfDirty())) return;

    const currentName = this.model().name.trim() || sourceTopo.name;
    const result = await this.indoor.openIndoorTopoForm(
      centerId,
      undefined,
      this.effectiveCenter() ?? undefined,
      {
        initialName: currentName,
        archiveSourceTopoId: this.model().legacy ? undefined : sourceTopo.id,
      },
    );

    if (result) {
      this.unsavedGuard.markClean();
      if (this._dialogCtx) {
        this._dialogCtx.completeWith(result);
      }
    }
  }

  async toggleIndoorTopoLegacy(): Promise<void> {
    if (
      !this.isIndoor() ||
      !this.isEdit() ||
      this.isSubmitting() ||
      this.isUpdatingLegacy()
    )
      return;
    const topoId = this._dialogCtx?.data?.indoorTopoData?.id;
    if (!topoId) return;

    const targetLegacy = !this.model().legacy;
    const confirmed = await this.appDialogs.confirm({
      labelKey: targetLegacy
        ? 'topos.markAsLegacyConfirmTitle'
        : 'topos.unmarkAsLegacyConfirmTitle',
      contentKey: targetLegacy
        ? 'topos.markAsLegacyConfirm'
        : 'topos.unmarkAsLegacyConfirm',
      yesKey: 'accept',
      noKey: 'cancel',
      appearance: targetLegacy ? 'primary-destructive' : 'primary',
    });
    if (!confirmed) return;

    this.isUpdatingLegacy.set(true);
    try {
      await this.indoor.setTopoLegacy(topoId, targetLegacy);
      this.model.update((m) => ({ ...m, legacy: targetLegacy }));
      this.hasPersistedChanges = true;
      this.indoorRoutes.reload();
      this.toast.success(
        targetLegacy
          ? 'messages.toasts.topoMarkedLegacy'
          : 'messages.toasts.topoUnmarkedLegacy',
      );
    } catch (e) {
      console.error('[TopoFormComponent] Error updating topo legacy:', e);
      handleErrorToast(e, this.toast);
    } finally {
      this.isUpdatingLegacy.set(false);
    }
  }

  async goBack(): Promise<void> {
    if (this.isSubmitting()) return;
    if (!(await this.unsavedGuard.confirmIfDirty())) return;
    const idsToDelete = this.pendingNewIndoorRouteIds();
    if (idsToDelete.length > 0) {
      void Promise.all(idsToDelete.map((id) => this.indoor.deleteRoute(id)));
    }
    if (this._dialogCtx) {
      if (this.hasPersistedChanges) {
        this._dialogCtx.completeWith(true);
      } else {
        this._dialogCtx.$implicit.complete();
      }
    } else {
      this.location.back();
    }
  }
}

export default TopoFormComponent;
