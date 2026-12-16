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
  TuiInput,
  TuiLabel,
  TuiTextfield,
} from '@taiga-ui/core';
import {
  TuiBadge,
  TuiChevron,
  TuiDataListWrapper,
  TuiInputNumber,
  TuiSegmented,
  TuiSelect,
} from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe } from '@ngx-translate/core';

import { IndoorService } from '../../services/indoor.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';

import { GradeComponent } from '../ui/avatar-grade';

import {
  ClimbingKinds,
  DetectedHold,
  GRADE_NUMBER_TO_LABEL,
  TopoPath,
  topoPathToJson,
  VERTICAL_LIFE_GRADES,
} from '../../models';

import {
  calculateRouteMoves,
  computeRouteRenderMetrics,
  computeTopoPointPillRect,
  generateSingleSprayWallRoute,
  getPointStateColor,
  getPointStateLabel,
  handleErrorToast,
} from '../../utils';
import { ZoomPanController } from '../../utils/zoom-pan.controller';

export interface QuickAiRouteDialogData {
  centerId: string;
  topoId: string;
  topoName: string;
  imageUrl: string;
  holds: DetectedHold[];
  existingPaths?: TopoPath[];
  nextRouteNumber?: number;
  canCreateRoute: boolean;
}

export interface QuickAiRouteDialogResult {
  routeId: string;
}

const GRADE_VALUES: number[] = Object.keys(GRADE_NUMBER_TO_LABEL)
  .map(Number)
  .filter((n) => Number.isFinite(n) && n >= 10 && n <= 29)
  .sort((a, b) => a - b);

