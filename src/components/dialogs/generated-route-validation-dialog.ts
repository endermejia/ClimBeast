import { Component, inject, signal } from '@angular/core';

import { TuiButton, TuiDialogContext } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';

import { TranslateModule } from '@ngx-translate/core';

import { IndoorService } from '../../services/indoor.service';
import { ToastService } from '../../services/toast.service';

import {
  GRADE_NUMBER_TO_LABEL,
  RouteFeasibility,
  SendStyle,
  VERTICAL_LIFE_GRADES,
} from '../../models';

import { AI_SELECTABLE_GRADES, handleErrorToast } from '../../utils';

export interface GeneratedRouteValidationData {
  routeId: string;
  topoId?: string | null;
  /** Grade the generator labelled the route with, preselected as perceived. */
  grade: number;
  generatorVersion?: string | null;
  editRatio?: number | null;
}

/**
 * Second step after registering the chosen generated route: is it climbable,
 * what grade did it feel like, and was it sent (onsight, flash or redpoint)?
 * Three touches; sending creates the ascent directly. The vote is stored as
 * feedback and never changes the route grade on its own.
 */
@Component({
  selector: 'app-generated-route-validation-dialog',
  imports: [TuiButton, TranslateModule],
  template: `
    <div class="flex flex-col gap-5 p-1">
      <section class="flex flex-col gap-2">
        <p class="text-sm font-bold m-0">
          {{ 'validation.feasibilityTitle' | translate }}
        </p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          @for (option of feasibilityOptions; track option) {
            <button
              tuiButton
              type="button"
              size="m"
              [appearance]="feasibility() === option ? 'primary' : 'secondary'"
              (click)="feasibility.set(option)"
            >
              {{ 'validation.feasibility.' + option | translate }}
            </button>
          }
        </div>
      </section>

      <section class="flex flex-col gap-2">
        <p class="text-sm font-bold m-0">
          {{ 'validation.perceivedGradeTitle' | translate }}
        </p>
        <div class="flex items-center gap-3">
          <button
            tuiButton
            type="button"
            size="m"
            appearance="secondary"
            iconStart="@tui.minus"
            [attr.aria-label]="'validation.gradeDown' | translate"
            (click)="stepGrade(-1)"
          ></button>
          <span class="text-lg font-bold min-w-14 text-center">
            {{ gradeLabel() }}
          </span>
          <button
            tuiButton
            type="button"
            size="m"
            appearance="secondary"
            iconStart="@tui.plus"
            [attr.aria-label]="'validation.gradeUp' | translate"
            (click)="stepGrade(1)"
          ></button>
          <span class="text-xs opacity-70">
            {{ 'validation.perceivedGradeHint' | translate }}
          </span>
        </div>
      </section>

      <section class="flex flex-col gap-2">
        <p class="text-sm font-bold m-0">
          {{ 'validation.sentTitle' | translate }}
        </p>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            tuiButton
            type="button"
            size="m"
            [appearance]="sendStyle() === null ? 'primary' : 'secondary'"
            (click)="sendStyle.set(null)"
          >
            {{ 'validation.notSent' | translate }}
          </button>
          @for (style of sendStyles; track style) {
            <button
              tuiButton
              type="button"
              size="m"
              [appearance]="sendStyle() === style ? 'primary' : 'secondary'"
              (click)="sendStyle.set(style)"
            >
              {{ 'validation.sendStyle.' + style | translate }}
            </button>
          }
        </div>
      </section>

      <div class="flex items-center justify-end gap-2">
        <button
          tuiButton
          type="button"
          size="m"
          appearance="flat"
          [disabled]="saving()"
          (click)="skip()"
        >
          {{ 'validation.skip' | translate }}
        </button>
        <button
          tuiButton
          type="button"
          size="m"
          appearance="primary"
          [disabled]="saving() || !feasibility()"
          (click)="save()"
        >
          {{ 'validation.save' | translate }}
        </button>
      </div>
    </div>
  `,
})
export class GeneratedRouteValidationDialogComponent {
  private readonly context =
    inject<TuiDialogContext<boolean, GeneratedRouteValidationData>>(
      POLYMORPHEUS_CONTEXT,
    );
  private readonly indoor = inject(IndoorService);
  private readonly toast = inject(ToastService);

  protected readonly feasibilityOptions: RouteFeasibility[] = [
    'as_is',
    'other_beta',
    'one_move_fails',
    'not_feasible',
  ];
  protected readonly sendStyles: SendStyle[] = ['os', 'f', 'rp'];

  protected readonly feasibility = signal<RouteFeasibility | null>(null);
  protected readonly sendStyle = signal<SendStyle | null>(null);
  protected readonly perceivedGrade = signal<number>(this.context.data.grade);
  protected readonly saving = signal(false);

  protected gradeLabel(): string {
    return (
      GRADE_NUMBER_TO_LABEL[this.perceivedGrade() as VERTICAL_LIFE_GRADES] ??
      String(this.perceivedGrade())
    );
  }

  protected stepGrade(direction: 1 | -1): void {
    const grades = AI_SELECTABLE_GRADES;
    const current = this.perceivedGrade();
    const idx = grades.findIndex((g) => g >= current);
    const base = idx === -1 ? grades.length - 1 : idx;
    const next = Math.max(0, Math.min(grades.length - 1, base + direction));
    this.perceivedGrade.set(grades[next]);
  }

  protected skip(): void {
    this.context.completeWith(false);
  }

  protected async save(): Promise<void> {
    const feasibility = this.feasibility();
    if (!feasibility || this.saving()) return;
    this.saving.set(true);
    try {
      await this.indoor.submitRouteValidation({
        routeId: this.context.data.routeId,
        topoId: this.context.data.topoId,
        feasibility,
        perceivedGrade: this.perceivedGrade(),
        sendStyle: this.sendStyle(),
        generatorVersion: this.context.data.generatorVersion,
        editRatio: this.context.data.editRatio,
      });
      this.toast.success('validation.savedToast');
      this.context.completeWith(true);
    } catch (error) {
      console.error('[ValidationDialog] Failed saving validation', error);
      handleErrorToast(error, this.toast);
    } finally {
      this.saving.set(false);
    }
  }
}

export default GeneratedRouteValidationDialogComponent;
