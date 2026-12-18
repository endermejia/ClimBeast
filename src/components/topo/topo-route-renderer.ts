import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';

import type { TopoRouteWithRoute } from '../../models';

import {
  GradeLabelPipe,
  TopoPointPillGeometryPipe,
  TopoPointStateBadgePipe,
  TopoPointStateColorPipe,
  TopoPointStateLabelPipe,
} from '../../pipes';
import {
  computeRouteRenderMetrics,
  computeTopoPathVisuals,
  findNearestPolylineItem,
  getPointsString,
  gradeAnchorPoint,
  isRouteClimbed,
  visiblePathPoints,
} from '../../utils';

export interface RenderedRoute extends TopoRouteWithRoute {
  style: { stroke: string; opacity: number; isDashed: boolean };
  width: number;
  pointsString: string;
}

@Component({
  selector: 'app-topo-route-renderer',
  imports: [
    GradeLabelPipe,
    NgTemplateOutlet,
    TopoPointPillGeometryPipe,
    TopoPointStateBadgePipe,
    TopoPointStateColorPipe,
    TopoPointStateLabelPipe,
  ],
  template: `
    @if (hasAccess()) {
      @let ratio = imageRatio();
      @let hScale = 1000 / ratio;
      <svg
        class="absolute inset-0 w-full h-full pointer-events-none select-none"
        [attr.viewBox]="'0 0 1000 ' + hScale"
        preserveAspectRatio="none"
      >
        <!-- Clickable transparent overlay for paths -->
        @for (tr of routesWithMetrics(); track tr.route_id) {
          @if (tr.path && tr.path.points.length > 0) {
            @if (tr.showHoldCircles) {
              @for (seg of tr.circleSegments; track $index) {
                <line
                  class="pointer-events-auto cursor-pointer"
                  (click)="
                    onPathClick($event, tr, true); $event.stopPropagation()
                  "
                  (mouseenter)="hoverRoute.emit(tr.route_id)"
                  (mouseleave)="unhoverRoute.emit()"
                  [attr.x1]="seg.x1"
                  [attr.y1]="seg.y1"
                  [attr.x2]="seg.x2"
                  [attr.y2]="seg.y2"
                  stroke="transparent"
                  [attr.stroke-width]="tr.hitW"
                  stroke-linecap="butt"
                />
              }
              @for (pt of tr.path.points; track $index) {
                <circle
                  class="pointer-events-auto cursor-pointer"
                  (click)="
                    onPathClick($event, tr, true); $event.stopPropagation()
                  "
                  (mouseenter)="hoverRoute.emit(tr.route_id)"
                  (mouseleave)="unhoverRoute.emit()"
                  [attr.cx]="pt.x * 1000"
                  [attr.cy]="pt.y * hScale"
                  [attr.r]="tr.width * 3500 + 10"
                  fill="transparent"
                />
              }
            } @else {
              <polyline
                class="pointer-events-auto cursor-pointer"
                (click)="
                  onPathClick($event, tr, false); $event.stopPropagation()
                "
                (mouseenter)="hoverRoute.emit(tr.route_id)"
                (mouseleave)="unhoverRoute.emit()"
                [attr.points]="tr.pointsString"
                fill="none"
                stroke="transparent"
                [attr.stroke-width]="tr.hitW"
                stroke-linejoin="round"
                stroke-linecap="round"
              />
            }
          }
        }

        <!-- Visible path drawing -->
        @for (tr of routesWithMetrics(); track tr.route_id) {
          @if (tr.path && tr.path.points.length > 0) {
            @let circleR = tr.width * 3500;
            @let isSel =
              selectedRouteId() === tr.route_id ||
              hoveredRouteId() === tr.route_id;
            @let isTraverse = tr.path.isTraverse;
            <g
              [style.opacity]="tr.style.opacity"
              class="transition-opacity duration-300"
            >
              @if (tr.showHoldCircles) {
                @if (tr.climbed) {
                  @for (seg of tr.circleSegments; track $index) {
                    <line
                      data-climbed-glow
                      [attr.x1]="seg.x1"
                      [attr.y1]="seg.y1"
                      [attr.x2]="seg.x2"
                      [attr.y2]="seg.y2"
                      stroke="#4ADE80"
                      stroke-opacity="0.45"
                      [attr.stroke-width]="tr.climbedGlowW"
                      [attr.stroke-dasharray]="tr.lineDash"
                      stroke-linecap="butt"
                      class="transition-opacity duration-200"
                    />
                  }
                  @for (pt of tr.path.points; track $index) {
                    <circle
                      data-climbed-glow
                      [attr.cx]="pt.x * 1000"
                      [attr.cy]="pt.y * hScale"
                      [attr.r]="circleR"
                      fill="none"
                      stroke="#4ADE80"
                      stroke-opacity="0.45"
                      [attr.stroke-width]="tr.climbedGlowW"
                      [attr.stroke-dasharray]="tr.circleDash"
                      stroke-linejoin="round"
                      stroke-linecap="round"
                      class="transition-opacity duration-200"
                    />
                  }
                }
                @for (seg of tr.circleSegments; track $index) {
                  <line
                    [attr.x1]="seg.x1"
                    [attr.y1]="seg.y1"
                    [attr.x2]="seg.x2"
                    [attr.y2]="seg.y2"
                    [attr.stroke]="tr.climbed ? '#22C55E' : 'white'"
                    [style.opacity]="tr.climbed || tr.style.isDashed ? 1 : 0.7"
                    [attr.stroke-width]="tr.haloW"
                    [attr.stroke-dasharray]="tr.lineDash"
                    stroke-linecap="butt"
                    class="transition-opacity duration-200"
                  />
                }
                @for (pt of tr.path.points; track $index) {
                  <circle
                    [attr.cx]="pt.x * 1000"
                    [attr.cy]="pt.y * hScale"
                    [attr.r]="circleR"
                    fill="none"
                    [attr.stroke]="tr.climbed ? '#22C55E' : 'white'"
                    [style.opacity]="tr.climbed || tr.style.isDashed ? 1 : 0.7"
                    [attr.stroke-width]="tr.haloW"
                    [attr.stroke-dasharray]="tr.circleDash"
                    stroke-linejoin="round"
                    stroke-linecap="round"
                    class="transition-opacity duration-200"
                  />
                }
                @for (seg of tr.circleSegments; track $index) {
                  <line
                    data-circle-connector
                    [attr.x1]="seg.x1"
                    [attr.y1]="seg.y1"
                    [attr.x2]="seg.x2"
                    [attr.y2]="seg.y2"
                    [attr.stroke]="tr.style.stroke"
                    [style.color]="tr.style.stroke"
                    [attr.stroke-width]="tr.strokeW"
                    [attr.stroke-dasharray]="tr.lineDash"
                    stroke-linecap="butt"
                    class="transition-opacity duration-200"
                    [class.selected-line-glow]="isGlowActive() && isSel"
                  />
                }
                @for (pt of tr.path.points; track $index) {
                  @let ptColor =
                    pt.state | topoPointStateColor: tr.style.stroke;
                  @let badge = pt.state | topoPointStateBadge;
                  <circle
                    [attr.cx]="pt.x * 1000"
                    [attr.cy]="pt.y * hScale"
                    [attr.r]="circleR"
                    fill="rgba(0,0,0,0.05)"
                    [attr.stroke]="tr.style.stroke"
                    [style.color]="tr.style.stroke"
                    [attr.stroke-width]="tr.strokeW"
                    [attr.stroke-dasharray]="tr.circleDash"
                    stroke-linejoin="round"
                    stroke-linecap="round"
                    class="transition-opacity duration-200"
                    [class.selected-circle-pulse]="isSel"
                  />
                  @if (isTraverse && tr.traverseNumbers[$index]; as moveNum) {
                    <text
                      [attr.x]="pt.x * 1000"
                      [attr.y]="pt.y * hScale + circleR * 0.35"
                      text-anchor="middle"
                      fill="white"
                      font-weight="bold"
                      [attr.font-size]="circleR * 0.85"
                      style="pointer-events: none; user-select: none; text-shadow: 0 0 3px rgba(0,0,0,0.9)"
                    >
                      {{ moveNum }}
                    </text>
                  }
                  @if (badge) {
                    <ng-container
                      *ngTemplateOutlet="
                        pointStatePill;
                        context: {
                          state: pt.state,
                          cx: pt.x * 1000,
                          cy: pt.y * hScale,
                          radius: circleR,
                          strokeW: tr.width * 1000,
                          fill: ptColor,
                          label: pt.state | topoPointStateLabel,
                        }
                      "
                    />
                  }
                }
              } @else {
                @if (tr.climbed) {
                  <polyline
                    data-climbed-glow
                    [attr.points]="tr.pointsString"
                    fill="none"
                    stroke="#4ADE80"
                    stroke-opacity="0.45"
                    [attr.stroke-width]="tr.climbedGlowW"
                    [attr.stroke-dasharray]="tr.lineDash"
                    stroke-linejoin="round"
                    stroke-linecap="round"
                    class="transition-opacity duration-200"
                  />
                }
                <polyline
                  [attr.points]="tr.pointsString"
                  fill="none"
                  [attr.stroke]="tr.climbed ? '#22C55E' : 'white'"
                  [style.opacity]="tr.climbed || tr.style.isDashed ? 1 : 0.7"
                  [attr.stroke-width]="tr.haloW"
                  [attr.stroke-dasharray]="tr.lineDash"
                  stroke-linejoin="round"
                  stroke-linecap="round"
                  class="transition-opacity duration-200"
                />
                <polyline
                  [attr.points]="tr.pointsString"
                  fill="none"
                  [attr.stroke]="tr.style.stroke"
                  [style.color]="tr.style.stroke"
                  [attr.stroke-width]="tr.strokeW"
                  [attr.stroke-dasharray]="tr.lineDash"
                  stroke-linejoin="round"
                  stroke-linecap="round"
                  class="transition-opacity duration-200"
                  [class.selected-line-glow]="isGlowActive() && isSel"
                />
                @if (isTraverse) {
                  @for (pt of tr.path.points; track $index) {
                    @let ptColor =
                      pt.state | topoPointStateColor: tr.style.stroke;
                    @let badge = pt.state | topoPointStateBadge;
                    @let ptR = tr.width * 1800;
                    <circle
                      [attr.cx]="pt.x * 1000"
                      [attr.cy]="pt.y * hScale"
                      [attr.r]="ptR"
                      [attr.fill]="tr.style.stroke"
                      stroke="white"
                      stroke-width="1"
                    />
                    @if (tr.traverseNumbers[$index]; as moveNum) {
                      <text
                        [attr.x]="pt.x * 1000"
                        [attr.y]="pt.y * hScale + ptR * 0.35"
                        text-anchor="middle"
                        fill="white"
                        font-weight="bold"
                        [attr.font-size]="ptR * 0.85"
                        style="pointer-events: none; user-select: none; text-shadow: 0 0 3px rgba(0,0,0,0.9)"
                      >
                        {{ moveNum }}
                      </text>
                    }
                    @if (badge) {
                      <ng-container
                        *ngTemplateOutlet="
                          pointStatePill;
                          context: {
                            state: pt.state,
                            cx: pt.x * 1000,
                            cy: pt.y * hScale,
                            radius: ptR,
                            strokeW: tr.width * 1000,
                            fill: ptColor,
                            label: pt.state | topoPointStateLabel,
                          }
                        "
                      />
                    }
                  }
                } @else {
                  <!-- Foot points and intermediate state points for polylines -->
                  @for (pt of tr.path.points; track $index) {
                    @if (
                      pt.state === 'foot' ||
                      ($index > 0 &&
                        $index !== tr.lastLinePointIndex &&
                        pt.state &&
                        pt.state !== 'neutral')
                    ) {
                      @let ptColor =
                        pt.state | topoPointStateColor: tr.style.stroke;
                      @let ptR = tr.width * 1400;
                      <circle
                        [attr.cx]="pt.x * 1000"
                        [attr.cy]="pt.y * hScale"
                        [attr.r]="ptR"
                        [attr.fill]="pt.state === 'foot' ? ptColor : 'white'"
                        [attr.stroke]="
                          pt.state === 'foot' ? 'white' : tr.style.stroke
                        "
                        stroke-width="1.5"
                      />
                      <ng-container
                        *ngTemplateOutlet="
                          pointStatePill;
                          context: {
                            state: pt.state,
                            cx: pt.x * 1000,
                            cy: pt.y * hScale,
                            radius: ptR,
                            strokeW: tr.width * 1000,
                            fill: ptColor,
                            label: pt.state | topoPointStateLabel,
                          }
                        "
                      />
                    }
                  }
                  <!-- Last non-foot point / end dot -->
                  @if (tr.lastLinePoint; as last) {
                    @let isTop = last.state === 'top';
                    @let endR = tr.width * 1200;
                    <circle
                      [attr.cx]="last.x * 1000"
                      [attr.cy]="last.y * hScale"
                      [attr.r]="endR"
                      fill="white"
                      stroke="black"
                      stroke-width="0.5"
                      class="transition-opacity duration-200"
                      [class.selected-circle-pulse]="!isGlowActive() && isSel"
                    />
                    @if (isTop) {
                      <ng-container
                        *ngTemplateOutlet="
                          pointStatePill;
                          context: {
                            state: 'top',
                            cx: last.x * 1000,
                            cy: last.y * hScale,
                            radius: endR,
                            strokeW: tr.width * 1000,
                            fill: '#EF4444',
                            label: 'TOP',
                            position: 'above',
                          }
                        "
                      />
                    }
                  }
                }
              }
            </g>
          }
        }

        <!-- Grade labels / start markers -->
        @for (tr of routesWithMetrics(); track tr.route_id) {
          @if (tr.path && tr.path.points.length > 0) {
            @if (tr.path.isTraverse) {
              <!-- Traverse route grade pill at the lowest start hold -->
              @if (tr.gradeAnchor; as first) {
                <g
                  class="pointer-events-auto cursor-pointer transition-opacity duration-300"
                  [style.opacity]="tr.style.opacity"
                  (click)="
                    onPathClick($event, tr, true); $event.stopPropagation()
                  "
                  (mouseenter)="hoverRoute.emit(tr.route_id)"
                  (mouseleave)="unhoverRoute.emit()"
                >
                  <rect
                    [attr.x]="first.x * 1000 - tr.width * 2200"
                    [attr.y]="first.y * hScale - tr.width * 3800"
                    [attr.width]="tr.width * 4400"
                    [attr.height]="tr.width * 1800"
                    [attr.rx]="tr.width * 900"
                    [attr.fill]="tr.style.stroke"
                    stroke="white"
                    [attr.stroke-width]="tr.markerBorderW"
                  />
                  <text
                    [attr.x]="first.x * 1000"
                    [attr.y]="first.y * hScale - tr.width * 2500"
                    text-anchor="middle"
                    fill="white"
                    style="text-shadow: 0 0 2px rgba(0,0,0,0.8)"
                    [attr.font-size]="tr.width * 1300"
                    font-weight="bold"
                    font-family="sans-serif"
                  >
                    {{ tr.route.grade | gradeLabel }}
                  </text>
                  @if (tr.climbedBadge; as cb) {
                    <ng-container
                      *ngTemplateOutlet="
                        climbedBadgeTpl;
                        context: {
                          badge: cb,
                          borderW: tr.markerBorderW,
                        }
                      "
                    />
                  }
                </g>
              }
            } @else {
              <!-- Standard route grade circle at the lowest start hold -->
              <g
                class="pointer-events-auto cursor-pointer transition-opacity duration-300"
                [style.opacity]="tr.style.opacity"
                (click)="
                  onPathClick($event, tr, true); $event.stopPropagation()
                "
                (mouseenter)="hoverRoute.emit(tr.route_id)"
                (mouseleave)="unhoverRoute.emit()"
              >
                @if (tr.gradeAnchor; as first) {
                  @let startColor =
                    first.state | topoPointStateColor: tr.style.stroke;
                  <circle
                    [attr.cx]="first.x * 1000"
                    [attr.cy]="first.y * hScale"
                    [attr.r]="tr.width * 2000"
                    [attr.fill]="startColor"
                    stroke="white"
                    [attr.stroke-width]="tr.markerBorderW"
                  />
                  <text
                    [attr.x]="first.x * 1000"
                    [attr.y]="first.y * hScale + tr.width * 600"
                    text-anchor="middle"
                    fill="white"
                    style="text-shadow: 0 0 2px rgba(0,0,0,0.8)"
                    [attr.font-size]="tr.width * 1600"
                    font-weight="bold"
                    font-family="sans-serif"
                  >
                    {{ tr.route.grade | gradeLabel }}
                  </text>
                  @if (tr.climbedBadge; as cb) {
                    <ng-container
                      *ngTemplateOutlet="
                        climbedBadgeTpl;
                        context: {
                          badge: cb,
                          borderW: tr.markerBorderW,
                        }
                      "
                    />
                  }
                }
              </g>
            }
          }
        }

        <ng-template #climbedBadgeTpl let-badge="badge" let-borderW="borderW">
          <svg:g
            data-climbed-badge
            class="pointer-events-none"
            style="user-select: none"
          >
            <svg:circle
              [attr.cx]="badge.cx"
              [attr.cy]="badge.cy"
              [attr.r]="badge.r"
              fill="#22C55E"
              stroke="white"
              [attr.stroke-width]="borderW"
            />
            <svg:polyline
              [attr.points]="badge.checkPoints"
              fill="none"
              stroke="white"
              [attr.stroke-width]="badge.checkStrokeW"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg:g>
        </ng-template>

        <ng-template
          #pointStatePill
          let-state="state"
          let-cx="cx"
          let-cy="cy"
          let-radius="radius"
          let-strokeW="strokeW"
          let-fill="fill"
          let-label="label"
          let-position="position"
        >
          @let pill =
            state
              | topoPointPillGeometry: cx : cy : radius : strokeW : position;
          <svg:g class="pointer-events-none" style="user-select: none">
            <svg:rect
              [attr.x]="pill.x"
              [attr.y]="pill.y"
              [attr.width]="pill.width"
              [attr.height]="pill.height"
              [attr.rx]="pill.rx"
              [attr.fill]="fill"
              stroke="white"
              stroke-width="0.75"
            />
            <svg:text
              [attr.x]="pill.textX"
              [attr.y]="pill.textY"
              text-anchor="middle"
              fill="white"
              font-weight="bold"
              [attr.font-size]="pill.fontSize"
              font-family="sans-serif"
              style="text-shadow: 0 0 2px rgba(0,0,0,0.8)"
            >
              {{ label }}
            </svg:text>
          </svg:g>
        </ng-template>
      </svg>
    }
  `,
})
export class TopoRouteRendererComponent {
  readonly renderedRoutes = input.required<readonly RenderedRoute[]>();
  readonly imageRatio = input.required<number>();
  readonly selectedRouteId = input<string | number | null>(null);
  readonly hoveredRouteId = input<string | number | null>(null);
  readonly hasAccess = input<boolean>(false);
  readonly isGlowActive = input<boolean>(false);
  readonly isIndoor = input<boolean>(false);

