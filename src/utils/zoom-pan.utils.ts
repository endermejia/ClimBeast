import { WritableSignal } from '@angular/core';

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

export interface ZoomPanState {
  scale: WritableSignal<number>;
  translateX: WritableSignal<number>;
  translateY: WritableSignal<number>;
}

export interface ZoomPanConfig {
  minScale?: number;
  maxScale?: number;
  zoomSpeed?: number;
  moveThreshold?: number;
}

const DEFAULT_CONFIG: Required<ZoomPanConfig> = {
  minScale: 0.1,
  maxScale: 10,
  zoomSpeed: 0.15,
  moveThreshold: 8,
};

// ─────────────────────────────────────────────
// Wheel Zoom
// ─────────────────────────────────────────────

export function handleWheelZoom(
  event: Event,
  state: ZoomPanState,
  containerEl: HTMLElement,
  config: ZoomPanConfig = {},
  callbacks?: {
    afterZoom?: () => void;
  },
): void {
  const { minScale, maxScale } = { ...DEFAULT_CONFIG, ...config };
  const wheelEvent = event as WheelEvent;

  if (wheelEvent.cancelable) {
    wheelEvent.preventDefault();
  }

  const zoomFactor = 1.1; // 10% change per notch
  const direction = wheelEvent.deltaY > 0 ? -1 : 1;
  const factor = direction > 0 ? zoomFactor : 1 / zoomFactor;

  const newScale = Math.min(
    Math.max(minScale, state.scale() * factor),
    maxScale,
  );

  if (newScale === state.scale()) return;

  const area = containerEl.parentElement as HTMLElement;
  if (!area) return;

  const containerRect = area.getBoundingClientRect();
  const restingLeft = containerEl.offsetLeft;
  const restingTop = containerEl.offsetTop;

  const oldScale = state.scale();

  // Mouse position relative to the element's top-left at scale 1:
  const mouseRelX =
    (wheelEvent.clientX -
      containerRect.left -
      restingLeft -
      state.translateX()) /
    oldScale;
  const mouseRelY =
    (wheelEvent.clientY - containerRect.top - restingTop - state.translateY()) /
    oldScale;

  state.scale.set(newScale);

  // New translation to keep the same point under the mouse:
  state.translateX.set(state.translateX() - mouseRelX * (newScale - oldScale));
  state.translateY.set(state.translateY() - mouseRelY * (newScale - oldScale));

  callbacks?.afterZoom?.();
}

// ─────────────────────────────────────────────
// Constrain Translation
// ─────────────────────────────────────────────

export function constrainTranslation(
  state: ZoomPanState,
  elements: { area: HTMLElement; container: HTMLElement },
  contentWidth: number,
  contentHeight: number,
): void {
  const scale = state.scale();
  const { area: areaEl, container: containerEl } = elements;

  const restingLeft = containerEl?.offsetLeft ?? 0;
  const restingTop = containerEl?.offsetTop ?? 0;

  const areaRect = areaEl.getBoundingClientRect();
  const scaledWidth = contentWidth * scale;
  const scaledHeight = contentHeight * scale;

  // Horizontal constraint
  if (scaledWidth > areaRect.width) {
    const minX = -restingLeft - (scaledWidth - areaRect.width);
    const maxX = -restingLeft;
    state.translateX.update((x) => Math.min(maxX, Math.max(x, minX)));
  } else {
    // If smaller than area, center it
    state.translateX.set((areaRect.width - scaledWidth) / 2 - restingLeft);
  }

  // Vertical constraint
  if (scaledHeight > areaRect.height) {
    const minY = -restingTop - (scaledHeight - areaRect.height);
    const maxY = -restingTop;
    state.translateY.update((y) => Math.min(maxY, Math.max(y, minY)));
  } else {
    // If smaller than area, center it
    state.translateY.set((areaRect.height - scaledHeight) / 2 - restingTop);
  }
}

// ─────────────────────────────────────────────
// Mouse Pan (editor style: mousedown -> mousemove -> mouseup)
// ─────────────────────────────────────────────

