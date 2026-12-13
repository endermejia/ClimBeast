import { inject, Injectable } from '@angular/core';

import { TuiDialogService } from '@taiga-ui/core';
import { TuiToastOptions, TuiToastService } from '@taiga-ui/kit';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';

import { TranslateService } from '@ngx-translate/core';

import { firstValueFrom, type Observable, Subject, takeUntil } from 'rxjs';

import { LoaderDialogComponent } from '../components/dialogs/loader-dialog';

import { UndoToastComponent } from '../components/ui/undo-toast';

import { ErrorLogService, ErrorSeverity } from './error-log.service';

@Injectable({
  providedIn: 'root',
})
export class ToastService {
  private readonly toast = inject(TuiToastService);
  private readonly dialogs = inject(TuiDialogService);
  private readonly translate = inject(TranslateService);
  private readonly errorLog = inject(ErrorLogService);
  private readonly activeMessages = new Set<string>();

  private async show(
    message: string,
    options?: Partial<TuiToastOptions<unknown>> | undefined,
    autoClose = 3000,
  ): Promise<void> {
    const appearance = options?.appearance ?? '';
    const translatedMessage = await firstValueFrom(this.translate.get(message));
    const activeKey = `${appearance}:${String(translatedMessage)}`;
    if (this.activeMessages.has(activeKey)) return;

    this.activeMessages.add(activeKey);
    try {
      await firstValueFrom(
        this.toast.open(translatedMessage, {
          autoClose,
          ...options,
        }),
        { defaultValue: undefined },
      );
    } finally {
      this.activeMessages.delete(activeKey);
    }
  }

  success(message: string): void {
    this.show(message, {
      appearance: 'positive',
      data: '@tui.check-circle',
    });
  }

  error(message: string): void {
    this.show(message, { appearance: 'negative', data: '@tui.circle-x' });
  }

  info(message: string): void {
    this.show(message, { appearance: 'info', data: '@tui.info' });
  }

  warning(message: string): void {
    this.show(message, { appearance: 'warning', data: '@tui.circle-alert' });
  }

  logError(
    error: unknown,
    severity: ErrorSeverity = 'error',
    context?: string,
  ): void {
    void this.errorLog.logError(error, severity, context);
  }

  showWithUndo(
    message: string,
    undoCallback: () => void,
    autoClose = 5000,
    onFinalizeCallback?: () => void,
  ): void {
    let undone = false;
    const wrappedUndo = () => {
      undone = true;
      undoCallback();
    };
    void firstValueFrom(
      this.toast.open(new PolymorpheusComponent(UndoToastComponent), {
        data: { message, undoCallback: wrappedUndo },
        autoClose,
        closable: false,
      }),
      { defaultValue: undefined },
    ).finally(() => {
      if (!undone && onFinalizeCallback) {
        onFinalizeCallback();
      }
    });
  }

  showLoader(message: string, progress$?: Observable<number>): Subject<void> {
    const close$ = new Subject<void>();
    const translatedMessage = this.translate.instant(message);

    void firstValueFrom(
      this.dialogs
        .open(new PolymorpheusComponent(LoaderDialogComponent), {
          data: progress$
            ? { message: translatedMessage, progress$ }
            : translatedMessage,
          dismissible: false,
          size: 's',
          closable: false,
        })
        .pipe(takeUntil(close$)),
      { defaultValue: undefined },
    );

    return close$;
  }
}
