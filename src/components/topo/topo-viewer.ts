import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';

import { TuiButton, TuiDataList, TuiDropdown, TuiIcon } from '@taiga-ui/core';
import { TuiChevron } from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

import type { TopoRouteWithRoute } from '../../models';

import { IconSrcPipe } from '../../pipes';
import { isRouteClimbed, resolveFootRule } from '../../utils';

import { ZoomPanController } from '../../utils/zoom-pan.controller';
import {
  calculateViewerMaxScale,
  calculateViewerMinScale,
} from '../../utils/zoom-pan.utils';

import { IS_BROWSER } from '../../app/is-browser';

import { GradeComponent } from '../ui/avatar-grade';

import { FootRuleHintComponent } from './foot-rule-hint';
import {
  RenderedRoute,
  TopoRouteRendererComponent,
} from './topo-route-renderer';

@Component({
  selector: 'app-topo-viewer',
  imports: [
    FootRuleHintComponent,
    GradeComponent,
    IconSrcPipe,
    TopoRouteRendererComponent,
    TranslatePipe,
    TuiButton,
    TuiChevron,
    TuiDataList,
    TuiDropdown,
    TuiIcon,
  ],
  host: {
    '(window:keydown.escape)': 'onEscapeKey($event)',
  },
  template: `
    <!-- Normal view -->
    <div
      class="relative w-full h-full bg-(--tui-background-neutral-1) md:rounded-xl md:border md:border-(--tui-border-normal) overflow-hidden cursor-grab active:cursor-grabbing touch-none select-none"
      [style.contain]="'layout paint'"
      #scrollContainer
      (dragstart.zoneless)="$event.preventDefault()"
      (wheel.zoneless)="onWheel($event)"
      (touchstart.zoneless)="onTouchStart($event)"
      (touchmove.zoneless)="onTouchMove($event)"
      (touchend.zoneless)="onTouchEnd()"
      (mousedown.zoneless)="onMouseDown($event)"
      (mousemove.zoneless)="onMouseMove($event)"
      (mouseup.zoneless)="onMouseUp()"
      (mouseleave.zoneless)="onMouseUp()"
      (dblclick.zoneless)="onImageDblClick()"
    >
      @if (!isFullscreen()) {
        <div class="h-full w-full flex items-center justify-center min-w-full">
          <div
            #zoomContainerNormal
            class="relative h-full transition-transform duration-75 ease-out zoom-container origin-top-left"
            [class.duration-0!]="zoomPan.isInteracting()"
            [style.transform]="
              'translate(' +
              zoomPosition().x +
              'px, ' +
              zoomPosition().y +
              'px) scale(' +
              zoomScale() +
              ')'
            "
            (click.zoneless)="onImageClick()"
          >
            <img
              #topoImgNormal
              [src]="topoImage() || ('topo' | iconSrc)"
              [alt]="topoName()"
              class="w-auto h-full max-w-none block object-cover select-none"
              draggable="false"
              loading="lazy"
              decoding="async"
              tabindex="0"
              (keydown.enter)="toggleFullscreen(!!topoImage())"
              (load)="onImageLoad($event)"
            />
            <app-topo-route-renderer
              [renderedRoutes]="displayedRoutes()"
              [imageRatio]="imageRatio()"
              [selectedRouteId]="selectedRouteId()"
              [hoveredRouteId]="hoveredRouteId()"
              [hasAccess]="hasAccess()"
              [isGlowActive]="false"
              [isIndoor]="isIndoor()"
              (pathClick)="onPathClick($event.event, $event.route)"
              (hoverRoute)="onHoverRoute($event)"
              (unhoverRoute)="onUnhoverRoute()"
            />
          </div>
        </div>
      }
      @if (selectedFootRule(); as foot) {
        <div
          class="absolute bottom-3 left-3 z-20 pointer-events-none rounded-xl bg-black/80 text-white px-3 py-1.5 text-sm font-semibold shadow-lg inline-flex items-center gap-1.5"
          data-foot-rule-indicator
        >
          <app-foot-rule-hint [compact]="true" [resolved]="foot" />
          @if (foot.rule === 'marked') {
            <tui-icon icon="@tui.footprints" />
            <span>{{ 'autoRoutes.footShort.marked' | translate }}</span>
          }
        </div>
      }
    </div>

    <!-- Fullscreen overlay -->
    @if (isFullscreen()) {
      <div
        class="fixed inset-0 z-1000 flex flex-col overflow-hidden select-none bg-black/95"
      >
        <div
          #fullscreenContainer
          class="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden touch-none cursor-grab active:cursor-grabbing"
          [style.contain]="'layout paint'"
          tabindex="0"
          (dragstart.zoneless)="$event.preventDefault()"
          (keydown.enter)="toggleFullscreen(false)"
          (click)="onFullscreenBackdropClick()"
          (wheel.zoneless)="onWheel($event)"
          (touchstart.zoneless)="onTouchStart($event)"
          (touchmove.zoneless)="onTouchMove($event)"
          (touchend.zoneless)="onTouchEnd()"
          (mousedown.zoneless)="onMouseDown($event)"
          (mousemove.zoneless)="onMouseMove($event)"
          (mouseup.zoneless)="onMouseUp()"
          (mouseleave.zoneless)="onMouseUp()"
          (window:keydown.arrowLeft)="selectPrevRoute()"
          (window:keydown.arrowRight)="selectNextRoute()"
        >
          <div class="absolute top-4 right-4 z-1001">
            <button
              tuiIconButton
              type="button"
              appearance="floating"
              iconStart="@tui.x"
              size="s"
              (click)="toggleFullscreen(false); $event.stopPropagation()"
            >
              {{ 'close' | translate }}
            </button>
          </div>
          @if (selectedFootRule(); as foot) {
            <div
              class="absolute bottom-3 left-3 z-1001 pointer-events-none rounded-xl bg-black/80 text-white px-3 py-1.5 text-sm font-semibold shadow-lg inline-flex items-center gap-1.5"
              data-foot-rule-indicator
            >
              <app-foot-rule-hint [compact]="true" [resolved]="foot" />
              @if (foot.rule === 'marked') {
                <tui-icon icon="@tui.footprints" />
                <span>{{ 'autoRoutes.footShort.marked' | translate }}</span>
              }
            </div>
          }

          <div
            #fullscreenZoomContainer
            class="relative transition-transform duration-75 ease-out zoom-container origin-top-left"
            [class.duration-0!]="zoomPan.isInteracting()"
            (click)="onImageClick(); $event.stopPropagation()"
            (dblclick)="onImageDblClick(); $event.stopPropagation()"
            (keydown.enter)="$event.stopPropagation()"
            tabindex="-1"
            [style.transform]="
              'translate(' +
              zoomPosition().x +
              'px, ' +
              zoomPosition().y +
              'px) scale(' +
              zoomScale() +
              ')'
            "
          >
            <img
              #topoImgFullscreen
              [src]="topoImage() || ('topo' | iconSrc)"
              [alt]="topoName()"
              class="w-full h-auto block max-w-none select-none"
              draggable="false"
              decoding="async"
              (load)="onImageLoad($event)"
            />
            <app-topo-route-renderer
              [renderedRoutes]="displayedRoutes()"
              [imageRatio]="imageRatio()"
              [selectedRouteId]="selectedRouteId()"
              [hoveredRouteId]="hoveredRouteId()"
              [hasAccess]="hasAccess()"
              [isGlowActive]="true"
              [isIndoor]="isIndoor()"
              (pathClick)="onPathClick($event.event, $event.route)"
              (hoverRoute)="onHoverRoute($event)"
              (unhoverRoute)="onUnhoverRoute()"
            />
          </div>
        </div>

        @if (hasAccess() && selectedRouteInfo(); as sel) {
          <div
            class="shrink-0 w-full bg-(--tui-background-base) border-t border-(--tui-border-normal) px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] z-10 md:absolute md:bottom-6 md:left-1/2 md:-translate-x-1/2 md:w-auto md:min-w-80 md:max-w-[95vw] md:border md:rounded-2xl md:shadow-2xl md:p-3"
            (click)="$event.stopPropagation()"
            (dblclick)="$event.stopPropagation()"
            (keydown.enter)="$event.stopPropagation()"
            tabindex="-1"
          >
            <div class="flex items-center gap-2 min-w-0">
              <button
                tuiIconButton
                appearance="flat"
                size="m"
                iconStart="@tui.chevron-left"
                class="shrink-0"
                [title]="'previous' | translate"
                [attr.aria-label]="'previous' | translate"
                (click)="selectPrevRoute(); $event.stopPropagation()"
              ></button>
              <button
                tuiButton
                tuiChevron
                [appearance]="selectedRouteClimbed() ? 'positive' : 'flat'"
                size="m"
                type="button"
                class="flex-1 min-w-0"
                [tuiDropdown]="routeDropdownContent"
                [(tuiDropdownOpen)]="routeDropdownOpen"
                (click)="$event.stopPropagation()"
              >
                <app-grade
                  class="shrink-0"
                  [grade]="sel.route.grade"
                  [kind]="sel.route.climbing_kind"
                />
                <span class="truncate min-w-0">
                  {{ sel.route.name }}
                </span>
                @if (selectedRouteClimbed()) {
                  <tui-icon
                    icon="@tui.circle-check"
                    class="shrink-0 text-(--tui-status-positive) text-base!"
                  />
                }
              </button>
              <ng-template #routeDropdownContent>
                <tui-data-list size="l">
                  @for (item of selectableRoutes(); track item.route_id) {
                    @let isSelected =
                      item.route_id === selectedRouteId() ||
                      '' + item.route_id === '' + selectedRouteId();
                    <button
                      #routeOption
                      tuiOption
                      new
                      type="button"
                      [attr.data-route-id]="item.route_id"
                      [class.bg-(--tui-background-neutral-1)]="
                        isSelected && !item.climbed
                      "
                      [style.background]="
                        item.climbed
                          ? isSelected
                            ? 'var(--tui-status-positive-pale-hover, var(--tui-status-positive-pale))'
                            : 'var(--tui-status-positive-pale)'
                          : null
                      "
                      (click)="onRouteSelect(item.route_id)"
                    >
                      <span
                        class="inline-flex items-center gap-2 min-w-0 w-full"
                      >
                        <app-grade
                          class="shrink-0"
                          [grade]="item.route.grade"
                          [kind]="item.route.climbing_kind"
                        />
                        <span class="truncate" [class.font-bold]="isSelected">
                          {{ item.route.name }}
                        </span>
                        @if (item.climbed) {
                          <tui-icon
                            icon="@tui.circle-check"
                            class="shrink-0 ml-auto text-(--tui-status-positive) text-base!"
                          />
                        }
                      </span>
                    </button>
                  }
                </tui-data-list>
              </ng-template>
              <button
                tuiIconButton
                appearance="flat"
                size="m"
                iconStart="@tui.chevron-right"
                class="shrink-0"
                [title]="'next' | translate"
                [attr.aria-label]="'next' | translate"
                (click)="selectNextRoute(); $event.stopPropagation()"
              ></button>
            </div>
          </div>
        }
      </div>
    }
  `,
})
export class TopoViewerComponent {
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly destroyRef = inject(DestroyRef);

