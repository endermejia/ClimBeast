import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';

import { TopoRouteWithRoute } from '../../models';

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
  getRouteStyleProperties,
  gradeAnchorPoint,
} from '../../utils';

import { EditorPathEntry } from './topo-path-editor.utils';

export type EditorRouteStyle = ReturnType<typeof getRouteStyleProperties>;

@Component({
  selector: 'app-topo-path-editor-svg',
  imports: [
    GradeLabelPipe,
    NgTemplateOutlet,
    TopoPointPillGeometryPipe,
    TopoPointStateBadgePipe,
    TopoPointStateColorPipe,
    TopoPointStateLabelPipe,
  ],
  template: `
    <svg
      class="svg-overlay"
      [attr.viewBox]="viewBox()"
      preserveAspectRatio="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      @for (item of renderedPaths(); track item.routeId) {
        @let routeId = item.routeId;
        @let pathData = item.pathData;
        @let isSelected = item.isSelected;
        @let style = item.style;
        @let metrics = item.metrics;
        @let strokeW = metrics.strokeW;
        <g
          class="path-group"
          (click)="onPathSelect($event, routeId, pathData)"
          (touchstart)="onPathSelect($event, routeId, pathData)"
        >
          @if (item.showHoldCircles) {
            @let circleR = strokeW * 3.5;
            @let isTraverse = pathData.isTraverse;
            @for (seg of item.circleSegments; track $index) {
              <!-- Connector hit area -->
              <line
                [attr.x1]="seg.x1"
                [attr.y1]="seg.y1"
                [attr.x2]="seg.x2"
                [attr.y2]="seg.y2"
                stroke="transparent"
                [attr.stroke-width]="metrics.hitW"
                stroke-linecap="butt"
              />
            }
            @for (pt of pathData.points; track $index) {
              <!-- Hit area circle -->
              <circle
                [attr.cx]="pt.x * width()"
                [attr.cy]="pt.y * height()"
                [attr.r]="circleR + strokeW * 2"
                fill="transparent"
              />
            }
            @for (seg of item.circleSegments; track $index) {
              <!-- Connector halo -->
              <line
                [attr.x1]="seg.x1"
                [attr.y1]="seg.y1"
                [attr.x2]="seg.x2"
                [attr.y2]="seg.y2"
                stroke="white"
                [style.opacity]="style.isDashed ? 1 : 0.7"
                [attr.stroke-width]="metrics.haloW"
                [attr.stroke-dasharray]="metrics.lineDash"
                stroke-linecap="butt"
              />
            }
            @for (pt of pathData.points; track $index) {
              <!-- Shadow circle -->
              <circle
                [attr.cx]="pt.x * width()"
                [attr.cy]="pt.y * height()"
                [attr.r]="circleR"
                fill="none"
                stroke="white"
                [style.opacity]="style.isDashed ? 1 : 0.7"
                [attr.stroke-width]="metrics.haloW"
                [attr.stroke-dasharray]="metrics.circleDash"
                stroke-linejoin="round"
                stroke-linecap="round"
              />
            }
            @for (seg of item.circleSegments; track $index) {
              <!-- Connector main line -->
              <line
                data-circle-connector
                [attr.x1]="seg.x1"
                [attr.y1]="seg.y1"
                [attr.x2]="seg.x2"
                [attr.y2]="seg.y2"
                [attr.stroke]="style.stroke"
                [style.color]="style.stroke"
                [style.opacity]="style.opacity"
                [attr.stroke-width]="strokeW"
                [attr.stroke-dasharray]="metrics.lineDash"
                stroke-linecap="butt"
              />
            }
            @for (pt of pathData.points; track $index) {
              @let ptColor =
                pt.state === 'foot' && pt.color
                  ? pt.color
                  : (pt.state | topoPointStateColor: style.stroke);
              @let badge = pt.state | topoPointStateBadge;
              <!-- Main circle -->
              <circle
                [attr.cx]="pt.x * width()"
                [attr.cy]="pt.y * height()"
                [attr.r]="circleR"
                fill="rgba(0,0,0,0.05)"
                [attr.stroke]="style.stroke"
                [style.color]="style.stroke"
                [style.opacity]="style.opacity"
                [attr.stroke-width]="strokeW"
                [attr.stroke-dasharray]="metrics.circleDash"
                stroke-linejoin="round"
                stroke-linecap="round"
                [class.selected-circle-pulse]="isSelected"
              />
              @if (isTraverse && item.traverseNumbers[$index]; as moveNum) {
                <text
                  [attr.x]="pt.x * width()"
                  [attr.y]="pt.y * height() + circleR * 0.35"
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
                      cx: pt.x * width(),
                      cy: pt.y * height(),
                      radius: circleR,
                      strokeW: strokeW,
                      fill: ptColor,
                      label: pt.state | topoPointStateLabel,
                    }
                  "
                />
              }
            }
          } @else {
            @let isTraverse = pathData.isTraverse;
            <!-- Hit area -->
            <polyline
              [attr.points]="item.pointsString"
              fill="none"
              stroke="transparent"
              [attr.stroke-width]="metrics.hitW"
              stroke-linejoin="round"
              stroke-linecap="round"
            />
            <!-- Shadow -->
            <polyline
              [attr.points]="item.pointsString"
              fill="none"
              stroke="white"
              [style.opacity]="style.isDashed ? 1 : 0.7"
              [attr.stroke-width]="metrics.haloW"
              [attr.stroke-dasharray]="metrics.lineDash"
              stroke-linejoin="round"
              stroke-linecap="round"
            />
            <!-- Main line -->
            <polyline
              [attr.points]="item.pointsString"
              fill="none"
              [attr.stroke]="style.stroke"
              [style.color]="style.stroke"
              [style.opacity]="style.opacity"
              [attr.stroke-width]="strokeW"
              [attr.stroke-dasharray]="metrics.lineDash"
              stroke-linejoin="round"
              stroke-linecap="round"
            />

            @if (!isSelected) {
              @if (isTraverse) {
                @for (pt of pathData.points; track $index) {
                  @let ptColor =
                    pt.state === 'foot' && pt.color
                      ? pt.color
                      : (pt.state | topoPointStateColor: style.stroke);
                  @let badge = pt.state | topoPointStateBadge;
                  @let ptR = strokeW * 1.8;
                  <circle
                    [attr.cx]="pt.x * width()"
                    [attr.cy]="pt.y * height()"
                    [attr.r]="ptR"
                    [attr.fill]="style.stroke"
                    stroke="white"
                    [attr.stroke-width]="metrics.markerBorderW"
                  />
                  @if (item.traverseNumbers[$index]; as moveNum) {
                    <text
                      [attr.x]="pt.x * width()"
                      [attr.y]="pt.y * height() + ptR * 0.35"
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
                          cx: pt.x * width(),
                          cy: pt.y * height(),
                          radius: ptR,
                          strokeW: strokeW,
                          fill: ptColor,
                          label: pt.state | topoPointStateLabel,
                        }
                      "
                    />
                  }
                }
              } @else {
                <!-- Foot points and intermediate state points for polylines -->
                @for (pt of pathData.points; track $index) {
                  @if (
                    pt.state === 'foot' ||
                    ($index > 0 &&
                      $index !== item.lastLinePointIndex &&
                      pt.state &&
                      pt.state !== 'neutral')
                  ) {
                    @let ptColor =
                      pt.state === 'foot' && pt.color
                        ? pt.color
                        : (pt.state | topoPointStateColor: style.stroke);
                    @let ptR = strokeW * 1.4;
                    <circle
                      [attr.cx]="pt.x * width()"
                      [attr.cy]="pt.y * height()"
                      [attr.r]="ptR"
                      [attr.fill]="pt.state === 'foot' ? ptColor : 'white'"
                      [attr.stroke]="
                        pt.state === 'foot' ? 'white' : style.stroke
                      "
                      [attr.stroke-width]="metrics.markerBorderW"
                    />
                    <ng-container
                      *ngTemplateOutlet="
                        pointStatePill;
                        context: {
                          state: pt.state,
                          cx: pt.x * width(),
                          cy: pt.y * height(),
                          radius: ptR,
                          strokeW: strokeW,
                          fill: ptColor,
                          label: pt.state | topoPointStateLabel,
                        }
                      "
                    />
                  }
                }

                <!-- End dot on last non-foot point -->
                @if (item.lastLinePoint; as last) {
                  @let isTop = last.state === 'top';
                  @let endR = strokeW * (isTop ? 1.6 : 1.2);
                  <circle
                    [attr.cx]="last.x * width()"
                    [attr.cy]="last.y * height()"
                    [attr.r]="endR"
                    [attr.fill]="isTop ? '#EF4444' : 'white'"
                    [style.opacity]="style.opacity"
                    [attr.stroke]="isTop ? 'white' : 'black'"
                    [attr.stroke-width]="
                      isTop
                        ? metrics.markerBorderW
                        : metrics.markerBorderW * 0.5
                    "
                  />
                  @if (isTop) {
                    <ng-container
                      *ngTemplateOutlet="
                        pointStatePill;
                        context: {
                          state: 'top',
                          cx: last.x * width(),
                          cy: last.y * height(),
                          radius: endR,
                          strokeW: strokeW,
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
          }

          <!-- Traverse route grade pill at the lowest start hold -->
          @if (pathData.isTraverse && pathData.points.length > 0) {
            @if (item.gradeAnchor; as first) {
              @let gradeStr = pathData._ref.route.grade | gradeLabel;
              @if (gradeStr) {
                <g class="pointer-events-none" style="user-select: none">
                  <rect
                    [attr.x]="first.x * width() - strokeW * 2.2"
                    [attr.y]="first.y * height() - strokeW * 3.8"
                    [attr.width]="strokeW * 4.4"
                    [attr.height]="strokeW * 1.8"
                    [attr.rx]="strokeW * 0.9"
                    [attr.fill]="style.stroke"
                    stroke="white"
                    [attr.stroke-width]="metrics.markerBorderW"
                  />
                  <text
                    [attr.x]="first.x * width()"
                    [attr.y]="first.y * height() - strokeW * 2.5"
                    text-anchor="middle"
                    fill="white"
                    style="text-shadow: 0 0 2px rgba(0,0,0,0.8)"
                    [attr.font-size]="strokeW * 1.3"
                    font-weight="bold"
                    font-family="sans-serif"
                  >
                    {{ gradeStr }}
                  </text>
                </g>
              }
            }
          }
        </g>

        <!-- Control points (selected only) -->
        @if (isSelected) {
          @let isTraverse = pathData.isTraverse;
          @for (pt of pathData.points; track $index) {
            @let ptColor =
              pt.state === 'foot' && pt.color
                ? pt.color
                : (pt.state | topoPointStateColor: style.stroke);
            @let badge = pt.state | topoPointStateBadge;
            @let isPointSelected = selectedPointIndex() === $index;
            <g
              class="control-point"
              [class.cursor-pointer]="!isPointSelected"
              [class.cursor-move]="isPointSelected"
              (mousedown)="
                pointDragStart.emit({ event: $event, routeId, index: $index })
              "
              (touchstart)="
                pointTouchStart.emit({ event: $event, routeId, index: $index })
              "
              (contextmenu)="
                pointRemove.emit({ event: $event, routeId, index: $index })
              "
              (dblclick)="
                pointStateCycle.emit({ event: $event, routeId, index: $index })
              "
            >
              @if (item.showHoldCircles) {
                @let circleR = strokeW * 3.5;
                @if (isPointSelected) {
                  <circle
                    [attr.cx]="pt.x * width()"
                    [attr.cy]="pt.y * height()"
                    [attr.r]="circleR + strokeW * 0.9"
                    stroke="#ffffff"
                    [attr.stroke-width]="strokeW * 0.7"
                    stroke-dasharray="6 4"
                    fill="transparent"
                    style="pointer-events: none"
                  />
                }
                <!-- Keep only a transparent drag target; drawing a filled dot in
                     the center would cover the hold photo underneath. -->
                <circle
                  [attr.cx]="pt.x * width()"
                  [attr.cy]="pt.y * height()"
                  [attr.r]="circleR"
                  fill="transparent"
                />
              } @else {
                <!-- Polyline mode control points -->
                @let ptR = isTraverse ? strokeW * 1.8 : strokeW * 0.9;
                @let haloR = isTraverse ? ptR + strokeW * 0.5 : strokeW * 1.5;
                @if (isPointSelected) {
                  <circle
                    [attr.cx]="pt.x * width()"
                    [attr.cy]="pt.y * height()"
                    [attr.r]="haloR + strokeW * 0.8"
                    stroke="#ffffff"
                    [attr.stroke-width]="strokeW * 0.65"
                    stroke-dasharray="6 4"
                    fill="transparent"
                    style="pointer-events: none"
                  />
                }
                <circle
                  [attr.cx]="pt.x * width()"
                  [attr.cy]="pt.y * height()"
                  [attr.r]="haloR"
                  fill="rgba(0,0,0,0.4)"
                />
                <circle
                  [attr.cx]="pt.x * width()"
                  [attr.cy]="pt.y * height()"
                  [attr.r]="ptR"
                  [attr.fill]="style.stroke"
                  stroke="white"
                  [attr.stroke-width]="metrics.markerBorderW"
                />
                @if (isTraverse && item.traverseNumbers[$index]; as moveNum) {
                  <text
                    [attr.x]="pt.x * width()"
                    [attr.y]="pt.y * height() + ptR * 0.35"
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
                        cx: pt.x * width(),
                        cy: pt.y * height(),
                        radius: ptR,
                        strokeW: strokeW,
                        fill: ptColor,
                        label: pt.state | topoPointStateLabel,
                      }
                    "
                  />
                }
              }
            </g>
          }
        }
      }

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
          state | topoPointPillGeometry: cx : cy : radius : strokeW : position;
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
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }

    .svg-overlay {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }

    .path-group {
      pointer-events: auto;
      cursor: pointer;
    }

    .control-point {
      cursor: move;
      pointer-events: auto;
    }
  `,
})
export class TopoPathEditorSvgComponent {
  readonly viewBox = input.required<string>();
  readonly width = input.required<number>();
  readonly height = input.required<number>();
  readonly lineWidth = input.required<number>();
  readonly visiblePathsEntries =
    input.required<readonly [string | number, EditorPathEntry][]>();
  readonly selectedRouteId = input<string | number | null>(null);
  readonly selectedPointIndex = input<number | null>(null);
  readonly routeStyleMap =
    input.required<Record<string, EditorRouteStyle | undefined>>();
  readonly routeStrokeWidthMap =
    input.required<Record<string, number | undefined>>();
  readonly pointsStringMap = input.required<Record<string, string>>();
  readonly isIndoor = input<boolean>(false);

