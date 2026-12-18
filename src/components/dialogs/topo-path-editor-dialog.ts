import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import {
  TuiButton,
  TuiDialogContext,
  TuiDialogService,
  TuiDropdown,
  TuiIcon,
  TuiLabel,
  TuiLoader,
  TuiScrollbar,
  TuiTextfield,
} from '@taiga-ui/core';
import {
  TuiChevron,
  TuiDataListWrapper,
  TuiInputNumber,
  TuiSegmented,
  TuiSelect,
} from '@taiga-ui/kit';
import { injectContext, PolymorpheusComponent } from '@taiga-ui/polymorpheus';

import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { AuthStateService } from '../../services/auth-state.service';
import { IndoorDataService } from '../../services/indoor-data.service';
import { IndoorService } from '../../services/indoor.service';
import { LayoutService } from '../../services/layout.service';
import { OutdoorDataService } from '../../services/outdoor-data.service';
import { RoutesService } from '../../services/routes.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { ToposService } from '../../services/topos.service';
import { UnsavedChangesService } from '../../services/unsaved-changes.service';

import { GradeComponent } from '../ui/avatar-grade';

import {
  ClimbingKind,
  ClimbingKinds,
  DetectedHold,
  GeneratedRouteMetadata,
  GRADE_NUMBER_TO_LABEL,
  IndoorCenterDto,
  IndoorRouteDto,
  RouteBasicWithOwnData,
  SelectedRoute,
  TopoPath,
  TopoPathEditorResult,
  topoPathToJson,
  TopoRouteWithRoute,
  VERTICAL_LIFE_GRADES,
  WallPanel,
} from '../../models';

import {
  addPointToPath,
  AI_SELECTABLE_GRADES,
  attachWheelListener,
  constrainTranslation,
  cyclePointState,
  generateSingleSprayWallRoute,
  getRouteStrokeWidth,
  getRouteStyleProperties,
  handleErrorToast,
  handleWheelZoom,
  matchHoldForPoint,
  recognizePathHolds,
  removePoint,
  setupEditorMousePan,
  setupEditorTouchPanPinch,
  snapPointToHold,
  startDragPointMouse,
  startDragPointTouch,
  summarizeRouteEdits,
} from '../../utils';

import { GeneratedRouteValidationDialogComponent } from './generated-route-validation-dialog';
import {
  applyPathsSnapshot,
  arePathsSnapshotsEqual,
  canRedo,
  canUndo,
  createHistoryState,
  createPathsSnapshot,
  pushHistory,
  redoHistory,
  type TopoPathHistorySnapshot,
  type TopoPathHistoryState,
  undoHistory,
} from './topo-path-editor-history';
import { TopoPathEditorSidebarComponent } from './topo-path-editor-sidebar';
import { TopoPathEditorSvgComponent } from './topo-path-editor-svg';
import {
  buildPathsToUpdate,
  buildRoutePathsMeta,
  cloneTopoPoint,
  computeCenteredTranslation,
  computeFitScale,
  computePathCentroid,
  computeRouteZoomViewport,
  type EditorPathEntry,
  filterModifiedIndoorRoutes,
  formatSvgPoints,
  parseRouteId,
  serializeTopoPath,
} from './topo-path-editor.utils';

export interface TopoPathEditorConfig {
  imageUrl: string;
  topoRoutes: TopoRouteWithRoute[];
  topoName?: string;
  topoId?: number | string; // Needed if standalone = true
  // If true, the dialog saves directly to database via ToposService
  standalone?: boolean;
  isIndoor?: boolean;
  centerId?: string;
  center?: IndoorCenterDto;
  cragId?: number | string;
  /** Optional area ID for outdoor permission checks per route. */
  areaId?: number;
  /**
   * Indoor single-route creation mode: draws only one blank draft route
   * without showing existing routes, then prompts for route details on Next.
   */
  singleRouteMode?: boolean;
  /** Optional route ID to pre-select when opening the editor. */
  initialRouteId?: number | string;
  /**
   * Order index assigned to the new route in `indoor_topo_routes` when
   * `singleRouteMode` or `quickAiMode` is active.
   */
  nextRouteNumber?: number;
  /**
   * Quick AI route generator mode: reuses the editable single-route path
   * editor canvas with an auto-generated AI route, top grade/moves controls,
   * centered prominent "Roll another" button, and direct footer create flow.
   */
  quickAiMode?: boolean;
  /** Preloaded holds for quickAiMode. */
  quickAiHolds?: DetectedHold[];
  /** Existing topo paths to avoid repeating when rolling routes in quickAiMode. */
  quickAiExistingPaths?: TopoPath[];
  /** Existing route names on the topo, used to avoid duplicate quick AI names. */
  quickAiExistingNames?: string[];
  /** Whether the user has permission to save/create the route in quickAiMode. */
  canCreateRoute?: boolean;
}