  readonly topoImage = input<string | null | undefined>(null);
  readonly topoName = input<string>('');
  readonly renderedRoutes = input<RenderedRoute[]>([]);
  readonly hideUnselected = input(false);
  readonly requireRouteSelection = input(false);
  readonly hasAccess = input(false);
  readonly selectedRouteId = input<string | number | null>(null);
  readonly hoveredRouteId = input<string | number | null>(null);
  readonly isIndoor = input(false);

  protected readonly displayedRoutes = computed(() => {
    const routes = this.renderedRoutes();
    if (!this.hideUnselected()) {
      return routes;
    }
    const selId = this.selectedRouteId();
    if (selId !== null && selId !== undefined) {
      return routes.filter(
        (r) => r.route_id === selId || String(r.route_id) === String(selId),
      );
    }
    const hovId = this.hoveredRouteId();
    if (hovId !== null && hovId !== undefined) {
      return routes.filter(
        (r) => r.route_id === hovId || String(r.route_id) === String(hovId),
      );
    }
    return [];
  });

  readonly selectedRouteIdChange = output<string | number | null>();
  readonly hoveredRouteIdChange = output<string | number | null>();
  readonly imageRatioChange = output<number>();

  protected readonly scrollContainer =
    viewChild<ElementRef<HTMLDivElement>>('scrollContainer');
  protected readonly fullscreenContainer = viewChild<
    ElementRef<HTMLDivElement>
  >('fullscreenContainer');
  protected readonly topoImgNormal =
    viewChild<ElementRef<HTMLImageElement>>('topoImgNormal');
  protected readonly topoImgFullscreen =
    viewChild<ElementRef<HTMLImageElement>>('topoImgFullscreen');
  protected readonly zoomContainerNormal = viewChild<
    ElementRef<HTMLDivElement>
  >('zoomContainerNormal');
  protected readonly fullscreenZoomContainer = viewChild<
    ElementRef<HTMLDivElement>
  >('fullscreenZoomContainer');
  private readonly routeOptions =
    viewChildren<ElementRef<HTMLButtonElement>>('routeOption');