export function setupEditorMousePan(
  event: MouseEvent,
  state: ZoomPanState,
  config: ZoomPanConfig = {},
  callbacks?: {
    onNoMove?: (e: MouseEvent) => void;
    afterMove?: () => void;
  },
): void {
  if (event.button !== 0) return;

  const { moveThreshold } = { ...DEFAULT_CONFIG, ...config };

  const startX = event.clientX;
  const startY = event.clientY;
  const initialTx = state.translateX();
  const initialTy = state.translateY();
  let hasMoved = false;
  // Store the original mousedown event to pass correct coordinates to onNoMove
  const mousedownEvent = event;

  const onMouseMove = (e: MouseEvent) => {
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (Math.abs(dx) > moveThreshold || Math.abs(dy) > moveThreshold) {
      hasMoved = true;
    }

    if (hasMoved) {
      state.translateX.set(initialTx + dx);
      state.translateY.set(initialTy + dy);
      callbacks?.afterMove?.();
    }
  };

  const onMouseUp = () => {
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);

    if (!hasMoved) {
      // Use mousedown event: it has the coordinates of where the user clicked
      callbacks?.onNoMove?.(mousedownEvent);
    }
  };

  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
}

// ─────────────────────────────────────────────
// Touch Pan & Pinch (editor style)
// ─────────────────────────────────────────────

export function setupEditorTouchPanPinch(
  event: Event,
  state: ZoomPanState,
  containerEl: HTMLElement,
  config: ZoomPanConfig = {},
  callbacks?: {
    afterMove?: () => void;
    isDraggingPoint?: () => boolean;
  },
): void {
  const { minScale, maxScale } = { ...DEFAULT_CONFIG, ...config };
  const touchEvent = event as TouchEvent;

  if (callbacks?.isDraggingPoint?.()) return;

  if (touchEvent.touches.length === 2) {
    // Pinch zoom
    const startDist = Math.hypot(
      touchEvent.touches[0].clientX - touchEvent.touches[1].clientX,
      touchEvent.touches[0].clientY - touchEvent.touches[1].clientY,
    );
    const startScale = state.scale();
    const centerX =
      (touchEvent.touches[0].clientX + touchEvent.touches[1].clientX) / 2;
    const centerY =
      (touchEvent.touches[0].clientY + touchEvent.touches[1].clientY) / 2;

    const area = containerEl.parentElement as HTMLElement;
    const containerRect = area?.getBoundingClientRect();
    const restingLeft = containerEl.offsetLeft;
    const restingTop = containerEl.offsetTop;

    const mouseRelX =
      (centerX -
        (containerRect?.left ?? 0) -
        restingLeft -
        state.translateX()) /
      startScale;
    const mouseRelY =
      (centerY - (containerRect?.top ?? 0) - restingTop - state.translateY()) /
      startScale;

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY,
      );
      const newScale = Math.min(
        Math.max(minScale, (dist / startDist) * startScale),
        maxScale,
      );

      state.scale.set(newScale);

      state.translateX.set(
        centerX -
          (containerRect?.left ?? 0) -
          restingLeft -
          mouseRelX * newScale,
      );
      state.translateY.set(
        centerY - (containerRect?.top ?? 0) - restingTop - mouseRelY * newScale,
      );

      callbacks?.afterMove?.();
    };

    const onTouchEnd = () => {
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };

    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
  } else if (touchEvent.touches.length === 1) {
    // Pan
    const startX = touchEvent.touches[0].clientX;
    const startY = touchEvent.touches[0].clientY;
    const initialTx = state.translateX();
    const initialTy = state.translateY();

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1 || callbacks?.isDraggingPoint?.()) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;

      state.translateX.set(initialTx + dx);
      state.translateY.set(initialTy + dy);

      callbacks?.afterMove?.();
    };

    const onTouchEnd = () => {
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };

    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
  }
}

// ─────────────────────────────────────────────
// Viewer-style zoom/pan (used by topo.ts)
// Converts between separate translateX/Y style and single zoomPosition object
// ─────────────────────────────────────────────

export interface ViewerZoomPanState {
  zoomScale: WritableSignal<number>;
  zoomPosition: WritableSignal<{ x: number; y: number }>;
}

export interface ViewerElements {
  container: HTMLElement;
  zoomContainer: HTMLElement;
  img: HTMLImageElement;
}

export function calculateViewerMinScale(
  containerWidth: number,
  containerHeight: number,
  imageWidth: number,
  imageHeight: number,
  floor = DEFAULT_CONFIG.minScale,
): number {
  if (
    containerWidth <= 0 ||
    containerHeight <= 0 ||
    imageWidth <= 0 ||
    imageHeight <= 0
  ) {
    return floor;
  }

  return Math.max(
    floor,
    Math.min(1, containerWidth / imageWidth, containerHeight / imageHeight),
  );
}