function formatTodayDate(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatTodayIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

@Component({
  selector: 'app-quick-ai-route-dialog',
  imports: [
    FormsModule,
    GradeComponent,
    TranslatePipe,
    TuiBadge,
    TuiButton,
    TuiCheckbox,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiIcon,
    TuiInput,
    TuiInputNumber,
    TuiLabel,
    TuiSegmented,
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
      <!-- Compact Header -->
      <div
        class="shrink-0 flex items-center justify-between gap-2 px-3 py-2 border-b border-(--tui-border-normal)"
      >
        <div class="flex items-center gap-2 min-w-0">
          <tui-icon icon="@tui.sparkles" class="text-base shrink-0" />
          <h2 class="text-sm sm:text-base font-bold truncate m-0">
            {{ 'autoRoutes.quickTitle' | translate }}
          </h2>
          @if (generatedPath()) {
            <app-grade [grade]="grade()" [kind]="boulderKind" size="xs" />
            <span tuiBadge size="s" appearance="neutral" class="shrink-0">
              {{ generatedMovesCount() }}
              {{ 'autoRoutes.movesUnit' | translate }}
            </span>
          }
        </div>
        <button
          tuiIconButton
          type="button"
          size="xs"
          appearance="flat"
          iconStart="@tui.x"
          [disabled]="isSaving()"
          (click.zoneless)="close()"
        >
          {{ 'close' | translate }}
        </button>
      </div>

      <!-- Generator Controls -->
      <div
        class="shrink-0 flex flex-wrap items-center gap-2 px-3 py-2 bg-(--tui-background-neutral-1) border-b border-(--tui-border-normal)"
      >
        <div class="w-28 sm:w-32">
          <tui-textfield tuiChevron [stringify]="gradeStringify">
            <label tuiLabel for="quick-ai-grade">{{
              'autoRoutes.approxGrade' | translate
            }}</label>
            <input
              tuiSelect
              id="quick-ai-grade"
              [ngModel]="grade()"
              (ngModelChange)="onGradeChange($event)"
            />
            <tui-data-list-wrapper *tuiDropdown new [items]="gradeValues" />
          </tui-textfield>
        </div>

        <div class="w-28 sm:w-32">
          <tui-textfield>
            <label tuiLabel for="quick-ai-moves">{{
              'autoRoutes.movesCount' | translate
            }}</label>
            <input
              tuiInputNumber
              id="quick-ai-moves"
              [min]="isTraverse() ? 5 : 3"
              [max]="25"
              [step]="1"
              [ngModel]="movesCount()"
              (ngModelChange)="onMovesChange($event)"
            />
          </tui-textfield>
        </div>

        <label class="flex items-center gap-2 cursor-pointer text-xs px-1">
          <input
            tuiCheckbox
            type="checkbox"
            [ngModel]="isTraverse()"
            (ngModelChange)="onTraverseChange($event)"
          />
          <span>{{ 'topos.editor.traverse' | translate }}</span>
        </label>

        <tui-segmented
          size="s"
          [activeItemIndex]="pathType() === 'circle' ? 0 : 1"
        >
          <button type="button" (click.zoneless)="onPathTypeChange('circle')">
            <tui-icon icon="@tui.circle" class="text-xs mr-1" />
            {{ 'topos.editor.pathTypeCircle' | translate }}
          </button>
          <button type="button" (click.zoneless)="onPathTypeChange('line')">
            <tui-icon icon="@tui.minus" class="text-xs mr-1" />
            {{ 'topos.editor.pathTypeLine' | translate }}
          </button>
        </tui-segmented>

        <button
          tuiButton
          type="button"
          size="s"
          appearance="secondary"
          iconStart="@tui.shuffle"
          class="ml-auto"
          [disabled]="isSaving()"
          (click.zoneless)="rollRoute()"
        >
          {{ 'autoRoutes.rollAnother' | translate }}
        </button>
      </div>

      <!-- Zoomable Wall Photo with Generated Route Overlay -->
      <div
        #viewport
        class="relative flex-1 min-h-0 w-full overflow-hidden bg-(--tui-background-neutral-1) select-none touch-none"
        (wheel.zoneless)="zoomPan.onWheel($event)"
        (mousedown.zoneless)="zoomPan.onMouseDown($event)"
        (mousemove.zoneless)="zoomPan.onMouseMove($event)"
        (mouseup.zoneless)="zoomPan.onMouseUp()"
        (mouseleave.zoneless)="zoomPan.onMouseUp()"
        (touchstart.zoneless)="zoomPan.onTouchStart($event)"
        (touchmove.zoneless)="zoomPan.onTouchMove($event)"
        (touchend.zoneless)="zoomPan.onTouchEnd()"
      >
        <div class="w-full h-full flex items-center justify-center p-2">
          <div
            #zoomContainer
            class="relative inline-block max-w-full max-h-full origin-top-left transition-transform duration-75 ease-out"
            [class.duration-0!]="zoomPan.isInteracting()"
            [style.transform]="zoomTransform()"
          >
            <img
              #wallImg
              [src]="data.imageUrl"
              [alt]="data.topoName"
              draggable="false"
              class="block max-h-[calc(100dvh-16rem)] max-w-full w-auto h-auto pointer-events-none"
              (load)="onImageLoad($event)"
            />
            <svg
              class="absolute inset-0 w-full h-full pointer-events-none"
              [attr.viewBox]="svgViewBox()"
            >
              @if (generatedPath()?.type === 'line' && linePointsAttr()) {
                <polyline
                  [attr.points]="linePointsAttr()"
                  fill="none"
                  stroke="white"
                  stroke-opacity="0.75"
                  [attr.stroke-width]="lineHaloW()"
                  stroke-linejoin="round"
                  stroke-linecap="round"
                />
                <polyline
                  [attr.points]="linePointsAttr()"
                  fill="none"
                  [attr.stroke]="routeColor()"
                  [attr.stroke-width]="lineStrokeW()"
                  stroke-linejoin="round"
                  stroke-linecap="round"
                />
              }

              @for (pt of renderedPoints(); track $index) {
                @if (generatedPath()?.type === 'circle') {
                  <circle
                    [attr.cx]="pt.cx"
                    [attr.cy]="pt.cy"
                    [attr.r]="pt.r"
                    fill="none"
                    stroke="white"
                    stroke-opacity="0.75"
                    [attr.stroke-width]="pt.haloW"
                    stroke-linejoin="round"
                    stroke-linecap="round"
                  />
                  <circle
                    [attr.cx]="pt.cx"
                    [attr.cy]="pt.cy"
                    [attr.r]="pt.r"
                    fill="rgba(0,0,0,0.06)"
                    [attr.stroke]="pt.color"
                    [attr.stroke-width]="pt.strokeW"
                    stroke-linejoin="round"
                    stroke-linecap="round"
                  />
                } @else {
                  <circle
                    [attr.cx]="pt.cx"
                    [attr.cy]="pt.cy"
                    [attr.r]="pt.lineDotR"
                    [attr.fill]="pt.color"
                    stroke="white"
                    stroke-width="2"
                  />
                }
                @if (pt.label) {
                  <text
                    [attr.x]="pt.cx"
                    [attr.y]="pt.cy + pt.labelOffsetY"
                    text-anchor="middle"
                    fill="white"
                    font-weight="bold"
                    [attr.font-size]="pt.numFontSize"
                    style="text-shadow: 0 0 3px rgba(0,0,0,0.9)"
                  >
                    {{ pt.label }}
                  </text>
                }
                @if (pt.pill && pt.stateLabel) {
                  <rect
                    [attr.x]="pt.pill.x"
                    [attr.y]="pt.pill.y"
                    [attr.width]="pt.pill.width"
                    [attr.height]="pt.pill.height"
                    [attr.rx]="pt.pill.rx"
                    [attr.fill]="pt.color"
                    stroke="white"
                    stroke-width="1.5"
                  />
                  <text
                    [attr.x]="pt.pill.textX"
                    [attr.y]="pt.pill.textY"
                    text-anchor="middle"
                    fill="white"
                    font-weight="800"
                    [attr.font-size]="pt.pill.fontSize"
                  >
                    {{ pt.stateLabel }}
                  </text>
                }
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
      </div>

      <!-- Footer: Create directly (with default name + optional sent ascent) -->
      @if (data.canCreateRoute) {
        <div
          class="shrink-0 flex flex-col sm:flex-row sm:items-center gap-2.5 px-3 py-2.5 border-t border-(--tui-border-normal) bg-(--tui-background-base)"
        >
          <div class="flex-1 min-w-0">
            <tui-textfield>
              <label tuiLabel for="quick-ai-route-name">{{
                'routes.name' | translate
              }}</label>
              <input
                tuiInput
                id="quick-ai-route-name"
                autocomplete="off"
                [ngModel]="routeName()"
                (ngModelChange)="onRouteNameInput($event)"
              />
            </tui-textfield>
          </div>

          <label
            class="flex items-center gap-2 cursor-pointer text-xs shrink-0"
          >
            <input
              tuiCheckbox
              type="checkbox"
              [ngModel]="logAsSent()"
              (ngModelChange)="logAsSent.set($event)"
            />
            <span>{{ 'autoRoutes.logAsSent' | translate }}</span>
          </label>

          <button
            tuiButton
            type="button"
            size="m"
            appearance="primary"
            iconStart="@tui.check"
            class="shrink-0"
            [disabled]="!generatedPath() || !routeName().trim() || isSaving()"
            (click.zoneless)="createRouteNow()"
          >
            {{ 'autoRoutes.createQuickRoute' | translate }}
          </button>
        </div>
      }
    </div>
  `,
  host: {
    class: 'block',
  },
})
export class QuickAiRouteDialogComponent implements OnInit, OnDestroy {
  private readonly ctx =
    injectContext<
      TuiDialogContext<QuickAiRouteDialogResult | null, QuickAiRouteDialogData>
    >();
  private readonly indoor = inject(IndoorService);
  private readonly supabase = inject(SupabaseService);
  private readonly toast = inject(ToastService);

  private readonly viewport = viewChild<ElementRef<HTMLDivElement>>('viewport');
  private readonly zoomContainer =
    viewChild<ElementRef<HTMLDivElement>>('zoomContainer');
  private readonly wallImg = viewChild<ElementRef<HTMLImageElement>>('wallImg');

  protected readonly data = this.ctx.data;
  protected readonly boulderKind = ClimbingKinds.BOULDER;
  protected readonly gradeValues = GRADE_VALUES;
  protected readonly gradeStringify = (grade: number): string =>
    GRADE_NUMBER_TO_LABEL[grade as VERTICAL_LIFE_GRADES] ?? String(grade);

  protected readonly grade = signal<number>(16); // 6a+
  protected readonly movesCount = signal<number>(7);
  protected readonly isTraverse = signal<boolean>(false);
  protected readonly pathType = signal<'circle' | 'line'>('circle');
  protected readonly generatedPath = signal<TopoPath | null>(null);
  protected readonly routeName = signal<string>('');
  protected readonly logAsSent = signal<boolean>(true);
  protected readonly isSaving = signal<boolean>(false);

  private hasCustomName = false;
  private rollCounter = 1;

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

  protected readonly imageAspectRatio = signal<number>(16 / 9);
  private readonly svgViewBoxWidth = 1000;
  protected readonly svgViewBoxHeight = computed(() =>
    Math.max(200, Math.round(this.svgViewBoxWidth / this.imageAspectRatio())),
  );
  protected readonly svgViewBox = computed(
    () => `0 0 ${this.svgViewBoxWidth} ${this.svgViewBoxHeight()}`,
  );

  protected readonly routeColor = computed(
    () => this.generatedPath()?.color ?? '#eab308',
  );

  protected readonly generatedMovesCount = computed(() =>
    calculateRouteMoves(this.generatedPath()),
  );

  protected readonly lineStrokeW = computed(() => {
    const path = this.generatedPath();
    if (!path) return 4;
    return computeRouteRenderMetrics(
      path.width ?? 0.005,
      false,
      this.svgViewBoxWidth,
    ).strokeW;
  });

  protected readonly lineHaloW = computed(() => {
    const path = this.generatedPath();
    if (!path) return 8;
    return computeRouteRenderMetrics(
      path.width ?? 0.005,
      false,
      this.svgViewBoxWidth,
    ).haloW;
  });

  protected readonly linePointsAttr = computed(() => {
    const path = this.generatedPath();
    if (!path || path.type !== 'line') return '';
    const vw = this.svgViewBoxWidth;
    const vh = this.svgViewBoxHeight();
    return path.points
      .map((pt) => `${Math.round(pt.x * vw)},${Math.round(pt.y * vh)}`)
      .join(' ');
  });

  protected readonly renderedPoints = computed(() => {
    const path = this.generatedPath();
    if (!path) return [];
    const vw = this.svgViewBoxWidth;
    const vh = this.svgViewBoxHeight();
    const widthFactor = path.width ?? 0.005;
    const isCircle = path.type === 'circle';
    const circleR = widthFactor * 3500;
    const metrics = computeRouteRenderMetrics(widthFactor, false, vw);
    const lineDotR = path.isTraverse ? metrics.strokeW * 1.8 : metrics.strokeW;
    let handIdx = 1;

    return path.points.map((pt) => {
      const isFoot = pt.state === 'foot';
      const color = getPointStateColor(pt.state, path.color ?? '#eab308');
      const stateLabel = getPointStateLabel(pt.state);
      const cx = Math.round(pt.x * vw);
      const cy = Math.round(pt.y * vh);
      const pillRadius = isCircle ? circleR : lineDotR;
      const pill = stateLabel
        ? computeTopoPointPillRect(
            cx,
            cy,
            pillRadius,
            metrics.strokeW,
            pt.state,
            pt.state === 'top' ? 'above' : 'below',
          )
        : null;
      const label = path.isTraverse && !isFoot ? String(handIdx++) : null;
      const numFontSize = Math.max(
        11,
        Math.round((isCircle ? circleR : lineDotR) * 0.85),
      );
      return {
        cx,
        cy,
        r: circleR,
        lineDotR,
        strokeW: metrics.strokeW,
        haloW: metrics.haloW,
        color,
        stateLabel,
        pill,
        label,
        numFontSize,
        labelOffsetY: (isCircle ? circleR : lineDotR) * 0.35,
      };
    });
  });

  ngOnInit(): void {
    this.syncDefaultName();
    this.rollRoute();
  }

  ngOnDestroy(): void {
    this.zoomPan.destroy();
  }

  private getViewerElements() {
    const container = this.viewport()?.nativeElement;
    const zoomContainer = this.zoomContainer()?.nativeElement;
    const img = this.wallImg()?.nativeElement;
    if (!container || !zoomContainer || !img) return null;
    return { container, zoomContainer, img };
  }

  onImageLoad(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      this.imageAspectRatio.set(img.naturalWidth / img.naturalHeight);
    }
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

  private buildDefaultName(): string {
    const gradeLabel = this.gradeStringify(this.grade());
    const dateStr = formatTodayDate();
    return `${this.data.topoName} · ${dateStr} (${gradeLabel})`;
  }

  private syncDefaultName(): void {
    if (!this.hasCustomName) {
      this.routeName.set(this.buildDefaultName());
    }
  }

  onRouteNameInput(val: string): void {
    this.routeName.set(val);
    this.hasCustomName = val.trim().length > 0;
  }

  onGradeChange(grade: number): void {
    this.grade.set(grade);
    this.syncDefaultName();
    this.rollRoute();
  }

  onMovesChange(val: number): void {
    const parsed = Number(val);
    if (!Number.isNaN(parsed)) {
      const min = this.isTraverse() ? 5 : 3;
      this.movesCount.set(Math.min(25, Math.max(min, Math.round(parsed))));
      this.rollRoute();
    }
  }

  onTraverseChange(isTraverse: boolean): void {
    this.isTraverse.set(isTraverse);
    if (isTraverse && this.movesCount() < 5) {
      this.movesCount.set(8);
    }
    this.rollRoute();
  }

  onPathTypeChange(type: 'circle' | 'line'): void {
    this.pathType.set(type);
    this.rollRoute();
  }

  rollRoute(): void {
    const existing = [
      ...(this.data.existingPaths ?? []),
      ...(this.generatedPath() ? [this.generatedPath()!] : []),
    ];
    const seed =
      Date.now() ^ (this.rollCounter++ * 2654435761) ^ (this.grade() * 97);
    const next = generateSingleSprayWallRoute(
      this.data.holds,
      {
        grade: this.grade(),
        movesCount: this.movesCount(),
        isTraverse: this.isTraverse(),
        pathType: this.pathType(),
      },
      existing,
      seed,
    );
    if (!next) {
      this.toast.info('autoRoutes.noProposals');
      return;
    }
    this.generatedPath.set(next);
  }

  async createRouteNow(): Promise<void> {
    if (!this.data.canCreateRoute || this.isSaving()) return;
    const path = this.generatedPath();
    const name = this.routeName().trim() || this.buildDefaultName();
    if (!path || path.points.length < 2) {
      this.toast.error('topos.editor.indoorLineRequired');
      return;
    }

    this.isSaving.set(true);
    let createdRouteId: string | null = null;
    try {
      const created = await this.indoor.createRoute({
        center_id: this.data.centerId,
        topo_id: this.data.topoId,
        name,
        slug: '',
        grade: this.grade(),
        climbing_kind: ClimbingKinds.BOULDER,
        color: null,
        legacy: false,
        user_creator_id: this.supabase.authUserId(),
      });
      if (!created) {
        throw new Error('Failed to create indoor route');
      }
      createdRouteId = created.id;

      const { error: topoRouteError } = await this.supabase.client
        .from('indoor_topo_routes')
        .upsert({
          topo_id: this.data.topoId,
          route_id: created.id,
          number: this.data.nextRouteNumber ?? 0,
          path: topoPathToJson(path),
          user_creator_id: this.supabase.authUserId(),
        });

      if (topoRouteError) {
        await this.indoor.deleteRoute(created.id);
        throw topoRouteError;
      }

      const userId = this.supabase.authUserId();
      if (this.logAsSent() && userId) {
        await this.indoor.createRouteAscent({
          route_id: created.id,
          user_id: userId,
          type: 'rp',
          grade: this.grade(),
          date: formatTodayIso(),
        });
      }

      this.indoor.invalidateTopoCache(this.data.topoId);
      this.indoor.reloadCenterRoutes();
      this.toast.success('autoRoutes.quickCreatedToast');
      this.ctx.completeWith({ routeId: created.id });
    } catch (e) {
      console.error('[QuickAiRouteDialog] Failed creating route', e);
      if (createdRouteId) {
        // Rollback already attempted if topoRouteError happened; guard against partial failure
      }
      handleErrorToast(e, this.toast);
    } finally {
      this.isSaving.set(false);
    }
  }

  close(): void {
    if (this.isSaving()) return;
    this.ctx.completeWith(null);
  }
}
