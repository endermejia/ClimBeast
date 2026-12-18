import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import {
  TuiButton,
  TuiDialogContext,
  TuiInput,
  TuiLabel,
} from '@taiga-ui/core';
import { TuiChevron, TuiDataListWrapper, TuiSelect } from '@taiga-ui/kit';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';

import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { IndoorService } from '../../services/indoor.service';
import { ToastService } from '../../services/toast.service';

import { ButtonAscentTypeComponent } from '../ascent/button-ascent-type';
import { GradeComponent } from '../ui/avatar-grade';

import {
  AscentTypes,
  ClimbingKind,
  ClimbingKinds,
  GRADE_NUMBER_TO_LABEL,
  SendStyle,
  VERTICAL_LIFE_GRADES,
} from '../../models';

import { AI_SELECTABLE_GRADES, handleErrorToast } from '../../utils';

export interface GeneratedRouteValidationData {
  routeId: string;
  topoId?: string | null;
  /** Grade the generator labelled the route with, preselected in the picker. */
  grade: number;
  climbingKind?: ClimbingKind | null;
  generatorVersion?: string | null;
  editRatio?: number | null;
}

/**
 * Second step after registering the chosen generated route. The only
 * feedback asked for is the grade it felt like: the gap between that grade
 * and the generated target grade is the calibration signal, and the route
 * is created with the grade indicated here. The result buttons mirror the
 * ascent form (onsight, flash, redpoint, attempt); there is no plain "no",
 * not sending is recorded as an attempt.
 */
@Component({
  selector: 'app-generated-route-validation-dialog',
  imports: [
    ButtonAscentTypeComponent,
    FormsModule,
    GradeComponent,
    TranslateModule,
    TuiButton,
    TuiChevron,
    TuiDataListWrapper,
    TuiInput,
    TuiLabel,
    TuiSelect,
  ],
  template: `
    <div class="flex flex-col gap-5 p-1">
      <!-- GRADE SELECTOR, same pattern as the ascent form -->
      <section class="grid gap-3">
        <span class="text-sm font-semibold opacity-70 px-1">{{
          'ascent.howWouldYouGrade' | translate
        }}</span>
        <div class="flex items-center gap-2 grow min-w-0">
          <button
            tuiIconButton
            type="button"
            size="m"
            appearance="secondary"
            iconStart="@tui.minus"
            class="shrink-0"
            [attr.aria-label]="'validation.gradeDown' | translate"
            (click)="changeGrade(-1)"
          >
            -
          </button>

          <ng-template #gradeOptionTpl let-grade>
            <app-grade [grade]="grade" [kind]="climbingKind" size="s" />
          </ng-template>

          <tui-textfield
            tuiChevron
            [stringify]="gradeStringify"
            [content]="gradeOptionTpl"
            tuiTextfieldSize="m"
            class="grow min-w-0"
          >
            <label tuiLabel for="validationGrade">{{
              'grade' | translate
            }}</label>
            <input
              tuiSelect
              id="validationGrade"
              [ngModel]="perceivedGrade()"
              (ngModelChange)="onGradeChange($event)"
              name="grade"
              autocomplete="off"
            />
            <tui-data-list-wrapper
              *tuiDropdown
              new
              [items]="gradeOptions"
              [itemContent]="gradeOptionTpl"
            ></tui-data-list-wrapper>
          </tui-textfield>

          <button
            tuiIconButton
            type="button"
            size="m"
            appearance="secondary"
            iconStart="@tui.plus"
            class="shrink-0"
            [attr.aria-label]="'validation.gradeUp' | translate"
            (click)="changeGrade(1)"
          >
            +
          </button>
        </div>
      </section>

      <!-- RESULT, same buttons as the ascent form -->
      <section class="grid gap-4">
        <span class="text-sm font-semibold opacity-70 px-1">{{
          'ascent.how' | translate
        }}</span>
        <div class="flex flex-wrap gap-2 items-center justify-around">
          @for (opt of typeOptions; track opt.id) {
            <div class="flex flex-col items-center gap-2">
              <app-button-ascent-type
                [type]="opt.id"
                size="l"
                [active]="sendStyle() === opt.id"
                (click)="sendStyle.set(opt.id)"
              />
              <button
                type="button"
                class="text-xs font-medium appearance-none bg-transparent border-none p-0"
                (click)="sendStyle.set(opt.id)"
              >
                {{ opt.translate | translate }}
              </button>
            </div>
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
          [disabled]="saving() || !sendStyle()"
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
  private readonly translate = inject(TranslateService);

  protected readonly typeOptions: { id: SendStyle; translate: string }[] = [
    { id: AscentTypes.OS, translate: 'ascentTypes.os' },
    { id: AscentTypes.F, translate: 'ascentTypes.f' },
    { id: AscentTypes.RP, translate: 'ascentTypes.rp' },
    { id: AscentTypes.ATTEMPT, translate: 'ascentTypes.attempt' },
  ];

  protected readonly climbingKind: ClimbingKind =
    this.context.data.climbingKind ?? ClimbingKinds.BOULDER;
  protected readonly gradeOptions: readonly number[] = AI_SELECTABLE_GRADES;

  protected readonly sendStyle = signal<SendStyle | null>(null);
  protected readonly perceivedGrade = signal<number>(
    this.snapToSelectableGrade(this.context.data.grade),
  );
  protected readonly saving = signal(false);

  protected readonly gradeStringify = (grade: number): string =>
    grade === 0
      ? this.translate.instant('project')
      : GRADE_NUMBER_TO_LABEL[grade as VERTICAL_LIFE_GRADES] || '';

  private snapToSelectableGrade(grade: number): number {
    const grades = AI_SELECTABLE_GRADES;
    return grades.reduce((closest, candidate) =>
      Math.abs(candidate - grade) < Math.abs(closest - grade)
        ? candidate
        : closest,
    );
  }

  protected changeGrade(delta: number): void {
    const grades = this.gradeOptions;
    const currentIndex = grades.indexOf(this.perceivedGrade());
    const nextIndex = currentIndex + delta;
    if (nextIndex >= 0 && nextIndex < grades.length) {
      this.perceivedGrade.set(grades[nextIndex]);
    }
  }

  protected onGradeChange(grade: number | null): void {
    if (grade !== null) {
      this.perceivedGrade.set(grade);
    }
  }

  protected skip(): void {
    this.context.completeWith(false);
  }

  protected async save(): Promise<void> {
    const sendStyle = this.sendStyle();
    if (!sendStyle || this.saving()) return;
    this.saving.set(true);
    try {
      await this.indoor.submitRouteValidation({
        routeId: this.context.data.routeId,
        topoId: this.context.data.topoId,
        perceivedGrade: this.perceivedGrade(),
        sendStyle,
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