  protected readonly isFullscreen = signal(false);
  protected readonly routeDropdownOpen = signal(false);
  protected readonly imageRatio = signal(1);
  private lastImageClickTime = 0;
  private lastTouchTime = 0;

  protected readonly zoomScale = linkedSignal({
    source: () => ({
      fs: this.isFullscreen(),
      img: this.topoImage(),
      name: this.topoName(),
    }),
    computation: () => 1,
  });

  protected readonly zoomPosition = linkedSignal({
    source: () => ({
      fs: this.isFullscreen(),
      img: this.topoImage(),
      name: this.topoName(),
    }),
    computation: () => ({ x: 0, y: 0 }),
  });

  protected readonly zoomPan = new ZoomPanController(
    this.zoomScale,
    this.zoomPosition,
    () => this.getViewerElements(),
    () => this.getMinScale(),
    () => this.getMaxScale(),
  );

  protected readonly selectedRouteInfo = computed(() => {
    const id = this.selectedRouteId();
    if (!id) return null;
    return (
      this.renderedRoutes().find(
        (r) => r.route_id === id || String(r.route_id) === String(id),
      ) || null
    );
  });

  protected readonly selectedRouteClimbed = computed(() =>
    isRouteClimbed(this.selectedRouteInfo()?.route),
  );

