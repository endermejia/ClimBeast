import { PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { TuiHintDirective, TuiHintOverflow } from '@taiga-ui/core';

import { TranslateModule } from '@ngx-translate/core';
import { describe, it, expect, beforeEach } from 'vitest';

import { BreadcrumbsService } from '../../services/breadcrumbs.service';
import { SupabaseService } from '../../services/supabase.service';

import { BreadcrumbItem } from '../../models';

import { IS_BROWSER } from '../../app/is-browser';
import { MockSupabaseService } from '../../testing';
import { SectionHeaderComponent } from './section-header';

describe('SectionHeaderComponent', () => {
  const breadcrumbsSignal = signal<BreadcrumbItem[]>([]);

  beforeEach(async () => {
    breadcrumbsSignal.set([]);
    await TestBed.configureTestingModule({
      imports: [SectionHeaderComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        { provide: SupabaseService, useClass: MockSupabaseService },
        {
          provide: BreadcrumbsService,
          useValue: { slicedBreadcrumbs: breadcrumbsSignal },
        },
      ],
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(SectionHeaderComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should accept title input', () => {
    const fixture = TestBed.createComponent(SectionHeaderComponent);
    fixture.componentRef.setInput('title', 'Test Title');
    expect(fixture.componentInstance.title()).toBe('Test Title');
  });

  it('renders a dropdown button for breadcrumb items with multiple crag options', async () => {
    breadcrumbsSignal.set([
      { caption: 'areas', routerLink: ['/area'] },
      { caption: 'Chulilla', routerLink: ['/area', 'algarrobo'] },
      {
        caption: 'Oasis',
        routerLink: ['/area', 'algarrobo', 'oasis'],
        options: [
          {
            caption: 'Algarrobo',
            routerLink: ['/area', 'algarrobo', 'algarrobo'],
          },
          { caption: 'Oasis', routerLink: ['/area', 'algarrobo', 'oasis'] },
        ],
      },
    ]);

    const fixture = TestBed.createComponent(SectionHeaderComponent);
    fixture.componentRef.setInput('title', 'Paredes del pantano');
    fixture.detectChanges();
    await fixture.whenStable();

    const hostEl = fixture.nativeElement as HTMLElement;
    const dropdownBtn = hostEl.querySelector(
      'tui-breadcrumbs button[tuiLink]',
    ) as HTMLButtonElement | null;
    expect(dropdownBtn).not.toBeNull();
    expect(dropdownBtn?.textContent).toContain('Oasis');
  });

  it('uses horizontal-only gap and single-line truncation on the title heading', async () => {
    const fixture = TestBed.createComponent(SectionHeaderComponent);
    fixture.componentRef.setInput(
      'title',
      'Very Long Topo Name That Should Truncate On A Single Line',
    );
    fixture.detectChanges();
    await fixture.whenStable();

    const hostEl = fixture.nativeElement as HTMLElement;
    const h1 = hostEl.querySelector('h1');
    const titleSpan = h1?.querySelector('span');

    expect(h1?.classList.contains('gap-x-2')).toBe(true);
    expect(h1?.classList.contains('gap-2')).toBe(false);
    expect(h1?.classList.contains('min-w-0')).toBe(true);
    expect(titleSpan?.classList.contains('truncate')).toBe(true);
  });

  it('shows full title via tuiHintOverflow only when the title overflows its container', async () => {
    const fullTitle =
      'Very Long Topo Name That Should Truncate On A Single Line';
    const fixture = TestBed.createComponent(SectionHeaderComponent);
    fixture.componentRef.setInput('title', fullTitle);
    fixture.detectChanges();
    await fixture.whenStable();

    const titleDebugEl = fixture.debugElement.query(By.css('h1 > span'));
    expect(titleDebugEl).not.toBeNull();
    expect(titleDebugEl.injector.get(TuiHintOverflow)).toBeTruthy();

    const hintDirective = titleDebugEl.injector.get(TuiHintDirective);
    const spanEl = titleDebugEl.nativeElement as HTMLElement;

    Object.defineProperty(spanEl, 'scrollWidth', {
      configurable: true,
      value: 400,
    });
    Object.defineProperty(spanEl, 'clientWidth', {
      configurable: true,
      value: 200,
    });
    spanEl.dispatchEvent(new MouseEvent('mouseenter'));
    expect(hintDirective.content()).toBe(fullTitle);

    Object.defineProperty(spanEl, 'scrollWidth', {
      configurable: true,
      value: 150,
    });
    Object.defineProperty(spanEl, 'clientWidth', {
      configurable: true,
      value: 200,
    });
    spanEl.dispatchEvent(new MouseEvent('mouseenter'));
    expect(hintDirective.content()).toBe('');
  });
});
