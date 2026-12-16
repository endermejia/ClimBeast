import { TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { TopoRouteWithRoute } from '../../models';

import { TopoPathEditorSvgComponent } from './topo-path-editor-svg';
import { EditorPathEntry } from './topo-path-editor.utils';

function makeRouteRef(id: string | number): TopoRouteWithRoute {
  return {
    topo_id: 1,
    route_id: id,
    number: 1,
    path: null,
    route: {
      id,
      name: 'Test Route',
      slug: 'test-route',
      grade: 16,
      climbing_kind: 'boulder',
    },
  };
}

describe('TopoPathEditorSvgComponent', () => {
  async function setup(options: {
    isIndoor: boolean;
    entry: EditorPathEntry;
    pointsString?: string;
  }) {
    await TestBed.configureTestingModule({
      imports: [TopoPathEditorSvgComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(TopoPathEditorSvgComponent);
    const key = String(options.entry._ref.route_id);
    fixture.componentRef.setInput('viewBox', '0 0 1000 1000');
    fixture.componentRef.setInput('width', 1000);
    fixture.componentRef.setInput('height', 1000);
    fixture.componentRef.setInput('lineWidth', 5);
    fixture.componentRef.setInput('visiblePathsEntries', [
      [options.entry._ref.route_id, options.entry],
    ]);
    fixture.componentRef.setInput('selectedRouteId', null);
    fixture.componentRef.setInput('routeStyleMap', {
      [key]: { stroke: '#22c55e', opacity: 1, isDashed: false },
    });
    fixture.componentRef.setInput('routeStrokeWidthMap', { [key]: 0.005 });
    fixture.componentRef.setInput('pointsStringMap', {
      [key]: options.pointsString ?? '100,800 500,500 800,200',
    });
    fixture.componentRef.setInput('isIndoor', options.isIndoor);
    fixture.detectChanges();
    return fixture;
  }

  it('renders hold circles, move numbers, and circle-to-circle connectors for indoor traverses without connecting feet', async () => {
    const fixture = await setup({
      isIndoor: true,
      entry: {
        type: 'line',
        isTraverse: true,
        points: [
          { x: 0.1, y: 0.8, state: 'start' },
          { x: 0.2, y: 0.92, state: 'foot' },
          { x: 0.5, y: 0.5, state: 'neutral' },
          { x: 0.8, y: 0.2, state: 'top' },
        ],
        _ref: makeRouteRef('r-1'),
      },
    });

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('svg line[data-circle-connector]').length).toBe(
      2,
    );
    expect(
      el.querySelectorAll('svg circle[fill="rgba(0,0,0,0.05)"]').length,
    ).toBe(4);
    expect(el.querySelectorAll('svg polyline').length).toBe(0);
  });

  it('renders hold circles only (no connectors) for indoor boulders even if legacy type is line', async () => {
    const fixture = await setup({
      isIndoor: true,
      entry: {
        type: 'line',
        isTraverse: false,
        points: [
          { x: 0.2, y: 0.8, state: 'start' },
          { x: 0.5, y: 0.5, state: 'neutral' },
          { x: 0.7, y: 0.2, state: 'top' },
        ],
        _ref: makeRouteRef('r-2'),
      },
    });

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('svg line[data-circle-connector]').length).toBe(
      0,
    );
    expect(
      el.querySelectorAll('svg circle[fill="rgba(0,0,0,0.05)"]').length,
    ).toBe(3);
  });

  it('renders classic polyline without hold circles for outdoor routes', async () => {
    const fixture = await setup({
      isIndoor: false,
      entry: {
        type: 'line',
        isTraverse: false,
        points: [
          { x: 0.1, y: 0.8, state: 'start' },
          { x: 0.5, y: 0.5, state: 'neutral' },
          { x: 0.8, y: 0.2, state: 'top' },
        ],
        _ref: makeRouteRef(42),
      },
    });

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('svg polyline').length).toBeGreaterThan(0);
    expect(el.querySelectorAll('svg line[data-circle-connector]').length).toBe(
      0,
    );
  });
});
