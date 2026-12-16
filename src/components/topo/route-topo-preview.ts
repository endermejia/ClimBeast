import { Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { RouteBasicWithOwnData, TopoPath } from '../../models';

import { clamp } from '../../utils';
import {
  getPointsString,
  getRouteStrokeWidth,
  getRouteStyleProperties,
  isRouteClimbed,
} from '../../utils/topo-styles.utils';

import { TopoChipComponent } from '../ui/topo-chip';
import {
  type RenderedRoute,
  TopoRouteRendererComponent,
} from './topo-route-renderer';

const CONTAINER_ASPECT = 16 / 10;

@Component({
  selector: 'app-route-topo-preview',
  imports: [RouterLink, TopoChipComponent, TopoRouteRendererComponent],
  template: `
    @if (imageUrl(); as url) {
      <a
        [routerLink]="link()"
        [queryParams]="queryParams()"
        class="group relative block w-full max-w-lg mx-auto aspect-16/10 overflow-hidden rounded-2xl border border-(--tui-border-normal) bg-(--tui-background-neutral-1) select-none cursor-pointer"
        [attr.aria-label]="topoName()"
        (dragstart.zoneless)="$event.preventDefault()"
      >
        <div
          class="absolute top-0 left-0 origin-top-left pointer-events-none"
          [style.width.%]="stageMetrics().widthPct"
          [style.height.%]="stageMetrics().heightPct"
          [style.transform]="stageMetrics().transform"
        >
          <img
            [src]="url"
            [alt]="topoName()"
            draggable="false"
            class="block w-full h-full object-fill select-none pointer-events-none"
            (load)="onImageLoad($event)"
          />
          @if (renderedRoutes().length > 0 && imageLoaded()) {
            <app-topo-route-renderer
              class="pointer-events-none"
              [renderedRoutes]="renderedRoutes()"
              [hasAccess]="true"
              [isIndoor]="isIndoor()"
              [imageRatio]="imageRatio()"
              [selectedRouteId]="route().id"
            />
          }
        </div>

        <div
          class="absolute top-2.5 right-2.5 z-10 inline-flex rounded-full overflow-hidden bg-(--tui-background-base) shadow-sm max-w-[calc(100%-1.25rem)] pointer-events-none"
        >
          <app-topo-chip
            [name]="topoName()"
            [appearance]="hasPath() === false ? 'warning' : 'info'"
            [interactive]="true"
          />
        </div>
      </a>
    }
  `,
  host: { class: 'block w-full' },
})
export class RouteTopoPreviewComponent {
  readonly imageUrl = input<string | null>(null);
  readonly topoName = input.required<string>();
  readonly link = input.required<(string | number)[]>();
  readonly queryParams = input<Record<string, string | number> | null>(null);
  readonly route = input.required<RouteBasicWithOwnData>();
  readonly path = input<TopoPath | null>(null);
  readonly hasPath = input<boolean | null | undefined>(undefined);
  readonly topoId = input<string | number>(0);
  readonly isIndoor = input(false);

  protected readonly imageRatio = signal(CONTAINER_ASPECT);
  protected readonly imageLoaded = signal(false);

  protected onImageLoad(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      this.imageRatio.set(img.naturalWidth / img.naturalHeight);
    }
    this.imageLoaded.set(true);
  }

  protected readonly renderedRoutes = computed<RenderedRoute[]>(() => {
    const path = this.path();
    const route = this.route();
    if (!path?.points?.length) return [];

    const ratio = this.imageRatio();
    const hScale = 1000 / ratio;
    const routeColor = this.isIndoor() ? (route.color ?? null) : null;

    const style = getRouteStyleProperties(
      true,
      false,
      route.grade,
      routeColor,
      true,
      isRouteClimbed(route),
    );
    const width = getRouteStrokeWidth(true, false, 5, 'viewer', path.width);

    return [
      {
        topo_id: this.topoId(),
        route_id: route.id,
        number: 0,
        route,
        path,
        style,
        width,
        pointsString: getPointsString(path.points, 1000, hScale),
      },
    ];
  });

  protected readonly stageMetrics = computed(() => {
    const ratio = this.imageRatio();
    const wRel = Math.max(1, ratio / CONTAINER_ASPECT);
    const hRel = Math.max(1, CONTAINER_ASPECT / ratio);

    const points = this.path()?.points;
    let cx = 0.5;
    let cy = 0.5;
    let scale = 1;

    if (points && points.length > 0) {
      let minX = 1;
      let maxX = 0;
      let minY = 1;
      let maxY = 0;
      for (const p of points) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      cx = (minX + maxX) / 2;
      cy = (minY + maxY) / 2;

      const spanX = Math.max(maxX - minX, 0.04);
      const spanY = Math.max(maxY - minY, 0.04);
      const targetFracX = Math.min(1, spanX * 1.6 + 0.08);
      const targetFracY = Math.min(1, spanY * 1.6 + 0.08);

      const scaleX = 1 / (wRel * targetFracX);
      const scaleY = 1 / (hRel * targetFracY);
      scale = clamp(Math.min(scaleX, scaleY), 1, 5);
    }

    const txContainer = clamp(0.5 - cx * wRel * scale, 1 - wRel * scale, 0);
    const tyContainer = clamp(0.5 - cy * hRel * scale, 1 - hRel * scale, 0);

    const txStagePct = (txContainer / wRel) * 100;
    const tyStagePct = (tyContainer / hRel) * 100;

    return {
      widthPct: wRel * 100,
      heightPct: hRel * 100,
      transform: `translate(${txStagePct}%, ${tyStagePct}%) scale(${scale})`,
    };
  });
}
