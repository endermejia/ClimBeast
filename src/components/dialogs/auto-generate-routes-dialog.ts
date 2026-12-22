import {
  Component,
  computed,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import {
  TuiButton,
  TuiCheckbox,
  type TuiDialogContext,
  TuiDropdown,
  TuiIcon,
  TuiDataList,
  TuiLabel,
  TuiLoader,
  TuiOptGroup,
  TuiScrollbar,
  TuiTextfield,
} from '@taiga-ui/core';
import {
  TuiChevron,
  TuiDataListWrapper,
  TuiInputChip,
  TuiInputNumber,
  TuiMultiSelect,
  TuiSelect,
} from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { AuthStateService } from '../../services/auth-state.service';
import {
  HoldDetectionStage,
  HoldDetectorService,
} from '../../services/hold-detector.service';
import { IndoorService } from '../../services/indoor.service';
import { LayoutService } from '../../services/layout.service';
import { ToastService } from '../../services/toast.service';
import { UnsavedChangesService } from '../../services/unsaved-changes.service';

import { FootRuleHintComponent } from '../topo/foot-rule-hint';
import { GradeComponent } from '../ui/avatar-grade';
import { GradeRangeSelectorComponent } from '../ui/grade-range-selector';

import {
  CalibrationScaleEntry,
  ClimbingKinds,
  DEFAULT_ROUTE_GENERATION_CONFIG,
  DetectedHold,
  FootRule,
  INDOOR_ROUTE_COLORS_LIST,
  GeneratedRouteProposal,
  TopoPath,
} from '../../models';

import {
  AI_SELECTABLE_GRADES,
  calculateViewerMaxScale,
  computeCalibratedHoldOverlayItems,
  computeCircleToCircleSegments,
  computeRouteRenderMetrics,
  computeTopoPointPillRect,
  generateSprayWallRoutes,
  getEffectiveHoldDifficulty,
  getPointStateColor,
  getPointStateLabel,
  handleErrorToast,
  LOW_FOOT_HOLD_Y_THRESHOLD,
  POINT_STATE_COLORS,
} from '../../utils';
import { ZoomPanController } from '../../utils/zoom-pan.controller';

export interface AutoGenerateRoutesDialogData {
  centerId: string;
  topoId: string;
  topoName: string;
  imageUrl: string;
  existingPaths?: TopoPath[];
  nextRouteNumber?: number;
  defaultCount?: number;
  mode?: 'full' | 'holds-only' | 'routes-only';
}

type WizardStep = 'holds' | 'routes';
type HoldLevelOption = 'easy' | 'medium' | 'hard' | 'foot';
type HoldColorValue = 1 | 2 | 3 | 4 | 5 | 'foot';

const DIFFICULTY_COLORS: Record<number, string> = {
  1: '#22c55e',
  2: '#84cc16',
  3: '#eab308',
  4: '#f97316',
  5: '#ef4444',
};

const HOLD_COLOR_OPTIONS: readonly {
  value: HoldColorValue;
  color: string;
  dashed?: boolean;
  labelKey: string;
}[] = [
  { value: 1, color: DIFFICULTY_COLORS[1], labelKey: 'autoRoutes.legendEasy' },
  { value: 2, color: DIFFICULTY_COLORS[2], labelKey: 'autoRoutes.legendEasy' },
  {
    value: 3,
    color: DIFFICULTY_COLORS[3],
    labelKey: 'autoRoutes.legendMedium',
  },
  { value: 4, color: DIFFICULTY_COLORS[4], labelKey: 'autoRoutes.legendHard' },
  { value: 5, color: DIFFICULTY_COLORS[5], labelKey: 'autoRoutes.legendHard' },
  {
    value: 'foot',
    color: POINT_STATE_COLORS.foot,
    dashed: true,
    labelKey: 'topos.legend.foot',
  },
];

const HOLD_LEVEL_OPTIONS: readonly {
  value: HoldLevelOption;
  color: string;
  dashed?: boolean;
  labelKey: string;
}[] = [
  {
    value: 'easy',
    color: DIFFICULTY_COLORS[1],
    labelKey: 'autoRoutes.legendEasy',
  },
  {
    value: 'medium',
    color: DIFFICULTY_COLORS[3],
    labelKey: 'autoRoutes.legendMedium',
  },
  {
    value: 'hard',
    color: DIFFICULTY_COLORS[5],
    labelKey: 'autoRoutes.legendHard',
  },
  {
    value: 'foot',
    color: POINT_STATE_COLORS.foot,
    dashed: true,
    labelKey: 'topos.legend.foot',
  },
];

@Component({
  selector: 'app-auto-generate-routes-dialog',
  imports: [
    FootRuleHintComponent,
    FormsModule,
    GradeComponent,
    GradeRangeSelectorComponent,
    TranslatePipe,
    TuiButton,
    TuiCheckbox,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiIcon,
    TuiInputNumber,
    TuiLabel,
    TuiLoader,
    TuiScrollbar,
    TuiDataList,
    TuiInputChip,
    TuiMultiSelect,
    TuiOptGroup,
    TuiSelect,
    TuiTextfield,
  ],
  styles: `
    :host {
      display: block;
      position: fixed;
      inset: 0;
      z-index: 10000;
    }
  `,
  template: `
    <div
      class="flex flex-col w-dvw h-dvh min-h-0 overflow-hidden bg-(--tui-background-base) text-(--tui-text-primary)"
    >
      <!-- Main content -->
      <div
        class="flex-1 min-h-0 flex flex-col gap-3 p-3 sm:p-4 overflow-hidden"
      >
        @if (step() === 'holds') {
          <!-- Hold editor toolbar -->
          <div class="flex flex-wrap items-center justify-between gap-2">
            @if (isEraserMode()) {
              <div class="flex items-center gap-1.5 text-xs opacity-80 min-w-0">
                <tui-icon icon="@tui.eraser" class="text-sm shrink-0" />
                <span>{{ eraserHintKey() | translate }}</span>
              </div>
            }

            <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 ml-auto">
              <button
                tuiIconButton
                type="button"
                size="s"
                appearance="secondary"
                iconStart="@tui.circle-help"
                [title]="'topos.editor.instructions' | translate"
                [attr.aria-label]="'topos.editor.instructions' | translate"
                [disabled]="isLoadingHolds() || isDetecting()"
                (click.zoneless)="openInstructions()"
              >
                {{ 'topos.editor.instructions' | translate }}
              </button>
              <button
                tuiIconButton
                type="button"
                size="s"
                appearance="secondary"
                iconStart="@tui.undo-2"
                [title]="'autoRoutes.undoPoint' | translate"
                [attr.aria-label]="'autoRoutes.undoPoint' | translate"
                [disabled]="
                  isDetecting() || isSaving() || holdsHistory().length === 0
                "
                (click.zoneless)="undoHolds()"
              >
                {{ 'autoRoutes.undoPoint' | translate }}
              </button>
              <button
                tuiButton
                type="button"
                size="s"
                [appearance]="isEraserMode() ? 'accent' : 'secondary'"
                iconStart="@tui.eraser"
                [disabled]="isDetecting() || isSaving() || holds().length === 0"
                (click.zoneless)="toggleEraserMode()"
              >
                {{ 'autoRoutes.eraserAction' | translate }}
              </button>
              <button
                tuiButton
                type="button"
                size="s"
                appearance="secondary"
                iconStart="@tui.scan-search"
                [disabled]="isDetecting() || isSaving()"
                (click.zoneless)="confirmRunDetection()"
              >
                {{ 'autoRoutes.detectHolds' | translate }}
              </button>
            </div>
          </div>

          <!-- Interactive zoomable wall photo with holds overlay -->
          <div
            #holdsViewport
            class="relative flex-1 min-h-0 w-full rounded-2xl overflow-hidden bg-(--tui-background-neutral-1) select-none touch-none"
            (wheel.zoneless)="zoomPan.onWheel($event)"
            (mousedown.zoneless)="zoomPan.onMouseDown($event)"
            (mousemove.zoneless)="zoomPan.onMouseMove($event)"
            (mouseup.zoneless)="zoomPan.onMouseUp()"
            (mouseleave.zoneless)="zoomPan.onMouseUp()"
            (touchstart.zoneless)="zoomPan.onTouchStart($event)"
            (touchmove.zoneless)="zoomPan.onTouchMove($event)"
            (touchend.zoneless)="zoomPan.onTouchEnd()"
          >
            @if (isLoadingHolds() || isDetecting()) {
              <div
                class="w-full h-full flex flex-col items-center justify-center gap-4 p-6 text-center"
              >
                <tui-loader size="xl" />
                <span class="text-base sm:text-lg font-medium opacity-85">
                  {{ detectionStatusKey() | translate }}
                </span>
              </div>
            } @else {
              <div class="w-full h-full flex items-center justify-center">
                <div
                  #holdsZoomContainer
                  class="relative inline-block max-w-full max-h-full origin-top-left transition-transform duration-75 ease-out"
                  [class.duration-0!]="zoomPan.isInteracting()"
                  [style.transform]="zoomTransform()"
                >
                  <img
                    #holdsImg
                    [src]="data.imageUrl"
                    [alt]="data.topoName"
                    draggable="false"
                    class="block max-h-[calc(100dvh-10rem)] max-w-full w-auto h-auto pointer-events-none"
                    (load)="onImageLoad($event)"
                  />
                  <svg
                    class="absolute inset-0 w-full h-full"
                    [class.cursor-crosshair]="!isEraserMode()"
                    [class.cursor-none]="isEraserMode()"
                    [attr.viewBox]="svgViewBox()"
                    (click.zoneless)="onOverlayClick($event)"
                    (mousedown.zoneless)="onOverlayMouseDown($event)"
                    (mousemove.zoneless)="onOverlayMouseMove($event)"
                    (mouseup.zoneless)="onOverlayPointerEnd()"
                    (mouseleave.zoneless)="onOverlayMouseLeave()"
                    (touchstart.zoneless)="onOverlayTouchStart($event)"
                    (touchmove.zoneless)="onOverlayTouchMove($event)"
                    (touchend.zoneless)="onOverlayPointerEnd()"
                    (touchcancel.zoneless)="onOverlayPointerEnd()"
                    (wheel.zoneless)="onOverlayWheel($event)"
                    (contextmenu)="$event.preventDefault()"
                  >
                    @for (h of renderedHolds(); track h.id) {
                      <g
                        class="transition-opacity"
                        [class.cursor-pointer]="
                          !isEraserMode() && !h.isSelected
                        "
                        [class.cursor-move]="!isEraserMode() && h.isSelected"
                        [attr.opacity]="h.opacity"
                        (mousedown.zoneless)="onHoldMouseDown(h.hold, $event)"
                        (touchstart.zoneless)="onHoldTouchStart(h.hold, $event)"
                        (click.zoneless)="onHoldClick(h.hold, $event)"
                        (contextmenu)="onHoldContextMenu(h.hold, $event)"
                        (wheel.zoneless)="onHoldWheel(h.hold, $event)"
                      >
                        @if (h.isSelected || h.inEraser) {
                          <circle
                            [attr.cx]="h.cx"
                            [attr.cy]="h.cy"
                            [attr.r]="h.r + 3"
                            [attr.stroke]="h.inEraser ? '#ef4444' : '#ffffff'"
                            stroke-width="2.5"
                            fill="transparent"
                          />
                        }
                        <circle
                          [attr.cx]="h.cx"
                          [attr.cy]="h.cy"
                          [attr.r]="h.r"
                          [attr.stroke]="h.inEraser ? '#ef4444' : h.stroke"
                          [attr.stroke-dasharray]="h.dash"
                          [attr.stroke-width]="h.strokeW"
                          fill="transparent"
                        />
                      </g>
                    }
                    @if (isEraserMode() && eraserCursor(); as ec) {
                      <circle
                        [attr.cx]="ec.cx"
                        [attr.cy]="ec.cy"
                        [attr.r]="eraserRadiusPx()"
                        fill="rgba(239, 68, 68, 0.16)"
                        stroke="#ef4444"
                        stroke-width="2.5"
                        stroke-dasharray="6 4"
                        style="pointer-events: none"
                      />
                    }
                  </svg>
                </div>
              </div>

              <!-- Zoom controls -->
              <div
                class="absolute right-3 top-3 z-10 flex items-center gap-1"
                (mousedown.zoneless)="$event.stopPropagation()"
                (click.zoneless)="$event.stopPropagation()"
              >
                <button
                  tuiIconButton
                  type="button"
                  size="xs"
                  appearance="primary-grayscale"
                  iconStart="@tui.zoom-out"
                  [disabled]="zoomScale() <= 1"
                  (click.zoneless)="zoomStep(-0.5)"
                >
                  -
                </button>
                <button
                  tuiIconButton
                  type="button"
                  size="xs"
                  appearance="primary-grayscale"
                  iconStart="@tui.zoom-in"
                  [disabled]="zoomScale() >= maxZoomScale()"
                  (click.zoneless)="zoomStep(0.5)"
                >
                  +
                </button>
                @if (zoomScale() > 1) {
                  <button
                    tuiIconButton
                    type="button"
                    size="xs"
                    appearance="primary-grayscale"
                    iconStart="@tui.rotate-ccw"
                    (click.zoneless)="zoomPan.resetZoom()"
                  >
                    1x
                  </button>
                }
              </div>

              <!-- Eraser brush controls pill -->
              @if (isEraserMode()) {
                <div
                  class="absolute left-1/2 -translate-x-1/2 bottom-3 z-10 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-(--tui-background-elevation-1)/95 border border-(--tui-border-normal) shadow-md"
                  (mousedown.zoneless)="$event.stopPropagation()"
                  (click.zoneless)="$event.stopPropagation()"
                  (wheel.zoneless)="$event.stopPropagation()"
                >
                  <button
                    tuiIconButton
                    type="button"
                    size="xs"
                    appearance="flat"
                    iconStart="@tui.minus"
                    [disabled]="eraserRadiusPx() <= 20"
                    (click.zoneless)="adjustEraserRadius(-15)"
                  >
                    -
                  </button>
                  <span class="text-xs font-medium px-1 tabular-nums">
                    {{ eraserRadiusPx() }}px
                  </span>
                  <button
                    tuiIconButton
                    type="button"
                    size="xs"
                    appearance="flat"
                    iconStart="@tui.plus"
                    [disabled]="eraserRadiusPx() >= 220"
                    (click.zoneless)="adjustEraserRadius(15)"
                  >
                    +
                  </button>
                  <button
                    tuiButton
                    type="button"
                    size="xs"
                    appearance="primary"
                    (click.zoneless)="exitEraserMode()"
                  >
                    {{ 'autoRoutes.eraserDone' | translate }}
                  </button>
                </div>
              } @else if (selectedHold(); as sh) {
                @if (!isDraggingHold() && selectedHoldBarsPos(); as bars) {
                  <!-- Color bar floating above the selected hold -->
                  <div
                    class="absolute z-20 -translate-x-1/2 flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-(--tui-background-elevation-1)/95 border border-(--tui-border-normal) shadow-md"
                    [style.left.px]="bars.colorLeft"
                    [style.top.px]="bars.colorTop"
                    (mousedown.zoneless)="$event.stopPropagation()"
                    (click.zoneless)="$event.stopPropagation()"
                    (wheel.zoneless)="$event.stopPropagation()"
                  >
                    @for (opt of holdColorOptions; track opt.value) {
                      <button
                        tuiButton
                        type="button"
                        size="xs"
                        [appearance]="
                          selectedHoldColor() === opt.value
                            ? 'secondary-grayscale'
                            : 'flat-grayscale'
                        "
                        [title]="opt.labelKey | translate"
                        [attr.aria-label]="opt.labelKey | translate"
                        (click.zoneless)="setHoldColor(sh.id, opt.value)"
                      >
                        <span
                          class="w-3 h-3 rounded-full inline-block shrink-0"
                          [class.border-2]="opt.dashed"
                          [class.border-dashed]="opt.dashed"
                          [style.background]="
                            opt.dashed ? 'transparent' : opt.color
                          "
                          [style.border-color]="
                            opt.dashed ? opt.color : 'transparent'
                          "
                        ></span>
                      </button>
                    }
                  </div>

                  <!-- Actions bar floating below the selected hold: size and delete -->
                  <div
                    class="absolute z-20 -translate-x-1/2 flex items-center gap-1 px-2 py-1 rounded-full bg-(--tui-background-elevation-1)/95 border border-(--tui-border-normal) shadow-md"
                    [style.left.px]="bars.actionsLeft"
                    [style.top.px]="bars.actionsTop"
                    (mousedown.zoneless)="$event.stopPropagation()"
                    (click.zoneless)="$event.stopPropagation()"
                    (wheel.zoneless)="$event.stopPropagation()"
                  >
                    <button
                      tuiIconButton
                      type="button"
                      size="xs"
                      appearance="flat"
                      iconStart="@tui.minus"
                      [disabled]="!selectedHoldCanShrink()"
                      (click.zoneless)="resizeHold(sh.id, 0.85)"
                    >
                      -
                    </button>
                    <span class="text-xs font-medium px-1 tabular-nums">
                      {{ selectedHoldSizeLabel() }}
                    </span>
                    <button
                      tuiIconButton
                      type="button"
                      size="xs"
                      appearance="flat"
                      iconStart="@tui.plus"
                      [disabled]="!selectedHoldCanGrow()"
                      (click.zoneless)="resizeHold(sh.id, 1.18)"
                    >
                      +
                    </button>
                    <button
                      tuiIconButton
                      type="button"
                      size="xs"
                      appearance="flat-destructive"
                      iconStart="@tui.trash"
                      (click.zoneless)="deleteHold(sh.id)"
                    >
                      {{ 'delete' | translate }}
                    </button>
                  </div>
                }
              }

              <!-- Structured instructions modal overlay (shown at start, reopenable via ?) -->
              @if (showInstructionsOverlay()) {
                <div
                  class="absolute inset-0 z-40 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
                  (mousedown.zoneless)="$event.stopPropagation()"
                  (touchstart.zoneless)="$event.stopPropagation()"
                  (click.zoneless)="$event.stopPropagation()"
                >
                  <div
                    class="w-full max-w-md max-h-full overflow-hidden rounded-2xl bg-(--tui-background-base) border border-(--tui-border-normal) shadow-2xl p-5 flex flex-col gap-4"
                  >
                    <h2
                      class="shrink-0 text-lg font-bold m-0 flex items-center gap-2"
                    >
                      <tui-icon icon="@tui.circle-help" class="text-xl" />
                      <span>{{
                        'autoRoutes.instructionsTitle' | translate
                      }}</span>
                    </h2>

                    <tui-scrollbar class="flex-1 min-h-0">
                      <div
                        class="flex flex-col gap-3 text-xs text-(--tui-text-secondary) pr-1"
                      >
                        <div class="flex items-start gap-2.5">
                          <tui-icon
                            icon="@tui.mouse-pointer-click"
                            class="mt-0.5 shrink-0 opacity-75"
                          />
                          <div class="flex-1 flex flex-col gap-1.5 min-w-0">
                            <span
                              class="font-semibold text-(--tui-text-primary)"
                            >
                              {{ 'autoRoutes.helpDifficultyTitle' | translate }}
                            </span>
                            <span>{{
                              helpDifficultyDescKey() | translate
                            }}</span>
                            <div
                              class="flex items-center flex-wrap gap-x-2 gap-y-1 pt-0.5"
                            >
                              @for (
                                opt of holdLevelOptions;
                                track opt.value;
                                let last = $last
                              ) {
                                <span class="inline-flex items-center gap-1">
                                  <span
                                    class="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                                    [class.border-2]="opt.dashed"
                                    [class.border-dashed]="opt.dashed"
                                    [style.background]="
                                      opt.dashed ? 'transparent' : opt.color
                                    "
                                    [style.border-color]="
                                      opt.dashed ? opt.color : 'transparent'
                                    "
                                  ></span>
                                  <span>{{ opt.labelKey | translate }}</span>
                                </span>
                                @if (!last) {
                                  <tui-icon
                                    icon="@tui.chevron-right"
                                    class="text-[10px] opacity-35 shrink-0"
                                  />
                                }
                              }
                            </div>
                          </div>
                        </div>

                        <div class="flex items-start gap-2.5">
                          <tui-icon
                            icon="@tui.mouse-pointer-2"
                            class="mt-0.5 shrink-0 opacity-75"
                          />
                          <div class="flex-1 flex flex-col gap-0.5 min-w-0">
                            <span
                              class="font-semibold text-(--tui-text-primary)"
                            >
                              {{ 'autoRoutes.helpAddTitle' | translate }}
                            </span>
                            <span>{{ helpAddDescKey() | translate }}</span>
                          </div>
                        </div>

                        <div class="flex items-start gap-2.5">
                          <tui-icon
                            icon="@tui.maximize-2"
                            class="mt-0.5 shrink-0 opacity-75"
                          />
                          <div class="flex-1 flex flex-col gap-0.5 min-w-0">
                            <span
                              class="font-semibold text-(--tui-text-primary)"
                            >
                              {{ 'autoRoutes.helpResizeTitle' | translate }}
                            </span>
                            <span>{{ helpResizeDescKey() | translate }}</span>
                          </div>
                        </div>

                        <div class="flex items-start gap-2.5">
                          <tui-icon
                            icon="@tui.trash"
                            class="mt-0.5 shrink-0 opacity-75"
                          />
                          <div class="flex-1 flex flex-col gap-0.5 min-w-0">
                            <span
                              class="font-semibold text-(--tui-text-primary)"
                            >
                              {{ 'autoRoutes.helpDeleteTitle' | translate }}
                            </span>
                            <span>{{ helpDeleteDescKey() | translate }}</span>
                          </div>
                        </div>

                        <div class="flex items-start gap-2.5">
                          <tui-icon
                            icon="@tui.move"
                            class="mt-0.5 shrink-0 opacity-75"
                          />
                          <div class="flex-1 flex flex-col gap-0.5 min-w-0">
                            <span
                              class="font-semibold text-(--tui-text-primary)"
                            >
                              {{ 'autoRoutes.helpZoomTitle' | translate }}
                            </span>
                            <span>{{ helpZoomDescKey() | translate }}</span>
                          </div>
                        </div>
                      </div>
                    </tui-scrollbar>

                    <button
                      tuiButton
                      type="button"
                      appearance="primary"
                      size="m"
                      iconEnd="@tui.arrow-right"
                      class="w-full shrink-0"
                      (click.zoneless)="dismissInstructions()"
                    >
                      {{
                        (hasDismissedInstructions()
                          ? 'close'
                          : 'autoRoutes.instructionsStart'
                        ) | translate
                      }}
                    </button>
                  </div>
                </div>
              }
            }
          </div>
        } @else {
          <!-- Step 2: Generation config + 25 proposals preview -->
          <div
            class="shrink-0 grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded-2xl bg-(--tui-background-neutral-1) items-center"
          >
            <tui-textfield>
              <label tuiLabel for="gen-count">{{
                'autoRoutes.count' | translate
              }}</label>
              <input
                tuiInputNumber
                id="gen-count"
                [min]="1"
                [max]="50"
                [step]="1"
                [ngModel]="totalCount()"
                (ngModelChange)="onTotalCountChange($event)"
              />
            </tui-textfield>

            <div
              class="col-span-2 px-3 py-1.5 rounded-xl bg-(--tui-background-base) border border-(--tui-border-normal)"
            >
              <app-grade-range-selector
                rangeId="gen-grade-range"
                [grades]="gradeValues"
                [kind]="boulderKind"
                [compact]="true"
                [showTicks]="false"
                [label]="'grade' | translate"
                [value]="gradeRangeIndices()"
                (valueChange)="onGradeRangeIndicesChange($event)"
              />
            </div>

            <tui-textfield tuiChevron [stringify]="footRuleStringify">
              <label tuiLabel for="gen-foot-rule-boulder">{{
                'autoRoutes.footRuleBoulder' | translate
              }}</label>
              <input
                tuiSelect
                id="gen-foot-rule-boulder"
                [ngModel]="footRuleBoulder()"
                (ngModelChange)="footRuleBoulder.set($event)"
              />
              <tui-data-list-wrapper
                *tuiDropdown
                new
                [items]="footRuleValues"
              />
            </tui-textfield>

            <tui-textfield tuiChevron [stringify]="footRuleStringify">
              <label tuiLabel for="gen-foot-rule-traverse">{{
                'autoRoutes.footRuleTraverse' | translate
              }}</label>
              <input
                tuiSelect
                id="gen-foot-rule-traverse"
                [ngModel]="footRuleTraverse()"
                (ngModelChange)="footRuleTraverse.set($event)"
              />
              <tui-data-list-wrapper
                *tuiDropdown
                new
                [items]="footRuleValues"
              />
            </tui-textfield>

            @if (footRuleBoulder() === 'type') {
              <tui-textfield multi tuiChevron [stringify]="footTypeStringify">
                <label tuiLabel for="gen-foot-types-boulder">{{
                  'autoRoutes.footByType' | translate
                }}</label>
                <input
                  tuiInputChip
                  id="gen-foot-types-boulder"
                  autocomplete="off"
                  [ngModel]="footTypesBoulder()"
                  (ngModelChange)="footTypesBoulder.set($event)"
                  name="footTypesBoulder"
                  [placeholder]="'select' | translate"
                />
                <tui-input-chip *tuiItem />
                <tui-data-list *tuiDropdown>
                  <tui-opt-group
                    [label]="'autoRoutes.footByType' | translate"
                    tuiMultiSelectGroup
                  >
                    @for (option of footTypeValues; track option) {
                      <button type="button" new tuiOption [value]="option">
                        {{ footTypeStringify(option) }}
                      </button>
                    }
                  </tui-opt-group>
                </tui-data-list>
              </tui-textfield>
            }

            @if (footRuleTraverse() === 'type') {
              <tui-textfield multi tuiChevron [stringify]="footTypeStringify">
                <label tuiLabel for="gen-foot-types-traverse">{{
                  'autoRoutes.footByType' | translate
                }}</label>
                <input
                  tuiInputChip
                  id="gen-foot-types-traverse"
                  autocomplete="off"
                  [ngModel]="footTypesTraverse()"
                  (ngModelChange)="footTypesTraverse.set($event)"
                  name="footTypesTraverse"
                  [placeholder]="'select' | translate"
                />
                <tui-input-chip *tuiItem />
                <tui-data-list *tuiDropdown>
                  <tui-opt-group
                    [label]="'autoRoutes.footByType' | translate"
                    tuiMultiSelectGroup
                  >
                    @for (option of footTypeValues; track option) {
                      <button type="button" new tuiOption [value]="option">
                        {{ footTypeStringify(option) }}
                      </button>
                    }
                  </tui-opt-group>
                </tui-data-list>
              </tui-textfield>
            }

            <div class="flex flex-wrap items-center justify-between gap-2">
              <label class="flex items-center gap-2 cursor-pointer text-xs">
                <input
                  tuiCheckbox
                  type="checkbox"
                  [ngModel]="includeTraverses()"
                  (ngModelChange)="includeTraverses.set($event)"
                />
                <span>{{ 'autoRoutes.includeTraverses' | translate }}</span>
              </label>
              <button
                tuiButton
                type="button"
                size="xs"
                appearance="secondary"
                iconStart="@tui.shuffle"
                (click.zoneless)="generateProposals()"
              >
                {{ 'autoRoutes.regenerate' | translate }}
              </button>
            </div>
          </div>

          <div
            class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-4 overflow-hidden"
          >
            <!-- Zoomable proposal visual preview -->
            <div
              #previewViewport
              class="lg:col-span-2 relative flex items-center justify-center w-full h-full min-h-0 rounded-2xl overflow-hidden bg-(--tui-background-neutral-1) select-none touch-none"
              (wheel.zoneless)="previewZoomPan.onWheel($event)"
              (mousedown.zoneless)="previewZoomPan.onMouseDown($event)"
              (mousemove.zoneless)="previewZoomPan.onMouseMove($event)"
              (mouseup.zoneless)="previewZoomPan.onMouseUp()"
              (mouseleave.zoneless)="previewZoomPan.onMouseUp()"
              (touchstart.zoneless)="previewZoomPan.onTouchStart($event)"
              (touchmove.zoneless)="previewZoomPan.onTouchMove($event)"
              (touchend.zoneless)="previewZoomPan.onTouchEnd()"
            >
              <div
                #previewZoomContainer
                class="relative inline-block max-w-full max-h-full origin-top-left transition-transform duration-75 ease-out"
                [class.duration-0!]="previewZoomPan.isInteracting()"
                [style.transform]="previewZoomTransform()"
              >
                <img
                  #previewImg
                  [src]="data.imageUrl"
                  [alt]="data.topoName"
                  draggable="false"
                  class="block max-h-[calc(100dvh-16rem)] max-w-full w-auto h-auto pointer-events-none"
                  (load)="onImageLoad($event)"
                />
                @if (
                  canShowPreviewCalibratedHolds() &&
                  showPreviewCalibratedHolds() &&
                  previewCalibratedHolds().length > 0
                ) {
                  <svg
                    data-calibrated-holds-overlay
                    class="absolute inset-0 w-full h-full pointer-events-none"
                    [attr.viewBox]="svgViewBox()"
                  >
                    @for (h of previewCalibratedHolds(); track h.id) {
                      <circle
                        [attr.cx]="h.cx"
                        [attr.cy]="h.cy"
                        [attr.r]="h.r"
                        [attr.stroke]="h.stroke"
                        [attr.stroke-dasharray]="h.dash"
                        [attr.stroke-width]="h.strokeW"
                        fill="transparent"
                        [attr.opacity]="h.circleOpacity"
                      />
                      <text
                        [attr.x]="h.cx"
                        [attr.y]="h.cy + h.fontSize * 0.35"
                        text-anchor="middle"
                        [attr.font-size]="h.fontSize"
                        font-weight="bold"
                        fill="#ffffff"
                        stroke="#000000"
                        stroke-width="2"
                        paint-order="stroke"
                        [attr.opacity]="h.labelOpacity"
                      >
                        {{ h.label }}
                      </text>
                    }
                  </svg>
                }
                @if (previewPoints().length > 0) {
                  <svg
                    class="absolute inset-0 w-full h-full pointer-events-none"
                    [attr.viewBox]="svgViewBox()"
                  >
                    @for (seg of previewSegments(); track $index) {
                      <line
                        [attr.x1]="seg.x1"
                        [attr.y1]="seg.y1"
                        [attr.x2]="seg.x2"
                        [attr.y2]="seg.y2"
                        stroke="#000000"
                        stroke-opacity="0.55"
                        [attr.stroke-width]="seg.haloW"
                        stroke-linecap="butt"
                      />
                    }
                    @for (pt of previewPoints(); track $index) {
                      <circle
                        [attr.cx]="pt.cx"
                        [attr.cy]="pt.cy"
                        [attr.r]="pt.r"
                        stroke="#000000"
                        stroke-opacity="0.55"
                        [attr.stroke-width]="pt.haloW"
                        fill="transparent"
                      />
                    }
                    @for (seg of previewSegments(); track $index) {
                      <line
                        [attr.x1]="seg.x1"
                        [attr.y1]="seg.y1"
                        [attr.x2]="seg.x2"
                        [attr.y2]="seg.y2"
                        [attr.stroke]="seg.color"
                        [attr.stroke-width]="seg.strokeW"
                        stroke-linecap="butt"
                      />
                    }
                    @for (pt of previewPoints(); track $index) {
                      <circle
                        [attr.cx]="pt.cx"
                        [attr.cy]="pt.cy"
                        [attr.r]="pt.r"
                        [attr.stroke]="pt.color"
                        [attr.stroke-width]="pt.strokeW"
                        fill="transparent"
                      />
                      @if (pt.pill) {
                        <rect
                          [attr.x]="pt.pill.x"
                          [attr.y]="pt.pill.y"
                          [attr.width]="pt.pill.width"
                          [attr.height]="pt.pill.height"
                          [attr.rx]="pt.pill.rx"
                          [attr.fill]="pt.color"
                        />
                        <text
                          [attr.x]="pt.pill.textX"
                          [attr.y]="pt.pill.textY"
                          text-anchor="middle"
                          [attr.font-size]="pt.pill.fontSize"
                          font-weight="bold"
                          fill="#ffffff"
                        >
                          {{ pt.stateLabel }}
                        </text>
                      }
                      @if (pt.label) {
                        <text
                          [attr.x]="pt.cx"
                          [attr.y]="pt.cy + pt.numFontSize * 0.35"
                          text-anchor="middle"
                          [attr.font-size]="pt.numFontSize"
                          font-weight="bold"
                          fill="#ffffff"
                          stroke="#000000"
                          stroke-width="1.5"
                          paint-order="stroke"
                        >
                          {{ pt.label }}
                        </text>
                      }
                    }
                  </svg>
                }
              </div>

              <!-- Preview zoom controls -->
              <div
                class="absolute right-3 top-3 z-10 flex items-center gap-1"
                (mousedown.zoneless)="$event.stopPropagation()"
                (click.zoneless)="$event.stopPropagation()"
              >
                <button
                  tuiIconButton
                  type="button"
                  size="xs"
                  appearance="primary-grayscale"
                  iconStart="@tui.zoom-out"
                  [disabled]="previewZoomScale() <= 1"
                  (click.zoneless)="previewZoomStep(-0.5)"
                >
                  -
                </button>
                <button
                  tuiIconButton
                  type="button"
                  size="xs"
                  appearance="primary-grayscale"
                  iconStart="@tui.zoom-in"
                  [disabled]="previewZoomScale() >= previewMaxZoomScale()"
                  (click.zoneless)="previewZoomStep(0.5)"
                >
                  +
                </button>
                @if (previewZoomScale() > 1) {
                  <button
                    tuiIconButton
                    type="button"
                    size="xs"
                    appearance="primary-grayscale"
                    iconStart="@tui.rotate-ccw"
                    (click.zoneless)="previewZoomPan.resetZoom()"
                  >
                    1x
                  </button>
                }
              </div>
              <!-- Admin-only floating calibration controls -->
              @if (canShowPreviewCalibratedHolds()) {
                <div
                  class="absolute left-3 bottom-3 z-10 flex flex-col items-start gap-1.5"
                  data-admin-calibration-controls
                  (mousedown.zoneless)="$event.stopPropagation()"
                  (click.zoneless)="$event.stopPropagation()"
                >
                  @if (showPreviewCalibratedHolds()) {
                    <button
                      tuiButton
                      type="button"
                      size="s"
                      appearance="accent"
                      iconStart="@tui.scan-search"
                      data-open-hold-detection
                      (click.zoneless)="openHoldDetectionStep()"
                    >
                      {{ 'autoRoutes.detectHolds' | translate }}
                    </button>
                  }
                  <button
                    tuiButton
                    type="button"
                    size="s"
                    appearance="primary-grayscale"
                    [iconStart]="
                      showPreviewCalibratedHolds() ? '@tui.eye-off' : '@tui.eye'
                    "
                    data-toggle-calibrated-holds
                    (click.zoneless)="togglePreviewCalibratedHolds()"
                  >
                    {{
                      (showPreviewCalibratedHolds()
                        ? 'autoRoutes.hideHolds'
                        : 'autoRoutes.showHolds'
                      ) | translate
                    }}
                  </button>
                </div>
              }
            </div>

            <!-- Proposals checklist -->
            <div class="flex flex-col gap-2 min-h-0 h-full overflow-hidden">
              <div
                class="shrink-0 flex items-center justify-between text-xs px-1"
              >
                <span class="font-semibold">
                  {{
                    'autoRoutes.selectedSummary'
                      | translate
                        : {
                            selected: selectedCount(),
                            total: proposals().length,
                          }
                  }}
                </span>
                <div class="flex gap-2">
                  <button
                    tuiButton
                    type="button"
                    size="xs"
                    appearance="flat"
                    (click.zoneless)="setAllSelected(true)"
                  >
                    {{ 'autoRoutes.selectAll' | translate }}
                  </button>
                  <button
                    tuiButton
                    type="button"
                    size="xs"
                    appearance="flat"
                    (click.zoneless)="setAllSelected(false)"
                  >
                    {{ 'autoRoutes.selectNone' | translate }}
                  </button>
                </div>
              </div>

              <tui-scrollbar class="flex-1 min-h-0">
                <div class="flex flex-col gap-1.5 pr-2">
                  @for (p of proposals(); track p.id) {
                    <div
                      class="flex items-center gap-2 p-2 rounded-xl border transition-all cursor-pointer"
                      [class.opacity-45]="!p.selected"
                      [class.border-(--tui-border-focus)]="
                        activeProposalId() === p.id
                      "
                      [class.border-(--tui-border-normal)]="
                        activeProposalId() !== p.id
                      "
                      (click.zoneless)="activeProposalId.set(p.id)"
                    >
                      <input
                        tuiCheckbox
                        type="checkbox"
                        [ngModel]="p.selected"
                        (ngModelChange)="toggleProposal(p.id, $event)"
                        (click.zoneless)="$event.stopPropagation()"
                      />
                      <app-grade
                        [grade]="p.grade"
                        [kind]="boulderKind"
                        size="xs"
                      />
                      <div class="flex-1 min-w-0">
                        <div class="text-sm font-medium truncate">
                          {{ p.name }}
                        </div>
                        <div class="text-xs opacity-65">
                          {{
                            (p.isTraverse
                              ? 'autoRoutes.traverseLabel'
                              : 'autoRoutes.boulderLabel'
                            ) | translate
                          }}
                          · {{ p.movesCount }}
                          {{ 'autoRoutes.movesUnit' | translate }}
                          <app-foot-rule-hint
                            [path]="p.path"
                            [metadata]="p.metadata"
                          />
                        </div>
                      </div>
                    </div>
                  } @empty {
                    <p class="text-sm opacity-70 p-4 text-center">
                      {{ 'autoRoutes.noProposals' | translate }}
                    </p>
                  }
                </div>
              </tui-scrollbar>
            </div>
          </div>
        }
      </div>

      <div
        class="shrink-0 flex items-center gap-2 px-4 py-3 border-t border-(--tui-border-normal)"
      >
        @if (step() === 'routes' && mode === 'full') {
          <button
            tuiButton
            size="m"
            appearance="flat"
            type="button"
            [disabled]="isSaving()"
            (click.zoneless)="step.set('holds')"
          >
            {{ 'autoRoutes.backToHolds' | translate }}
          </button>
        }
        <span class="text-xs opacity-70 shrink-0 tabular-nums">
          {{ 'autoRoutes.holdsCount' | translate: { count: holds().length } }}
        </span>
        <div class="grow"></div>
        <button
          tuiButton
          size="m"
          appearance="flat"
          type="button"
          [disabled]="isSaving()"
          (click.zoneless)="cancel()"
        >
          {{ 'cancel' | translate }}
        </button>

        @if (step() === 'holds') {
          @if (mode === 'holds-only') {
            <button
              tuiButton
              size="m"
              appearance="primary"
              type="button"
              [disabled]="holds().length < 4 || isDetecting() || isSaving()"
              (click.zoneless)="saveHoldsAndClose()"
            >
              {{ 'save' | translate }}
            </button>
          } @else {
            <button
              tuiButton
              size="m"
              appearance="primary"
              type="button"
              [disabled]="holds().length < 4 || isDetecting() || isSaving()"
              (click.zoneless)="proceedToRoutes()"
            >
              {{ 'autoRoutes.nextStep' | translate }}
            </button>
          }
        } @else {
          <button
            tuiButton
            size="m"
            appearance="primary"
            type="button"
            [disabled]="selectedCount() === 0 || isSaving()"
            (click.zoneless)="saveSelectedRoutes()"
          >
            {{
              (isSaving() ? 'autoRoutes.saving' : 'autoRoutes.createSelected')
                | translate: { count: selectedCount() }
            }}
          </button>
        }
      </div>
    </div>
  `,
  host: {
    class: 'block',
    '(window:keydown)': 'onKeyDown($event)',
    '(window:resize)': 'onWindowResize()',
  },
})
export class AutoGenerateRoutesDialogComponent implements OnInit, OnDestroy {
  private readonly ctx =
    injectContext<TuiDialogContext<number, AutoGenerateRoutesDialogData>>();
  private readonly appDialogs = inject(AppDialogsService);
  private readonly authState = inject(AuthStateService);
  private readonly holdDetector = inject(HoldDetectorService);
  private readonly indoor = inject(IndoorService);
  private readonly translate = inject(TranslateService);
  private readonly layoutService = inject(LayoutService);
  private readonly toast = inject(ToastService);
  private readonly unsavedChanges = inject(UnsavedChangesService);

  protected readonly holdColorOptions = HOLD_COLOR_OPTIONS;
  protected readonly holdLevelOptions = HOLD_LEVEL_OPTIONS;
  private readonly viewportResizeTick = signal(0);

  protected readonly showInstructionsOverlay = signal(true);
  protected readonly hasDismissedInstructions = signal(false);

  protected readonly showPreviewCalibratedHolds = signal(false);
  protected readonly canShowPreviewCalibratedHolds = computed(
    () => this.authState.isAdmin() && this.holds().length > 0,
  );
  protected readonly previewCalibratedHolds = computed(() => {
    const activeId = this.activeProposalId();
    const active = this.proposals().find((p) => p.id === activeId);
    return computeCalibratedHoldOverlayItems(
      this.holds(),
      this.svgViewBoxWidth,
      this.svgViewBoxHeight(),
      active?.path.points ?? [],
    );
  });

  protected togglePreviewCalibratedHolds(): void {
    this.showPreviewCalibratedHolds.update((v) => !v);
  }

  protected openHoldDetectionStep(): void {
    this.showInstructionsOverlay.set(false);
    this.step.set('holds');
  }

  protected readonly helpDifficultyDescKey = computed(() =>
    this.layoutService.isMobile()
      ? 'autoRoutes.helpDifficultyDescMobile'
      : 'autoRoutes.helpDifficultyDesc',
  );
  protected readonly helpAddDescKey = computed(() =>
    this.layoutService.isMobile()
      ? 'autoRoutes.helpAddDescMobile'
      : 'autoRoutes.helpAddDesc',
  );
  protected readonly helpResizeDescKey = computed(() =>
    this.layoutService.isMobile()
      ? 'autoRoutes.helpResizeDescMobile'
      : 'autoRoutes.helpResizeDesc',
  );
  protected readonly helpDeleteDescKey = computed(() =>
    this.layoutService.isMobile()
      ? 'autoRoutes.helpDeleteDescMobile'
      : 'autoRoutes.helpDeleteDesc',
  );
  protected readonly helpZoomDescKey = computed(() =>
    this.layoutService.isMobile()
      ? 'autoRoutes.helpZoomDescMobile'
      : 'autoRoutes.helpZoomDesc',
  );
  protected readonly eraserHintKey = computed(() =>
    this.layoutService.isMobile()
      ? 'autoRoutes.eraserHintMobile'
      : 'autoRoutes.eraserHint',
  );

  private readonly unsavedGuard = this.unsavedChanges.register(
    () => this.holdsDirty || this.step() === 'routes',
    { dialogContext: this.ctx },
  );

  private readonly holdsViewport =
    viewChild<ElementRef<HTMLDivElement>>('holdsViewport');
  private readonly holdsZoomContainer =
    viewChild<ElementRef<HTMLDivElement>>('holdsZoomContainer');
  private readonly holdsImg =
    viewChild<ElementRef<HTMLImageElement>>('holdsImg');

  private readonly previewViewport =
    viewChild<ElementRef<HTMLDivElement>>('previewViewport');
  private readonly previewZoomContainer = viewChild<ElementRef<HTMLDivElement>>(
    'previewZoomContainer',
  );
  private readonly previewImg =
    viewChild<ElementRef<HTMLImageElement>>('previewImg');

  protected readonly data = this.ctx.data;
  protected readonly mode = this.ctx.data.mode ?? 'full';
  protected readonly gradeValues = AI_SELECTABLE_GRADES;
  protected readonly boulderKind = ClimbingKinds.BOULDER;

  protected readonly step = signal<WizardStep>('holds');
  protected readonly holds = signal<DetectedHold[]>([]);
  protected readonly holdsHistory = signal<DetectedHold[][]>([]);
  protected readonly selectedHoldId = signal<string | null>(null);
  protected readonly isEraserMode = signal(false);
  protected readonly eraserRadiusPx = signal(65);
  protected readonly eraserCursor = signal<{ cx: number; cy: number } | null>(
    null,
  );
  private isErasingStroke = false;
  private eraserStrokeHasSavedSnapshot = false;
  protected readonly proposals = signal<GeneratedRouteProposal[]>([]);
  protected readonly activeProposalId = signal<string | null>(null);

  protected readonly zoomScale = signal(1);
  protected readonly zoomPosition = signal({ x: 0, y: 0 });
  protected readonly zoomTransform = computed(
    () =>
      `translate(${this.zoomPosition().x}px, ${this.zoomPosition().y}px) scale(${this.zoomScale()})`,
  );
  protected readonly zoomPan = new ZoomPanController(
    this.zoomScale,
    this.zoomPosition,
    () => this.getViewerElements(),
    () => 1,
    () => this.getMaxScale(),
  );

  protected readonly previewZoomScale = signal(1);
  protected readonly previewZoomPosition = signal({ x: 0, y: 0 });
  protected readonly previewZoomTransform = computed(
    () =>
      `translate(${this.previewZoomPosition().x}px, ${this.previewZoomPosition().y}px) scale(${this.previewZoomScale()})`,
  );
  protected readonly previewZoomPan = new ZoomPanController(
    this.previewZoomScale,
    this.previewZoomPosition,
    () => this.getPreviewViewerElements(),
    () => 1,
    () => this.getPreviewMaxScale(),
  );

  protected readonly maxZoomScale = computed(() => {
    this.imageAspectRatio();
    this.viewportResizeTick();
    return this.getMaxScale();
  });

  protected readonly previewMaxZoomScale = computed(() => {
    this.imageAspectRatio();
    this.viewportResizeTick();
    return this.getPreviewMaxScale();
  });

  protected readonly isLoadingHolds = signal(true);
  protected readonly isDetecting = signal(false);
  protected readonly isSaving = signal(false);
  protected readonly detectionStage = signal<HoldDetectionStage | null>(null);
  protected readonly imageAspectRatio = signal<number>(1);

  protected readonly svgViewBoxWidth = 1000;
  protected readonly svgViewBoxHeight = computed(() =>
    Math.max(200, Math.round(this.svgViewBoxWidth / this.imageAspectRatio())),
  );
  protected readonly svgViewBox = computed(
    () => `0 0 ${this.svgViewBoxWidth} ${this.svgViewBoxHeight()}`,
  );

  protected readonly totalCount = signal<number>(
    this.data.defaultCount ?? DEFAULT_ROUTE_GENERATION_CONFIG.totalCount,
  );
  protected readonly minGrade = signal<number>(
    DEFAULT_ROUTE_GENERATION_CONFIG.minGrade,
  );
  protected readonly maxGrade = signal<number>(
    DEFAULT_ROUTE_GENERATION_CONFIG.maxGrade,
  );
  protected readonly gradeRangeIndices = computed<[number, number]>(() => {
    const maxIdx = Math.max(this.gradeValues.length - 1, 0);
    const minIdx = this.findClosestGradeIndex(this.minGrade());
    const maxGIdx = this.findClosestGradeIndex(this.maxGrade());
    return [
      Math.min(Math.max(Math.min(minIdx, maxGIdx), 0), maxIdx),
      Math.min(Math.max(Math.max(minIdx, maxGIdx), 0), maxIdx),
    ];
  });
  protected readonly includeTraverses = signal<boolean>(
    DEFAULT_ROUTE_GENERATION_CONFIG.includeTraverses,
  );
  /** Foot options: free, marked, delimit by type (multi), or campus. */
  protected readonly footRuleBoulder = signal<FootRule>('marked');
  protected readonly footRuleTraverse = signal<FootRule>('free');
  protected readonly footTypesBoulder = signal<string[]>(['small']);
  protected readonly footTypesTraverse = signal<string[]>(['small']);
  protected readonly footRuleValues: FootRule[] = [
    'free',
    'marked',
    'type',
    'campus',
  ];
  /** Types and colours mixed at the same level, several selectable. */
  protected readonly footTypeValues: string[] = [
    'wooden',
    'small',
    ...INDOOR_ROUTE_COLORS_LIST.map((c) => c.value),
  ];
  protected readonly footRuleStringify = (value: FootRule): string =>
    this.translate.instant(
      value === 'free'
        ? 'autoRoutes.footRule.free'
        : value === 'marked'
          ? 'autoRoutes.footMarked'
          : value === 'campus'
            ? 'autoRoutes.footRule.campus'
            : 'autoRoutes.footByType',
    );
  protected readonly footTypeStringify = (value: string): string => {
    const color = INDOOR_ROUTE_COLORS_LIST.find((c) => c.value === value);
    return this.translate.instant(
      color
        ? `autoRoutes.footOnly.${color.name}`
        : `autoRoutes.footRule.${value}`,
    );
  };
  protected readonly wallAngleDegrees = signal<number | null>(null);
  protected readonly calibrationScales = signal<CalibrationScaleEntry[]>([]);

  private holdsDirty = false;
  private manualCounter = 1;
  private lastHoldSize = 0.035;

  protected readonly selectedHold = computed<DetectedHold | null>(() => {
    const id = this.selectedHoldId();
    if (!id) return null;
    return this.holds().find((h) => h.id === id) ?? null;
  });

  protected readonly selectedHoldColor = computed<HoldColorValue | null>(() => {
    const sh = this.selectedHold();
    if (!sh) return null;
    if (sh.role === 'foot') return 'foot';
    const eff = Math.min(
      5,
      Math.max(1, Math.round(getEffectiveHoldDifficulty(sh))),
    );
    return eff as 1 | 2 | 3 | 4 | 5;
  });

  protected readonly selectedHoldBarsPos = computed<{
    colorLeft: number;
    colorTop: number;
    actionsLeft: number;
    actionsTop: number;
  } | null>(() => {
    const sh = this.selectedHold();
    if (!sh) return null;
    const scale = this.zoomScale();
    const pos = this.zoomPosition();
    this.imageAspectRatio();
    this.viewportResizeTick();

    const viewport = this.holdsViewport()?.nativeElement;
    const img = this.holdsImg()?.nativeElement;
    if (!viewport || !img || !img.offsetWidth || !img.offsetHeight) return null;

    const vpW = viewport.clientWidth;
    const vpH = viewport.clientHeight;
    const imgW = img.offsetWidth;
    const imgH = img.offsetHeight;
    const baseLeft = (vpW - imgW) / 2;
    const baseTop = (vpH - imgH) / 2;

    const holdX = baseLeft + pos.x + sh.x * imgW * scale;
    const holdY = baseTop + pos.y + sh.y * imgH * scale;
    const holdR = Math.max(8, ((sh.w * imgW + sh.h * imgH) / 4) * scale);

    const barH = 36;
    const gap = 8;
    const margin = 8;
    const colorHalfW = 112;
    const actionsHalfW = 88;

    const colorLeft = Math.min(vpW - colorHalfW, Math.max(colorHalfW, holdX));
    const actionsLeft = Math.min(
      vpW - actionsHalfW,
      Math.max(actionsHalfW, holdX),
    );

    let colorTop = holdY - holdR - barH - gap;
    let actionsTop = holdY + holdR + gap;

    if (colorTop < margin) {
      colorTop = margin;
      actionsTop = Math.max(actionsTop, colorTop + barH + 6);
    }
    if (actionsTop + barH > vpH - margin) {
      actionsTop = Math.max(margin, vpH - barH - margin);
      colorTop = Math.min(colorTop, actionsTop - barH - 6);
    }
    colorTop = Math.max(margin, Math.min(vpH - barH - margin, colorTop));
    actionsTop = Math.max(margin, Math.min(vpH - barH - margin, actionsTop));

    return {
      colorLeft: Math.round(colorLeft),
      colorTop: Math.round(colorTop),
      actionsLeft: Math.round(actionsLeft),
      actionsTop: Math.round(actionsTop),
    };
  });

  protected readonly selectedHoldLevel = computed<HoldLevelOption | null>(
    () => {
      const sh = this.selectedHold();
      if (!sh) return null;
      if (sh.role === 'foot') return 'foot';
      const eff = getEffectiveHoldDifficulty(sh);
      if (eff <= 2) return 'easy';
      if (eff <= 3.5) return 'medium';
      return 'hard';
    },
  );

  protected readonly isDraggingHold = signal(false);
  private draggingHold: {
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    hasMoved: boolean;
    hasSavedSnapshot: boolean;
  } | null = null;
  private lastHoldDragEndTime = 0;

  protected readonly selectedHoldSizeLabel = computed(() => {
    const sh = this.selectedHold();
    if (!sh) return '';
    return `${(((sh.w + sh.h) / 2) * 100).toFixed(1)}%`;
  });

  protected readonly selectedHoldCanShrink = computed(() => {
    const sh = this.selectedHold();
    return sh ? Math.max(sh.w, sh.h) > 0.0045 : false;
  });

  protected readonly selectedHoldCanGrow = computed(() => {
    const sh = this.selectedHold();
    return sh ? Math.min(sh.w, sh.h) < 0.245 : false;
  });

  protected readonly detectionStatusKey = computed(() => {
    const stage = this.detectionStage();
    if (stage === 'loading-model') return 'autoRoutes.statusLoadingModel';
    if (stage === 'preprocessing') return 'autoRoutes.statusPreprocessing';
    if (stage === 'inferring') return 'autoRoutes.statusInferring';
    if (stage === 'postprocessing') return 'autoRoutes.statusPostprocessing';
    return 'autoRoutes.statusLoadingHolds';
  });

  protected readonly selectedCount = computed(
    () => this.proposals().filter((p) => p.selected).length,
  );

  protected readonly renderedHolds = computed(() => {
    const vw = this.svgViewBoxWidth;
    const vh = this.svgViewBoxHeight();
    const selectedId = this.selectedHoldId();
    const inEraserMode = this.isEraserMode();
    const cursor = inEraserMode ? this.eraserCursor() : null;
    const radius = this.eraserRadiusPx();
    return this.holds().map((hold) => {
      const effDiff = Math.round(getEffectiveHoldDifficulty(hold));
      const stroke =
        hold.role === 'foot'
          ? POINT_STATE_COLORS.foot
          : (DIFFICULTY_COLORS[effDiff] ?? '#eab308');
      const r = Number(
        Math.max(1.2, Math.min(110, (hold.w * vw + hold.h * vh) / 4)).toFixed(
          2,
        ),
      );
      const isSelected = !inEraserMode && hold.id === selectedId;
      const strokeW = Number(
        Math.min(isSelected ? 4.5 : 3, Math.max(0.8, r * 0.45)).toFixed(2),
      );
      const cx = Math.round(hold.x * vw);
      const cy = Math.round(hold.y * vh);
      const inEraser = Boolean(
        cursor && Math.hypot(cx - cursor.cx, cy - cursor.cy) <= radius,
      );
      return {
        id: hold.id,
        hold,
        cx,
        cy,
        r,
        strokeW,
        stroke,
        dash: hold.role === 'foot' ? '6 4' : null,
        isSelected,
        inEraser,
        opacity: inEraserMode
          ? inEraser
            ? 1
            : 0.75
          : selectedId && hold.id !== selectedId
            ? 0.55
            : 1,
      };
    });
  });

  protected readonly previewPoints = computed(() => {
    const activeId = this.activeProposalId();
    const proposal =
      this.proposals().find((p) => p.id === activeId) ?? this.proposals()[0];
    if (!proposal) return [];
    const vw = this.svgViewBoxWidth;
    const vh = this.svgViewBoxHeight();
    const widthFactor = proposal.path.width ?? 0.005;
    const circleR = widthFactor * 3500;
    const metrics = computeRouteRenderMetrics(widthFactor, false, vw);
    let handIdx = 1;
    return proposal.path.points.map((pt) => {
      const isFoot = pt.state === 'foot';
      const color = getPointStateColor(pt.state, proposal.color);
      const stateLabel = getPointStateLabel(pt.state);
      const cx = Math.round(pt.x * vw);
      const cy = Math.round(pt.y * vh);
      const pill = stateLabel
        ? computeTopoPointPillRect(
            cx,
            cy,
            circleR,
            metrics.strokeW,
            pt.state,
            pt.state === 'top' ? 'above' : 'below',
          )
        : null;
      const label = proposal.isTraverse && !isFoot ? String(handIdx++) : null;
      return {
        cx,
        cy,
        r: circleR,
        strokeW: metrics.strokeW,
        haloW: metrics.haloW,
        color,
        stateLabel,
        pill,
        label,
        numFontSize: Math.max(12, Math.round(circleR * 0.85)),
      };
    });
  });

  protected readonly previewSegments = computed(() => {
    const activeId = this.activeProposalId();
    const proposal =
      this.proposals().find((p) => p.id === activeId) ?? this.proposals()[0];
    if (!proposal || !proposal.isTraverse) return [];
    const vw = this.svgViewBoxWidth;
    const vh = this.svgViewBoxHeight();
    const widthFactor = proposal.path.width ?? 0.005;
    const circleR = widthFactor * 3500;
    const metrics = computeRouteRenderMetrics(widthFactor, false, vw);
    return computeCircleToCircleSegments(
      proposal.path.points,
      vw,
      vh,
      circleR,
    ).map((seg) => ({
      ...seg,
      color: proposal.color,
      strokeW: metrics.strokeW,
      haloW: metrics.haloW,
    }));
  });

  async ngOnInit(): Promise<void> {
    try {
      const inclination = await this.indoor.getTopoInclination(
        this.data.topoId,
      );
      this.wallAngleDegrees.set(inclination.angleDegrees);
    } catch {
      // Inclination is optional; generation proceeds without it.
    }
    try {
      // Automatic calibration from votes and ascents; refresh is safe for
      // any authenticated user and only aggregates stored signals.
      await this.indoor.refreshGeneratorCalibration(this.data.topoId);
      this.calibrationScales.set(
        await this.indoor.getGeneratorCalibrationScales(this.data.topoId),
      );
    } catch {
      // Calibration is optional; generation proceeds neutral.
    }
    try {
      const saved = await this.indoor.getTopoHolds(this.data.topoId);
      if (saved.length > 0) {
        this.holds.set(saved);
        this.isLoadingHolds.set(false);
        if (this.mode === 'routes-only') {
          this.generateProposals();
          this.previewZoomPan.resetZoom();
          this.step.set('routes');
        }
        return;
      }
    } catch (e) {
      console.error('[AutoGenerateRoutesDialog] Failed loading saved holds', e);
    } finally {
      this.isLoadingHolds.set(false);
    }

    await this.runDetection();
  }

  ngOnDestroy(): void {
    this.zoomPan.destroy();
    this.previewZoomPan.destroy();
  }

  private getViewerElements() {
    const container = this.holdsViewport()?.nativeElement;
    const zoomContainer = this.holdsZoomContainer()?.nativeElement;
    const img = this.holdsImg()?.nativeElement;
    if (!container || !zoomContainer || !img) return null;
    return { container, zoomContainer, img };
  }

  private getPreviewViewerElements() {
    const container = this.previewViewport()?.nativeElement;
    const zoomContainer = this.previewZoomContainer()?.nativeElement;
    const img = this.previewImg()?.nativeElement;
    if (!container || !zoomContainer || !img) return null;
    return { container, zoomContainer, img };
  }

  private getMaxScale(): number {
    const el = this.getViewerElements();
    if (!el) return 10;
    const { container, img } = el;
    return calculateViewerMaxScale(
      container.clientWidth || container.offsetWidth,
      container.clientHeight || container.offsetHeight,
      img.offsetWidth || img.naturalWidth,
      img.offsetHeight || img.naturalHeight,
      img.naturalWidth,
      img.naturalHeight,
    );
  }

  private getPreviewMaxScale(): number {
    const el = this.getPreviewViewerElements();
    if (!el) return 10;
    const { container, img } = el;
    return calculateViewerMaxScale(
      container.clientWidth || container.offsetWidth,
      container.clientHeight || container.offsetHeight,
      img.offsetWidth || img.naturalWidth,
      img.offsetHeight || img.naturalHeight,
      img.naturalWidth,
      img.naturalHeight,
    );
  }

  zoomStep(delta: number): void {
    const current = this.zoomScale();
    const maxScale = this.getMaxScale();
    const next = Math.min(
      maxScale,
      Math.max(
        1,
        Number((delta > 0 ? current * 1.45 : current / 1.45).toFixed(2)),
      ),
    );
    if (next <= 1.05) {
      this.zoomPan.resetZoom();
    } else {
      this.zoomScale.set(next);
    }
  }

  previewZoomStep(delta: number): void {
    const current = this.previewZoomScale();
    const maxScale = this.getPreviewMaxScale();
    const next = Math.min(
      maxScale,
      Math.max(
        1,
        Number((delta > 0 ? current * 1.45 : current / 1.45).toFixed(2)),
      ),
    );
    if (next <= 1.05) {
      this.previewZoomPan.resetZoom();
    } else {
      this.previewZoomScale.set(next);
    }
  }

  onImageLoad(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      this.imageAspectRatio.set(img.naturalWidth / img.naturalHeight);
    }
    this.viewportResizeTick.update((v) => v + 1);
  }

  onTotalCountChange(val: number): void {
    const parsed = Number(val);
    if (!Number.isNaN(parsed)) {
      this.totalCount.set(Math.min(50, Math.max(1, Math.round(parsed))));
    }
  }

  protected onGradeRangeIndicesChange([loIdx, hiIdx]: [number, number]): void {
    const grades = this.gradeValues;
    if (!grades.length) return;
    const maxIdx = grades.length - 1;
    const lo = Math.min(Math.max(Math.round(loIdx), 0), maxIdx);
    const hi = Math.min(Math.max(Math.round(hiIdx), 0), maxIdx);
    this.minGrade.set(grades[Math.min(lo, hi)]);
    this.maxGrade.set(grades[Math.max(lo, hi)]);
  }

  private findClosestGradeIndex(grade: number): number {
    const grades = this.gradeValues;
    if (!grades.length) return 0;
    let bestIdx = 0;
    let bestDiff = Math.abs(grades[0] - grade);
    for (let i = 1; i < grades.length; i++) {
      const diff = Math.abs(grades[i] - grade);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  async confirmRunDetection(): Promise<void> {
    if (this.isDetecting() || this.isSaving()) return;
    const confirmed = await this.appDialogs.confirm({
      labelKey: 'autoRoutes.detectHoldsConfirmTitle',
      contentKey: 'autoRoutes.detectHoldsConfirmMessage',
      yesKey: 'autoRoutes.detectHolds',
      appearance: 'primary',
    });
    if (!confirmed) return;
    await this.runDetection();
  }

  async runDetection(): Promise<void> {
    if (this.isDetecting()) return;
    this.isDetecting.set(true);
    try {
      const detected = await this.holdDetector.detectFromImageUrl(
        this.data.imageUrl,
        {
          onProgress: (stage) => this.detectionStage.set(stage),
        },
      );
      if (this.holds().length > 0) {
        this.pushHoldsSnapshot();
      }
      this.holds.set(detected);
      this.holdsDirty = true;
    } catch (e) {
      console.error('[AutoGenerateRoutesDialog] YOLO detection error', e);
      handleErrorToast(e, this.toast);
    } finally {
      this.isDetecting.set(false);
      this.detectionStage.set(null);
    }
  }

  openInstructions(): void {
    this.showInstructionsOverlay.set(true);
  }

  dismissInstructions(): void {
    this.showInstructionsOverlay.set(false);
    this.hasDismissedInstructions.set(true);
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (this.step() !== 'holds') return;
    if (event.key === 'Escape') {
      if (this.showInstructionsOverlay()) {
        event.preventDefault();
        event.stopPropagation();
        this.dismissInstructions();
        return;
      }
      if (this.isEraserMode()) {
        event.preventDefault();
        event.stopPropagation();
        this.exitEraserMode();
        return;
      }
      if (this.selectedHoldId() !== null) {
        event.preventDefault();
        event.stopPropagation();
        this.selectedHoldId.set(null);
      }
      return;
    }
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const selId = this.selectedHoldId();
    if (selId && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        this.deleteHold(selId);
        return;
      }
      const k = event.key.toLowerCase();
      if (k >= '1' && k <= '5') {
        event.preventDefault();
        this.setHoldColor(selId, Number(k) as 1 | 2 | 3 | 4 | 5);
        return;
      }
      if (k === 'f' || k === 'p') {
        event.preventDefault();
        this.setHoldColor(selId, 'foot');
        return;
      }
    }

    if (
      (event.ctrlKey || event.metaKey) &&
      !event.shiftKey &&
      event.key.toLowerCase() === 'z'
    ) {
      event.preventDefault();
      this.undoHolds();
    }
  }

  private pushHoldsSnapshot(): void {
    const snapshot = this.holds().map((h) => ({ ...h }));
    this.holdsHistory.update((history) => [...history.slice(-39), snapshot]);
  }

  undoHolds(): void {
    const history = this.holdsHistory();
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    this.holdsHistory.set(history.slice(0, -1));
    this.holds.set(previous);
    const sel = this.selectedHoldId();
    if (sel && !previous.some((h) => h.id === sel)) {
      this.selectedHoldId.set(null);
    }
    this.holdsDirty = true;
  }

  toggleEraserMode(): void {
    if (this.isEraserMode()) {
      this.exitEraserMode();
    } else {
      this.selectedHoldId.set(null);
      this.eraserCursor.set(null);
      this.isErasingStroke = false;
      this.isEraserMode.set(true);
    }
  }

  exitEraserMode(): void {
    this.isEraserMode.set(false);
    this.eraserCursor.set(null);
    this.isErasingStroke = false;
    this.eraserStrokeHasSavedSnapshot = false;
  }

  adjustEraserRadius(delta: number): void {
    this.eraserRadiusPx.update((r) => Math.min(220, Math.max(20, r + delta)));
  }

  private getSvgPoint(
    svg: SVGSVGElement,
    clientX: number,
    clientY: number,
  ): { cx: number; cy: number } | null {
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const vw = this.svgViewBoxWidth;
    const vh = this.svgViewBoxHeight();
    return {
      cx: ((clientX - rect.left) / rect.width) * vw,
      cy: ((clientY - rect.top) / rect.height) * vh,
    };
  }

  private eraseHoldsAt(cx: number, cy: number): void {
    const vw = this.svgViewBoxWidth;
    const vh = this.svgViewBoxHeight();
    const radius = this.eraserRadiusPx();
    const current = this.holds();
    const remaining = current.filter(
      (h) => Math.hypot(h.x * vw - cx, h.y * vh - cy) > radius,
    );
    if (remaining.length === current.length) return;

    if (!this.eraserStrokeHasSavedSnapshot) {
      this.pushHoldsSnapshot();
      this.eraserStrokeHasSavedSnapshot = true;
    }
    this.holds.set(remaining);
    this.holdsDirty = true;
  }

  onOverlayMouseDown(event: Event): void {
    if (!this.isEraserMode() || !(event instanceof MouseEvent)) return;
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const pt = this.getSvgPoint(
      event.currentTarget as SVGSVGElement,
      event.clientX,
      event.clientY,
    );
    if (!pt) return;
    this.isErasingStroke = true;
    this.eraserStrokeHasSavedSnapshot = false;
    this.eraserCursor.set(pt);
    this.eraseHoldsAt(pt.cx, pt.cy);
  }

  private updateDraggingHold(
    svg: SVGSVGElement,
    clientX: number,
    clientY: number,
  ): void {
    const drag = this.draggingHold;
    if (!drag) return;
    if (
      !drag.hasMoved &&
      Math.hypot(clientX - drag.startClientX, clientY - drag.startClientY) <= 3
    ) {
      return;
    }
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    drag.hasMoved = true;
    if (!this.isDraggingHold()) {
      this.isDraggingHold.set(true);
    }
    if (!drag.hasSavedSnapshot) {
      this.pushHoldsSnapshot();
      drag.hasSavedSnapshot = true;
    }

    const dx = (clientX - drag.startClientX) / rect.width;
    const dy = (clientY - drag.startClientY) / rect.height;
    const nextX = Number(Math.min(1, Math.max(0, drag.origX + dx)).toFixed(4));
    const nextY = Number(Math.min(1, Math.max(0, drag.origY + dy)).toFixed(4));

    this.holds.update((list) =>
      list.map((h) => (h.id === drag.id ? { ...h, x: nextX, y: nextY } : h)),
    );
    this.holdsDirty = true;
  }

  onHoldMouseDown(hold: DetectedHold, event: Event): void {
    if (this.isEraserMode() || !(event instanceof MouseEvent)) return;
    if (event.button !== 0 || this.selectedHoldId() !== hold.id) return;
    event.preventDefault();
    event.stopPropagation();
    this.draggingHold = {
      id: hold.id,
      startClientX: event.clientX,
      startClientY: event.clientY,
      origX: hold.x,
      origY: hold.y,
      hasMoved: false,
      hasSavedSnapshot: false,
    };
  }

  onHoldTouchStart(hold: DetectedHold, event: Event): void {
    if (this.isEraserMode() || !(event instanceof TouchEvent)) return;
    if (event.touches.length !== 1 || this.selectedHoldId() !== hold.id) return;
    event.stopPropagation();
    const t = event.touches[0];
    this.draggingHold = {
      id: hold.id,
      startClientX: t.clientX,
      startClientY: t.clientY,
      origX: hold.x,
      origY: hold.y,
      hasMoved: false,
      hasSavedSnapshot: false,
    };
  }

  onOverlayMouseMove(event: Event): void {
    if (!(event instanceof MouseEvent)) return;
    if (this.draggingHold) {
      event.preventDefault();
      event.stopPropagation();
      this.updateDraggingHold(
        event.currentTarget as SVGSVGElement,
        event.clientX,
        event.clientY,
      );
      return;
    }
    if (!this.isEraserMode()) return;
    const pt = this.getSvgPoint(
      event.currentTarget as SVGSVGElement,
      event.clientX,
      event.clientY,
    );
    this.eraserCursor.set(pt);
    if (this.isErasingStroke && pt) {
      event.preventDefault();
      event.stopPropagation();
      this.eraseHoldsAt(pt.cx, pt.cy);
    }
  }

  onOverlayMouseLeave(): void {
    this.finishHoldDrag();
    this.isErasingStroke = false;
    this.eraserCursor.set(null);
  }

  onOverlayTouchStart(event: Event): void {
    if (!this.isEraserMode() || !(event instanceof TouchEvent)) return;
    if (event.touches.length !== 1) return;
    event.preventDefault();
    event.stopPropagation();
    const t = event.touches[0];
    const pt = this.getSvgPoint(
      event.currentTarget as SVGSVGElement,
      t.clientX,
      t.clientY,
    );
    if (!pt) return;
    this.isErasingStroke = true;
    this.eraserStrokeHasSavedSnapshot = false;
    this.eraserCursor.set(pt);
    this.eraseHoldsAt(pt.cx, pt.cy);
  }

  onOverlayTouchMove(event: Event): void {
    if (!(event instanceof TouchEvent)) return;
    if (this.draggingHold) {
      if (event.touches.length !== 1) {
        this.finishHoldDrag();
        return;
      }
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
      const t = event.touches[0];
      this.updateDraggingHold(
        event.currentTarget as SVGSVGElement,
        t.clientX,
        t.clientY,
      );
      return;
    }
    if (!this.isEraserMode()) return;
    if (!this.isErasingStroke || event.touches.length !== 1) return;
    event.preventDefault();
    event.stopPropagation();
    const t = event.touches[0];
    const pt = this.getSvgPoint(
      event.currentTarget as SVGSVGElement,
      t.clientX,
      t.clientY,
    );
    if (!pt) return;
    this.eraserCursor.set(pt);
    this.eraseHoldsAt(pt.cx, pt.cy);
  }

  private finishHoldDrag(): void {
    if (this.draggingHold?.hasMoved) {
      this.lastHoldDragEndTime = Date.now();
    }
    this.draggingHold = null;
    if (this.isDraggingHold()) {
      this.isDraggingHold.set(false);
    }
  }

  onOverlayPointerEnd(): void {
    this.finishHoldDrag();
    this.isErasingStroke = false;
    this.eraserStrokeHasSavedSnapshot = false;
  }

  onOverlayWheel(event: Event): void {
    if (!this.isEraserMode() || !(event instanceof WheelEvent)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.adjustEraserRadius(event.deltaY < 0 ? 12 : -12);
  }

  onOverlayClick(event: Event): void {
    if (this.isEraserMode()) return;
    if (this.zoomPan.wasRecentlyDragging() || !(event instanceof MouseEvent)) {
      return;
    }
    const target = event.currentTarget as SVGSVGElement;
    const rect = target.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const x = Math.min(
      1,
      Math.max(0, (event.clientX - rect.left) / rect.width),
    );
    const y = Math.min(
      1,
      Math.max(0, (event.clientY - rect.top) / rect.height),
    );

    const newHold: DetectedHold = {
      id: `manual-${this.manualCounter++}`,
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
      w: this.lastHoldSize,
      h: this.lastHoldSize,
      confidence: 1,
      source: 'manual',
      role: y >= LOW_FOOT_HOLD_Y_THRESHOLD ? 'foot' : 'both',
      difficulty: 3,
      calibrated_difficulty: null,
      route_samples: 0,
      ascent_samples: 0,
    };
    this.pushHoldsSnapshot();
    this.holds.update((list) => [...list, newHold]);
    this.selectedHoldId.set(newHold.id);
    this.holdsDirty = true;
  }

  protected onWindowResize(): void {
    this.viewportResizeTick.update((v) => v + 1);
  }

  setHoldColor(holdId: string, value: HoldColorValue): void {
    this.pushHoldsSnapshot();
    this.holds.update((list) =>
      list.map((h) => {
        if (h.id !== holdId) return h;
        if (value === 'foot') {
          return {
            ...h,
            role: 'foot',
            calibrated_difficulty: null,
          };
        }
        return {
          ...h,
          role: 'both',
          difficulty: value,
          calibrated_difficulty: null,
        };
      }),
    );
    this.holdsDirty = true;
  }

  setHoldLevel(holdId: string, level: HoldLevelOption): void {
    this.pushHoldsSnapshot();
    this.holds.update((list) =>
      list.map((h) => {
        if (h.id !== holdId) return h;
        if (level === 'foot') {
          return {
            ...h,
            role: 'foot',
            calibrated_difficulty: null,
          };
        }
        const difficulty = level === 'easy' ? 1 : level === 'medium' ? 3 : 5;
        return {
          ...h,
          role: 'both',
          difficulty,
          calibrated_difficulty: null,
        };
      }),
    );
    this.holdsDirty = true;
  }

  onHoldClick(hold: DetectedHold, event: Event): void {
    if (this.isEraserMode()) return;
    event.stopPropagation();
    if (
      this.zoomPan.wasRecentlyDragging() ||
      Date.now() - this.lastHoldDragEndTime < 250
    ) {
      return;
    }

    // First click on an unselected hold selects it so the user can pick difficulty directly.
    if (this.selectedHoldId() !== hold.id) {
      this.selectedHoldId.set(hold.id);
      return;
    }

    // Subsequent clicks cycle cleanly through the 4 levels: Easy -> Medium -> Hard -> Foot.
    const currentLevel = this.selectedHoldLevel();
    const nextLevel: HoldLevelOption =
      currentLevel === 'easy'
        ? 'medium'
        : currentLevel === 'medium'
          ? 'hard'
          : currentLevel === 'hard'
            ? 'foot'
            : 'easy';
    this.setHoldLevel(hold.id, nextLevel);
  }

  onHoldWheel(hold: DetectedHold, event: Event): void {
    if (
      this.isEraserMode() ||
      !(event instanceof WheelEvent) ||
      !event.shiftKey
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.selectedHoldId.set(hold.id);
    this.resizeHold(hold.id, event.deltaY < 0 ? 1.15 : 0.87);
  }

  resizeHold(holdId: string, factor: number): void {
    this.pushHoldsSnapshot();
    this.holds.update((list) =>
      list.map((h) => {
        if (h.id !== holdId) return h;
        const nextW = Number(
          Math.min(0.25, Math.max(0.004, h.w * factor)).toFixed(4),
        );
        const nextH = Number(
          Math.min(0.25, Math.max(0.004, h.h * factor)).toFixed(4),
        );
        this.lastHoldSize = Number(((nextW + nextH) / 2).toFixed(4));
        return { ...h, w: nextW, h: nextH };
      }),
    );
    this.holdsDirty = true;
  }

  deleteHold(holdId: string): void {
    this.pushHoldsSnapshot();
    this.holds.update((list) => list.filter((h) => h.id !== holdId));
    if (this.selectedHoldId() === holdId) {
      this.selectedHoldId.set(null);
    }
    this.holdsDirty = true;
  }

  onHoldContextMenu(hold: DetectedHold, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.deleteHold(hold.id);
  }

  async saveHoldsAndClose(): Promise<void> {
    if (this.holds().length < 4 || this.isSaving()) return;
    this.isSaving.set(true);
    try {
      const saved = await this.indoor.saveTopoHolds(
        this.data.topoId,
        this.holds(),
      );
      this.holds.set(saved);
      this.holdsDirty = false;
      this.unsavedGuard.markClean();
      this.ctx.completeWith(saved.length);
    } catch (e) {
      console.error('[AutoGenerateRoutesDialog] Failed saving holds', e);
      handleErrorToast(e, this.toast);
    } finally {
      this.isSaving.set(false);
    }
  }

  async proceedToRoutes(): Promise<void> {
    if (this.holds().length < 4) return;
    if (this.holdsDirty) {
      this.isSaving.set(true);
      try {
        const saved = await this.indoor.saveTopoHolds(
          this.data.topoId,
          this.holds(),
        );
        this.holds.set(saved);
        this.holdsDirty = false;
      } catch (e) {
        console.error('[AutoGenerateRoutesDialog] Failed saving holds', e);
        handleErrorToast(e, this.toast);
        this.isSaving.set(false);
        return;
      }
      this.isSaving.set(false);
    }

    this.generateProposals();
    this.previewZoomPan.resetZoom();
    this.step.set('routes');
  }

  generateProposals(): void {
    const generated = generateSprayWallRoutes(
      this.holds(),
      {
        totalCount: this.totalCount(),
        minGrade: this.minGrade(),
        maxGrade: this.maxGrade(),
        includeTraverses: this.includeTraverses(),
        aspectRatio: this.imageAspectRatio(),
        footRuleBoulder: this.footRuleBoulder(),
        footRuleTraverse: this.footRuleTraverse(),
        footTypesBoulder:
          this.footRuleBoulder() === 'type' ? this.footTypesBoulder() : null,
        footTypesTraverse:
          this.footRuleTraverse() === 'type' ? this.footTypesTraverse() : null,
        wallAngleDegrees: this.wallAngleDegrees(),
        calibrationScales: this.calibrationScales(),
      },
      this.data.existingPaths ?? [],
    );
    this.proposals.set(generated);
    this.activeProposalId.set(generated[0]?.id ?? null);
  }

  toggleProposal(id: string, selected: boolean): void {
    this.proposals.update((list) =>
      list.map((p) => (p.id === id ? { ...p, selected } : p)),
    );
  }

  setAllSelected(selected: boolean): void {
    this.proposals.update((list) => list.map((p) => ({ ...p, selected })));
  }

  async saveSelectedRoutes(): Promise<void> {
    const toCreate = this.proposals().filter((p) => p.selected);
    if (toCreate.length === 0 || this.isSaving()) return;

    this.isSaving.set(true);
    try {
      const created = await this.indoor.createGeneratedRoutesBatch(
        this.data.centerId,
        this.data.topoId,
        toCreate,
        this.data.nextRouteNumber ?? 0,
      );
      this.toast.success('autoRoutes.createdToast');
      this.unsavedGuard.markClean();
      this.ctx.completeWith(created.length);
    } catch (e) {
      console.error('[AutoGenerateRoutesDialog] Failed saving batch routes', e);
      handleErrorToast(e, this.toast);
    } finally {
      this.isSaving.set(false);
    }
  }

  async cancel(): Promise<void> {
    if (this.isSaving()) return;
    if (!(await this.unsavedGuard.confirmIfDirty())) return;
    this.unsavedGuard.markClean();
    this.ctx.completeWith(0);
  }
}

export default AutoGenerateRoutesDialogComponent;
