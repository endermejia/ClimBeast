import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { provideEventPlugins } from '@taiga-ui/event-plugins';

import { TranslateModule } from '@ngx-translate/core';
import { describe, expect, it, vi } from 'vitest';

import { OutdoorDataService } from '../../services/outdoor-data.service';
import { TopoImageCacheService } from '../../services/topo-image-cache.service';

import { IndoorTopoListItem } from '../../models';

import { IS_BROWSER } from '../../app/is-browser';

import { TopoCardComponent } from './topo-card';

function makeIndoorTopo(
  overrides: Partial<IndoorTopoListItem> = {},
): IndoorTopoListItem {
  return {
    id: 'topo-1',
    center_id: 'center-1',
    name: 'Fondo',
    image_url: '',
    climbing_kind: 'boulder',
    start_date: null,
    end_date: null,
    user_creator_id: null,
    legacy: false,
    created_at: '2026-01-01T00:00:00Z',
    photo: null,
    grades: {},
    total_routes: 10,
    own_ascents_count: 2,
    has_ai_holds: false,
    slug: 'topo-1',
    shade_afternoon: false,
    shade_change_hour: null,
    shade_morning: false,
    wall_angle_degrees: null,
    ...overrides,
  };
}

describe('TopoCardComponent', () => {
  async function setup(topo: IndoorTopoListItem) {
    await TestBed.configureTestingModule({
      imports: [TopoCardComponent, TranslateModule.forRoot()],
      providers: [
        provideEventPlugins(),
        { provide: IS_BROWSER, useValue: true },
        {
          provide: OutdoorDataService,
          useValue: { topoPhotoVersion: signal(0) },
        },
        {
          provide: TopoImageCacheService,
          useValue: {
            resolve: vi.fn().mockResolvedValue(null),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(TopoCardComponent);
    fixture.componentRef.setInput('topo', topo);
    fixture.componentRef.setInput('isIndoor', true);
    fixture.componentRef.setInput('totalRoutes', topo.total_routes);
    fixture.componentRef.setInput(
      'pendingRoutes',
      topo.total_routes - topo.own_ascents_count,
    );
    fixture.detectChanges();
    return fixture;
  }

  it('renders the AI sparkles icon next to the topo name when has_ai_holds is true', async () => {
    const fixture = await setup(makeIndoorTopo({ has_ai_holds: true }));
    const el = fixture.nativeElement as HTMLElement;
    const header = el.querySelector('header');
    expect(header?.querySelector('[data-ai-badge]')).not.toBeNull();
  });

  it('hides the AI sparkles icon when has_ai_holds is false', async () => {
    const fixture = await setup(makeIndoorTopo({ has_ai_holds: false }));
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-ai-badge]')).toBeNull();
  });

  it('emits selected when the card button is clicked', async () => {
    const fixture = await setup(makeIndoorTopo());
    const spy = vi.fn();
    fixture.componentInstance.selected.subscribe(spy);
    const button = (fixture.nativeElement as HTMLElement).querySelector(
      'button',
    );
    button?.click();
    expect(spy).toHaveBeenCalledOnce();
  });
});