export function calculateViewerMaxScale(
  containerWidth: number,
  containerHeight: number,
  imageWidth: number,
  imageHeight: number,
  naturalWidth = 0,
  naturalHeight = 0,
  baseMaxScale = DEFAULT_CONFIG.maxScale,
  ceiling = 40,
): number {
  if (imageWidth <= 0 || imageHeight <= 0) {
    return baseMaxScale;
  }

  const heightFillScale =
    containerHeight > 0 ? (containerHeight / imageHeight) * 4 : baseMaxScale;
  const widthFillScale =
    containerWidth > 0 ? (containerWidth / imageWidth) * 4 : baseMaxScale;
  const nativeScaleX =
    naturalWidth > 0 ? (naturalWidth / imageWidth) * 4 : baseMaxScale;
  const nativeScaleY =
    naturalHeight > 0 ? (naturalHeight / imageHeight) * 4 : baseMaxScale;

  return Math.min(
    ceiling,
    Math.max(
      baseMaxScale,
      heightFillScale,
      widthFillScale,
      nativeScaleX,
      nativeScaleY,
    ),
  );
}

export function handleViewerWheelZoom(
  event: Event,
  state: ViewerZoomPanState,
  elements: ViewerElements,
  config: ZoomPanConfig = {},
): void {
  const { minScale, maxScale, zoomSpeed } = { ...DEFAULT_CONFIG, ...config };
  const wheelEvent = event as WheelEvent;

  if (wheelEvent.cancelable) {
    wheelEvent.preventDefault();
  }

  const factor = wheelEvent.deltaY > 0 ? 1 / (1 + zoomSpeed) : 1 + zoomSpeed;
  const newScale = Math.min(
    Math.max(minScale, state.zoomScale() * factor),
    maxScale,
  );

  if (newScale === state.zoomScale()) return;

  const { zoomContainer, container: area } = elements;

  // Key fix: Use the transform's current logical position,
  // and the mouse position RELATIVE to the top-left of the image at scale 1.
  const containerRect = area.getBoundingClientRect();
  const currentPos = state.zoomPosition();

  // The 'zoom-container' is centered in 'area' via flexbox.
  // Its logical (0,0) offset relative to the container is:
  const restingLeft = zoomContainer.offsetLeft;
  const restingTop = zoomContainer.offsetTop;

  const oldScale = state.zoomScale();

  // Mouse position relative to the element's top-left at scale 1:
  const mouseRelX =
    (wheelEvent.clientX - containerRect.left - restingLeft - currentPos.x) /
    oldScale;
  const mouseRelY =
    (wheelEvent.clientY - containerRect.top - restingTop - currentPos.y) /
    oldScale;

  state.zoomScale.set(newScale);

  // New logical position to keep the same point under the mouse:
  const newPos = {
    x: currentPos.x - mouseRelX * (newScale - oldScale),
    y: currentPos.y - mouseRelY * (newScale - oldScale),
  };

  const constrained = calculateConstrainedPosition(newPos, newScale, elements);
  state.zoomPosition.set(constrained);
}

export interface ViewerDragState {
  isDragging: boolean;
  hasMoved: boolean;
  dragStartX: number;
  dragStartY: number;
  initialTx: number;
  initialTy: number;
  initialPinchDist: number;
  initialPinchScale: number;
  initialPinchCenter: { x: number; y: number };
  initialPinchRect: { left: number; top: number };
  initialMouseX: number;
  initialMouseY: number;
}

export function createViewerDragState(): ViewerDragState {
  return {
    isDragging: false,
    hasMoved: false,
    dragStartX: 0,
    dragStartY: 0,
    initialTx: 0,
    initialTy: 0,
    initialPinchDist: 0,
    initialPinchScale: 1,
    initialPinchCenter: { x: 0, y: 0 },
    initialPinchRect: { left: 0, top: 0 },
    initialMouseX: 0,
    initialMouseY: 0,
  };
}

