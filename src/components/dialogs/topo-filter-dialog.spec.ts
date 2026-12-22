import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { provideTaiga, TUI_DARK_MODE } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  TopoFilterDialogComponent,
  TopoFilterDialogData,
} from './topo-filter-dialog';

describe('TopoFilterDialogComponent', () => {
  let completeWith: ReturnType<typeof vi.fn>;

  async function setup(data: TopoFilterDialogData) {
    completeWith = vi.fn();

    await TestBed.configureTestingModule({
      imports: [TopoFilterDialogComponent, TranslateModule.forRoot()],
      providers: [
        provideTaiga(),
        { provide: TUI_DARK_MODE, useValue: signal(false) },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: { data, completeWith },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(TopoFilterDialogComponent);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders shared grade range selector, moves range in indoor mode, and hides height range', async () => {
    const fixture = await setup({
      mode: 'indoor',
      gradeRange: [1, 8],
      movesRange: [2, 12],
      maxPossibleMoves: 20,
      showClimbed: true,
    });

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('form.lw-form-sheet')).not.toBeNull();
    expect(el.querySelector('app-grade-range-selector')).not.toBeNull();
    expect(el.querySelector('#topo-grade-range')).not.toBeNull();
    expect(
      el.querySelectorAll('app-grade-range-selector app-grade [tuiBadge]')
        .length,
    ).toBe(2);
    expect(el.querySelector('#topo-moves-range')).not.toBeNull();
    expect(el.querySelector('#topo-height-range')).toBeNull();
  });

  it('renders height range in outdoor mode and hides moves range', async () => {
    const fixture = await setup({
      mode: 'outdoor',
      gradeRange: [1, 8],
      heightRange: [10, 35],
      maxPossibleHeight: 40,
      showClimbed: true,
    });

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('#topo-height-range')).not.toBeNull();
    expect(el.querySelector('#topo-moves-range')).toBeNull();
  });

  it('clears indoor filters when clicking clear button', async () => {
    const fixture = await setup({
      mode: 'indoor',
      gradeRange: [2, 6],
      movesRange: [3, 10],
      maxPossibleMoves: 15,
      showClimbed: false,
    });

    const clearBtn = (
      fixture.nativeElement as HTMLElement
    ).querySelector<HTMLButtonElement>(
      '.lw-form-sheet-footer button[type="button"]',
    );

    expect(clearBtn).not.toBeNull();
    clearBtn!.click();
    fixture.detectChanges();

    expect(completeWith).toHaveBeenCalledWith(
      expect.objectContaining({
        movesRange: [0, 100],
        heightRange: undefined,
        showClimbed: true,
        cleared: true,
      }),
    );
  });

  it('applies indoor filters when submitting the form', async () => {
    const fixture = await setup({
      mode: 'indoor',
      gradeRange: [2, 6],
      movesRange: [3, 10],
      maxPossibleMoves: 15,
      showClimbed: false,
    });

    const form = (
      fixture.nativeElement as HTMLElement
    ).querySelector<HTMLFormElement>('form.lw-form-sheet');

    expect(form).not.toBeNull();
    form!.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();

    expect(completeWith).toHaveBeenCalledWith({
      gradeRange: [2, 6],
      movesRange: [3, 10],
      heightRange: undefined,
      showClimbed: false,
    });
  });

  it('applies outdoor filters with height range when submitting the form', async () => {
    const fixture = await setup({
      mode: 'outdoor',
      gradeRange: [2, 6],
      heightRange: [12, 30],
      maxPossibleHeight: 45,
      showClimbed: false,
    });

    const form = (
      fixture.nativeElement as HTMLElement
    ).querySelector<HTMLFormElement>('form.lw-form-sheet');

    expect(form).not.toBeNull();
    form!.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();

    expect(completeWith).toHaveBeenCalledWith({
      gradeRange: [2, 6],
      movesRange: undefined,
      heightRange: [12, 30],
      showClimbed: false,
    });
  });

  it('clears outdoor filters when clicking clear button', async () => {
    const fixture = await setup({
      mode: 'outdoor',
      gradeRange: [2, 6],
      heightRange: [12, 30],
      maxPossibleHeight: 45,
      showClimbed: false,
    });

    const clearBtn = (
      fixture.nativeElement as HTMLElement
    ).querySelector<HTMLButtonElement>(
      '.lw-form-sheet-footer button[type="button"]',
    );

    expect(clearBtn).not.toBeNull();
    clearBtn!.click();
    fixture.detectChanges();

    expect(completeWith).toHaveBeenCalledWith(
      expect.objectContaining({
        movesRange: undefined,
        heightRange: [0, 1000],
        showClimbed: true,
        cleared: true,
      }),
    );
  });
});