  protected readonly selectedFootRule = computed(() => {
    if (!this.isIndoor()) return null;
    const sel = this.selectedRouteInfo();
    if (!sel) return null;
    return resolveFootRule(sel.path, sel.route.generated_metadata);
  });

  protected readonly selectableRoutes = computed(() => {
    const routes = this.renderedRoutes();
    const drawn = routes
      .filter((tr) => tr.path && tr.path.points.length > 0)
      .sort((a, b) => a.number - b.number);
    const list = drawn.length > 0 ? drawn : routes;
    return list.map((tr) => ({ ...tr, climbed: isRouteClimbed(tr.route) }));
  });

  protected onRouteSelect(routeId: string | number | null): void {
    this.routeDropdownOpen.set(false);
    if (routeId !== null && routeId !== undefined) {
      this.hoveredRouteIdChange.emit(null);
      this.selectedRouteIdChange.emit(routeId);
    }
  }

  protected onFullscreenBackdropClick(): void {
    if (this.routeDropdownOpen()) {
      this.routeDropdownOpen.set(false);
      return;
    }
    this.toggleFullscreen(false);
  }

  constructor() {
    this.destroyRef.onDestroy(() => this.zoomPan.destroy());

    effect(() => {
      const routeId = this.selectedRouteId();
      this.hoveredRouteIdChange.emit(null);
      if (routeId && this.imageRatio() > 0) {
        queueMicrotask(() => this.centerOnRoute());
      }
    });

    effect(() => {
      if (this.isFullscreen() && this.selectedRouteId() === null) {
        this.ensureRouteSelected(true);
      }
    });

    effect(() => {
      if (!this.isBrowser || !this.routeDropdownOpen()) return;
      const options = this.routeOptions();
      const selectedId = this.selectedRouteId();
      if (selectedId === null || selectedId === undefined || !options.length) {
        return;
      }
      const selectedKey = String(selectedId);
      const match = options.find(
        (el) => el.nativeElement.dataset['routeId'] === selectedKey,
      );
      if (match) {
        requestAnimationFrame(() => {
          match.nativeElement.scrollIntoView({
            block: 'center',
            behavior: 'auto',
          });
        });
      }
    });
  }

  protected onWheel(event: Event): void {
    this.routeDropdownOpen.set(false);
    this.hoveredRouteIdChange.emit(null);
    this.zoomPan.onWheel(event);
    this.ensureRouteSelectedWhenZoomed();
  }

  protected onTouchStart(event: Event): void {
    this.routeDropdownOpen.set(false);
    this.lastTouchTime = Date.now();
    this.hoveredRouteIdChange.emit(null);
    this.zoomPan.onTouchStart(event);
  }

