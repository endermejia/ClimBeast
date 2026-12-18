import { TestBed } from '@angular/core/testing';

import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AscentsService } from '../../services/ascents.service';
import { IndoorService } from '../../services/indoor.service';
import { ToastService } from '../../services/toast.service';

import { GeneratedRouteValidationDialogComponent } from './generated-route-validation-dialog';

describe('GeneratedRouteValidationDialogComponent', () => {
  const completeWith = vi.fn();
  const submitRouteValidation = vi.fn().mockResolvedValue(undefined);

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [
        GeneratedRouteValidationDialogComponent,
        TranslateModule.forRoot(),
      ],
      providers: [
        { provide: IndoorService, useValue: { submitRouteValidation } },
        {
          provide: AscentsService,
          useValue: {
            ascentInfo: () => ({
              os: { icon: '@tui.eye', appearance: 'positive' },
              f: { icon: '@tui.zap', appearance: 'warning' },
              rp: { icon: '@tui.circle', appearance: 'negative' },
              attempt: { icon: '@tui.circle-dashed', appearance: 'neutral' },
            }),
          },
        },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn() },
        },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            completeWith,
            data: {
              routeId: 'route-1',
              topoId: 'topo-1',
              grade: 16,
              generatorVersion: 'v3',
              editRatio: 0,
            },
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(
      GeneratedRouteValidationDialogComponent,
    );
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    vi.clearAllMocks();
    submitRouteValidation.mockResolvedValue(undefined);
  });

  it('asks only for the grade, with the ascent-form selector and no hint text', async () => {
    const fixture = await setup();
    const el: HTMLElement = fixture.nativeElement;

    // Same selector pattern as the ascent form: minus, select, plus.
    expect(el.querySelector('#validationGrade')).not.toBeNull();
    expect(el.querySelector('tui-textfield')).not.toBeNull();
    // No feasibility question, no "leave it as is" description.
    expect(el.textContent).not.toContain('validation.feasibilityTitle');
    expect(el.textContent).not.toContain('validation.perceivedGradeHint');
  });

  it('offers onsight, flash, redpoint and attempt, with no plain "no"', async () => {
    const fixture = await setup();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelectorAll('app-button-ascent-type')).toHaveLength(4);
    expect(el.textContent).toContain('ascentTypes.os');
    expect(el.textContent).toContain('ascentTypes.f');
    expect(el.textContent).toContain('ascentTypes.rp');
    expect(el.textContent).toContain('ascentTypes.attempt');
    expect(el.textContent).not.toContain('validation.notSent');
  });

  it('submits only grade and result, attempt included', async () => {
    const fixture = await setup();
    const el: HTMLElement = fixture.nativeElement;
    const component = fixture.componentInstance as unknown as {
      perceivedGrade: { set: (grade: number) => void };
      sendStyle: { set: (style: string) => void };
      save: () => Promise<void>;
    };

    component.perceivedGrade.set(18);
    component.sendStyle.set('attempt');
    fixture.detectChanges();
    await component.save();

    expect(el).toBeTruthy();
    expect(submitRouteValidation).toHaveBeenCalledWith({
      routeId: 'route-1',
      topoId: 'topo-1',
      perceivedGrade: 18,
      sendStyle: 'attempt',
      generatorVersion: 'v3',
      editRatio: 0,
    });
    expect(completeWith).toHaveBeenCalledWith(true);
  });
});
