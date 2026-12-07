import { signal, WritableSignal } from '@angular/core';

import {
  centerViewerOnPoint,
  createViewerDragState,
  handleViewerMouseDown,
  handleViewerMouseMove,
  handleViewerTouchMove,
  handleViewerTouchStart,
  handleViewerWheelZoom,
  ViewerDragState,
  ViewerElements,
  ViewerZoomPanState,
} from './zoom-pan.utils';

export type ZoomPanElementsGetter = () => ViewerElements | null;

export class ZoomPanController {
  readonly dragState: ViewerDragState = createViewerDragState();
  readonly viewerState: ViewerZoomPanState;
  readonly isInteracting = signal(false);
  private lastDragEndTime = 0;
  private wheelIdleTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingMoveFrame: number | null = null;
  private pendingMoveTask: (() => void) | null = null;

  constructor(
    public readonly zoomScale: WritableSignal<number>,
    public readonly zoomPosition: WritableSignal<{ x: number; y: number }>,
    private readonly getElements: ZoomPanElementsGetter,
    private readonly getMinScale: () => number,
    private readonly getMaxScale?: () => number,
  ) {
    this.viewerState = {
      zoomScale: this.zoomScale,
      zoomPosition: this.zoomPosition,
    };
  }

  destroy(): void {
    this.cancelPendingMove();
    if (this.wheelIdleTimer !== null) {
      clearTimeout(this.wheelIdleTimer);
      this.wheelIdleTimer = null;
    }
  }

  resetZoom(): void {
    this.cancelPendingMove();
    this.isInteracting.set(false);
    this.zoomScale.set(1);
    this.zoomPosition.set({ x: 0, y: 0 });
    this.dragState.initialTx = 0;
    this.dragState.initialTy = 0;
  }

  onWheel(event: Event): void {
    const el = this.getElements();
    if (!el) return;
    this.isInteracting.set(true);
    if (this.wheelIdleTimer !== null) {
      clearTimeout(this.wheelIdleTimer);
    }
    this.wheelIdleTimer = setTimeout(() => {
      this.wheelIdleTimer = null;
      if (!this.dragState.isDragging) {
        this.isInteracting.set(false);
      }
    }, 120);
    handleViewerWheelZoom(event, this.viewerState, el, {
      minScale: this.getMinScale(),
      ...(this.getMaxScale ? { maxScale: this.getMaxScale() } : {}),
    });
  }

  onTouchStart(event: Event): void {
    const el = this.getElements();
    if (!el) return;
    this.isInteracting.set(true);
    handleViewerTouchStart(event, this.viewerState, this.dragState, el);
  }

  onTouchMove(event: Event): void {
    const touchEvent = event as TouchEvent;
    if (
      (touchEvent.touches.length === 2 || this.dragState.hasMoved) &&
      touchEvent.cancelable
    ) {
      touchEvent.preventDefault();
    }
    this.scheduleMove(() => {
      const el = this.getElements();
      if (!el) return;
      handleViewerTouchMove(event, this.viewerState, this.dragState, el, {
        minScale: this.getMinScale(),
        ...(this.getMaxScale ? { maxScale: this.getMaxScale() } : {}),
      });
    });
  }

  onTouchEnd(): void {
    this.cancelPendingMove();
    if (this.dragState.hasMoved) {
      this.lastDragEndTime = Date.now();
      this.dragState.hasMoved = false;
    }
    this.dragState.isDragging = false;
    this.isInteracting.set(false);
  }

  onMouseDown(event: Event): void {
    this.isInteracting.set(true);
    handleViewerMouseDown(
      event as MouseEvent,
      this.viewerState,
      this.dragState,
    );
  }

  onMouseMove(event: Event): void {
    if (!this.dragState.isDragging) return;
    this.scheduleMove(() => {
      const el = this.getElements();
      if (!el) return;
      handleViewerMouseMove(
        event as MouseEvent,
        this.viewerState,
        this.dragState,
        el,
      );
    });
  }

  onMouseUp(): void {
    this.cancelPendingMove();
    if (this.dragState.hasMoved) {
      this.lastDragEndTime = Date.now();
      this.dragState.hasMoved = false;
    }
    this.dragState.isDragging = false;
    this.isInteracting.set(false);
  }

  wasRecentlyDragging(cooldownMs = 300): boolean {
    return (
      this.dragState.hasMoved || Date.now() - this.lastDragEndTime < cooldownMs
    );
  }

  centerOnPoint(
    point: { x: number; y: number },
    elements?: ViewerElements | null,
  ): void {
    const el = elements || this.getElements();
    if (!el) return;
    centerViewerOnPoint(this.viewerState, point, el);
  }

  private scheduleMove(task: () => void): void {
    this.pendingMoveTask = task;
    if (this.pendingMoveFrame !== null) return;
    if (typeof requestAnimationFrame === 'undefined') {
      const fn = this.pendingMoveTask;
      this.pendingMoveTask = null;
      fn?.();
      return;
    }
    this.pendingMoveFrame = requestAnimationFrame(() => {
      this.pendingMoveFrame = null;
      const fn = this.pendingMoveTask;
      this.pendingMoveTask = null;
      fn?.();
    });
  }

  private cancelPendingMove(): void {
    this.pendingMoveTask = null;
    if (
      this.pendingMoveFrame !== null &&
      typeof cancelAnimationFrame !== 'undefined'
    ) {
      cancelAnimationFrame(this.pendingMoveFrame);
      this.pendingMoveFrame = null;
    }
  }
}