  protected onTouchMove(event: Event): void {
    this.lastTouchTime = Date.now();
    this.hoveredRouteIdChange.emit(null);
    this.zoomPan.onTouchMove(event);
    this.ensureRouteSelectedWhenZoomed();
  }

  protected onTouchEnd(): void {
    this.lastTouchTime = Date.now();
    this.hoveredRouteIdChange.emit(null);
    this.zoomPan.onTouchEnd();
  }

  protected onMouseDown(event: Event): void {
    this.routeDropdownOpen.set(false);
    if (event instanceof MouseEvent && event.button === 0) {
      event.preventDefault();
    }
    this.zoomPan.onMouseDown(event);
  }

  protected onMouseMove(event: Event): void {
    if (this.zoomPan.dragState.isDragging && this.zoomPan.dragState.hasMoved) {
      this.hoveredRouteIdChange.emit(null);
    }
    this.zoomPan.onMouseMove(event);
  }

  protected onMouseUp(): void {
    if (this.zoomPan.dragState.hasMoved) {
      this.hoveredRouteIdChange.emit(null);
    }
    this.zoomPan.onMouseUp();
  }

  protected onHoverRoute(routeId: string | number): void {
    if (
      this.zoomPan.dragState.isDragging ||
      this.zoomPan.wasRecentlyDragging() ||
      Date.now() - this.lastTouchTime < 1000
    ) {
      return;
    }
    const selId = this.selectedRouteId();
    if (
      selId !== null &&
      selId !== undefined &&
      (selId === routeId || String(selId) === String(routeId))
    ) {
      return;
    }
    this.hoveredRouteIdChange.emit(routeId);
  }

  protected onUnhoverRoute(): void {
    this.hoveredRouteIdChange.emit(null);
  }