function formatTodayDate(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

@Component({
  selector: 'app-topo-path-editor-dialog',
  imports: [
    FormsModule,
    GradeComponent,
    TopoPathEditorSidebarComponent,
    TopoPathEditorSvgComponent,
    TranslateModule,
    TuiButton,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiIcon,
    TuiInputNumber,
    TuiLabel,
    TuiLoader,
    TuiScrollbar,
    TuiSegmented,
    TuiSelect,
    TuiTextfield,
  ],
  template: `
    <ng-template #gradeOptionTpl let-grade>
      <app-grade [grade]="grade" [kind]="boulderKind" size="s" />
    </ng-template>

    <div class="editor-root">
      <!-- ═════════════════════ QUICK AI CONTROLS BAR ═════════════════════ -->
      @if (isQuickAiMode()) {
        <div
          class="shrink-0 grid grid-cols-2 gap-2 w-full px-3 py-2 md:flex md:justify-center md:gap-3 border-b border-(--tui-border-normal) bg-(--tui-background-base)"
        >
          <tui-textfield
            tuiChevron
            [stringify]="aiGradeStringify"
            [content]="gradeOptionTpl"
            class="w-full min-w-0 md:w-48"
          >
            <label tuiLabel for="quick-ai-grade">{{
              'autoRoutes.approxGrade' | translate
            }}</label>
            <input
              tuiSelect
              id="quick-ai-grade"
              [ngModel]="aiGrade()"
              (ngModelChange)="onQuickAiGradeChange($event)"
            />
            <tui-data-list-wrapper
              *tuiDropdown
              new
              [items]="aiGradeValues"
              [itemContent]="gradeOptionTpl"
            />
          </tui-textfield>

          <tui-textfield class="w-full min-w-0 md:w-48">
            <label tuiLabel for="quick-ai-moves">{{
              'autoRoutes.movesCount' | translate
            }}</label>
            <input
              tuiInputNumber
              id="quick-ai-moves"
              [min]="selectedRouteIsTraverse() ? 5 : 3"
              [max]="25"
              [step]="1"
              [ngModel]="aiMovesCount()"
              (ngModelChange)="onQuickAiMovesChange($event)"
            />
          </tui-textfield>
        </div>
      }

      <!-- ═════════════════════ BODY (canvas + sidebar) ═════════════════════ -->
      <div class="editor-body">
        <!-- ── ROUTE SIDEBAR (hidden in simplified singleRouteMode) ── -->
        @if (!isSingleRouteMode()) {
          <app-topo-path-editor-sidebar
            #sidebar
            [isOpen]="sidebarOpen()"
            [isIndoor]="!!context.data.isIndoor"
            [topoRoutes]="editableTopoRoutesList()"
            [selectedRoute]="selectedRoute()"
            [routePathsMeta]="routePathsMeta()"
            [showRouteSelector]="showRouteSelector()"
            [availableRoutes]="availableRoutes()"
            [selectedRoutesForMultiselect]="selectedRoutesForMultiselect()"
            [canCreateRoute]="canCreateRoute()"
            [canReorderRoutes]="canReorderRoutes()"
            [canEditSelectedRoute]="canEditSelectedRoute()"
            [canEditSelectedLine]="canEditSelectedLine()"
            [canClearAllPaths]="canClearAllPaths()"
            [addPointTipKey]="addPointTipKey()"
            [deletePointTipKey]="deletePointTipKey()"
            [cyclePointStateTipKey]="cyclePointStateTipKey()"
            [selectedRouteIsTraverse]="selectedRouteIsTraverse()"
            [lineWidth]="lineWidth()"
            (toggleRouteSelector)="toggleRouteSelector()"
            (createNewRoute)="createNewIndoorRoute()"
            (selectedRoutesChange)="onSelectedRoutesChange($event)"
            (routeDrop)="dropRoute($event)"
            (routeSelect)="selectRoute($event, true)"
            (routeEdit)="editRoute($event.route, $event.event)"
            (pathRemove)="removePath($event)"
            (clearAllPaths)="clearAllPaths()"
            (routeUnlink)="unlinkRoute($event.route, $event.event)"
            (traverseChange)="setSelectedRouteIsTraverse($event)"
            (lineWidthChange)="lineWidth.set($event)"
          />

          <!-- Mobile backdrop -->
          @if (sidebarOpen()) {
            <div
              class="mobile-backdrop"
              (click)="sidebarOpen.set(false)"
              role="presentation"
            ></div>
          }
        }

        <!-- ── CANVAS AREA ── -->
        <div class="canvas-area" #editorArea>
          <div
            #container
            class="canvas-container"
            [style.transform]="transform()"
            [style.transform-origin]="'0 0'"
            [style.width.px]="width()"
            [style.height.px]="height()"
            (mousedown.zoneless)="onImageClick($event)"
            (contextmenu.zoneless)="$event.preventDefault()"
            (touchstart.zoneless)="onTouchStart($event)"
          >
            <img
              #image
              [src]="context.data.imageUrl"
              class="topo-image"
              (load)="onImageLoad()"
              alt="Topo background"
            />

            <!-- SVG Paths Overlay -->
            <app-topo-path-editor-svg
              [viewBox]="viewBox()"
              [width]="width()"
              [height]="height()"
              [lineWidth]="lineWidth()"
              [visiblePathsEntries]="visiblePathsEntries()"
              [selectedRouteId]="selectedRoute()?.route_id ?? null"
              [routeStyleMap]="routeStyleMap()"
              [routeStrokeWidthMap]="routeStrokeWidthMap()"
              [pointsStringMap]="pointsStringMap()"
              [isIndoor]="!!context.data.isIndoor"
              (routeSelect)="selectRoute($event)"
              (pointDragStart)="
                startDragging($event.event, $event.routeId, $event.index)
              "
              (pointTouchStart)="
                startDraggingTouch($event.event, $event.routeId, $event.index)
              "
              (pointRemove)="
                removePoint($event.event, $event.routeId, $event.index)
              "
              (pointStateCycle)="
                cyclePointState($event.event, $event.routeId, $event.index)
              "
            />
            @if (snapCandidate(); as snap) {
              <div
                class="absolute rounded-full border-4 border-emerald-400 pointer-events-none"
                [style.left.%]="(snap.x - snap.w / 2) * 100"
                [style.top.%]="(snap.y - snap.h / 2) * 100"
                [style.width.%]="snap.w * 100"
                [style.height.%]="snap.h * 100"
              ></div>
            }
          </div>

          <!-- Guidance shown while no route is selected (standard editor mode).
               Wrapped in a positioned div because Taiga's [tuiButton] forces position: relative. -->
          @if (!isSingleRouteMode() && !selectedRoute() && !loading()) {
            <div
              class="absolute bottom-4 left-1/2 z-40 max-w-[calc(100%_-_2rem)] -translate-x-1/2"
            >
              <button
                tuiButton
                type="button"
                appearance="primary"
                size="m"
                iconStart="@tui.route"
                (click)="selectFirstRouteOrOpenList()"
              >
                {{ 'topos.editor.hintSelectToDraw' | translate }}
              </button>
            </div>
          }

          <!-- Floating compact drawing bar in single-route mode -->
          @if (
            isSingleRouteMode() && singleRouteStep() === 'draw' && !loading()
          ) {
            <div
              class="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2 py-1.5 rounded-full bg-(--tui-background-base)/90 backdrop-blur-md border border-(--tui-border-normal) shadow-lg max-w-[calc(100%-1.5rem)]"
              data-single-route-toolbar
              (mousedown.zoneless)="$event.stopPropagation()"
              (touchstart.zoneless)="$event.stopPropagation()"
            >
              @if (context.data.isIndoor) {
                <tui-segmented
                  size="s"
                  [activeItemIndex]="selectedRouteIsTraverse() ? 1 : 0"
                >
                  <button
                    type="button"
                    class="flex items-center gap-1"
                    [title]="'autoRoutes.boulderLabel' | translate"
                    [attr.aria-label]="'autoRoutes.boulderLabel' | translate"
                    (click)="setSelectedRouteIsTraverse(false)"
                  >
                    <tui-icon icon="@tui.circle" class="text-xs" />
                    <span class="hidden sm:inline">{{
                      'autoRoutes.boulderLabel' | translate
                    }}</span>
                  </button>
                  <button
                    type="button"
                    class="flex items-center gap-1"
                    [title]="'topos.editor.traverse' | translate"
                    [attr.aria-label]="'topos.editor.traverse' | translate"
                    (click)="setSelectedRouteIsTraverse(true)"
                  >
                    <tui-icon icon="@tui.arrow-right-left" class="text-xs" />
                    <span class="hidden sm:inline">{{
                      'topos.editor.traverse' | translate
                    }}</span>
                  </button>
                </tui-segmented>
              }
              @if (!isQuickAiMode() && canUseAiRouteGenerator()) {
                <button
                  tuiIconButton
                  type="button"
                  size="xs"
                  iconStart="@tui.sparkles"
                  [appearance]="showAiPanel() ? 'primary' : 'flat'"
                  [title]="'autoRoutes.singleAiTitle' | translate"
                  [attr.aria-label]="'autoRoutes.singleAiTitle' | translate"
                  (click)="toggleAiPanel()"
                >
                  {{ 'autoRoutes.singleAiTitle' | translate }}
                </button>
              }
              <span
                class="h-4 w-px bg-(--tui-border-normal) mx-0.5"
                aria-hidden="true"
              ></span>
              <button
                tuiIconButton
                type="button"
                size="xs"
                appearance="flat"
                iconStart="@tui.undo-2"
                [disabled]="!canUndo()"
                [title]="'undo' | translate"
                [attr.aria-label]="'undo' | translate"
                (click)="undo()"
              >
                {{ 'undo' | translate }}
              </button>
              <button
                tuiIconButton
                type="button"
                size="xs"
                appearance="flat"
                iconStart="@tui.trash"
                [disabled]="!hasDraftPoints()"
                [title]="'topos.editor.clearPath' | translate"
                [attr.aria-label]="'topos.editor.clearPath' | translate"
                (click)="clearAllPaths()"
              >
                {{ 'topos.editor.clearPath' | translate }}
              </button>
              <button
                tuiIconButton
                type="button"
                size="xs"
                appearance="flat"
                iconStart="@tui.circle-help"
                [title]="'topos.editor.instructions' | translate"
                [attr.aria-label]="'topos.editor.instructions' | translate"
                (click)="openSingleRouteSetup()"
              >
                {{ 'topos.editor.instructions' | translate }}
              </button>
            </div>
          }

          <!-- Roll another AI route: overlaid on the image, anchored to its bottom.
               Wrapped in a div because Taiga's [tuiButton] forces position: relative. -->
          @if (isQuickAiMode() && !loading()) {
            <div
              class="absolute bottom-4 left-1/2 -translate-x-1/2 z-30"
              (mousedown.zoneless)="$event.stopPropagation()"
              (touchstart.zoneless)="$event.stopPropagation()"
            >
              <button
                tuiButton
                type="button"
                size="l"
                appearance="accent"
                iconStart="@tui.shuffle"
                (click)="generateAiRoute()"
              >
                {{ 'autoRoutes.rollAnother' | translate }}
              </button>
            </div>
          }

          <!-- Floating AI trigger in standard editor mode when an indoor route is selected.
               Wrapped in a positioned div because Taiga's [tuiButton] forces position: relative. -->
          @if (!isSingleRouteMode() && canUseAiRouteGenerator() && !loading()) {
            <div
              class="absolute top-3 right-3 z-30"
              (mousedown.zoneless)="$event.stopPropagation()"
              (touchstart.zoneless)="$event.stopPropagation()"
            >
              <button
                tuiButton
                type="button"
                size="s"
                [appearance]="showAiPanel() ? 'primary' : 'secondary'"
                iconStart="@tui.sparkles"
                (click)="toggleAiPanel()"
              >
                {{ 'autoRoutes.singleAiTitle' | translate }}
              </button>
            </div>
          }

          <!-- Floating AI single-route generator panel -->
          @if (showAiPanel() && canUseAiRouteGenerator() && !loading()) {
            <div
              class="absolute top-14 right-3 z-40 w-[min(20rem,calc(100%-1.5rem))] rounded-2xl bg-(--tui-background-base)/95 backdrop-blur-md border border-(--tui-border-normal) shadow-xl p-3 flex flex-col gap-2.5"
              (mousedown.zoneless)="$event.stopPropagation()"
              (touchstart.zoneless)="$event.stopPropagation()"
              (click.zoneless)="$event.stopPropagation()"
              (wheel.zoneless)="$event.stopPropagation()"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-bold flex items-center gap-1.5">
                  <tui-icon icon="@tui.sparkles" class="text-sm" />
                  {{ 'autoRoutes.singleAiTitle' | translate }}
                </span>
                <button
                  tuiIconButton
                  type="button"
                  size="xs"
                  appearance="flat"
                  iconStart="@tui.x"
                  (click)="showAiPanel.set(false)"
                >
                  {{ 'close' | translate }}
                </button>
              </div>

              <div class="grid grid-cols-2 gap-2">
                <tui-textfield
                  tuiChevron
                  [stringify]="aiGradeStringify"
                  [content]="gradeOptionTpl"
                >
                  <label tuiLabel for="ai-single-grade">{{
                    'autoRoutes.approxGrade' | translate
                  }}</label>
                  <input
                    tuiSelect
                    id="ai-single-grade"
                    [ngModel]="aiGrade()"
                    (ngModelChange)="aiGrade.set($event)"
                  />
                  <tui-data-list-wrapper
                    *tuiDropdown
                    new
                    [items]="aiGradeValues"
                    [itemContent]="gradeOptionTpl"
                  />
                </tui-textfield>

                <tui-textfield>
                  <label tuiLabel for="ai-single-moves">{{
                    'autoRoutes.movesCount' | translate
                  }}</label>
                  <input
                    tuiInputNumber
                    id="ai-single-moves"
                    [min]="aiIsTraverse() ? 5 : 3"
                    [max]="25"
                    [step]="1"
                    [ngModel]="aiMovesCount()"
                    (ngModelChange)="onAiMovesChange($event)"
                  />
                </tui-textfield>
              </div>

              <tui-segmented
                size="s"
                class="w-full"
                [activeItemIndex]="aiIsTraverse() ? 1 : 0"
              >
                <button
                  type="button"
                  class="flex-1 flex items-center justify-center gap-1.5"
                  (click)="onAiTraverseChange(false)"
                >
                  <tui-icon icon="@tui.circle" class="text-xs" />
                  <span>{{ 'autoRoutes.boulderLabel' | translate }}</span>
                </button>
                <button
                  type="button"
                  class="flex-1 flex items-center justify-center gap-1.5"
                  (click)="onAiTraverseChange(true)"
                >
                  <tui-icon icon="@tui.arrow-right-left" class="text-xs" />
                  <span>{{ 'topos.editor.traverse' | translate }}</span>
                </button>
              </tui-segmented>

              <button
                tuiButton
                type="button"
                size="s"
                appearance="primary"
                iconStart="@tui.sparkles"
                class="w-full"
                (click)="generateAiRoute()"
              >
                {{ 'autoRoutes.generateSingleAction' | translate }}
              </button>
            </div>
          }

          <!-- Setup & instructions overlay in single-route mode -->
          @if (
            isSingleRouteMode() && singleRouteStep() === 'setup' && !loading()
          ) {
            <div
              class="absolute inset-0 z-40 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
              data-single-route-setup
              (mousedown.zoneless)="$event.stopPropagation()"
              (touchstart.zoneless)="$event.stopPropagation()"
            >
              <div
                class="w-full max-w-md max-h-full overflow-hidden rounded-2xl bg-(--tui-background-base) border border-(--tui-border-normal) shadow-2xl p-5 flex flex-col gap-4"
              >
                <h2
                  class="shrink-0 text-lg font-bold m-0 flex items-center gap-2"
                >
                  <tui-icon icon="@tui.plus" class="text-xl" />
                  <span>{{ 'topos.addRoute' | translate }}</span>
                </h2>

                <tui-scrollbar class="flex-1 min-h-0">
                  <div class="flex flex-col gap-4 pr-1">
                    <!-- Boulder / Traverse selector -->
                    @if (context.data.isIndoor) {
                      <div class="flex flex-col gap-2">
                        <span
                          class="text-xs font-semibold uppercase tracking-wider text-(--tui-text-tertiary)"
                        >
                          {{ 'topos.editor.pathType' | translate }}
                        </span>
                        <tui-segmented
                          size="m"
                          class="w-full"
                          [activeItemIndex]="selectedRouteIsTraverse() ? 1 : 0"
                        >
                          <button
                            type="button"
                            class="flex-1 flex items-center justify-center gap-1.5"
                            (click)="setSelectedRouteIsTraverse(false)"
                          >
                            <tui-icon icon="@tui.circle" class="text-sm" />
                            <span>{{
                              'autoRoutes.boulderLabel' | translate
                            }}</span>
                          </button>
                          <button
                            type="button"
                            class="flex-1 flex items-center justify-center gap-1.5"
                            (click)="setSelectedRouteIsTraverse(true)"
                          >
                            <tui-icon
                              icon="@tui.arrow-right-left"
                              class="text-sm"
                            />
                            <span>{{
                              'topos.editor.traverse' | translate
                            }}</span>
                          </button>
                        </tui-segmented>
                        <p class="text-[11px] text-(--tui-text-tertiary) m-0">
                          {{ 'topos.editor.traverseHint' | translate }}
                        </p>
                      </div>
                    }

                    <!-- Drawing instructions -->
                    <div
                      class="flex flex-col gap-2 text-xs text-(--tui-text-secondary)"
                    >
                      <span
                        class="text-[11px] font-semibold uppercase tracking-wider text-(--tui-text-tertiary)"
                      >
                        {{ 'topos.editor.instructions' | translate }}
                      </span>
                      <p class="m-0 flex items-center gap-2">
                        <tui-icon
                          icon="@tui.mouse-pointer-2"
                          class="shrink-0 opacity-75"
                        />
                        <span>{{ addPointTipKey() | translate }}</span>
                      </p>
                      <p class="m-0 flex items-center gap-2">
                        <tui-icon
                          icon="@tui.move"
                          class="shrink-0 opacity-75"
                        />
                        <span>{{ 'topos.editor.movePoint' | translate }}</span>
                      </p>
                      <p class="m-0 flex items-center gap-2">
                        <tui-icon
                          icon="@tui.trash"
                          class="shrink-0 opacity-75"
                        />
                        <span>{{ deletePointTipKey() | translate }}</span>
                      </p>
                      <div class="flex items-start gap-2">
                        <tui-icon
                          icon="@tui.mouse-pointer-click"
                          class="mt-0.5 shrink-0 opacity-75"
                        />
                        <div class="flex-1 flex flex-col gap-1.5 min-w-0">
                          <span
                            >{{ cyclePointStateTipKey() | translate }}:</span
                          >
                          <div
                            class="flex items-center flex-wrap gap-x-1.5 gap-y-1"
                          >
                            <span class="inline-flex items-center gap-1">
                              <span
                                class="w-2.5 h-2.5 rounded-full bg-[#22C55E] inline-block shrink-0"
                              ></span>
                              <span>{{
                                'topos.legend.start' | translate
                              }}</span>
                            </span>
                            <tui-icon
                              icon="@tui.chevron-right"
                              class="text-[10px] opacity-35 shrink-0"
                            />
                            <span class="inline-flex items-center gap-1">
                              <span
                                class="w-2.5 h-2.5 rounded-full bg-[#EF4444] inline-block shrink-0"
                              ></span>
                              <span>{{ 'topos.legend.top' | translate }}</span>
                            </span>
                            <tui-icon
                              icon="@tui.chevron-right"
                              class="text-[10px] opacity-35 shrink-0"
                            />
                            <span class="inline-flex items-center gap-1">
                              <span
                                class="w-2.5 h-2.5 rounded-full bg-[#3B82F6] inline-block shrink-0"
                              ></span>
                              <span>{{
                                'topos.legend.match' | translate
                              }}</span>
                            </span>
                            <tui-icon
                              icon="@tui.chevron-right"
                              class="text-[10px] opacity-35 shrink-0"
                            />
                            <span class="inline-flex items-center gap-1">
                              <span
                                class="w-2.5 h-2.5 rounded-full bg-[#EAB308] inline-block shrink-0"
                              ></span>
                              <span>{{ 'topos.legend.foot' | translate }}</span>
                            </span>
                          </div>
                        </div>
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
                  data-start-drawing
                  (click)="startSingleRouteDrawing()"
                >
                  {{
                    (hasStartedDrawing()
                      ? 'close'
                      : 'topos.editor.startDrawing'
                    ) | translate
                  }}
                </button>
              </div>
            </div>
          }

          <!-- Loading overlay -->
          @if (loading()) {
            <div class="loading-overlay">
              <tui-loader size="xl"></tui-loader>
            </div>
          }
        </div>
      </div>

      <!-- ═══════════════════════ FOOTER ═══════════════════════ -->
      <footer class="editor-footer">
        @if (isQuickAiMode()) {
          <div class="footer-actions-right">
            <button
              tuiButton
              type="button"
              appearance="flat"
              size="m"
              [disabled]="loading()"
              (click)="close()"
            >
              {{ 'cancel' | translate }}
            </button>
            @if (canCreateQuickRoute()) {
              <button
                tuiButton
                type="button"
                appearance="primary"
                size="m"
                [disabled]="loading() || draftPointCount() < 2"
                (click)="saveAll()"
              >
                {{ 'create' | translate }}
              </button>
            }
          </div>
        } @else {
          @if (isSingleRouteMode()) {
            <div
              class="text-xs font-medium text-(--tui-text-secondary) truncate"
            >
              @if (draftPointCount() >= 2) {
                {{
                  'topos.editor.pointsCount'
                    | translate: { count: draftPointCount() }
                }}
              } @else {
                {{ 'topos.editor.drawAtLeastOnePoint' | translate }}
              }
            </div>
          } @else {
            <div class="footer-actions-left xl:hidden!">
              <button
                tuiIconButton
                appearance="flat"
                size="m"
                class="xl:hidden!"
                type="button"
                [iconStart]="sidebarOpen() ? '@tui.x' : '@tui.list'"
                [attr.aria-label]="
                  (sidebarOpen() ? 'close' : 'routes') | translate
                "
                (click)="toggleSidebar()"
              >
                {{ (sidebarOpen() ? 'close' : 'routes') | translate }}
              </button>
            </div>
          }

          <div class="footer-actions-right">
            <button
              tuiButton
              type="button"
              appearance="flat"
              size="m"
              [disabled]="loading()"
              (click)="close()"
            >
              {{ 'cancel' | translate }}
            </button>
            <button
              tuiButton
              type="button"
              appearance="primary"
              size="m"
              [iconEnd]="isSingleRouteMode() ? '@tui.arrow-right' : ''"
              [disabled]="
                loading() || (isSingleRouteMode() && draftPointCount() < 2)
              "
              (click)="saveAll()"
            >
              {{ (isSingleRouteMode() ? 'next' : 'save') | translate }}
            </button>
          </div>
        }
      </footer>
    </div>
  `,
  styles: `
    :host {
      display: block;
      position: fixed;
      inset: 0;
      z-index: 10000;
      font-family: 'Inter', system-ui, sans-serif;
    }

    /* ── Root layout ── */
    .editor-root {
      display: flex;
      flex-direction: column;
      width: 100dvw;
      height: 100dvh;
      overflow: hidden;
      background: var(--tui-background-neutral-2);
      color: var(--tui-text-primary);
    }

    /* ── Footer ── */
    .editor-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.75rem 1.25rem;
      flex-shrink: 0;
      border-top: 1px solid var(--tui-border-normal);
      background: var(--tui-background-base);
      gap: 1rem;
      position: relative;
      z-index: 50;
    }

    .footer-actions-left {
      display: none;
    }

    .footer-actions-right {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-left: auto;
    }

    /* ── Body ── */
    .editor-body {
      display: flex;
      flex: 1;
      overflow: hidden;
      position: relative;
    }

    /* ── Mobile/tablet sidebar overlay (below xl) ── */
    @media (max-width: 1279px) {
      .footer-actions-left {
        display: flex;
        align-items: center;
        gap: 0.75rem;
      }
    }

    @media (min-width: 1280px) {
      .mobile-backdrop {
        display: none !important;
      }

      .footer-actions-left {
        display: none !important;
      }
    }

    /* ── Mobile backdrop ── */
    .mobile-backdrop {
      position: absolute;
      inset: 0;
      background: rgba(0, 0, 0, 0.45);
      z-index: 15;
    }

    /* ── Canvas area ── */
    .canvas-area {
      flex: 1;
      position: relative;
      overflow: hidden;
      background: var(--tui-background-neutral-2);
      cursor: grab;
      z-index: 10;
    }

    .canvas-area:active {
      cursor: grabbing;
    }

    .canvas-container {
      position: absolute;
      top: 0;
      left: 0;
      box-shadow: 0 8px 40px rgba(0, 0, 0, 0.5);
      border-radius: 0.5rem;
      overflow: hidden;
      transform-origin: 0 0;
      transition: transform 75ms ease-out;
      line-height: 0;
    }

    .topo-image {
      display: block;
      width: 100%;
      height: 100%;
      pointer-events: none;
      user-select: none;
      object-fit: cover;
    }

    /* ── Loading overlay ── */
    .loading-overlay {
      position: absolute;
      inset: 0;
      background: rgba(0, 0, 0, 0.5);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 50;
    }
  `,
  host: {
    '(window:keydown)': 'onKeyDown($event)',
  },
})
export class TopoPathEditorDialogComponent implements AfterViewInit {
  private static readonly DRAFT_NEW_ROUTE_ID = '__draft_new_route__';

  protected readonly context =
    injectContext<
      TuiDialogContext<TopoPathEditorResult | boolean, TopoPathEditorConfig>
    >();
  protected readonly isQuickAiMode = computed(
    () => !!this.context.data.quickAiMode,
  );
  protected readonly isSingleRouteMode = computed(
    () => !!this.context.data.singleRouteMode || this.isQuickAiMode(),
  );
  protected readonly canCreateQuickRoute = computed(
    () => this.context.data.canCreateRoute ?? this.canCreateRoute(),
  );
  protected readonly boulderKind = ClimbingKinds.BOULDER;
  private readonly authState = inject(AuthStateService);
  private readonly topos = inject(ToposService);
  private readonly indoor = inject(IndoorService);
  private readonly indoorData = inject(IndoorDataService);
  private readonly layoutService = inject(LayoutService);
  private readonly outdoorData = inject(OutdoorDataService);
  private readonly routesService = inject(RoutesService);
  private readonly supabase = inject(SupabaseService);
  private readonly toast = inject(ToastService);
  private readonly appDialogs = inject(AppDialogsService);
  private readonly unsavedChanges = inject(UnsavedChangesService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  private readonly unsavedGuard = this.unsavedChanges.register(
    () => this.hasUnsavedChanges(),
    { dialogContext: this.context },
  );

  private readonly unlinkedRouteIds = new Set<string | number>();
  private readonly newlyLinkedRouteIds = new Set<string | number>();
  protected readonly topoRoutesVersion = signal(0);

  protected readonly indoorCenterResource = resource({
    params: () => {
      if (!this.context.data.isIndoor) return null;
      if (this.context.data.center) return null;
      return this.context.data.centerId
        ? String(this.context.data.centerId)
        : null;
    },
    loader: async ({ params: centerId }) => {
      if (!centerId) return null;
      return await this.indoor.getCenterById(centerId);
    },
  });

  protected readonly effectiveCenter = computed<IndoorCenterDto | null>(() => {
    return (
      this.context.data.center ?? this.indoorCenterResource.value() ?? null
    );
  });

  protected readonly canCreateRoute = computed<boolean>(() => {
    if (!this.context.data.isIndoor || !this.context.data.centerId) {
      return false;
    }
    const center = this.effectiveCenter();
    if (center) {
      return this.authState.canCreateIndoorRoute(center);
    }
    const centerId = String(this.context.data.centerId);
    return (
      this.authState.isAdmin() ||
      this.authState.adminIndoorCenters().includes(centerId) ||
      this.authState.routesetterIndoorCenters().includes(centerId)
    );
  });

  protected readonly canReorderRoutes = computed<boolean>(() => {
    if (!this.context.data.isIndoor) {
      if (this.context.data.areaId !== undefined) {
        return (
          this.authState.isAdmin() ||
          this.authState.isAreaAdminOf(this.context.data.areaId)
        );
      }
      return true;
    }
    const center = this.effectiveCenter();
    if (center) {
      return this.authState.canEditIndoorTopo(center);
    }
    const centerId = this.context.data.centerId;
    if (this.authState.isAdmin()) return true;
    if (centerId) {
      const idStr = String(centerId);
      return (
        this.authState.adminIndoorCenters().includes(idStr) ||
        this.authState.routesetterIndoorCenters().includes(idStr)
      );
    }
    return false;
  });

  private canUserEditRouteLine(tr: TopoRouteWithRoute): boolean {
    if (this.isSingleRouteMode()) return true;
    if (this.context.data.isIndoor) {
      const center = this.effectiveCenter();
      if (!tr.path) {
        return center
          ? this.authState.canCreateIndoorLine(center)
          : this.authState.canEditIndoorInCenter(this.context.data.centerId);
      }
      if (center) {
        return this.authState.canEditIndoorLine(center, tr);
      }
      const cId =
        this.context.data.centerId ||
        (tr.route as unknown as IndoorRouteDto)?.center_id;
      if (this.authState.isAdmin()) return true;
      return this.authState.canEditIndoorInCenter(cId);
    }

    if (this.authState.isAdmin()) return true;
    const areaId =
      this.context.data.areaId ??
      (tr.route as { area_id?: number } | undefined)?.area_id;
    if (areaId === undefined) return true;
    if (this.authState.isAreaAdminOf(areaId)) return true;
    const userId = this.authState.userProfile()?.id;
    const routeMeta = tr.route as
      | { user_creator_id?: string | null; created_at?: string | null }
      | undefined;
    return Boolean(
      userId &&
      routeMeta?.user_creator_id === userId &&
      this.authState.isWithinOneWeek(routeMeta?.created_at),
    );
  }

  protected readonly editableTopoRoutesList = computed(() =>
    this.topoRoutesList().filter((tr) => this.canUserEditRouteLine(tr)),
  );

  protected readonly editableRouteIdSet = computed(
    () =>
      new Set<string>(
        this.editableTopoRoutesList().map((tr) => String(tr.route_id)),
      ),
  );

  protected readonly addPointTipKey = computed(() =>
    this.layoutService.isMobile()
      ? 'topos.editor.addPointMobile'
      : 'topos.editor.addPoint',
  );

  protected readonly deletePointTipKey = computed(() =>
    this.layoutService.isMobile()
      ? 'topos.editor.deletePointMobile'
      : 'topos.editor.deletePoint',
  );

  protected readonly cyclePointStateTipKey = computed(() =>
    this.layoutService.isMobile()
      ? 'topos.editor.cyclePointStateMobile'
      : 'topos.editor.cyclePointState',
  );

  protected readonly imageElement =
    viewChild.required<ElementRef<HTMLImageElement>>('image');
  protected readonly containerElement =
    viewChild.required<ElementRef<HTMLDivElement>>('container');
  protected readonly editorAreaElement =
    viewChild.required<ElementRef<HTMLDivElement>>('editorArea');
  protected readonly sidebarComponent =
    viewChild<TopoPathEditorSidebarComponent>('sidebar');

  protected readonly singleRouteStep = signal<'setup' | 'draw'>(
    this.context.data.singleRouteMode && !this.context.data.quickAiMode
      ? 'setup'
      : 'draw',
  );
  protected readonly hasStartedDrawing = signal(
    Boolean(this.context.data.quickAiMode),
  );

  loading = signal(false);
  selectedRoute = signal<TopoRouteWithRoute | null>(null);
  sidebarOpen = signal(
    !this.context.data.singleRouteMode && !this.context.data.quickAiMode,
  );
  showRouteSelector = signal(false);

  toggleSidebar(): void {
    this.sidebarOpen.update((v) => !v);
  }

  toggleRouteSelector(): void {
    this.showRouteSelector.update((v) => !v);
  }

  topoRoutes: TopoRouteWithRoute[] = [];
  newIndoorRoutes: IndoorRouteDto[] = [];
  hasRouteEdits = false;
  pathsMap = new Map<string | number, EditorPathEntry>();
  lineWidth = signal(1.5);
  protected pathsVersion = signal(0);

  protected readonly historyState = signal<
    TopoPathHistoryState<TopoPathHistorySnapshot>
  >(createHistoryState(new Map()));

  readonly canUndo = computed(() => canUndo(this.historyState()));
  readonly canRedo = computed(() => canRedo(this.historyState()));

  protected readonly topoRoutesList = computed(() => {
    this.topoRoutesVersion();
    return [...this.topoRoutes];
  });

  protected readonly routePathsMeta = computed(() => {
    this.pathsVersion();
    return buildRoutePathsMeta(this.pathsMap);
  });

  protected readonly effectiveCragId = computed<number | undefined>(() => {
    if (this.context.data.cragId) {
      return Number(this.context.data.cragId);
    }
    const fromFirstRoute = (
      this.context.data.topoRoutes?.[0]?.route as unknown as {
        crag_id?: number;
      }
    )?.crag_id;
    if (fromFirstRoute) {
      return Number(fromFirstRoute);
    }
    return this.outdoorData.cragDetail()?.id;
  });

  protected readonly draftPointCount = computed<number>(() => {
    this.pathsVersion();
    if (!this.isSingleRouteMode()) return 0;
    const selected = this.selectedRoute();
    if (!selected) return 0;
    return this.pathsMap.get(selected.route_id)?.points.length ?? 0;
  });

  protected readonly hasDraftPoints = computed<boolean>(
    () => this.draftPointCount() > 0,
  );

  protected readonly cragRoutesResource = resource({
    params: () => ({
      cragId: this.effectiveCragId(),
      isIndoor: this.context.data.isIndoor,
      centerId: this.context.data.centerId,
      singleRouteMode: this.isSingleRouteMode(),
    }),
    loader: async ({ params }) => {
      if (params.singleRouteMode) return [];
      if (params.isIndoor) {
        if (!params.centerId) return [];
        await this.supabase.whenReady();
        const { data, error } = await this.supabase.client
          .from('indoor_routes')
          .select('id, name, grade, climbing_kind, color, center_id')
          .eq('center_id', params.centerId)
          .order('name');
        if (error) {
          console.error('[TopoEditor] Error loading indoor routes', error);
          return [];
        }
        return (data || []) as unknown as RouteBasicWithOwnData[];
      }
      let cragId = params.cragId;
      if (!cragId && this.context.data.topoId) {
        await this.supabase.whenReady();
        const { data: topoData } = await this.supabase.client
          .from('topos')
          .select('crag_id')
          .eq('id', Number(this.context.data.topoId))
          .single();
        if (topoData?.crag_id) {
          cragId = Number(topoData.crag_id);
        }
      }
      if (!cragId) return [];
      await this.supabase.whenReady();
      const { data, error } = await this.supabase.client
        .from('routes')
        .select('id, name, grade, climbing_kind, slug, height, crag_id')
        .eq('crag_id', cragId)
        .order('name');
      if (error) {
        console.error('[TopoEditor] Error loading crag routes', error);
        return [];
      }
      return (data || []) as RouteBasicWithOwnData[];
    },
  });

  protected readonly availableRoutes = computed<
    (RouteBasicWithOwnData | SelectedRoute)[]
  >(() => {
    this.topoRoutesVersion();
    const fetched = this.cragRoutesResource.value() ?? [];
    const current = this.topoRoutes.map((tr) => tr.route);
    const map = new Map<string, RouteBasicWithOwnData | SelectedRoute>();
    for (const r of current) {
      map.set(String(r.id), r);
    }
    for (const r of fetched) {
      if (!map.has(String(r.id))) {
        map.set(String(r.id), r);
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  });

  protected readonly selectedRoutesForMultiselect = computed<
    (RouteBasicWithOwnData | SelectedRoute)[]
  >(() => {
    this.topoRoutesVersion();
    return this.topoRoutes.map((tr) => tr.route as SelectedRoute);
  });

  protected readonly canEditSelectedRoute = computed<boolean>(() => {
    const tr = this.selectedRoute();
    if (!tr) return false;
    if (!this.context.data.isIndoor) return true;
    const center = this.effectiveCenter();
    if (center) {
      return this.authState.canEditIndoorRoute(
        center,
        tr.route as unknown as IndoorRouteDto,
      );
    }
    const cId =
      this.context.data.centerId ||
      (tr.route as unknown as IndoorRouteDto)?.center_id;
    if (this.authState.isAdmin()) return true;
    if (cId) {
      const idStr = String(cId);
      return (
        this.authState.adminIndoorCenters().includes(idStr) ||
        this.authState.routesetterIndoorCenters().includes(idStr)
      );
    }
    return false;
  });

  protected readonly canEditSelectedLine = computed<boolean>(() => {
    const tr = this.selectedRoute();
    if (!tr) return false;
    if (!this.context.data.isIndoor) return true;
    const center = this.effectiveCenter();
    if (!tr.path) {
      if (center) {
        return this.authState.canCreateIndoorLine(center);
      }
      return true;
    }
    if (center) {
      return this.authState.canEditIndoorLine(center, tr);
    }
    const cId =
      this.context.data.centerId ||
      (tr.route as unknown as IndoorRouteDto)?.center_id;
    if (this.authState.isAdmin()) return true;
    if (cId) {
      const idStr = String(cId);
      return (
        this.authState.adminIndoorCenters().includes(idStr) ||
        this.authState.routesetterIndoorCenters().includes(idStr)
      );
    }
    return false;
  });

  protected readonly canClearAllPaths = computed<boolean>(() => {
    if (this.isSingleRouteMode()) return true;
    // Indoor routes must always have a drawn line; prevent wiping all paths in bulk.
    if (this.context.data.isIndoor) return false;
    return true;
  });

  protected readonly selectedRouteIsTraverse = computed<boolean>(() => {
    this.pathsVersion();
    const selected = this.selectedRoute();
    if (!selected) return false;
    const path = this.pathsMap.get(selected.route_id);
    return path?.isTraverse || false;
  });

  protected readonly topoHoldsResource = resource({
    params: () => {
      if (this.context.data.quickAiHolds?.length) return null;
      if (!this.context.data.isIndoor || !this.context.data.topoId) return null;
      return String(this.context.data.topoId);
    },
    loader: async ({ params: topoId }) => {
      if (!topoId) return [];
      try {
        const holds = await this.indoor.getTopoHolds(topoId);
        this.recognizeExistingPoints(holds);
        try {
          const inclination = await this.indoor.getTopoInclination(topoId);
          this.wallAngleDegrees = inclination.angleDegrees;
          this.wallPanels = inclination.panels;
        } catch {
          // Inclination is optional for generation.
        }
        return holds;
      } catch {
        return [];
      }
    },
  });

  protected readonly effectiveAiHolds = computed<DetectedHold[]>(() =>
    this.context.data.quickAiHolds?.length
      ? this.context.data.quickAiHolds
      : (this.topoHoldsResource.value() ?? []),
  );

  protected readonly canUseAiRouteGenerator = computed(
    () =>
      Boolean(this.context.data.isIndoor) &&
      this.effectiveAiHolds().length >= 4 &&
      this.selectedRoute() !== null,
  );

  protected readonly showAiPanel = signal(false);
  protected readonly aiGrade = signal<number>(16);
  protected readonly aiMovesCount = signal<number>(7);
  protected readonly aiIsTraverse = signal<boolean>(false);
  private hasManualEditsSinceRoll = false;
  /** Snapshot/metadata of the last generated roll, kept only for the chosen route. */
  private lastGeneratedMetadata: GeneratedRouteMetadata | null = null;
  /** Hold the dragged point would snap to on release, for highlighting. */
  protected readonly snapCandidate = signal<DetectedHold | null>(null);
  private wallAngleDegrees: number | null = null;
  private wallPanels: WallPanel[] = [];
  private readonly dialogs = inject(TuiDialogService);
  private readonly translate = inject(TranslateService);
  private aiRollCounter = 1;
  private recentAiRolledPaths: TopoPath[] = [];
  protected readonly aiGradeValues = AI_SELECTABLE_GRADES;
  protected readonly aiGradeStringify = (grade: number): string =>
    GRADE_NUMBER_TO_LABEL[grade as VERTICAL_LIFE_GRADES] ?? String(grade);

  private buildQuickDefaultName(): string {
    const topoName = this.context.data.topoName?.trim() || 'Topo';
    const gradeLabel = this.aiGradeStringify(this.aiGrade());
    return `${topoName} · ${formatTodayDate()} (${gradeLabel})`;
  }

  private buildUniqueQuickDefaultName(): string {
    const base = this.buildQuickDefaultName();
    const taken = new Set(this.context.data.quickAiExistingNames ?? []);
    if (!taken.has(base)) return base;
    let suffix = 1;
    while (taken.has(`${base} ${suffix}`)) {
      suffix++;
    }
    return `${base} ${suffix}`;
  }

  protected onQuickAiGradeChange(grade: number): void {
    this.aiGrade.set(grade);
    const selected = this.selectedRoute();
    if (selected?.route) {
      selected.route.grade = grade;
    }
    this.generateAiRoute();
  }

  protected onQuickAiMovesChange(val: number): void {
    const parsed = Number(val);
    if (!Number.isNaN(parsed)) {
      const min = this.selectedRouteIsTraverse() ? 5 : 3;
      this.aiMovesCount.set(Math.min(25, Math.max(min, Math.round(parsed))));
      this.generateAiRoute();
    }
  }

  protected toggleAiPanel(): void {
    if (!this.showAiPanel()) {
      this.aiIsTraverse.set(this.selectedRouteIsTraverse());
      const currentGrade = this.selectedRoute()?.route?.grade;
      if (
        typeof currentGrade === 'number' &&
        GRADE_NUMBER_TO_LABEL[currentGrade as VERTICAL_LIFE_GRADES]
      ) {
        this.aiGrade.set(currentGrade);
      }
    }
    this.showAiPanel.update((v) => !v);
  }

  protected onAiMovesChange(val: number): void {
    const parsed = Number(val);
    if (!Number.isNaN(parsed)) {
      const min = this.aiIsTraverse() ? 5 : 3;
      this.aiMovesCount.set(Math.min(25, Math.max(min, Math.round(parsed))));
    }
  }

  protected onAiTraverseChange(isTraverse: boolean): void {
    this.aiIsTraverse.set(isTraverse);
    if (isTraverse && this.aiMovesCount() < 5) {
      this.aiMovesCount.set(8);
    }
  }

  private editorAspectRatio(): number | undefined {
    return this.width() > 0 && this.height() > 0
      ? this.width() / this.height()
      : undefined;
  }

  /** Adopts clear hold identities for points saved before hold_id existed. */
  private recognizeExistingPoints(holds: DetectedHold[]): void {
    if (holds.length === 0 || !this.context.data.isIndoor) return;
    let changed = false;
    for (const [routeId, entry] of this.pathsMap) {
      const recognized = recognizePathHolds(entry.points, holds, {
        aspectRatio: this.editorAspectRatio(),
      });
      if (
        recognized.some((pt, idx) => pt.hold_id !== entry.points[idx].hold_id)
      ) {
        this.pathsMap.set(routeId, { ...entry, points: recognized });
        changed = true;
      }
    }
    if (changed) {
      this.pathsVersion.update((v) => v + 1);
      this.cdr.markForCheck();
    }
  }

  /**
   * Snaps one point onto the identified hold it sits on. Far from every
   * identified hold the point stays free with hold_id null.
   */
  private snapEditorPoint(routeId: string | number, index: number): void {
    const entry = this.pathsMap.get(routeId);
    const holds = this.effectiveAiHolds();
    if (!entry || !entry.points[index] || holds.length === 0) return;
    const { point } = snapPointToHold(entry.points[index], holds, {
      aspectRatio: this.editorAspectRatio(),
    });
    entry.points[index] = point;
    this.pathsMap.set(routeId, { ...entry });
  }

  private updateSnapCandidate(routeId: string | number, index: number): void {
    const entry = this.pathsMap.get(routeId);
    const holds = this.effectiveAiHolds();
    if (!entry || !entry.points[index] || holds.length === 0) {
      this.snapCandidate.set(null);
      return;
    }
    const match = matchHoldForPoint(entry.points[index], holds, {
      aspectRatio: this.editorAspectRatio(),
    });
    this.snapCandidate.set(match?.hold ?? null);
  }

  protected generateAiRoute(options?: { recordHistory?: boolean }): void {
    const selected = this.selectedRoute();
    const holds = this.effectiveAiHolds();
    if (!selected || holds.length < 4) return;

    const existingPaths: TopoPath[] = [
      ...(this.context.data.quickAiExistingPaths ?? []),
      ...this.recentAiRolledPaths,
    ];
    for (const [routeId, entry] of this.pathsMap) {
      if (String(routeId) === String(selected.route_id)) {
        if (this.isQuickAiMode() && entry.points.length >= 2) {
          existingPaths.push({
            points: entry.points,
            type: entry.type,
            width: entry.width,
            isTraverse: entry.isTraverse,
          });
        }
        continue;
      }
      if (entry.points.length >= 3) {
        existingPaths.push({
          points: entry.points,
          type: entry.type,
          width: entry.width,
          isTraverse: entry.isTraverse,
        });
      }
    }

    const isTraverse = this.isQuickAiMode()
      ? this.selectedRouteIsTraverse()
      : this.aiIsTraverse();
    const pathType: 'circle' | 'line' = isTraverse ? 'line' : 'circle';

    const seed =
      Date.now() ^ (this.aiRollCounter++ * 2654435761) ^ (this.aiGrade() * 97);

    const generated = generateSingleSprayWallRoute(
      holds,
      {
        grade: this.aiGrade(),
        movesCount: this.aiMovesCount(),
        isTraverse,
        pathType,
        aspectRatio:
          this.width() > 0 && this.height() > 0
            ? this.width() / this.height()
            : undefined,
        wallAngleDegrees: this.wallAngleDegrees,
        wallPanels: this.wallPanels,
      },
      existingPaths,
      seed,
    );

    if (!generated) {
      this.toast.info('autoRoutes.noProposals');
      return;
    }

    this.lastGeneratedMetadata =
      (generated['generated_metadata'] as GeneratedRouteMetadata | undefined) ??
      null;
    if (this.isQuickAiMode()) {
      this.recentAiRolledPaths = [
        ...this.recentAiRolledPaths.slice(-7),
        generated,
      ];
    }

    const width = this.lineWidth();
    this.pathsMap.set(selected.route_id, {
      points: generated.points.map((pt) => cloneTopoPoint(pt)),
      type: generated.type,
      width,
      isTraverse: generated.isTraverse,
      _ref: selected,
    });
    if (selected.path) {
      selected.path.points = generated.points.map((pt) => cloneTopoPoint(pt));
      selected.path.type = generated.type;
      selected.path.width = width;
      selected.path.isTraverse = generated.isTraverse;
    }
    const matchingTopoRoute = this.topoRoutes.find(
      (r) => r.route_id === selected.route_id,
    );
    if (matchingTopoRoute?.path) {
      matchingTopoRoute.path.points = generated.points.map((pt) =>
        cloneTopoPoint(pt),
      );
      matchingTopoRoute.path.type = generated.type;
      matchingTopoRoute.path.width = width;
      matchingTopoRoute.path.isTraverse = generated.isTraverse;
    }
    if (this.isSingleRouteMode() && selected.route) {
      selected.route.grade = this.aiGrade();
    }
    this.hasManualEditsSinceRoll = false;
    if (options?.recordHistory !== false) {
      this.recordHistory();
    }
    this.pathsVersion.update((v) => v + 1);
    this.focusOnPoints(generated.points);
    this.cdr.markForCheck();
  }

  protected setSelectedRouteIsTraverse(isTraverse: boolean): void {
    const selected = this.selectedRoute();
    if (!selected) return;
    const pathType: 'line' | 'circle' = this.context.data.isIndoor
      ? isTraverse
        ? 'line'
        : 'circle'
      : 'line';
    const current = this.pathsMap.get(selected.route_id);
    const prevTraverse = !!current?.isTraverse;
    const prevType = current?.type;
    if (current) {
      current.isTraverse = isTraverse;
      current.type = pathType;
    } else {
      this.pathsMap.set(selected.route_id, {
        points: [],
        type: pathType,
        isTraverse,
        _ref: selected,
      });
    }
    this.aiIsTraverse.set(isTraverse);
    if (isTraverse && this.aiMovesCount() < 5) {
      this.aiMovesCount.set(8);
    }
    if (selected.path) {
      selected.path.isTraverse = isTraverse;
      selected.path.type = pathType;
    }
    const matchingTopoRoute = this.topoRoutes.find(
      (r) => r.route_id === selected.route_id,
    );
    if (matchingTopoRoute) {
      if (!matchingTopoRoute.path) {
        matchingTopoRoute.path = {
          points: [],
          type: pathType,
          isTraverse,
        };
      } else {
        matchingTopoRoute.path.isTraverse = isTraverse;
        matchingTopoRoute.path.type = pathType;
      }
    }
    if (
      this.isQuickAiMode() &&
      !this.hasManualEditsSinceRoll &&
      prevTraverse !== isTraverse
    ) {
      this.pathsVersion.update((v) => v + 1);
      this.generateAiRoute();
      return;
    }
    if (prevTraverse !== isTraverse || prevType !== pathType) {
      this.recordHistory();
    }
    this.pathsVersion.update((v) => v + 1);
    this.cdr.markForCheck();
  }

  width = signal(0);
  height = signal(0);
  viewBox = computed(() => `0 0 ${this.width()} ${this.height()}`);

  protected readonly routeStrokeWidthMap = computed(() => {
    this.pathsVersion();
    const selected = this.selectedRoute();
    const lw = this.lineWidth();
    const map: Record<string, number | undefined> = {};
    for (const [key] of this.pathsMap) {
      const isSelected = String(selected?.route_id) === String(key);
      map[String(key)] = getRouteStrokeWidth(isSelected, false, lw, 'editor');
    }
    return map;
  });

  protected readonly routeStyleMap = computed(() => {
    this.pathsVersion();
    const selected = this.selectedRoute();
    const hasSelection = selected !== null;
    const map: Record<
      string,
      ReturnType<typeof getRouteStyleProperties> | undefined
    > = {};
    for (const [key, entry] of this.pathsMap) {
      const isSelected = String(selected?.route_id) === String(key);
      const routeColor = this.context.data.isIndoor
        ? (entry._ref?.route?.color ?? null)
        : null;
      map[String(key)] = getRouteStyleProperties(
        isSelected,
        false,
        entry._ref?.route?.grade,
        routeColor,
        hasSelection,
      );
    }
    return map;
  });

  protected readonly pathsEntries = computed(() => {
    this.pathsVersion();
    return Array.from(this.pathsMap.entries());
  });

  protected readonly visibleRouteIds = computed(() => {
    if (this.context.data.isIndoor) {
      const selected = this.selectedRoute();
      return selected
        ? new Set<string | number>([selected.route_id])
        : new Set<string | number>();
    }
    return null;
  });

  protected readonly visiblePathsEntries = computed(() => {
    this.pathsVersion();
    const visibleIds = this.visibleRouteIds();
    const editableIds = this.editableRouteIdSet();
    const entries = Array.from(this.pathsMap.entries()).filter(
      ([routeId]) =>
        this.isSingleRouteMode() || editableIds.has(String(routeId)),
    );
    if (!visibleIds) return entries;
    return entries.filter(([routeId]) => visibleIds.has(routeId));
  });

  protected readonly pointsStringMap = computed(() => {
    this.pathsVersion();
    const w = this.width();
    const h = this.height();
    const map: Record<string, string> = {};
    for (const [key, entry] of this.pathsMap) {
      map[String(key)] = formatSvgPoints(entry.points, w, h);
    }
    return map;
  });

  draggingPoint: { routeId: string | number; index: number } | null = null;
  scale = signal(1);
  translateX = signal(0);
  translateY = signal(0);
  isPanning = signal(false);

  // Zoom/Pan state adapter
  private readonly zoomPanState = {
    scale: this.scale,
    translateX: this.translateX,
    translateY: this.translateY,
  };

  transform = computed(
    () =>
      `translate(${this.translateX()}px, ${this.translateY()}px) scale(${this.scale()})`,
  );

  routesReordered = false;
  private readonly initialLineWidth: number;
  private readonly initialPathsSerialized = new Map<string, string>();

  constructor() {
    if (this.isSingleRouteMode()) {
      const draftRoute: TopoRouteWithRoute = {
        topo_id: this.context.data.topoId ?? 0,
        route_id: TopoPathEditorDialogComponent.DRAFT_NEW_ROUTE_ID,
        number: this.context.data.nextRouteNumber ?? 0,
        path: null,
        user_creator_id: this.supabase.authUserId(),
        route: {
          id: TopoPathEditorDialogComponent.DRAFT_NEW_ROUTE_ID,
          name: '',
          slug: '',
          grade: this.isQuickAiMode()
            ? this.aiGrade()
            : VERTICAL_LIFE_GRADES.G7a,
          climbing_kind: ClimbingKinds.BOULDER,
          color: this.isQuickAiMode() ? null : '#EF4444',
          own_ascent: null,
          project: false,
        } as unknown as RouteBasicWithOwnData,
      };
      this.topoRoutes = [draftRoute];
      this.pathsMap.set(draftRoute.route_id, {
        points: [],
        type: 'circle',
        _ref: draftRoute,
      });
      this.initialPathsSerialized.set(String(draftRoute.route_id), '');
      this.selectedRoute.set(draftRoute);
      this.sidebarOpen.set(false);
      if (this.isQuickAiMode()) {
        this.generateAiRoute({ recordHistory: false });
      }
    } else {
      this.topoRoutes = [...this.context.data.topoRoutes];
      // Initialize paths from existing data
      this.topoRoutes.forEach((tr) => {
        if (tr.path) {
          if (tr.path.width) {
            this.lineWidth.set(tr.path.width);
          }
          this.pathsMap.set(tr.route_id, {
            points: tr.path.points.map(cloneTopoPoint),
            color: this.context.data.isIndoor ? tr.path.color : undefined,
            width: tr.path.width,
            type: tr.path.type || 'line',
            isTraverse: tr.path.isTraverse || false,
            _ref: tr,
          });
          this.initialPathsSerialized.set(
            String(tr.route_id),
            serializeTopoPath(tr.path),
          );
        } else {
          this.initialPathsSerialized.set(String(tr.route_id), '');
        }
      });
    }
    this.initialLineWidth = this.lineWidth();
    this.historyState.set(
      createHistoryState(createPathsSnapshot(this.pathsMap)),
    );
    if (
      !this.isSingleRouteMode() &&
      this.context.data.initialRouteId !== undefined
    ) {
      const targetId = String(this.context.data.initialRouteId);
      const match = this.topoRoutes.find(
        (tr) => String(tr.route_id) === targetId,
      );
      if (match && this.canUserEditRouteLine(match)) {
        this.selectedRoute.set(match);
      }
    }
  }

  protected startSingleRouteDrawing(): void {
    this.hasStartedDrawing.set(true);
    this.singleRouteStep.set('draw');
    if (!this.hasDraftPoints()) {
      this.historyState.set(
        createHistoryState(createPathsSnapshot(this.pathsMap)),
      );
    }
    this.cdr.markForCheck();
  }

  protected openSingleRouteSetup(): void {
    this.singleRouteStep.set('setup');
    this.cdr.markForCheck();
  }

  private hasUnsavedChanges(): boolean {
    if (this.isQuickAiMode()) {
      return false;
    }
    if (this.isSingleRouteMode()) {
      return this.hasDraftPoints();
    }
    return (
      this.canUndo() ||
      this.routesReordered ||
      this.newIndoorRoutes.length > 0 ||
      this.newlyLinkedRouteIds.size > 0 ||
      this.unlinkedRouteIds.size > 0 ||
      this.lineWidth() !== this.initialLineWidth
    );
  }

  private recordHistory(): void {
    const snapshot = createPathsSnapshot(this.pathsMap);
    this.historyState.update((state) =>
      pushHistory(state, snapshot, arePathsSnapshotsEqual),
    );
  }

  undo(): void {
    const current = this.historyState();
    if (!canUndo(current)) return;
    const next = undoHistory(current);
    this.historyState.set(next);
    this.pathsMap = applyPathsSnapshot(next.present, this.topoRoutes);
    this.pathsVersion.update((v) => v + 1);
    this.cdr.markForCheck();
  }

  redo(): void {
    const current = this.historyState();
    if (!canRedo(current)) return;
    const next = redoHistory(current);
    this.historyState.set(next);
    this.pathsMap = applyPathsSnapshot(next.present, this.topoRoutes);
    this.pathsVersion.update((v) => v + 1);
    this.cdr.markForCheck();
  }

  protected onKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }

    if (event.key === 'Escape') {
      if (this.isSingleRouteMode()) {
        if (this.singleRouteStep() === 'setup' && this.hasStartedDrawing()) {
          event.preventDefault();
          event.stopPropagation();
          this.singleRouteStep.set('draw');
          this.cdr.markForCheck();
        }
        return;
      }
      if (this.selectedRoute()) {
        event.preventDefault();
        event.stopPropagation();
        this.selectedRoute.set(null);
        this.cdr.markForCheck();
      }
      return;
    }

    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'z') {
      event.preventDefault();
      if (event.shiftKey) {
        this.redo();
      } else {
        this.undo();
      }
    } else if (key === 'y' && !event.shiftKey) {
      event.preventDefault();
      this.redo();
    }
  }

  ngAfterViewInit(): void {
    this.doAttachWheelListener();
  }

  private doAttachWheelListener(): void {
    const cleanup = attachWheelListener(
      this.editorAreaElement()?.nativeElement,
      (e) => this.onWheel(e),
    );
    this.destroyRef.onDestroy(() => cleanup());
  }

  onImageLoad(): void {
    const img = this.imageElement().nativeElement;
    const area = this.editorAreaElement().nativeElement;

    // Use natural dimensions for the coordinate system
    this.width.set(img.naturalWidth);
    this.height.set(img.naturalHeight);

    const initialScale = computeFitScale(
      area.clientWidth,
      area.clientHeight,
      img.naturalWidth,
      img.naturalHeight,
    );

    this.scale.set(initialScale);
    this.translateX.set(0);
    this.translateY.set(0);
    this.doConstrainTranslation();

    if (this.isQuickAiMode()) {
      if (!this.hasManualEditsSinceRoll) {
        // Regenerate once natural dimensions are known so reach uses the real aspect ratio.
        this.generateAiRoute({ recordHistory: false });
      } else {
        const selected = this.selectedRoute();
        const entry = selected ? this.pathsMap.get(selected.route_id) : null;
        if (entry && entry.points.length > 0) {
          this.focusOnPoints(entry.points);
        }
      }
    }

    // Try attaching again if not attached yet
    this.doAttachWheelListener();
  }

  private focusOnPoints(points: readonly { x: number; y: number }[]): void {
    if (points.length === 0 || this.width() <= 0 || this.height() <= 0) return;
    const areaEl = this.editorAreaElement()?.nativeElement;
    const containerEl = this.containerElement()?.nativeElement;
    if (!areaEl || !containerEl) return;

    const areaWidth =
      areaEl.clientWidth || areaEl.getBoundingClientRect().width;
    const areaHeight =
      areaEl.clientHeight || areaEl.getBoundingClientRect().height;

    const vp = computeRouteZoomViewport(points, {
      areaWidth,
      areaHeight,
      contentWidth: this.width(),
      contentHeight: this.height(),
      restingLeft: containerEl.offsetLeft,
      restingTop: containerEl.offsetTop,
    });
    if (!vp) return;

    this.scale.set(vp.scale);
    this.translateX.set(vp.x);
    this.translateY.set(vp.y);
  }

  resetZoom(): void {
    this.onImageLoad(); // Re-fit
  }

  onWheel(event: Event): void {
    if (this.isSingleRouteMode() && this.singleRouteStep() === 'setup') return;
    handleWheelZoom(
      event,
      this.zoomPanState,
      this.containerElement().nativeElement,
      {},
      { afterZoom: () => this.doConstrainTranslation() },
    );
  }

  async onSelectedRoutesChange(
    newSelected: (RouteBasicWithOwnData | SelectedRoute)[],
  ): Promise<void> {
    const currentIds = new Set(
      this.topoRoutes.map((tr) => String(tr.route_id)),
    );
    const newIds = new Set(newSelected.map((r) => String(r.id)));

    // 1. Newly added routes
    const added = newSelected.filter((r) => !currentIds.has(String(r.id)));
    if (added.length > 0) {
      for (const r of added) {
        const newTopoRoute: TopoRouteWithRoute = {
          topo_id: this.context.data.topoId ?? 0,
          route_id: r.id,
          number: this.topoRoutes.length + 1,
          route: r as unknown as RouteBasicWithOwnData,
          path: null,
        };
        this.topoRoutes = [...this.topoRoutes, newTopoRoute];
        this.pathsMap.set(r.id, {
          points: [],
          type: this.context.data.isIndoor ? 'circle' : 'line',
          _ref: newTopoRoute,
        });
        this.newlyLinkedRouteIds.add(r.id);
        this.unlinkedRouteIds.delete(r.id);
      }
      this.recordHistory();
      this.pathsVersion.update((v) => v + 1);
      this.topoRoutesVersion.update((v) => v + 1);
      this.routesReordered = true;

      const lastAdded = added[added.length - 1];
      const matching = this.topoRoutes.find(
        (tr) => String(tr.route_id) === String(lastAdded.id),
      );
      if (matching) {
        this.selectRoute(matching);
        this.sidebarComponent()?.scrollRouteIntoView(matching.route_id);
      }
    }

    // 2. Removed routes
    const removed = this.topoRoutes.filter(
      (tr) => !newIds.has(String(tr.route_id)),
    );
    if (removed.length > 0) {
      for (const tr of removed) {
        await this.unlinkRoute(tr);
      }
    }
  }

  async unlinkRoute(tr: TopoRouteWithRoute, event?: Event): Promise<void> {
    if (event) {
      event.stopPropagation();
    }

    const confirmed = await this.appDialogs.confirm({
      labelKey: 'unlink',
      contentKey: 'topos.removeRouteConfirm',
      contentParams: { name: tr.route.name },
      yesKey: 'unlink',
      appearance: 'primary-destructive',
    });

    if (!confirmed) {
      this.topoRoutesVersion.update((v) => v + 1);
      this.cdr.markForCheck();
      return;
    }

    if (this.selectedRoute()?.route_id === tr.route_id) {
      this.selectedRoute.set(null);
    }

    this.pathsMap.delete(tr.route_id);
    this.pathsMap = new Map(this.pathsMap);

    this.topoRoutes = this.topoRoutes.filter((r) => r.route_id !== tr.route_id);
    this.topoRoutes.forEach((r, i) => {
      r.number = i + 1;
    });

    const wasExisting = this.context.data.topoRoutes.some(
      (r) => String(r.route_id) === String(tr.route_id),
    );
    if (wasExisting) {
      this.unlinkedRouteIds.add(tr.route_id);
    }
    this.newlyLinkedRouteIds.delete(tr.route_id);

    const indoorIdx = this.newIndoorRoutes.findIndex(
      (r) => String(r.id) === String(tr.route_id),
    );
    if (indoorIdx !== -1) {
      const [removed] = this.newIndoorRoutes.splice(indoorIdx, 1);
      void this.indoor.deleteRoute(removed.id);
    }

    this.routesReordered = true;
    this.recordHistory();
    this.pathsVersion.update((v) => v + 1);
    this.topoRoutesVersion.update((v) => v + 1);
    this.cdr.markForCheck();
  }

  private doConstrainTranslation(): void {
    constrainTranslation(
      this.zoomPanState,
      {
        area: this.editorAreaElement().nativeElement,
        container: this.containerElement().nativeElement,
      },
      this.width(),
      this.height(),
    );
  }

  async createNewIndoorRoute(): Promise<void> {
    const centerId = this.context.data.centerId;
    if (!centerId) return;

    const currentTopoId = this.context.data.topoId
      ? String(this.context.data.topoId)
      : undefined;

    const result = await this.indoor.openIndoorRouteForm(centerId, undefined, {
      hideTopo: true,
      defaultTopoId: currentTopoId,
    });
    if (result && typeof result === 'object') {
      const newRoute = result as IndoorRouteDto;
      const newTopoRoute: TopoRouteWithRoute = {
        topo_id: currentTopoId ?? 0,
        route_id: newRoute.id,
        number: this.topoRoutes.length + 1,
        path: null,
        user_creator_id: this.supabase.authUserId() ?? newRoute.user_creator_id,
        route: newRoute as unknown as RouteBasicWithOwnData,
      };
      this.topoRoutes = [...this.topoRoutes, newTopoRoute];
      this.newIndoorRoutes.push(newRoute);
      this.pathsMap.set(newRoute.id, {
        points: [],
        type: 'circle',
        _ref: newTopoRoute,
      });
      this.recordHistory();
      this.pathsVersion.update((v) => v + 1);
      this.topoRoutesVersion.update((v) => v + 1);
      // A brand new route is always selected so it can be drawn right away
      this.selectedRoute.set(newTopoRoute);
      this.sidebarComponent()?.scrollRouteIntoView(newRoute.id);
      this.cdr.markForCheck();
    }
  }

  async editRoute(tr: TopoRouteWithRoute, event?: Event): Promise<void> {
    if (event) {
      event.stopPropagation();
    }

    if (this.context.data.isIndoor) {
      const center = this.context.data.center;
      const canEdit = center
        ? this.authState.canEditIndoorRoute(
            center,
            tr.route as unknown as IndoorRouteDto,
          )
        : this.authState.canEditIndoorInCenter(
            this.context.data.centerId ||
              (tr.route as unknown as IndoorRouteDto)?.center_id,
          );
      if (!canEdit) {
        this.toast.error('errors.insufficientPrivilege');
        return;
      }

      const centerId =
        this.context.data.centerId ||
        (tr.route as unknown as IndoorRouteDto)?.center_id;
      if (!centerId) return;

      const currentTopoId = this.context.data.topoId
        ? String(this.context.data.topoId)
        : undefined;

      const result = await this.indoor.openIndoorRouteForm(
        centerId,
        tr.route as unknown as IndoorRouteDto,
        {
          hideTopo: true,
          defaultTopoId: currentTopoId,
        },
      );

      if (result) {
        const updated =
          typeof result === 'object' ? (result as IndoorRouteDto) : null;

        if (updated) {
          tr.route.name = updated.name;
          tr.route.grade = updated.grade ?? tr.route.grade;
          tr.route.climbing_kind = (updated.climbing_kind ??
            tr.route.climbing_kind) as ClimbingKind;
          tr.route.color = updated.color;
          const idx = this.newIndoorRoutes.findIndex(
            (r) => r.id === tr.route_id,
          );
          if (idx !== -1) {
            this.newIndoorRoutes[idx] = updated;
          }
        } else {
          const { data } = await this.supabase.client
            .from('indoor_routes')
            .select('id, name, grade, climbing_kind, color')
            .eq('id', String(tr.route_id))
            .single();
          if (data) {
            tr.route.name = data.name;
            tr.route.grade = data.grade ?? tr.route.grade;
            tr.route.climbing_kind = (data.climbing_kind ??
              tr.route.climbing_kind) as ClimbingKind;
            tr.route.color = data.color;
          }
        }

        this.hasRouteEdits = true;
        const pathEntry = this.pathsMap.get(tr.route_id);
        if (pathEntry) {
          pathEntry._ref = tr;
          if (this.context.data.isIndoor) {
            pathEntry.color = tr.route.color ?? undefined;
          }
        }
        if (tr.path && this.context.data.isIndoor) {
          tr.path.color = tr.route.color ?? undefined;
        }
        this.topoRoutes = [...this.topoRoutes];
        this.pathsVersion.update((v) => v + 1);
        this.topoRoutesVersion.update((v) => v + 1);

        if (this.selectedRoute()?.route_id === tr.route_id) {
          this.selectedRoute.set({ ...tr });
        }
        this.cdr.markForCheck();
      }
    } else {
      const cragId = (tr.route as unknown as { crag_id?: number }).crag_id;
      const result = await this.routesService.openRouteForm({
        cragId,
        routeData: {
          id: Number(tr.route_id),
          crag_id: cragId,
          name: tr.route.name,
          slug: tr.route.slug,
          grade: tr.route.grade,
          climbing_kind: tr.route.climbing_kind,
          height: (tr.route as unknown as { height?: number | null }).height,
        },
      });

      if (result) {
        const { data } = await this.routesService.getById(Number(tr.route_id));
        if (data) {
          tr.route.name = data.name;
          tr.route.grade = data.grade ?? tr.route.grade;
          tr.route.climbing_kind = (data.climbing_kind ??
            tr.route.climbing_kind) as ClimbingKind;
          tr.route.slug = data.slug;
          if ('height' in data) {
            (tr.route as unknown as { height?: number | null }).height =
              data.height;
          }
        }

        const pathEntry = this.pathsMap.get(tr.route_id);
        if (pathEntry) {
          pathEntry._ref = tr;
        }
        this.pathsVersion.update((v) => v + 1);
        this.topoRoutesVersion.update((v) => v + 1);

        if (this.selectedRoute()?.route_id === tr.route_id) {
          this.selectedRoute.set({ ...tr });
        }
        this.cdr.markForCheck();
      }
    }
  }

  selectRoute(tr: TopoRouteWithRoute, fromList = false): void {
    const selected = this.selectedRoute();

    if (fromList) {
      if (selected?.route_id === tr.route_id) {
        this.selectedRoute.set(null);
      } else {
        this.selectedRoute.set(tr);
        this.centerOnRoute(tr);
      }
    } else {
      if (!selected) {
        this.selectedRoute.set(tr);
        this.centerOnRoute(tr);
      }
    }
  }

  /**
   * Canvas hint action: on small screens the list is hidden behind the
   * drawer, so open it; on desktop select the first route right away.
   */
  protected selectFirstRouteOrOpenList(): void {
    if (this.layoutService.isNotDesktop()) {
      this.sidebarOpen.set(true);
      return;
    }
    const first = this.editableTopoRoutesList()[0];
    if (!first) return;
    this.selectedRoute.set(first);
    this.centerOnRoute(first);
    this.cdr.markForCheck();
  }

  private centerOnRoute(tr: TopoRouteWithRoute): void {
    const path = this.pathsMap.get(tr.route_id);
    const center = path ? computePathCentroid(path.points) : null;
    if (!center) return;

    // Center the view on the route keeping the current zoom level,
    // same behaviour as the topo viewer.
    this.centerOnPoint(center);
  }

  private centerOnPoint(point: { x: number; y: number }): void {
    const areaEl = this.editorAreaElement()?.nativeElement;
    const containerEl = this.containerElement()?.nativeElement;
    if (!areaEl || !containerEl) return;

    const areaRect = areaEl.getBoundingClientRect();
    const target = computeCenteredTranslation(point, {
      areaWidth: areaRect.width,
      areaHeight: areaRect.height,
      contentWidth: this.width(),
      contentHeight: this.height(),
      scale: this.scale(),
      restingLeft: containerEl.offsetLeft,
      restingTop: containerEl.offsetTop,
    });

    this.translateX.set(target.x);
    this.translateY.set(target.y);
    this.cdr.markForCheck();
  }

  onImageClick(event: Event): void {
    if (this.isSingleRouteMode() && this.singleRouteStep() === 'setup') return;
    const mouseEvent = event as MouseEvent;
    if (mouseEvent.button !== 0 || this.draggingPoint) return;

    setupEditorMousePan(
      mouseEvent,
      this.zoomPanState,
      {},
      {
        onNoMove: (e) => this.addPoint(e),
        afterMove: () => this.doConstrainTranslation(),
      },
    );
  }

  private lastTapTime = 0;
  private lastTapIndex = -1;
  private lastTapRouteId: string | number | null = null;

  cyclePointState(event: Event, routeId: string | number, index: number): void {
    event.stopPropagation();
    event.preventDefault();
    const parsedRouteId = parseRouteId(routeId);

    if (this.context.data.isIndoor && !this.isSingleRouteMode()) {
      const route = this.topoRoutes.find((r) => r.route_id === parsedRouteId);
      if (route?.path) {
        const center = this.context.data.center;
        const canEdit = center
          ? this.authState.canEditIndoorLine(center, route)
          : this.authState.canEditIndoorInCenter(this.context.data.centerId);
        if (!canEdit) return;
      }
    }

    const pathData = this.pathsMap.get(parsedRouteId);
    if (!pathData || !pathData.points[index]) return;

    pathData.points[index].state = cyclePointState(
      pathData.points[index].state,
    );
    this.pathsMap.set(parsedRouteId, { ...pathData });
    if (this.context.data.isIndoor) {
      this.snapEditorPoint(parsedRouteId, index);
    }
    this.hasManualEditsSinceRoll = true;
    this.recordHistory();
    this.pathsVersion.update((v) => v + 1);
    this.cdr.markForCheck();
  }

  private addPoint(event: MouseEvent): void {
    if (this.isSingleRouteMode() && this.singleRouteStep() === 'setup') return;
    const route = this.selectedRoute();
    if (!route) return;

    if (this.context.data.isIndoor && !this.isSingleRouteMode() && route.path) {
      const center = this.context.data.center;
      const canEdit = center
        ? this.authState.canEditIndoorLine(center, route)
        : this.authState.canEditIndoorInCenter(this.context.data.centerId);
      if (!canEdit) {
        this.toast.error('errors.insufficientPrivilege');
        return;
      }
    }

    const defaultType = this.context.data.isIndoor ? 'circle' : 'line';
    const container = this.containerElement().nativeElement;
    addPointToPath(event, route.route_id, container, this.pathsMap, {
      _ref: route,
      type: defaultType,
    });
    if (this.context.data.isIndoor) {
      const entry = this.pathsMap.get(route.route_id);
      const rect = container.getBoundingClientRect();
      if (entry && rect.width > 0 && rect.height > 0) {
        const clickX = (event.clientX - rect.left) / rect.width;
        const clickY = (event.clientY - rect.top) / rect.height;
        let nearest = -1;
        let nearestDist = Number.POSITIVE_INFINITY;
        entry.points.forEach((pt, idx) => {
          const d = Math.hypot(pt.x - clickX, pt.y - clickY);
          if (d < nearestDist) {
            nearestDist = d;
            nearest = idx;
          }
        });
        if (nearest >= 0) this.snapEditorPoint(route.route_id, nearest);
      }
    }
    this.hasManualEditsSinceRoll = true;
    this.recordHistory();
    this.pathsVersion.update((v) => v + 1);
    this.cdr.markForCheck();
  }

  startDragging(
    event: MouseEvent,
    routeId: string | number,
    index: number,
  ): void {
    const parsedRouteId = parseRouteId(routeId);

    if (this.context.data.isIndoor && !this.isSingleRouteMode()) {
      const route = this.topoRoutes.find((r) => r.route_id === parsedRouteId);
      if (route?.path) {
        const center = this.context.data.center;
        const canEdit = center
          ? this.authState.canEditIndoorLine(center, route)
          : this.authState.canEditIndoorInCenter(this.context.data.centerId);
        if (!canEdit) return;
      }
    }

    this.draggingPoint = { routeId: parsedRouteId, index };

    startDragPointMouse(
      event,
      parsedRouteId,
      index,
      this.containerElement().nativeElement,
      this.pathsMap,
      {
        onUpdate: () => {
          if (this.context.data.isIndoor) {
            this.updateSnapCandidate(parsedRouteId, index);
          }
          this.pathsVersion.update((v) => v + 1);
          this.cdr.markForCheck();
        },
        onEnd: () => {
          this.draggingPoint = null;
          this.snapCandidate.set(null);
          if (this.context.data.isIndoor) {
            this.snapEditorPoint(parsedRouteId, index);
          }
          this.hasManualEditsSinceRoll = true;
          this.recordHistory();
          this.pathsVersion.update((v) => v + 1);
          this.cdr.markForCheck();
        },
      },
    );
  }

  startDraggingTouch(
    event: TouchEvent,
    routeId: string | number,
    index: number,
  ): void {
    const parsedRouteId = parseRouteId(routeId);
    const now = Date.now();
    if (
      this.lastTapRouteId === parsedRouteId &&
      this.lastTapIndex === index &&
      now - this.lastTapTime < 350
    ) {
      this.cyclePointState(event, parsedRouteId, index);
      this.lastTapTime = 0;
      this.lastTapIndex = -1;
      this.lastTapRouteId = null;
      return;
    }
    this.lastTapTime = now;
    this.lastTapIndex = index;
    this.lastTapRouteId = parsedRouteId;

    this.draggingPoint = { routeId: parsedRouteId, index };

    startDragPointTouch(
      event,
      parsedRouteId,
      index,
      this.containerElement().nativeElement,
      this.pathsMap,
      {
        onLongPress: () => {
          this.removePoint(event, parsedRouteId, index);
          this.draggingPoint = null;
        },
        onUpdate: () => {
          if (this.context.data.isIndoor) {
            this.updateSnapCandidate(parsedRouteId, index);
          }
          this.pathsVersion.update((v) => v + 1);
          this.cdr.markForCheck();
        },
        onEnd: () => {
          this.draggingPoint = null;
          this.snapCandidate.set(null);
          if (this.context.data.isIndoor) {
            this.snapEditorPoint(parsedRouteId, index);
          }
          this.hasManualEditsSinceRoll = true;
          this.recordHistory();
          this.pathsVersion.update((v) => v + 1);
        },
      },
    );
  }

  onTouchStart(event: Event): void {
    if (this.isSingleRouteMode() && this.singleRouteStep() === 'setup') return;
    setupEditorTouchPanPinch(
      event,
      this.zoomPanState,
      this.containerElement().nativeElement,
      {},
      {
        afterMove: () => this.doConstrainTranslation(),
        isDraggingPoint: () => !!this.draggingPoint,
      },
    );
  }

  dropRoute(event: CdkDragDrop<TopoRouteWithRoute[]>): void {
    moveItemInArray(this.topoRoutes, event.previousIndex, event.currentIndex);
    // Reassign numbers based on new order (1-based)
    this.topoRoutes.forEach((tr, i) => {
      tr.number = i + 1;
    });
    this.topoRoutes = [...this.topoRoutes];
    this.routesReordered = true;
    this.topoRoutesVersion.update((v) => v + 1);
    this.cdr.markForCheck();
  }

  removePoint(event: Event, routeId: string | number, index: number): void {
    const route = this.topoRoutes.find((r) => r.route_id === routeId);
    if (this.context.data.isIndoor && !this.isSingleRouteMode()) {
      if (route?.path) {
        const center = this.context.data.center;
        const canEdit = center
          ? this.authState.canEditIndoorLine(center, route)
          : this.authState.canEditIndoorInCenter(this.context.data.centerId);
        if (!canEdit) return;
      }
    }
    removePoint(event, routeId, index, this.pathsMap);
    const updated = this.pathsMap.get(routeId);
    if (updated && updated.points.length === 0) {
      if (this.isSingleRouteMode()) {
        this.pathsMap.set(routeId, { ...updated, points: [] });
        this.pathsMap = new Map(this.pathsMap);
      } else {
        this.pathsMap.delete(routeId);
        this.pathsMap = new Map(this.pathsMap);
        if (route) {
          route.path = null;
        }
      }
    }
    this.hasManualEditsSinceRoll = true;
    this.recordHistory();
    this.pathsVersion.update((v) => v + 1);
    this.cdr.markForCheck();
  }

  async removePath(tr: TopoRouteWithRoute): Promise<void> {
    if (this.context.data.isIndoor && tr.path) {
      const center = this.context.data.center;
      const canEdit = center
        ? this.authState.canEditIndoorLine(center, tr)
        : this.authState.canEditIndoorInCenter(this.context.data.centerId);
      if (!canEdit) {
        this.toast.error('errors.insufficientPrivilege');
        return;
      }
    }
    const confirmed = await this.appDialogs.confirm({
      labelKey: 'delete',
      contentKey: 'topos.editor.removePathConfirm',
      yesKey: 'delete',
      appearance: 'primary-destructive',
    });
    if (confirmed) {
      this.pathsMap.delete(tr.route_id);
      this.pathsMap = new Map(this.pathsMap);
      tr.path = null;
      const matching = this.topoRoutes.find((r) => r.route_id === tr.route_id);
      if (matching) {
        matching.path = null;
      }
      this.recordHistory();
      this.pathsVersion.update((v) => v + 1);
      this.selectedRoute.set(null);
      this.cdr.markForCheck();
    }
  }

  async clearAllPaths(): Promise<void> {
    if (this.isSingleRouteMode()) {
      const selected = this.selectedRoute();
      if (!selected) return;
      const confirmed = await this.appDialogs.confirm({
        labelKey: 'topos.editor.clearPath',
        contentKey: 'topos.editor.removePathConfirm',
        yesKey: 'delete',
        appearance: 'primary-destructive',
      });
      if (!confirmed) return;

      const current = this.pathsMap.get(selected.route_id);
      this.pathsMap.set(selected.route_id, {
        points: [],
        type: current?.type || 'circle',
        isTraverse: current?.isTraverse || false,
        _ref: selected,
      });
      this.pathsMap = new Map(this.pathsMap);
      this.recordHistory();
      this.pathsVersion.update((v) => v + 1);
      this.cdr.markForCheck();
      return;
    }

    if (!this.canClearAllPaths()) {
      this.toast.error('errors.insufficientPrivilege');
      return;
    }
    const confirmed = await this.appDialogs.confirm({
      labelKey: 'topos.editor.clearAllPaths',
      contentKey: 'topos.editor.clearAllPathsConfirm',
      yesKey: 'delete',
      appearance: 'primary-destructive',
    });
    if (!confirmed) return;

    this.pathsMap = new Map();
    for (const tr of this.topoRoutes) {
      tr.path = null;
    }
    this.recordHistory();
    this.pathsVersion.update((v) => v + 1);
    this.selectedRoute.set(null);
    this.cdr.markForCheck();
  }

  async close(): Promise<void> {
    if (!(await this.unsavedGuard.confirmIfDirty())) return;
    if (this.newIndoorRoutes.length > 0) {
      const idsToDelete = this.newIndoorRoutes.map((r) => r.id);
      void Promise.all(idsToDelete.map((id) => this.indoor.deleteRoute(id)));
    }
    if (this.context.data.isIndoor && this.hasRouteEdits) {
      const topoId = this.context.data.topoId;
      if (topoId) {
        this.indoor.invalidateTopoCache(topoId);
      }
      this.indoorData.topoDetailResource.reload();
      this.indoor.reloadCenterRoutes();
    }
    this.unsavedGuard.markClean();
    this.context.completeWith(false);
  }

  private async persistNewIndoorRoutePath(
    topoId: number | string,
    newRoute: IndoorRouteDto,
    entry: EditorPathEntry,
    options?: {
      color?: string;
      toastKey?: string;
    },
  ): Promise<void> {
    const builtPath: TopoPath = {
      points: entry.points.map(cloneTopoPoint),
      color: options?.color,
      width: this.lineWidth(),
      type: entry.type || 'circle',
      isTraverse: entry.isTraverse || false,
    };

    const { error } = await this.supabase.client
      .from('indoor_topo_routes')
      .upsert({
        topo_id: String(topoId),
        route_id: String(newRoute.id),
        number: this.context.data.nextRouteNumber ?? 0,
        path: topoPathToJson(builtPath),
        user_creator_id: this.supabase.authUserId(),
      });

    if (error) {
      await this.supabase.client
        .from('indoor_routes')
        .delete()
        .eq('id', newRoute.id);
      throw error;
    }

    this.indoor.invalidateTopoCache(topoId);
    this.indoorData.topoDetailResource.reload();
    this.indoor.reloadCenterRoutes();
    if (options?.toastKey) {
      this.toast.success(options.toastKey);
    }
    this.unsavedGuard.markClean();

    const metadata = this.lastGeneratedMetadata;
    if (metadata) {
      try {
        await this.indoor.saveGeneratedRouteMetadata(
          String(newRoute.id),
          metadata,
          builtPath,
        );
        const editRatio =
          summarizeRouteEdits(metadata.generated_path, builtPath)[
            'edit_ratio'
          ] ?? null;
        await firstValueFrom(
          this.dialogs.open<boolean>(
            new PolymorpheusComponent(GeneratedRouteValidationDialogComponent),
            {
              label: this.translate.instant('validation.title'),
              size: 'm',
              data: {
                routeId: String(newRoute.id),
                topoId: String(topoId),
                grade: newRoute.grade ?? metadata.target_grade,
                generatorVersion: metadata.generator_version,
                editRatio,
              },
              dismissible: true,
            },
          ),
          { defaultValue: false },
        );
      } catch (error) {
        // The route is already saved; metadata/validation must not lose it.
        console.error(
          '[TopoPathEditor] Failed saving generated metadata/validation',
          error,
        );
      }
    }

    this.context.completeWith({
      saved: true,
      newIndoorRoutes: [newRoute],
    });
  }

  private async saveSingleRoute(): Promise<void> {
    if (this.loading()) return;
    if (this.isQuickAiMode() && !this.canCreateQuickRoute()) return;
    const draftRoute = this.selectedRoute();
    const entry = draftRoute ? this.pathsMap.get(draftRoute.route_id) : null;
    if (!draftRoute || !entry || entry.points.length < 2) {
      this.toast.error('topos.editor.indoorLineRequired');
      return;
    }

    const centerId = this.context.data.centerId;
    const topoId = this.context.data.topoId;
    if (!centerId || !topoId) {
      throw new Error('Missing centerId or topoId for single route creation');
    }

    if (this.isQuickAiMode()) {
      const name = this.buildUniqueQuickDefaultName();
      this.loading.set(true);
      try {
        const created = await this.indoor.createRoute({
          center_id: centerId,
          topo_id: String(topoId),
          name,
          slug: '',
          grade: this.aiGrade(),
          climbing_kind: ClimbingKinds.BOULDER,
          color: null,
          legacy: false,
          user_creator_id: this.supabase.authUserId(),
        });
        if (!created) {
          throw new Error('Failed to create indoor route');
        }
        await this.persistNewIndoorRoutePath(topoId, created, entry, {
          toastKey: 'autoRoutes.quickCreatedToast',
        });
      } catch (error) {
        console.error('Error saving quick AI route:', error);
        handleErrorToast(error, this.toast);
      } finally {
        this.loading.set(false);
      }
      return;
    }

    const result = await this.indoor.openIndoorRouteForm(centerId, undefined, {
      hideTopo: true,
      defaultTopoId: String(topoId),
    });

    if (!result || typeof result !== 'object') {
      return;
    }

    const newRoute = result as IndoorRouteDto;
    this.loading.set(true);
    try {
      await this.persistNewIndoorRoutePath(topoId, newRoute, entry, {
        color: newRoute.color ?? undefined,
      });
    } catch (error) {
      console.error('Error saving single route path:', error);
      handleErrorToast(error, this.toast);
    } finally {
      this.loading.set(false);
    }
  }

  async saveAll(): Promise<void> {
    if (this.isSingleRouteMode()) {
      await this.saveSingleRoute();
      return;
    }
    if (this.loading()) return;
    this.loading.set(true);
    try {
      const pathsToUpdate = buildPathsToUpdate(
        this.topoRoutes,
        this.pathsMap,
        this.lineWidth(),
        !!this.context.data.isIndoor,
      );

      if (!this.context.data.standalone) {
        // Return paths to caller
        this.unsavedGuard.markClean();
        this.context.completeWith({
          saved: true,
          paths: pathsToUpdate,
          routeIds: this.topoRoutes.map((tr) => tr.route_id),
          newIndoorRoutes: this.newIndoorRoutes,
          newRoutes: this.topoRoutes.map(
            (tr) => tr.route as unknown as RouteBasicWithOwnData,
          ),
        });
        return;
      }

      const topoId = this.context.data.topoId;
      if (!topoId) throw new Error('Missing topoId for database saving');

      if (this.context.data.isIndoor) {
        // 1. Delete unlinked indoor routes
        for (const routeId of this.unlinkedRouteIds) {
          await this.supabase.client
            .from('indoor_topo_routes')
            .delete()
            .match({ topo_id: String(topoId), route_id: String(routeId) });
        }

        const pathsMap = new Map(
          pathsToUpdate.map((p) => [String(p.routeId), p.path]),
        );
        const newRouteIdSet = new Set(
          this.newIndoorRoutes.map((r) => String(r.id)),
        );

        const routesToUpsert = filterModifiedIndoorRoutes(
          this.topoRoutes,
          pathsToUpdate,
          this.initialPathsSerialized,
          {
            routesReordered: this.routesReordered,
            newRouteIds: newRouteIdSet,
            newlyLinkedRouteIds: this.newlyLinkedRouteIds,
          },
        );

        // Enforce that every saved indoor route has at least 2 points (matches DB constraint)
        const routeMissingLine = routesToUpsert.find((tr) => {
          const rawPath = pathsMap.get(String(tr.route_id));
          return !rawPath?.points || rawPath.points.length < 2;
        });
        if (routeMissingLine) {
          this.selectedRoute.set(routeMissingLine);
          this.sidebarComponent()?.scrollRouteIntoView(
            routeMissingLine.route_id,
          );
          this.toast.error('topos.editor.indoorLineRequired');
          return;
        }

        if (routesToUpsert.length > 0) {
          const upsertPromises = routesToUpsert.map((tr) => {
            const rawPath = pathsMap.get(String(tr.route_id));
            const path =
              rawPath && rawPath.points && rawPath.points.length > 0
                ? rawPath
                : null;
            const idx = this.topoRoutes.findIndex(
              (r) => String(r.route_id) === String(tr.route_id),
            );
            return this.supabase.client.from('indoor_topo_routes').upsert({
              topo_id: String(topoId),
              route_id: String(tr.route_id),
              number: idx >= 0 ? idx : (tr.number ?? 0),
              path: path ? topoPathToJson(path) : null,
              user_creator_id: this.supabase.authUserId(),
            });
          });
          const upsertResults = await Promise.all(upsertPromises);
          const upsertErr = upsertResults.find((r) => r.error)?.error;
          if (upsertErr) throw upsertErr;
        }

        this.newIndoorRoutes = [];
        this.newlyLinkedRouteIds.clear();
        this.unlinkedRouteIds.clear();
        this.indoor.invalidateTopoCache(topoId);
        this.indoorData.topoDetailResource.reload();
        this.indoor.reloadCenterRoutes();
      } else {
        // 1. Delete unlinked routes
        for (const routeId of this.unlinkedRouteIds) {
          await this.topos.removeRoute(topoId, routeId, false);
        }

        // 2. Add newly linked routes or update existing routes order
        if (this.canReorderRoutes()) {
          for (let i = 0; i < this.topoRoutes.length; i++) {
            const tr = this.topoRoutes[i];
            if (this.newlyLinkedRouteIds.has(tr.route_id)) {
              await this.topos.addRoute(
                {
                  topo_id: Number(topoId),
                  route_id: Number(tr.route_id),
                  number: i,
                },
                false,
              );
            } else {
              await this.topos.updateRouteOrder(topoId, tr.route_id, i, false);
            }
          }
        }

        // 3. Update route paths (only routes the user has permission to edit)
        const editableIds = this.editableRouteIdSet();
        const editablePathsToUpdate = pathsToUpdate.filter((p) =>
          editableIds.has(String(p.routeId)),
        );
        if (editablePathsToUpdate.length > 0) {
          await this.topos.bulkUpdateRoutePaths(
            topoId,
            editablePathsToUpdate,
            false,
          );
        }

        this.newlyLinkedRouteIds.clear();
        this.unlinkedRouteIds.clear();
        this.outdoorData.topoDetailResource.reload();
        this.outdoorData.cragDetailResource.reload();
      }

      this.toast.success('messages.toasts.pathsSaved');
      this.unsavedGuard.markClean();
      this.context.completeWith(true);
    } catch (error) {
      console.error('Error saving paths:', error);
      handleErrorToast(error, this.toast);
    } finally {
      this.loading.set(false);
    }
  }
}
