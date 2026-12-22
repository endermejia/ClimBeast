import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { provideTaiga, TUI_DARK_MODE } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AscentTypes, ORDERED_GRADE_VALUES } from '../../models';

import { FilterDialog, FilterDialogComponent } from './filter-dialog';

describe('FilterDialogComponent', () => {
  let completeWith: ReturnType<typeof vi.fn>;

  async function setup(data: FilterDialog) {
    completeWith = vi.fn();

    await TestBed.configureTestingModule({
      imports: [FilterDialogComponent, TranslateModule.forRoot()],
      providers: [
        provideTaiga(),
        { provide: TUI_DARK_MODE, useValue: signal(false) },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: { data, completeWith },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(FilterDialogComponent);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders lw-form-sheet layout with descriptive sections, grade range selector, and footer', async () => {
    const fixture = await setup({
      categories: [0],
      gradeRange: [0, 10],
      showCategories: true,
      showGradeRange: true,
      showShade: true,
    });

    const el: HTMLElement = fixture.nativeElement;
    const form = el.querySelector('form.lw-form-sheet');
    const body = form?.querySelector('tui-scrollbar.lw-form-sheet-body');
    const footer = form?.querySelector('.lw-form-sheet-footer');
    const buttons = footer?.querySelectorAll('button');
    const gradeSelector = el.querySelector('app-grade-range-selector');

    expect(form).not.toBeNull();
    expect(body).not.toBeNull();
    expect(footer).not.toBeNull();
    expect(gradeSelector).not.toBeNull();
    expect(gradeSelector?.querySelectorAll('app-grade [tuiBadge]').length).toBe(
      2,
    );
    expect(buttons?.length).toBe(2);
    expect(buttons?.[0].getAttribute('type')).toBe('button');
    expect(buttons?.[1].getAttribute('type')).toBe('submit');
    buttons?.forEach((button) => {
      expect(button.getAttribute('data-size')).toBe('m');
    });
  });

  it('completes with cleared filters when clicking clear button', async () => {
    const fixture = await setup({
      categories: [0, 1],
      gradeRange: [2, 8],
      showCategories: true,
      showGradeRange: true,
      showShade: true,
    });

    const el: HTMLElement = fixture.nativeElement;
    const clearBtn = el.querySelector<HTMLButtonElement>(
      '.lw-form-sheet-footer button[type="button"]',
    );

    expect(clearBtn).not.toBeNull();
    clearBtn!.click();
    fixture.detectChanges();

    expect(completeWith).toHaveBeenCalledWith(
      expect.objectContaining({
        categories: [],
        gradeRange: [0, ORDERED_GRADE_VALUES.length - 1],
        selectedShade: [],
        toposOnly: false,
      }),
    );
  });

  it('completes with current filters when submitting the form', async () => {
    const fixture = await setup({
      categories: [1],
      gradeRange: [3, 9],
      showCategories: true,
      showGradeRange: true,
      showShade: false,
    });

    const el: HTMLElement = fixture.nativeElement;
    const form = el.querySelector<HTMLFormElement>('form.lw-form-sheet');

    expect(form).not.toBeNull();
    form!.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();

    expect(completeWith).toHaveBeenCalledWith(
      expect.objectContaining({
        categories: [1],
        gradeRange: [3, 9],
      }),
    );
  });

  it('supports showClimbed switch submit and reset on clear', async () => {
    const fixture = await setup({
      categories: [],
      gradeRange: [0, 10],
      showCategories: false,
      showGradeRange: false,
      showShade: false,
      showClimbed: true,
      showClimbedValue: false,
    });

    const el: HTMLElement = fixture.nativeElement;
    const switchInput = el.querySelector<HTMLInputElement>(
      'input[formControlName="showClimbed"]',
    );
    expect(switchInput).not.toBeNull();
    expect(switchInput!.checked).toBe(false);

    const form = el.querySelector<HTMLFormElement>('form.lw-form-sheet');
    form!.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();

    expect(completeWith).toHaveBeenCalledWith(
      expect.objectContaining({
        showClimbed: true,
        showClimbedValue: false,
      }),
    );

    const clearBtn = el.querySelector<HTMLButtonElement>(
      '.lw-form-sheet-footer button[type="button"]',
    );
    clearBtn!.click();
    fixture.detectChanges();

    expect(completeWith).toHaveBeenLastCalledWith(
      expect.objectContaining({
        showClimbed: true,
        showClimbedValue: true,
      }),
    );
  });

  it('supports ascent-form-style ascent types toggle, submit, and reset on clear', async () => {
    const fixture = await setup({
      categories: [],
      ascentTypes: [AscentTypes.OS, AscentTypes.F],
      gradeRange: [0, 10],
      showCategories: false,
      showAscentTypes: true,
      showGradeRange: false,
      showShade: false,
    });

    const el: HTMLElement = fixture.nativeElement;
    const osBtn = el.querySelector<HTMLButtonElement>(
      'button[data-ascent-type="os"]',
    );
    const rpBtn = el.querySelector<HTMLButtonElement>(
      'button[data-ascent-type="rp"]',
    );
    expect(osBtn).not.toBeNull();
    expect(osBtn!.getAttribute('aria-pressed')).toBe('true');
    expect(osBtn!.getAttribute('data-appearance')).toBe('positive');
    expect(rpBtn!.getAttribute('aria-pressed')).toBe('false');

    // Toggle RP on and submit
    rpBtn!.click();
    fixture.detectChanges();
    expect(rpBtn!.getAttribute('aria-pressed')).toBe('true');
    expect(rpBtn!.getAttribute('data-appearance')).toBe('negative');

    const form = el.querySelector<HTMLFormElement>('form.lw-form-sheet');
    form!.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();

    expect(completeWith).toHaveBeenCalledWith(
      expect.objectContaining({
        showAscentTypes: true,
        ascentTypes: [AscentTypes.OS, AscentTypes.F, AscentTypes.RP],
      }),
    );

    const clearBtn = el.querySelector<HTMLButtonElement>(
      '.lw-form-sheet-footer button[type="button"]',
    );
    clearBtn!.click();
    fixture.detectChanges();

    expect(completeWith).toHaveBeenLastCalledWith(
      expect.objectContaining({
        showAscentTypes: true,
        ascentTypes: [],
      }),
    );
  });

  it('toggles categories and syncs shade with toposOnly', async () => {
    const fixture = await setup({
      categories: [],
      gradeRange: [0, 10],
      showCategories: true,
      showGradeRange: false,
      showShade: true,
      showToposOnly: true,
      toposOnly: false,
    });

    const el: HTMLElement = fixture.nativeElement;
    const boulderBtn = el.querySelector<HTMLButtonElement>(
      'button[data-category="1"]',
    );
    const morningShadeBtn = el.querySelector<HTMLButtonElement>(
      'button[data-shade="shade_morning"]',
    );
    const toposSwitch = el.querySelector<HTMLInputElement>(
      'input[formControlName="toposOnly"]',
    );

    boulderBtn!.click();
    morningShadeBtn!.click();
    fixture.detectChanges();

    expect(boulderBtn!.getAttribute('aria-pressed')).toBe('true');
    expect(morningShadeBtn!.getAttribute('aria-pressed')).toBe('true');
    expect(toposSwitch!.checked).toBe(true);

    const form = el.querySelector<HTMLFormElement>('form.lw-form-sheet');
    form!.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();

    expect(completeWith).toHaveBeenCalledWith(
      expect.objectContaining({
        categories: [1],
        selectedShade: ['shade_morning'],
        toposOnly: true,
      }),
    );
  });

  it('prevents disabling the last active environment button', async () => {
    const fixture = await setup({
      categories: [],
      gradeRange: [0, 10],
      showCategories: false,
      showGradeRange: false,
      showShade: false,
      showIndoorOutdoor: true,
      outdoor: true,
      indoor: true,
    });

    const el: HTMLElement = fixture.nativeElement;
    const outdoorBtn = el.querySelector<HTMLButtonElement>(
      'button[data-environment="outdoor"]',
    );
    const indoorBtn = el.querySelector<HTMLButtonElement>(
      'button[data-environment="indoor"]',
    );

    outdoorBtn!.click();
    fixture.detectChanges();

    expect(outdoorBtn!.getAttribute('aria-pressed')).toBe('false');
    expect(indoorBtn!.disabled).toBe(true);
  });
});
