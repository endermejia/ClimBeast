import { TestBed } from '@angular/core/testing';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IndoorService } from '../../services/indoor.service';
import { SupabaseService } from '../../services/supabase.service';

import { IS_BROWSER } from '../../app/is-browser';

import { RouteInfoHintComponent } from './route-info-hint';

describe('RouteInfoHintComponent', () => {
  let resolveQuery: (value: { data: unknown[]; error: null }) => void;

  beforeEach(async () => {
    const queryPromise = new Promise<{ data: unknown[]; error: null }>(
      (resolve) => {
        resolveQuery = resolve;
      },
    );

    await TestBed.configureTestingModule({
      imports: [RouteInfoHintComponent, TranslateModule.forRoot()],
      providers: [
        { provide: IS_BROWSER, useValue: false },
        {
          provide: SupabaseService,
          useValue: {
            whenReady: vi.fn().mockResolvedValue(undefined),
            getClient: vi.fn().mockResolvedValue({
              from: () => ({
                select: () => ({
                  eq: () => ({
                    order: () => queryPromise,
                  }),
                }),
              }),
            }),
          },
        },
        {
          provide: IndoorService,
          useValue: {
            getRouteAscents: vi.fn().mockResolvedValue([]),
          },
        },
      ],
    }).compileComponents();
  });

  it('sets data-hint-loading while fetching and switches to data-hint-ready after ascents load', async () => {
    const fixture = TestBed.createComponent(RouteInfoHintComponent);
    fixture.componentRef.setInput('routeId', 42);
    fixture.componentRef.setInput('grade', 15);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.hasAttribute('data-hint-loading')).toBe(true);
    expect(host.hasAttribute('data-hint-ready')).toBe(false);

    resolveQuery({
      data: [
        { id: 1, grade: 15, type: 'os', soft: false, hard: false },
        { id: 2, grade: 15, type: 'rp', soft: false, hard: false },
      ],
      error: null,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.hasAttribute('data-hint-loading')).toBe(false);
    expect(host.hasAttribute('data-hint-ready')).toBe(true);
    expect(host.querySelector('app-chart-ascents-by-style')).not.toBeNull();
  });
});
