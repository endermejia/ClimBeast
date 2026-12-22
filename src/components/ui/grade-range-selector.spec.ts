import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { provideTaiga, TUI_DARK_MODE, TuiRoot } from '@taiga-ui/core';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  ClimbingKind,
  ClimbingKinds,
  GRADE_NUMBER_TO_LABEL,
  VERTICAL_LIFE_GRADES,
} from '../../models';

import { AI_SELECTABLE_GRADES } from '../../utils';

import {
  DEFAULT_GRADE_RANGE_VALUES,
  GradeRangeSelectorComponent,
} from './grade-range-selector';

@Component({
  imports: [GradeRangeSelectorComponent, TuiRoot],
  template: `
    <tui-root>
      <app-grade-range-selector
        [grades]="grades()"
        [kind]="kind()"
        [compact]="compact()"
        [label]="label()"
        [showTicks]="showTicks()"
        [rangeId]="rangeId()"
        [(value)]="value"
      />
    </tui-root>
  `,
})
class TestHostComponent {
  grades = signal<readonly number[]>(DEFAULT_GRADE_RANGE_VALUES);
  value = signal<[number, number]>([0, DEFAULT_GRADE_RANGE_VALUES.length - 1]);
  kind = signal<ClimbingKind | null>(null);
  compact = signal(false);
  label = signal<string | null>(null);
  showTicks = signal(true);
  rangeId = signal('test-grade-range');
}

describe('GradeRangeSelectorComponent', () => {
  beforeEach(async () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }),
    });

    await TestBed.configureTestingModule({
      imports: [TestHostComponent, TranslateModule.forRoot()],
      providers: [
        provideTaiga(),
        { provide: TUI_DARK_MODE, useValue: signal(false) },
      ],
    }).compileComponents();
  });

  it('renders color-coded app-grade badges in standard mode with ticks', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const badges = el.querySelectorAll('app-grade [tuiBadge]');
    expect(badges.length).toBe(2);
    expect(badges[0].textContent?.trim()).toBe('3a');
    expect(badges[1].textContent?.trim()).toBe('9c');
    expect(badges[0].getAttribute('style')).toContain('background');
    expect(badges[1].getAttribute('style')).toContain('background');
    expect(el.querySelector('tui-range#test-grade-range')).not.toBeNull();
    expect(el.querySelectorAll('a[tuiLink]').length).toBeGreaterThan(2);
  });

  it('renders compact mode with label, arrow icon, and size-s badges', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.componentInstance.compact.set(true);
    fixture.componentInstance.label.set('Grade');
    fixture.componentInstance.showTicks.set(false);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Grade');
    const badges = el.querySelectorAll('app-grade [tuiBadge]');
    expect(badges.length).toBe(2);
    expect(badges[0].getAttribute('data-size')).toBe('s');
    expect(badges[1].getAttribute('data-size')).toBe('s');
    expect(el.querySelectorAll('a[tuiLink]').length).toBe(0);
  });

  it('supports custom grades subset and uppercase boulder labels', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    const host = fixture.componentInstance;
    host.grades.set(AI_SELECTABLE_GRADES);
    host.value.set([0, AI_SELECTABLE_GRADES.length - 1]);
    host.kind.set(ClimbingKinds.BOULDER);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const badges = el.querySelectorAll('app-grade [tuiBadge]');
    const firstExpected = (
      GRADE_NUMBER_TO_LABEL[AI_SELECTABLE_GRADES[0] as VERTICAL_LIFE_GRADES] ??
      ''
    ).toUpperCase();
    const lastExpected = (
      GRADE_NUMBER_TO_LABEL[
        AI_SELECTABLE_GRADES[
          AI_SELECTABLE_GRADES.length - 1
        ] as VERTICAL_LIFE_GRADES
      ] ?? ''
    ).toUpperCase();

    expect(badges[0].textContent?.trim()).toBe(firstExpected);
    expect(badges[1].textContent?.trim()).toBe(lastExpected);
  });

  it('updates value by moving the nearest thumb when clicking a tick', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    const host = fixture.componentInstance;
    host.value.set([2, DEFAULT_GRADE_RANGE_VALUES.length - 2]);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const ticks = Array.from(
      el.querySelectorAll<HTMLAnchorElement>('a[tuiLink]'),
    );
    expect(ticks.length).toBeGreaterThan(2);

    // Click second tick (closer to low thumb)
    ticks[1].click();
    fixture.detectChanges();
    const [loAfterLowClick, hiAfterLowClick] = host.value();
    expect(loAfterLowClick).toBeGreaterThan(2);
    expect(hiAfterLowClick).toBe(DEFAULT_GRADE_RANGE_VALUES.length - 2);

    // Click penultimate tick (closer to high thumb)
    ticks[ticks.length - 2].click();
    fixture.detectChanges();
    const [, hiAfterHighClick] = host.value();
    expect(hiAfterHighClick).toBeLessThan(
      DEFAULT_GRADE_RANGE_VALUES.length - 2,
    );
  });

  it('sanitizes inverted and out-of-bounds values', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    const host = fixture.componentInstance;
    host.value.set([999, -5]);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const badges = el.querySelectorAll('app-grade [tuiBadge]');
    expect(badges[0].textContent?.trim()).toBe('3a');
    expect(badges[1].textContent?.trim()).toBe('9c');
  });
});