  protected onImageLoad(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img.naturalWidth && img.naturalHeight) {
      const ratio = img.naturalWidth / img.naturalHeight;
      this.imageRatio.set(ratio);
      this.imageRatioChange.emit(ratio);
      if (this.selectedRouteId()) {
        queueMicrotask(() => this.centerOnRoute());
      }
    }
  }

  protected onPathClick(event: Event, route: TopoRouteWithRoute): void {
    event.stopPropagation();
    if (this.routeDropdownOpen()) {
      this.routeDropdownOpen.set(false);
    }
    if (this.zoomPan.wasRecentlyDragging()) return;
    this.hoveredRouteIdChange.emit(null);
    const isCurrent =
      this.selectedRouteId() === route.route_id ||
      String(this.selectedRouteId()) === String(route.route_id);
    const mustKeepSelection =
      this.requireRouteSelection() || this.isFullscreen();
    const next: string | number | null =
      isCurrent && !mustKeepSelection ? null : route.route_id;
    this.selectedRouteIdChange.emit(next);
  }

  protected onImageClick(): void {
    if (this.routeDropdownOpen()) {
      this.routeDropdownOpen.set(false);
      return;
    }
    if (this.zoomPan.wasRecentlyDragging()) return;
    this.hoveredRouteIdChange.emit(null);

    const now = Date.now();
    const isDoubleClick = now - this.lastImageClickTime < 350;
    this.lastImageClickTime = now;

    if (isDoubleClick) {
      this.lastImageClickTime = 0;
      this.handleBackgroundDblClick();
      return;
    }

    if (this.selectedRouteId() !== null) {
      if (this.requireRouteSelection() || this.isFullscreen()) {
        if (!this.isFullscreen()) this.toggleFullscreen(!!this.topoImage());
        return;
      }
      this.selectedRouteIdChange.emit(null);
      return;
    }

    if (!this.isFullscreen()) {
      this.toggleFullscreen(!!this.topoImage());
    }
  }

  protected onImageDblClick(): void {
    if (this.zoomPan.wasRecentlyDragging()) return;
    this.handleBackgroundDblClick();
  }

  private handleBackgroundDblClick(): void {
    this.hoveredRouteIdChange.emit(null);
    if (
      this.selectedRouteId() !== null &&
      !this.requireRouteSelection() &&
      !this.isFullscreen()
    ) {
      this.selectedRouteIdChange.emit(null);
    }
  }

  openFullscreen(): void {
    if (this.topoImage()) {
      this.toggleFullscreen(true);
    }
  }

  protected toggleFullscreen(value: boolean): void {
    this.routeDropdownOpen.set(false);
    this.hoveredRouteIdChange.emit(null);
    if (value) this.ensureRouteSelected(true);
    this.isFullscreen.set(value);
    if (!value) this.zoomPan.resetZoom();
  }

  protected onEscapeKey(event: Event): void {
    if (event.defaultPrevented) return;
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

    if (this.isFullscreen()) {
      if (this.routeDropdownOpen()) {
        this.routeDropdownOpen.set(false);
        return;
      }
      this.toggleFullscreen(false);
      return;
    }

    if (this.selectedRouteId() !== null && !this.requireRouteSelection()) {
      this.hoveredRouteIdChange.emit(null);
      this.selectedRouteIdChange.emit(null);
    }
  }

  private ensureRouteSelectedWhenZoomed(): void {
    if (
      this.requireRouteSelection() &&
      this.zoomScale() > 1 &&
      this.selectedRouteId() === null
    ) {
      this.ensureRouteSelected();
    }
  }

  private ensureRouteSelected(force = false): void {
    if (
      (!force && !this.requireRouteSelection()) ||
      !this.hasAccess() ||
      this.selectedRouteId() !== null
    ) {
      return;
    }
    const routes = this.renderedRoutes();
    const drawn = routes
      .filter((route) => route.path && route.path.points.length > 0)
      .sort((a, b) => a.number - b.number);
    const firstRoute = drawn[0] ?? routes[0];
    if (firstRoute) {
      this.selectedRouteIdChange.emit(firstRoute.route_id);
    }
  }

  protected selectPrevRoute(): void {
    this.routeDropdownOpen.set(false);
    this.navigateDrawnRoute(-1);
  }

  protected selectNextRoute(): void {
    this.routeDropdownOpen.set(false);
    this.navigateDrawnRoute(1);
  }

  private navigateDrawnRoute(step: number): void {
    this.hoveredRouteIdChange.emit(null);
    const currentId = this.selectedRouteId();
    const drawn = this.renderedRoutes()
      .filter((tr) => tr.path && tr.path.points.length > 0)
      .sort((a, b) => a.number - b.number);
    if (drawn.length === 0) return;
    if (!currentId) {
      const initialIdx = step > 0 ? 0 : drawn.length - 1;
      this.selectedRouteIdChange.emit(drawn[initialIdx].route_id);
      return;
    }
    const idx = drawn.findIndex(
      (r) =>
        r.route_id === currentId || String(r.route_id) === String(currentId),
    );
    if (idx === -1) {
      this.selectedRouteIdChange.emit(drawn[0].route_id);
      return;
    }
    const next = (idx + step + drawn.length) % drawn.length;
    this.selectedRouteIdChange.emit(drawn[next].route_id);
  }

  private centerOnRoute(): void {
    const els = this.getViewerElements();
    if (!els || !this.isBrowser) return;
    const { img: imgEl } = els;
    if (imgEl.naturalWidth === 0 || imgEl.offsetWidth === 0) return;
    const info = this.selectedRouteInfo();
    if (!info?.path || info.path.points.length === 0) return;
    const pts = info.path.points;
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));
    this.zoomPan.centerOnPoint(
      { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
      els,
    );
  }

  private getViewerElements() {
    const isFs = this.isFullscreen();
    const container = isFs
      ? this.fullscreenContainer()
      : this.scrollContainer();
    const zoomContainer = isFs
      ? this.fullscreenZoomContainer()
      : this.zoomContainerNormal();
    const img = isFs ? this.topoImgFullscreen() : this.topoImgNormal();
    if (!container || !zoomContainer || !img) return null;
    return {
      container: container.nativeElement,
      zoomContainer: zoomContainer.nativeElement,
      img: img.nativeElement,
    };
  }

  private getMinScale(): number {
    const elements = this.getViewerElements();
    if (!elements) return 0.1;

    const { container, img } = elements;
    return calculateViewerMinScale(
      container.clientWidth || container.offsetWidth,
      container.clientHeight || container.offsetHeight,
      img.offsetWidth || img.naturalWidth,
      img.offsetHeight || img.naturalHeight,
    );
  }

  private getMaxScale(): number {
    const elements = this.getViewerElements();
    if (!elements) return 10;

    const { container, img } = elements;
    return calculateViewerMaxScale(
      container.clientWidth || container.offsetWidth,
      container.clientHeight || container.offsetHeight,
      img.offsetWidth || img.naturalWidth,
      img.offsetHeight || img.naturalHeight,
      img.naturalWidth,
      img.naturalHeight,
    );
  }
}