  readonly pathClick = output<{ event: Event; route: TopoRouteWithRoute }>();
  readonly hoverRoute = output<string | number>();
  readonly unhoverRoute = output<void>();

  protected readonly routesWithMetrics = computed(() => {
    const hScale = 1000 / this.imageRatio();
    const indoor = this.isIndoor();
    return this.renderedRoutes().map((tr) => {
      const climbed = isRouteClimbed(tr.route);
      // Only marked feet are drawn: by type/colour, free and campus hide
      // stored foot points and show an indication instead (route list /
      // route view), also for routes saved before this semantics.
      const points = visiblePathPoints(tr.path, tr.route.generated_metadata);
      const path = tr.path ? { ...tr.path, points } : tr.path;
      // Indoor grade indicator sits on the lowest start hold; outdoor
      // routes keep it on the first point of the line.
      const gradeAnchor = indoor ? gradeAnchorPoint(points) : points[0];
      const first = gradeAnchor;
      let climbedBadge: {
        cx: number;
        cy: number;
        r: number;
        checkPoints: string;
        checkStrokeW: number;
      } | null = null;

      if (climbed && first) {
        const isTraverse = !!tr.path?.isTraverse;
        const cx = first.x * 1000 + tr.width * (isTraverse ? 2050 : 1440);
        const cy = first.y * hScale - tr.width * (isTraverse ? 3750 : 1440);
        const r = tr.width * (isTraverse ? 850 : 950);
        climbedBadge = {
          cx,
          cy,
          r,
          checkPoints: `${cx - r * 0.42},${cy + r * 0.02} ${cx - r * 0.1},${cy + r * 0.36} ${cx + r * 0.44},${cy - r * 0.3}`,
          checkStrokeW: r * 0.32,
        };
      }

      const visuals = computeTopoPathVisuals(points, {
        type: tr.path?.type,
        isTraverse: tr.path?.isTraverse,
        isIndoor: indoor,
        scaleX: 1000,
        scaleY: hScale,
        circleRadius: tr.width * 3500,
      });

      return {
        ...tr,
        path,
        pointsString: getPointsString(points, 1000, hScale),
        climbed,
        climbedBadge,
        gradeAnchor,
        ...visuals,
        ...computeRouteRenderMetrics(tr.width, tr.style.isDashed, 1000),
      };
    });
  });

  protected onPathClick(
    event: Event,
    route: TopoRouteWithRoute,
    fromMarker = false,
  ): void {
    const resolved = fromMarker
      ? route
      : (findNearestPolylineItem(
          event,
          this.routesWithMetrics().map((tr) => ({
            points: tr.path?.points,
            isCircle: tr.path?.type === 'circle',
            hitW: tr.hitW,
            value: tr,
          })),
          1000,
          1000 / this.imageRatio(),
        ) ?? route);
    this.pathClick.emit({ event, route: resolved });
  }
}
