import { Component, inject, viewChild } from '@angular/core';

import { TuiDialogContext } from '@taiga-ui/core';
import { injectContext } from '@taiga-ui/polymorpheus';

import { UnsavedChangesService } from '../../services/unsaved-changes.service';

import { ReportUserFormComponent } from '../forms/report-user-form';

import { ReportUserDialogData } from '../../models';

@Component({
  selector: 'app-report-user-dialog',
  imports: [ReportUserFormComponent],
  template: `
    <app-report-user-form
      #reportForm
      class="flex flex-col flex-1 min-h-0"
      [targetUser]="context.data"
      (submitted)="onSubmitted($event)"
      (cancelled)="onCancelled()"
    />
  `,
})
export class ReportUserDialogComponent {
  protected readonly context =
    injectContext<TuiDialogContext<boolean, ReportUserDialogData>>();
  private readonly unsavedChanges = inject(UnsavedChangesService);
  private readonly reportForm =
    viewChild<ReportUserFormComponent>('reportForm');

  private readonly unsavedGuard = this.unsavedChanges.register(
    () => this.reportForm()?.isDirty() ?? false,
    { dialogContext: this.context },
  );

  protected onSubmitted(success: boolean): void {
    this.unsavedGuard.markClean();
    this.context.completeWith(success);
  }

  protected async onCancelled(): Promise<void> {
    if (!(await this.unsavedGuard.confirmIfDirty())) return;
    this.unsavedGuard.markClean();
    this.context.completeWith(false);
  }
}
