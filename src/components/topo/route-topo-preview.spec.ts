import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { TranslateModule } from '@ngx-translate/core';
import { describe, expect, it } from 'vitest';

import type { RouteBasicWithOwnData, TopoPath } from '../../models';

import { RouteTopoPreviewComponent } from './route-topo-preview';
import { RouteTopoPreviewsComponent } from './route-topo-previews';

describe('RouteTopoPreviewComponent', () => {
  const mockRoute: RouteBasicWithOwnData = {
    id: 42,
    name: 'Via Test',
    slug: 'via-test',
    grade: 21,
    climbing_kind: 'sport',
  };

  const mockPath: TopoPath = {
    type: 'line',
    points: [
      { x: 0.72, y: 0.85 },
      { x: 0.74, y: 0.55 },
      { x: 0.73, y: 0.25 },
    ],
  };

  it('renders a non-movable clickable link to the topo with zoomed transform centered on the route path', async () => {
    await TestBed.configureTestingModule({
      imports: [RouteTopoPreviewComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(RouteTopoPreviewComponent);
    fixture.componentRef.setInput('imageUrl', 'https://example.com/topo.webp');
    fixture.componentRef.setInput('topoName', 'Paredes del Pantano');
    fixture.componentRef.setInput('topoId', 90);
    fixture.componentRef.setInput('link', [
      '/area',
      'algarrobo',
      'oasis',
      'topo',
      90,
    ]);
    fixture.componentRef.setInput('queryParams', { route: 42 });
    fixture.componentRef.setInput('route', mockRoute);
    fixture.componentRef.setInput('path', mockPath);
    fixture.detectChanges();
    await fixture.whenStable();

    const hostEl = fixture.nativeElement as HTMLElement;
    const anchor = hostEl.querySelector('a') as HTMLAnchorElement | null;
    expect(anchor).not.toBeNull();
    expect(anchor?.getAttribute('href')).toBe(
      '/area/algarrobo/oasis/topo/90?route=42',
    );

    const chip = hostEl.querySelector('app-topo-chip');
    expect(chip).not.toBeNull();
    expect(chip?.textContent).toContain('Paredes del Pantano');

    const img = hostEl.querySelector('img') as HTMLImageElement | null;
    expect(img).not.toBeNull();
    expect(img?.getAttribute('draggable')).toBe('false');

    // Simulate panoramic image load (5:1 aspect ratio)
    Object.defineProperty(img, 'naturalWidth', { value: 5000 });
    Object.defineProperty(img, 'naturalHeight', { value: 1000 });
    img?.dispatchEvent(new Event('load'));
    fixture.detectChanges();

    const renderer = hostEl.querySelector('app-topo-route-renderer');
    expect(renderer).not.toBeNull();
    const polylines = hostEl.querySelectorAll('svg polyline');
    // Only the single route is rendered (hit + halo + stroke = 3 polylines for 1 route)
    expect(polylines.length).toBeGreaterThan(0);
    expect(polylines.length).toBeLessThanOrEqual(3);
    expect(hostEl.querySelector('[data-climbed-badge]')).toBeNull();
    expect(hostEl.querySelector('[data-climbed-glow]')).toBeNull();
  });

  it('renders a green climbed badge when the route has a sent own_ascent', async () => {
    await TestBed.configureTestingModule({
      imports: [RouteTopoPreviewComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(RouteTopoPreviewComponent);
    fixture.componentRef.setInput('imageUrl', 'https://example.com/topo.webp');
    fixture.componentRef.setInput('topoName', 'Paredes del Pantano');
    fixture.componentRef.setInput('topoId', 90);
    fixture.componentRef.setInput('link', ['/area', 'a', 'c', 'topo', 90]);
    fixture.componentRef.setInput('route', {
      ...mockRoute,
      own_ascent: { id: 1, type: 'rp' },
    });
    fixture.componentRef.setInput('path', mockPath);
    fixture.detectChanges();

    const img = (fixture.nativeElement as HTMLElement).querySelector(
      'img',
    ) as HTMLImageElement | null;
    img?.dispatchEvent(new Event('load'));
    fixture.detectChanges();

    const badge = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-climbed-badge]',
    );
    expect(badge).not.toBeNull();
    const glow = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-climbed-glow]',
    );
    expect(glow).not.toBeNull();
  });

  it('ignores stale project purple path.color for outdoor routes with an updated grade', async () => {
    await TestBed.configureTestingModule({
      imports: [RouteTopoPreviewComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(RouteTopoPreviewComponent);
    fixture.componentRef.setInput('imageUrl', 'https://example.com/topo.webp');
    fixture.componentRef.setInput('topoName', 'Paredes del Pantano');
    fixture.componentRef.setInput('topoId', 90);
    fixture.componentRef.setInput('link', ['/area', 'a', 'c', 'topo', 90]);
    fixture.componentRef.setInput('route', {
      ...mockRoute,
      grade: 27, // 7a -> orange
    });
    fixture.componentRef.setInput('path', {
      ...mockPath,
      color: '#cda4de',
    });
    fixture.detectChanges();

    const img = (fixture.nativeElement as HTMLElement).querySelector(
      'img',
    ) as HTMLImageElement | null;
    img?.dispatchEvent(new Event('load'));
    fixture.detectChanges();

    const polylines = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('svg polyline'),
    );
    const strokes = polylines.map((el) => el.getAttribute('stroke'));
    expect(strokes).toContain('var(--tui-status-warning)');
    expect(strokes).not.toContain('#cda4de');
  });

  it('renders nothing when imageUrl is null (e.g. no access)', async () => {
    await TestBed.configureTestingModule({
      imports: [RouteTopoPreviewComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(RouteTopoPreviewComponent);
    fixture.componentRef.setInput('imageUrl', null);
    fixture.componentRef.setInput('topoName', 'Secret Topo');
    fixture.componentRef.setInput('link', ['/area', 'a', 'c', 'topo', 1]);
    fixture.componentRef.setInput('route', mockRoute);
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('a'),
    ).toBeNull();
  });
});

describe('RouteTopoPreviewsComponent', () => {
  const mockRoute: RouteBasicWithOwnData = {
    id: 42,
    name: 'Via Test',
    slug: 'via-test',
    grade: 21,
    climbing_kind: 'sport',
  };

  it('renders custom carousel when route belongs to multiple topos', async () => {
    await TestBed.configureTestingModule({
      imports: [RouteTopoPreviewsComponent, TranslateModule.forRoot()],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(RouteTopoPreviewsComponent);
    fixture.componentRef.setInput('route', mockRoute);
    fixture.componentRef.setInput('previews', [
      {
        id: 1,
        name: 'Topo A',
        imageUrl: 'https://example.com/a.webp',
        link: ['/area', 'a', 'c', 'topo', 1],
      },
      {
        id: 2,
        name: 'Topo B',
        imageUrl: 'https://example.com/b.webp',
        link: ['/area', 'a', 'c', 'topo', 2],
      },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();

    const hostEl = fixture.nativeElement as HTMLElement;
    expect(hostEl.querySelector('app-custom-carousel')).not.toBeNull();
    expect(hostEl.querySelectorAll('app-route-topo-preview').length).toBe(2);
  });
});