  readonly routeSelect = output<TopoRouteWithRoute>();
  readonly pointDragStart = output<{
    event: MouseEvent;
    routeId: string | number;
    index: number;
  }>();
  readonly pointTouchStart = output<{
    event: TouchEvent;
    routeId: string | number;
    index: number;
  }>();
  readonly pointRemove = output<{
    event: Event;
    routeId: string | number;
    index: number;
  }>();
  readonly pointStateCycle = output<{
    event: Event;
    routeId: string | number;
    index: number;
  }>();

  protected readonly renderedPaths = computed(() => {
    const selectedId = this.selectedRouteId();
    const styleMap = this.routeStyleMap();
    const strokeWidthMap = this.routeStrokeWidthMap();
    const pointsMap = this.pointsStringMap();
    const fallbackStrokeWidth = this.lineWidth() / 1000;
    const viewBoxW = this.width();
    const viewBoxH = this.height();
    const indoor = this.isIndoor();

    return this.visiblePathsEntries().map(([routeId, pathData]) => {
      const key = String(routeId);
      const isSelected =
        selectedId !== null &&
        selectedId !== undefined &&
        String(selectedId) === key;
      const style = styleMap[key] || {
        stroke: '#22c55e',
        opacity: 0.8,
        isDashed: true,
      };
      const strokeWidthFactor = strokeWidthMap[key] ?? fallbackStrokeWidth;
      const metrics = computeRouteRenderMetrics(
        strokeWidthFactor,
        style.isDashed,
        viewBoxW,
      );
      const visuals = computeTopoPathVisuals(pathData.points, {
        type: pathData.type,
        isTraverse: pathData.isTraverse,
        isIndoor: indoor,
        scaleX: viewBoxW,
        scaleY: viewBoxH,
        circleRadius: metrics.strokeW * 3.5,
      });
      return {
        routeId,
        pathData,
        // Indoor grade indicator sits on the lowest start hold; outdoor
        // routes keep it on the first point of the line.
        gradeAnchor: indoor
          ? gradeAnchorPoint(pathData.points)
          : pathData.points[0],
        isSelected,
        style,
        strokeWidthFactor,
        metrics,
        ...visuals,
        pointsString: pointsMap[key] ?? '',
      };
    });
  });

  protected onPathSelect(
    event: Event,
    routeId: string | number,
    pathData: EditorPathEntry,
  ): void {
    event.stopPropagation();
    if (!this.isIndoor() && pathData.type !== 'circle') {
      const candidates = this.renderedPaths().map((item) => ({
        points:
          item.pathData.type === 'circle'
            ? item.pathData.points
            : item.pathData.points.filter((pt) => pt.state !== 'foot'),
        isCircle: item.pathData.type === 'circle',
        hitW: item.metrics.hitW,
        value:
          item.pathData._ref ||
          ({ route_id: item.routeId } as TopoRouteWithRoute),
      }));
      const nearest = findNearestPolylineItem(
        event,
        candidates,
        this.width(),
        this.height(),
      );
      if (nearest) {
        this.routeSelect.emit(nearest);
        return;
      }
    }
    this.routeSelect.emit(
      pathData._ref || ({ route_id: routeId } as TopoRouteWithRoute),
    );
  }
}
