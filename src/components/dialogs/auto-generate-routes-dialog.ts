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
  TuiLabel,
  TuiScrollbar,
  TuiTextfield,
} from '@taiga-ui/core';
import {
  TuiChevron,
  TuiDataListWrapper,
  TuiInputNumber,
  TuiSelect,
  TuiSkeleton,
} from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe } from '@ngx-translate/core';

import {
  HoldDetectionStage,
  HoldDetectorService,
} from '../../services/hold-detector.service';
import { IndoorService } from '../../services/indoor.service';
import { LayoutService } from '../../services/layout.service';
import { ToastService } from '../../services/toast.service';
import { UnsavedChangesService } from '../../services/unsaved-changes.service';

import { GradeComponent } from '../ui/avatar-grade';

import {
  ClimbingKinds,
  DEFAULT_ROUTE_GENERATION_CONFIG,
  DetectedHold,
  GeneratedRouteProposal,
  GRADE_NUMBER_TO_LABEL,
  TopoPath,
  VERTICAL_LIFE_GRADES,
} from '../../models';

import {
  AI_SELECTABLE_GRADES,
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

const DIFFICULTY_COLORS: Record<number, string> = {
  1: '#22c55e',
  2: '#84cc16',
  3: '#eab308',
  4: '#f97316',
  5: '#ef4444',
};

@Component({
  selector: 'app-auto-generate-routes-dialog',
  imports: [
    FormsModule,
    GradeComponent,
    TranslatePipe,
    TuiButton,
    TuiCheckbox,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiIcon,
    TuiInputNumber,
    TuiLabel,
    TuiScrollbar,
    TuiSelect,
    TuiSkeleton,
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
          <!-- Hold editor toolbar & visual legend -->
          <div class="flex flex-wrap items-center justify-between gap-2">
            @if (isEraserMode()) {
              <p class="text-xs opacity-80">
                {{ eraserHintKey() | translate }}
              </p>
            } @else {
              <div class="flex flex-col gap-1 min-w-0">
                <div
                  class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs"
                >
                  <div class="flex items-center gap-1 shrink-0">
                    <span
                      class="w-2.5 h-2.5 rounded-full bg-[#22c55e] inline-block shrink-0"
                    ></span>
                    <span>{{ 'autoRoutes.legendEasy' | translate }}</span>
                  </div>
                  <tui-icon
                    icon="@tui.chevron-right"
                    class="text-[10px] opacity-35 shrink-0"
                  />
                  <div class="flex items-center gap-1 shrink-0">
                    <span
                      class="w-2.5 h-2.5 rounded-full bg-[#eab308] inline-block shrink-0"
                    ></span>
                    <span>{{ 'autoRoutes.legendMedium' | translate }}</span>
                  </div>
                  <tui-icon
                    icon="@tui.chevron-right"
                    class="text-[10px] opacity-35 shrink-0"
                  />
                  <div class="flex items-center gap-1 shrink-0">
                    <span
                      class="w-2.5 h-2.5 rounded-full bg-[#ef4444] inline-block shrink-0"
                    ></span>
                    <span>{{ 'autoRoutes.legendHard' | translate }}</span>
                  </div>
                  <tui-icon
                    icon="@tui.chevron-right"
                    class="text-[10px] opacity-35 shrink-0"
                  />
                  <div class="flex items-center gap-1 shrink-0">
                    <span
                      class="w-2.5 h-2.5 rounded-full border-2 border-dashed border-[#EAB308] inline-block shrink-0"
                    ></span>
                    <span>{{ 'topos.legend.foot' | translate }}</span>
                  </div>
                </div>
                <p class="text-[11px] opacity-70">
                  {{ holdsHintKey() | translate }}
                </p>
              </div>
            }

            <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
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
                [title]="'autoRoutes.eraserAction' | translate"
                [attr.aria-label]="'autoRoutes.eraserAction' | translate"
                [disabled]="isDetecting() || isSaving() || holds().length === 0"
                (click.zoneless)="toggleEraserMode()"
              >
                <span class="hidden sm:inline">{{
                  'autoRoutes.eraserAction' | translate
                }}</span>
              </button>
              <button
                tuiButton
                type="button"
                size="s"
                appearance="secondary"
                iconStart="@tui.scan-search"
                [title]="'autoRoutes.detectHolds' | translate"
                [attr.aria-label]="'autoRoutes.detectHolds' | translate"
                [disabled]="isDetecting() || isSaving()"
                (click.zoneless)="runDetection()"
              >
                <span class="hidden sm:inline">{{
                  'autoRoutes.detectHolds' | translate
                }}</span>
              </button>
              @if (holds().length > 0 && hasExistingRoutes()) {
                <button
                  tuiButton
                  type="button"
                  size="s"
                  appearance="flat"
                  iconStart="@tui.refresh-cw"
                  [title]="'autoRoutes.recalibrate' | translate"
                  [attr.aria-label]="'autoRoutes.recalibrate' | translate"
                  [disabled]="isDetecting() || isRecalibrating()"
                  (click.zoneless)="recalibrateFromAscents()"
                >
                  <span class="hidden sm:inline">{{
                    'autoRoutes.recalibrate' | translate
                  }}</span>
                </button>
              }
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
                class="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-center"
              >
                <div [tuiSkeleton]="true" class="w-full h-48 rounded-xl"></div>
                <span class="text-sm font-medium opacity-80">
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
                        [class.cursor-pointer]="!isEraserMode()"
                        [attr.opacity]="h.opacity"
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
                          [attr.stroke-width]="h.isSelected ? 4.5 : 3"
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
                  [disabled]="zoomScale() >= 6"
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
                <div
                  class="absolute left-1/2 -translate-x-1/2 bottom-3 z-10 flex items-center gap-1 px-2 py-1 rounded-full bg-(--tui-background-elevation-1)/95 border border-(--tui-border-normal) shadow-md"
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

            <tui-textfield tuiChevron [stringify]="gradeStringify">
              <label tuiLabel for="gen-min-grade">{{
                'autoRoutes.minGrade' | translate
              }}</label>
              <input
                tuiSelect
                id="gen-min-grade"
                [ngModel]="minGrade()"
                (ngModelChange)="minGrade.set($event)"
              />
              <tui-data-list-wrapper *tuiDropdown new [items]="gradeValues" />
            </tui-textfield>

            <tui-textfield tuiChevron [stringify]="gradeStringify">
              <label tuiLabel for="gen-max-grade">{{
                'autoRoutes.maxGrade' | translate
              }}</label>
              <input
                tuiSelect
                id="gen-max-grade"
                [ngModel]="maxGrade()"
                (ngModelChange)="maxGrade.set($event)"
              />
              <tui-data-list-wrapper *tuiDropdown new [items]="gradeValues" />
            </tui-textfield>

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
                  [disabled]="previewZoomScale() >= 6"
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
  },
})
export class AutoGenerateRoutesDialogComponent implements OnInit, OnDestroy {
  private readonly ctx =
    injectContext<TuiDialogContext<number, AutoGenerateRoutesDialogData>>();
  private readonly holdDetector = inject(HoldDetectorService);
  private readonly indoor = inject(IndoorService);
  private readonly layoutService = inject(LayoutService);
  private readonly toast = inject(ToastService);
  private readonly unsavedChanges = inject(UnsavedChangesService);

  protected readonly holdsHintKey = computed(() =>
    this.layoutService.isMobile()
      ? 'autoRoutes.holdsHintMobile'
      : 'autoRoutes.holdsHint',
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
  protected readonly gradeStringify = (grade: number): string =>
    GRADE_NUMBER_TO_LABEL[grade as VERTICAL_LIFE_GRADES] ?? String(grade);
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
    () => 6,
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
    () => 6,
  );

  protected readonly isLoadingHolds = signal(true);
  protected readonly isDetecting = signal(false);
  protected readonly isRecalibrating = signal(false);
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
  protected readonly includeTraverses = signal<boolean>(
    DEFAULT_ROUTE_GENERATION_CONFIG.includeTraverses,
  );

  private holdsDirty = false;
  private manualCounter = 1;
  private lastHoldSize = 0.035;

  protected readonly selectedHold = computed<DetectedHold | null>(() => {
    const id = this.selectedHoldId();
    if (!id) return null;
    return this.holds().find((h) => h.id === id) ?? null;
  });

  protected readonly selectedHoldSizeLabel = computed(() => {
    const sh = this.selectedHold();
    if (!sh) return '';
    return `${Math.round(((sh.w + sh.h) / 2) * 100)}%`;
  });

  protected readonly hasExistingRoutes = computed(
    () => (this.data.existingPaths?.length ?? 0) > 0,
  );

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
      const r = Math.max(
        5,
        Math.min(90, Math.round((hold.w * vw + hold.h * vh) / 4)),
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
        stroke,
        dash: hold.role === 'foot' ? '6 4' : null,
        isSelected: !inEraserMode && hold.id === selectedId,
        inEraser,
        opacity: inEraserMode
          ? inEraser
            ? 1
            : 0.75
          : selectedId && hold.id !== selectedId
            ? 0.35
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

  zoomStep(delta: number): void {
    const next = Math.min(
      6,
      Math.max(1, Number((this.zoomScale() + delta).toFixed(2))),
    );
    if (next <= 1) {
      this.zoomPan.resetZoom();
    } else {
      this.zoomScale.set(next);
    }
  }

  previewZoomStep(delta: number): void {
    const next = Math.min(
      6,
      Math.max(1, Number((this.previewZoomScale() + delta).toFixed(2))),
    );
    if (next <= 1) {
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
  }

  onTotalCountChange(val: number): void {
    const parsed = Number(val);
    if (!Number.isNaN(parsed)) {
      this.totalCount.set(Math.min(50, Math.max(1, Math.round(parsed))));
    }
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

  async recalibrateFromAscents(): Promise<void> {
    if (this.isRecalibrating()) return;
    this.isRecalibrating.set(true);
    try {
      if (this.holdsDirty) {
        const saved = await this.indoor.saveTopoHolds(
          this.data.topoId,
          this.holds(),
        );
        this.holds.set(saved);
        this.holdsDirty = false;
      }
      await this.indoor.recalibrateTopoHolds(this.data.topoId);
      const refreshed = await this.indoor.getTopoHolds(this.data.topoId);
      this.holds.set(refreshed);
      this.toast.success('autoRoutes.recalibratedToast');
    } catch (e) {
      console.error('[AutoGenerateRoutesDialog] Recalibration error', e);
      handleErrorToast(e, this.toast);
    } finally {
      this.isRecalibrating.set(false);
    }
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (this.step() !== 'holds') return;
    if (event.key === 'Escape') {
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
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.shiftKey &&
      event.key.toLowerCase() === 'z'
    ) {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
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

  onOverlayMouseMove(event: Event): void {
    if (!this.isEraserMode() || !(event instanceof MouseEvent)) return;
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
    if (!this.isEraserMode() || !(event instanceof TouchEvent)) return;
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

  onOverlayPointerEnd(): void {
    this.isErasingStroke = false;
    this.eraserStrokeHasSavedSnapshot = false;
  }

  onOverlayWheel(event: Event): void {
    if (
      !this.isEraserMode() ||
      !(event instanceof WheelEvent) ||
      !event.shiftKey
    ) {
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

  onHoldClick(hold: DetectedHold, event: Event): void {
    if (this.isEraserMode()) return;
    event.stopPropagation();
    if (this.zoomPan.wasRecentlyDragging()) return;

    // First click on an unselected hold only selects it without changing difficulty.
    if (this.selectedHoldId() !== hold.id) {
      this.selectedHoldId.set(hold.id);
      return;
    }

    this.pushHoldsSnapshot();
    this.holds.update((list) =>
      list.map((h) => {
        if (h.id !== hold.id) return h;
        if (h.role === 'foot') {
          return {
            ...h,
            role: 'both',
            difficulty: 1,
            calibrated_difficulty: null,
          };
        }
        if (h.difficulty >= 5) {
          return {
            ...h,
            role: 'foot',
            difficulty: 4,
            calibrated_difficulty: null,
          };
        }
        return {
          ...h,
          difficulty: h.difficulty + 1,
          calibrated_difficulty: null,
        };
      }),
    );
    this.holdsDirty = true;
  }

  onHoldWheel(hold: DetectedHold, event: Event): void {
    if (!(event instanceof WheelEvent) || !event.shiftKey) return;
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
          Math.min(0.22, Math.max(0.01, h.w * factor)).toFixed(4),
        );
        const nextH = Number(
          Math.min(0.22, Math.max(0.01, h.h * factor)).toFixed(4),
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
