import { TestBed } from '@angular/core/testing';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it } from 'vitest';

import { ChartAscentsByStyleComponent } from './chart-ascents-by-style';

describe('ChartAscentsByStyleComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChartAscentsByStyleComponent, TranslateModule.forRoot()],
    }).compileComponents();
  });

  it('renders flex segments with explicit status background colors and no native progress elements', () => {
    const fixture = TestBed.createComponent(ChartAscentsByStyleComponent);
    fixture.componentRef.setInput('ascents', [
      { type: 'rp' },
      { type: 'rp' },
      { type: 'f' },
      { type: 'os' },
      { type: 'attempt' }, // excluded
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('progress').length).toBe(0);

    const rpBar = el.querySelector(
      '.bg-\\(--tui-status-negative\\).h-full',
    ) as HTMLElement | null;
    const flashBar = el.querySelector(
      '.bg-\\(--tui-status-warning\\).h-full',
    ) as HTMLElement | null;
    const osBar = el.querySelector(
      '.bg-\\(--tui-status-positive\\).h-full',
    ) as HTMLElement | null;

    expect(rpBar).not.toBeNull();
    expect(flashBar).not.toBeNull();
    expect(osBar).not.toBeNull();
    expect(rpBar?.style.width).toBe('50%');
    expect(flashBar?.style.width).toBe('25%');
    expect(osBar?.style.width).toBe('25%');
  });

  it('renders skeleton bar without native progress element when loading', () => {
    const fixture = TestBed.createComponent(ChartAscentsByStyleComponent);
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('progress').length).toBe(0);
    expect(el.querySelector('[aria-busy="true"]')).not.toBeNull();
  });
});