export function handleViewerTouchStart(
  event: Event,
  state: ViewerZoomPanState,
  drag: ViewerDragState,
  elements: ViewerElements,
): void {
  const touchEvent = event as TouchEvent;

  if (touchEvent.touches.length === 1) {
    drag.isDragging = true;
    drag.hasMoved = false;
    drag.dragStartX = touchEvent.touches[0].clientX;
    drag.dragStartY = touchEvent.touches[0].clientY;
    drag.initialTx = state.zoomPosition().x;
    drag.initialTy = state.zoomPosition().y;
  } else if (touchEvent.touches.length === 2) {
    drag.isDragging = false;
    const getDistance = (t1: Touch, t2: Touch) =>
      Math.sqrt(
        Math.pow(t2.clientX - t1.clientX, 2) +
          Math.pow(t2.clientY - t1.clientY, 2),
      );

    const getCenter = (t1: Touch, t2: Touch) => ({
      x: (t1.clientX + t2.clientX) / 2,
      y: (t1.clientY + t2.clientY) / 2,
    });

    drag.initialPinchDist = getDistance(
      touchEvent.touches[0],
      touchEvent.touches[1],
    );
    drag.initialPinchScale = state.zoomScale();
    drag.initialPinchCenter = getCenter(
      touchEvent.touches[0],
      touchEvent.touches[1],
    );

    const { zoomContainer: container } = elements;

    const rect = container.getBoundingClientRect();
    drag.initialPinchRect = { left: rect.left, top: rect.top };

    const centerRelX = drag.initialPinchCenter.x - rect.left;
    const centerRelY = drag.initialPinchCenter.y - rect.top;
    drag.initialMouseX = centerRelX / drag.initialPinchScale;
    drag.initialMouseY = centerRelY / drag.initialPinchScale;
    drag.initialTx = state.zoomPosition().x;
    drag.initialTy = state.zoomPosition().y;
  }
}

export function handleViewerTouchMove(
  event: Event,
  state: ViewerZoomPanState,
  drag: ViewerDragState,
  elements: ViewerElements,
  config: ZoomPanConfig = {},
): void {
  const { minScale, maxScale, moveThreshold } = {
    ...DEFAULT_CONFIG,
    ...config,
  };
  const touchEvent = event as TouchEvent;

  if (touchEvent.touches.length === 1 && drag.isDragging) {
    const dx = touchEvent.touches[0].clientX - drag.dragStartX;
    const dy = touchEvent.touches[0].clientY - drag.dragStartY;

    if (Math.abs(dx) > moveThreshold || Math.abs(dy) > moveThreshold) {
      drag.hasMoved = true;
    }

    if (drag.hasMoved) {
      touchEvent.preventDefault();
      const newPos = {
        x: drag.initialTx + dx,
        y: drag.initialTy + dy,
      };

      const constrained = calculateConstrainedPosition(
        newPos,
        state.zoomScale(),
        elements,
      );

      state.zoomPosition.set(constrained);
    }
  } else if (touchEvent.touches.length === 2) {
    touchEvent.preventDefault();
    if (drag.initialPinchDist <= 0) return;

    const getDistance = (t1: Touch, t2: Touch) =>
      Math.sqrt(
        Math.pow(t2.clientX - t1.clientX, 2) +
          Math.pow(t2.clientY - t1.clientY, 2),
      );

    const dist = getDistance(touchEvent.touches[0], touchEvent.touches[1]);
    const newScale = Math.min(
      Math.max(
        minScale,
        (dist / drag.initialPinchDist) * drag.initialPinchScale,
      ),
      maxScale,
    );

    state.zoomScale.set(newScale);

    const newPos = {
      x:
        drag.initialPinchCenter.x -
        drag.initialPinchRect.left +
        drag.initialTx -
        drag.initialMouseX * newScale,
      y:
        drag.initialPinchCenter.y -
        drag.initialPinchRect.top +
        drag.initialTy -
        drag.initialMouseY * newScale,
    };

    const constrained = calculateConstrainedPosition(
      newPos,
      newScale,
      elements,
    );
    state.zoomPosition.set(constrained);
  }
}

/**
 * Pans the viewer to center on a specific normalized point (0-1).
 */
