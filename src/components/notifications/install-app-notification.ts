import { Component, inject } from '@angular/core';

import { TuiButton, TuiDialogContext } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';

import { TranslatePipe } from '@ngx-translate/core';

import { PwaInstallService } from '../../services/pwa-install.service';

@Component({
  selector: 'app-install-app-notification',
  imports: [TranslatePipe, TuiButton],
  template: `
    <div class="flex flex-col gap-3 max-w-full">
      <p class="text-xs sm:text-sm leading-relaxed m-0 break-words">
        {{ 'pwa.install.message' | translate }}
      </p>

      @if (platform() === 'ios') {
        <p class="text-xs leading-relaxed m-0 opacity-70">
          {{ 'pwa.install.iosSteps' | translate }}
        </p>
      } @else if (platform() === 'safari') {
        <p class="text-xs leading-relaxed m-0 opacity-70">
          {{ 'pwa.install.safariSteps' | translate }}
        </p>
      }

      <div class="flex flex-wrap items-center gap-2">
        @if (canPrompt()) {
          <button
            tuiButton
            type="button"
            size="s"
            appearance="primary"
            (click.zoneless)="install()"
          >
            {{ 'pwa.install.action' | translate }}
          </button>
        }
        <button
          tuiButton
          type="button"
          size="s"
          appearance="flat"
          (click.zoneless)="dismiss()"
        >
          {{ 'pwa.install.dismiss' | translate }}
        </button>
      </div>
    </div>
  `,
})
export class InstallAppNotificationComponent {
  private readonly context =
    inject<TuiDialogContext<boolean>>(POLYMORPHEUS_CONTEXT);
  private readonly pwa = inject(PwaInstallService);

  protected readonly canPrompt = this.pwa.canPrompt;
  protected readonly platform = this.pwa.platform;

  private closed = false;

  protected async install(): Promise<void> {
    await this.pwa.promptInstall();
    this.close();
  }

  protected dismiss(): void {
    this.pwa.dismiss();
    this.close();
  }

  private close(): void {
    if (this.closed) return;
    this.closed = true;
    this.context.completeWith(true);
  }
}
