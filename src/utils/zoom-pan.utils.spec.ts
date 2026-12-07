import { signal } from '@angular/core';

import { describe, expect, it, vi } from 'vitest';

import {
  calculateViewerMaxScale,
  calculateViewerMinScale,
  createViewerDragState,
  handleViewerTouchMove,
  handleViewerTouchStart,
  ViewerElements,
} from './zoom-pan.utils';

describe('calculateViewerMinScale', () => {
  it('keeps a wide image from shrinking below the viewer width', () => {
    expect(calculateViewerMinScale(800, 600, 1600, 1200)).toBe(0.5);
  });

  it('keeps an image at its current scale when it already fits', () => {
    expect(calculateViewerMinScale(800, 600, 400, 600)).toBe(1);
  });

  it('uses the minimum floor when dimensions are unavailable', () => {
    expect(calculateViewerMinScale(0, 600, 1600, 1200)).toBe(0.1);
  });
});

describe('calculateViewerMaxScale', () => {
  it('increases max scale for wide panoramic images in mobile fullscreen', () => {
    // 390x750 mobile screen, panoramic image rendered at 390x65 (natural 4800x800)
    const maxScale = calculateViewerMaxScale(390, 750, 390, 65, 4800, 800);
    expect(maxScale).toBe(40);
  });

  it('keeps at least the default base max scale for standard images', () => {
    expect(calculateViewerMaxScale(800, 600, 800, 600, 800, 600)).toBe(10);
  });
});

describe('handleViewerTouchMove', () => {
  const createTouchEvent = (
    points: { clientX: number; clientY: number }[],
  ): TouchEvent =>
    ({
      touches: points,
      preventDefault: vi.fn(),
    }) as unknown as TouchEvent;

  const createElements = (opts: {
    containerW: number;
    containerH: number;
    imgW: number;
    imgH: number;
    offsetLeft: number;
    offsetTop: number;
  }): ViewerElements => ({
    container: {
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: opts.containerW,
        height: opts.containerH,
      }),
    } as unknown as HTMLElement,
    zoomContainer: {
      offsetLeft: opts.offsetLeft,
      offsetTop: opts.offsetTop,
      getBoundingClientRect: () => ({
        left: opts.offsetLeft,
        top: opts.offsetTop,
        width: opts.imgW,
        height: opts.imgH,
      }),
    } as unknown as HTMLElement,
    img: {
      offsetWidth: opts.imgW,
      offsetHeight: opts.imgH,
    } as unknown as HTMLImageElement,
  });

  it('centers a wide horizontal image at full width when pinching out to minScale', () => {
    // Mobile viewport: 400x400 container, horizontal image rendered at 800x400 (h-full)
    // Flex-centered zoomContainer has offsetLeft = (400 - 800) / 2 = -200
    const elements = createElements({
      containerW: 400,
      containerH: 400,
      imgW: 800,
      imgH: 400,
      offsetLeft: -200,
      offsetTop: 0,
    });
    const minScale = calculateViewerMinScale(400, 400, 800, 400);
    expect(minScale).toBe(0.5);

    const state = {
      zoomScale: signal(1),
      zoomPosition: signal({ x: 0, y: 0 }),
    };
    const drag = createViewerDragState();

    handleViewerTouchStart(
      createTouchEvent([
        { clientX: 100, clientY: 200 },
        { clientX: 300, clientY: 200 },
      ]),
      state,
      drag,
      elements,
    );

    // Pinch way smaller than minScale
    handleViewerTouchMove(
      createTouchEvent([
        { clientX: 180, clientY: 200 },
        { clientX: 220, clientY: 200 },
      ]),
      state,
      drag,
      elements,
      { minScale },
    );

    // Clamped to fit container width (800 * 0.5 = 400)
    expect(state.zoomScale()).toBe(0.5);
    // Must compensate negative offsetLeft (-200 -> x = +200 so left edge = 0)
    // and vertically center scaledHeight (200 in 400 -> y = 100)
    expect(state.zoomPosition()).toEqual({ x: 200, y: 100 });
  });

  it('centers a tall vertical image horizontally when pinching out to fit height', () => {
    // Fullscreen container: 400x600, tall image rendered at 400x1200 (w-full)
    // Flex-centered zoomContainer has offsetTop = (600 - 1200) / 2 = -300
    const elements = createElements({
      containerW: 400,
      containerH: 600,
      imgW: 400,
      imgH: 1200,
      offsetLeft: 0,
      offsetTop: -300,
    });
    const minScale = calculateViewerMinScale(400, 600, 400, 1200);
    expect(minScale).toBe(0.5);

    const state = {
      zoomScale: signal(1),
      zoomPosition: signal({ x: 0, y: 0 }),
    };
    const drag = createViewerDragState();

    handleViewerTouchStart(
      createTouchEvent([
        { clientX: 200, clientY: 100 },
        { clientX: 200, clientY: 500 },
      ]),
      state,
      drag,
      elements,
    );

    handleViewerTouchMove(
      createTouchEvent([
        { clientX: 200, clientY: 280 },
        { clientX: 200, clientY: 320 },
      ]),
      state,
      drag,
      elements,
      { minScale },
    );

    expect(state.zoomScale()).toBe(0.5);
    // Horizontally centered (200 in 400 -> x = 100), vertically fills container (y = +300 so top edge = 0)
    expect(state.zoomPosition()).toEqual({ x: 100, y: 300 });
  });
});