export function centerViewerOnPoint(
  state: ViewerZoomPanState,
  point: { x: number; y: number },
  elements: ViewerElements,
): void {
  const {
    container: containerEl,
    zoomContainer: zoomContainerEl,
    img: imgEl,
  } = elements;

  const containerRect = containerEl.getBoundingClientRect();
  const scale = state.zoomScale();

  // Dimensions at scale 1
  const baseW = imgEl.offsetWidth;
  const baseH = imgEl.offsetHeight;

  const restingLeft = zoomContainerEl.offsetLeft;
  const restingTop = zoomContainerEl.offsetTop;

  // New logical position to put 'point' at the center of 'containerEl'
  const targetX =
    containerRect.width / 2 - restingLeft - point.x * baseW * scale;
  const targetY =
    containerRect.height / 2 - restingTop - point.y * baseH * scale;

  const constrained = calculateConstrainedPosition(
    { x: targetX, y: targetY },
    scale,
    elements,
  );
  state.zoomPosition.set(constrained);
}

export function handleViewerMouseDown(
  event: MouseEvent,
  state: ViewerZoomPanState,
  drag: ViewerDragState,
): void {
  if (event.button !== 0) return;
  drag.isDragging = true;
  drag.hasMoved = false;
  drag.dragStartX = event.clientX;
  drag.dragStartY = event.clientY;
  drag.initialTx = state.zoomPosition().x;
  drag.initialTy = state.zoomPosition().y;
}

export function handleViewerMouseMove(
  event: MouseEvent,
  state: ViewerZoomPanState,
  drag: ViewerDragState,
  elements: ViewerElements,
  config: ZoomPanConfig = {},
): void {
  if (!drag.isDragging) return;
  const { moveThreshold } = { ...DEFAULT_CONFIG, ...config };

  const dx = event.clientX - drag.dragStartX;
  const dy = event.clientY - drag.dragStartY;

  if (Math.abs(dx) > moveThreshold || Math.abs(dy) > moveThreshold) {
    drag.hasMoved = true;
  }

  if (drag.hasMoved) {
    event.preventDefault();
    const newPos = {
      x: drag.initialTx + dx,
      y: drag.initialTy + dy,
    };

    const constrained = calculateConstrainedPosition(
      newPos,
      state.zoomScale(),
      elements,
    );

    state.zoomPosition.set(constrained);
  }
}

/**
 * Helper to calculate constrained position without updating state.
 */
export function calculateConstrainedPosition(
  pos: { x: number; y: number },
  scale: number,
  elements: ViewerElements,
): { x: number; y: number } {
  const {
    container: containerEl,
    zoomContainer: zoomContainerEl,
    img: imgEl,
  } = elements;

  const containerRect = containerEl.getBoundingClientRect();

  // Dimensions at scale 1
  const baseW = imgEl.offsetWidth;
  const baseH = imgEl.offsetHeight;

  const scaledW = baseW * scale;
  const scaledH = baseH * scale;

  let newX = pos.x;
  let newY = pos.y;

  const restingLeft = zoomContainerEl.offsetLeft;
  const restingTop = zoomContainerEl.offsetTop;

  // Horizontal constraint
  if (scaledW > containerRect.width) {
    const minX = -restingLeft - (scaledW - containerRect.width);
    const maxX = -restingLeft;
    newX = Math.max(minX, Math.min(newX, maxX));
  } else {
    // Center it relative to the container, accounting for its resting position
    newX = (containerRect.width - scaledW) / 2 - restingLeft;
  }

  // Vertical constraint
  if (scaledH > containerRect.height) {
    const minY = -restingTop - (scaledH - containerRect.height);
    const maxY = -restingTop;
    newY = Math.max(minY, Math.min(newY, maxY));
  } else {
    // Center it relative to the container, accounting for its resting position
    newY = (containerRect.height - scaledH) / 2 - restingTop;
  }

  return { x: newX, y: newY };
}

// ─────────────────────────────────────────────
// Shared Helpers
// ─────────────────────────────────────────────

export function resetZoomState(state: ZoomPanState): void {
  state.scale.set(1);
  state.translateX.set(0);
  state.translateY.set(0);
}

export function resetViewerZoomState(state: ViewerZoomPanState): void {
  state.zoomScale.set(1);
  state.zoomPosition.set({ x: 0, y: 0 });
}

export function attachWheelListener(
  areaEl: HTMLElement | undefined | null,
  handler: (e: Event) => void,
): () => void {
  if (areaEl) {
    areaEl.addEventListener('wheel', handler, { passive: false });
    return () => {
      areaEl.removeEventListener('wheel', handler);
    };
  }
  return () => undefined;
}
