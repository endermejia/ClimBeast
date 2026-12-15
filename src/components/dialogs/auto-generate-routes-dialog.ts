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
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiScrollbar,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiBadge, TuiSkeleton } from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe } from '@ngx-translate/core';

import {
  HoldDetectionStage,
  HoldDetectorService,
} from '../../services/hold-detector.service';
import { IndoorService } from '../../services/indoor.service';
import { ToastService } from '../../services/toast.service';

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
  generateSprayWallRoutes,
  getEffectiveHoldDifficulty,
  handleErrorToast,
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
}

type WizardStep = 'holds' | 'routes';

const DIFFICULTY_COLORS: Record<number, string> = {
  1: '#22c55e',
  2: '#84cc16',
  3: '#eab308',
  4: '#f97316',
  5: '#ef4444',
};

const GRADE_OPTIONS: { value: number; label: string }[] = [
  10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
].map((value) => ({
  value,
  label: GRADE_NUMBER_TO_LABEL[value as VERTICAL_LIFE_GRADES] ?? String(value),
}));

@Component({
  selector: 'app-auto-generate-routes-dialog',
  imports: [
    FormsModule,
    GradeComponent,
    TranslatePipe,
    TuiBadge,
    TuiButton,
    TuiCheckbox,
    TuiIcon,
    TuiInput,
    TuiLabel,
    TuiScrollbar,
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
      <!-- Fullscreen header -->
      <div
        class="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-(--tui-border-normal)"
      >
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <h2 class="text-base sm:text-lg font-bold truncate">
            {{ 'autoRoutes.dialogTitle' | translate }}
          </h2>
          <span
            tuiBadge
            size="s"
            [appearance]="step() === 'holds' ? 'accent' : 'neutral'"
          >
            1. {{ 'autoRoutes.stepHolds' | translate }}
          </span>
          <tui-icon icon="@tui.chevron-right" class="text-xs opacity-50" />
          <span
            tuiBadge
            size="s"
            [appearance]="step() === 'routes' ? 'accent' : 'neutral'"
          >
            2. {{ 'autoRoutes.stepRoutes' | translate }}
          </span>
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <span class="text-xs opacity-70">
            {{ 'autoRoutes.holdsCount' | translate: { count: holds().length } }}
          </span>
          <button
            tuiIconButton
            type="button"
            size="s"
            appearance="flat"
            iconStart="@tui.x"
            [disabled]="isSaving()"
            (click.zoneless)="cancel()"
          >
            {{ 'cancel' | translate }}
          </button>
        </div>
      </div>

      <!-- Main content -->
      <div class="flex-1 min-h-0 flex flex-col gap-3 p-4 overflow-hidden">
        @if (step() === 'holds') {
          <!-- Hold editor toolbar -->
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-xs opacity-75">
              {{ 'autoRoutes.holdsHint' | translate }}
            </p>

            <div class="flex items-center gap-2 shrink-0">
              <button
                tuiButton
                type="button"
                size="s"
                appearance="secondary"
                iconStart="@tui.scan-search"
                [disabled]="isDetecting() || isSaving()"
                (click.zoneless)="runDetection()"
              >
                {{ 'autoRoutes.detectHolds' | translate }}
              </button>
              @if (holds().length > 0 && hasExistingRoutes()) {
                <button
                  tuiButton
                  type="button"
                  size="s"
                  appearance="flat"
                  iconStart="@tui.refresh-cw"
                  [disabled]="isDetecting() || isRecalibrating()"
                  (click.zoneless)="recalibrateFromAscents()"
                >
                  {{ 'autoRoutes.recalibrate' | translate }}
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
                    class="block max-h-[calc(100dvh-13rem)] max-w-full w-auto h-auto pointer-events-none"
                    (load)="onImageLoad($event)"
                  />
                  <svg
                    class="absolute inset-0 w-full h-full cursor-crosshair"
                    [attr.viewBox]="svgViewBox()"
                    (click.zoneless)="onOverlayClick($event)"
                    (contextmenu)="$event.preventDefault()"
                  >
                    @for (h of renderedHolds(); track h.id) {
                      <g
                        class="cursor-pointer transition-opacity"
                        [attr.opacity]="h.opacity"
                        (click.zoneless)="onHoldClick(h.hold, $event)"
                        (contextmenu)="onHoldContextMenu(h.hold, $event)"
                        (wheel.zoneless)="onHoldWheel(h.hold, $event)"
                      >
                        @if (h.isSelected) {
                          <circle
                            [attr.cx]="h.cx"
                            [attr.cy]="h.cy"
                            [attr.r]="h.r + 3"
                            stroke="#ffffff"
                            stroke-width="2"
                            fill="transparent"
                          />
                        }
                        <circle
                          [attr.cx]="h.cx"
                          [attr.cy]="h.cy"
                          [attr.r]="h.r"
                          [attr.stroke]="h.stroke"
                          [attr.stroke-dasharray]="h.dash"
                          [attr.stroke-width]="h.isSelected ? 4.5 : 3"
                          fill="transparent"
                        />
                        <circle
                          [attr.cx]="h.cx"
                          [attr.cy]="h.cy"
                          r="3"
                          [attr.fill]="h.stroke"
                        />
                      </g>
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

              <!-- Selected hold quick resize & delete pill -->
              @if (selectedHold(); as sh) {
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
            class="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-2xl bg-(--tui-background-neutral-1)"
          >
            <tui-textfield tuiTextfieldSize="s">
              <label tuiLabel for="gen-count">{{
                'autoRoutes.count' | translate
              }}</label>
              <input
                tuiInput
                id="gen-count"
                type="number"
                min="1"
                max="50"
                [ngModel]="totalCount()"
                (ngModelChange)="onTotalCountChange($event)"
              />
            </tui-textfield>

            <label class="flex flex-col gap-1 text-xs">
              <span class="opacity-70">{{
                'autoRoutes.minGrade' | translate
              }}</span>
              <select
                class="rounded-lg border border-(--tui-border-normal) bg-(--tui-background-base) px-2 py-1.5 text-sm"
                [ngModel]="minGrade()"
                (ngModelChange)="minGrade.set(+$event)"
              >
                @for (g of gradeOptions; track g.value) {
                  <option [value]="g.value">{{ g.label }}</option>
                }
              </select>
            </label>

            <label class="flex flex-col gap-1 text-xs">
              <span class="opacity-70">{{
                'autoRoutes.maxGrade' | translate
              }}</span>
              <select
                class="rounded-lg border border-(--tui-border-normal) bg-(--tui-background-base) px-2 py-1.5 text-sm"
                [ngModel]="maxGrade()"
                (ngModelChange)="maxGrade.set(+$event)"
              >
                @for (g of gradeOptions; track g.value) {
                  <option [value]="g.value">{{ g.label }}</option>
                }
              </select>
            </label>

            <div class="flex flex-col justify-between gap-1">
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
            <!-- Proposal visual preview -->
            <div
              class="lg:col-span-2 flex items-center justify-center w-full h-full min-h-0 rounded-2xl overflow-hidden bg-(--tui-background-neutral-1)"
            >
              <div class="relative inline-block max-w-full max-h-full">
                <img
                  [src]="data.imageUrl"
                  [alt]="data.topoName"
                  class="block max-h-[calc(100dvh-18rem)] max-w-full w-auto h-auto"
                  (load)="onImageLoad($event)"
                />
                @if (previewPoints().length > 0) {
                  <svg
                    class="absolute inset-0 w-full h-full pointer-events-none"
                    [attr.viewBox]="svgViewBox()"
                  >
                    @for (pt of previewPoints(); track $index) {
                      <circle
                        [attr.cx]="pt.cx"
                        [attr.cy]="pt.cy"
                        r="18"
                        [attr.stroke]="pt.color"
                        stroke-width="5"
                        fill="transparent"
                      />
                      @if (pt.label) {
                        <text
                          [attr.x]="pt.cx"
                          [attr.y]="pt.cy + 5"
                          text-anchor="middle"
                          font-size="14"
                          font-weight="bold"
                          fill="#ffffff"
                        >
                          {{ pt.label }}
                        </text>
                      }
                    }
                  </svg>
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
        @if (step() === 'routes') {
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
  host: { class: 'block' },
})
export class AutoGenerateRoutesDialogComponent implements OnInit, OnDestroy {
  private readonly ctx =
    injectContext<TuiDialogContext<number, AutoGenerateRoutesDialogData>>();
  private readonly holdDetector = inject(HoldDetectorService);
  private readonly indoor = inject(IndoorService);
  private readonly toast = inject(ToastService);

  private readonly holdsViewport =
    viewChild<ElementRef<HTMLDivElement>>('holdsViewport');
  private readonly holdsZoomContainer =
    viewChild<ElementRef<HTMLDivElement>>('holdsZoomContainer');
  private readonly holdsImg =
    viewChild<ElementRef<HTMLImageElement>>('holdsImg');

  protected readonly data = this.ctx.data;
  protected readonly gradeOptions = GRADE_OPTIONS;
  protected readonly boulderKind = ClimbingKinds.BOULDER;

  protected readonly step = signal<WizardStep>('holds');
  protected readonly holds = signal<DetectedHold[]>([]);
  protected readonly selectedHoldId = signal<string | null>(null);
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
    return this.holds().map((hold) => {
      const effDiff = Math.round(getEffectiveHoldDifficulty(hold));
      const stroke =
        hold.role === 'foot'
          ? '#38bdf8'
          : (DIFFICULTY_COLORS[effDiff] ?? '#eab308');
      const r = Math.max(
        5,
        Math.min(90, Math.round((hold.w * vw + hold.h * vh) / 4)),
      );
      return {
        id: hold.id,
        hold,
        cx: Math.round(hold.x * vw),
        cy: Math.round(hold.y * vh),
        r,
        stroke,
        dash: hold.role === 'foot' ? '6 4' : null,
        isSelected: hold.id === selectedId,
        opacity: selectedId && hold.id !== selectedId ? 0.35 : 1,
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
    let handIdx = 1;
    return proposal.path.points.map((pt) => {
      const isFoot = pt.state === 'foot';
      const color =
        pt.state === 'start'
          ? '#22c55e'
          : pt.state === 'top'
            ? '#ef4444'
            : isFoot
              ? '#38bdf8'
              : proposal.color;
      const label = proposal.isTraverse && !isFoot ? String(handIdx++) : null;
      return {
        cx: Math.round(pt.x * vw),
        cy: Math.round(pt.y * vh),
        color,
        label,
      };
    });
  });

  async ngOnInit(): Promise<void> {
    try {
      const saved = await this.indoor.getTopoHolds(this.data.topoId);
      if (saved.length > 0) {
        this.holds.set(saved);
        this.isLoadingHolds.set(false);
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
  }

  private getViewerElements() {
    const container = this.holdsViewport()?.nativeElement;
    const zoomContainer = this.holdsZoomContainer()?.nativeElement;
    const img = this.holdsImg()?.nativeElement;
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

  onOverlayClick(event: Event): void {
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
      role: 'both',
      difficulty: 3,
      calibrated_difficulty: null,
      route_samples: 0,
      ascent_samples: 0,
    };
    this.holds.update((list) => [...list, newHold]);
    this.selectedHoldId.set(newHold.id);
    this.holdsDirty = true;
  }

  onHoldClick(hold: DetectedHold, event: Event): void {
    event.stopPropagation();
    if (this.zoomPan.wasRecentlyDragging()) return;

    this.selectedHoldId.set(hold.id);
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
      this.ctx.completeWith(created.length);
    } catch (e) {
      console.error('[AutoGenerateRoutesDialog] Failed saving batch routes', e);
      handleErrorToast(e, this.toast);
    } finally {
      this.isSaving.set(false);
    }
  }

  cancel(): void {
    this.ctx.completeWith(0);
  }
}

export default AutoGenerateRoutesDialogComponent;
