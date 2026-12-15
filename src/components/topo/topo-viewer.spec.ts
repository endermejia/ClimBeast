import { TestBed } from '@angular/core/testing';

import { TranslateModule } from '@ngx-translate/core';
import { describe, expect, it } from 'vitest';

import { IS_BROWSER } from '../../app/is-browser';

import { TopoViewerComponent } from './topo-viewer';

describe('TopoViewerComponent', () => {
  async function setup() {
    await TestBed.configureTestingModule({
      imports: [TopoViewerComponent, TranslateModule.forRoot()],
      providers: [{ provide: IS_BROWSER, useValue: true }],
    }).compileComponents();

    const fixture = TestBed.createComponent(TopoViewerComponent);
    return {
      fixture,
      comp: fixture.componentInstance,
      hostEl: fixture.nativeElement as HTMLElement,
    };
  }

  it('resets zoom scale and position when switching from a zoomed-out panoramic topo to another topo', async () => {
    const { fixture, comp, hostEl } = await setup();

    fixture.componentRef.setInput(
      'topoImage',
      'https://example.com/panoramic.webp',
    );
    fixture.componentRef.setInput('topoName', 'Panoramic Topo');
    fixture.detectChanges();

    // Simulate zoomed-out panoramic state (scale < 1 and non-zero centering offset)
    const internal = comp as unknown as {
      zoomScale: { set: (v: number) => void; (): number };
      zoomPosition: {
        set: (v: { x: number; y: number }) => void;
        (): { x: number; y: number };
      };
    };
    internal.zoomScale.set(0.35);
    internal.zoomPosition.set({ x: 800, y: 200 });
    fixture.detectChanges();

    const zoomContainer = hostEl.querySelector(
      '.zoom-container',
    ) as HTMLElement | null;
    expect(zoomContainer?.style.transform).toBe(
      'translate(800px, 200px) scale(0.35)',
    );

    // Switch to another non-panoramic topo
    fixture.componentRef.setInput(
      'topoImage',
      'https://example.com/normal.webp',
    );
    fixture.componentRef.setInput('topoName', 'Normal Topo');
    fixture.detectChanges();

    expect(internal.zoomScale()).toBe(1);
    expect(internal.zoomPosition()).toEqual({ x: 0, y: 0 });
    expect(zoomContainer?.style.transform).toBe('translate(0px, 0px) scale(1)');
  });

  it('resets zoom scale and position when topoName changes even if topoImage stays null', async () => {
    const { fixture, comp } = await setup();

    fixture.componentRef.setInput('topoImage', null);
    fixture.componentRef.setInput('topoName', 'Topo A');
    fixture.detectChanges();

    const internal = comp as unknown as {
      zoomScale: { set: (v: number) => void; (): number };
      zoomPosition: {
        set: (v: { x: number; y: number }) => void;
        (): { x: number; y: number };
      };
    };
    internal.zoomScale.set(2);
    internal.zoomPosition.set({ x: -120, y: -60 });
    fixture.detectChanges();

    fixture.componentRef.setInput('topoName', 'Topo B');
    fixture.detectChanges();

    expect(internal.zoomScale()).toBe(1);
    expect(internal.zoomPosition()).toEqual({ x: 0, y: 0 });
  });
});
