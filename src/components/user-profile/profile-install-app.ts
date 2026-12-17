import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject } from '@angular/core';

import { TuiButton } from '@taiga-ui/core';

import { TranslatePipe } from '@ngx-translate/core';

import { PwaInstallService } from '../../services/pwa-install.service';

@Component({
  selector: 'app-profile-install-app',
  host: { class: 'contents' },
  imports: [NgOptimizedImage, TranslatePipe, TuiButton],
  template: `
    @if (visible()) {
      <section
        class="flex flex-col gap-3 pt-6 mt-2 border-t border-(--tui-border-normal)"
      >
        <h2 class="text-lg font-bold m-0 text-(--tui-text-primary)">
          {{ 'pwa.install.title' | translate }}
        </h2>

        <div
          class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="flex items-center gap-3 min-w-0">
            <img
              ngSrc="/logo/climbeast-small.svg"
              width="32"
              height="32"
              alt="ClimBeast"
              class="w-8 h-8 shrink-0"
            />
            <div class="flex flex-col gap-0.5 min-w-0">
              <span class="text-sm font-medium text-(--tui-text-primary)">
                {{ 'pwa.install.description' | translate }}
              </span>
              @if (platform() === 'ios') {
                <span class="text-xs text-(--tui-text-secondary) leading-snug">
                  {{ 'pwa.install.iosSteps' | translate }}
                </span>
              } @else if (platform() === 'safari') {
                <span class="text-xs text-(--tui-text-secondary) leading-snug">
                  {{ 'pwa.install.safariSteps' | translate }}
                </span>
              } @else if (!canPrompt()) {
                <span class="text-xs text-(--tui-text-secondary) leading-snug">
                  {{ 'pwa.install.chromiumSteps' | translate }}
                </span>
              }
            </div>
          </div>

          @if (canPrompt()) {
            <button
              tuiButton
              type="button"
              size="s"
              appearance="primary"
              iconStart="@tui.download"
              class="w-full sm:w-auto shrink-0"
              (click.zoneless)="install()"
            >
              {{ 'pwa.install.action' | translate }}
            </button>
          }
        </div>
      </section>
    }
  `,
})
export class ProfileInstallAppComponent {
  private readonly pwa = inject(PwaInstallService);

  protected readonly canPrompt = this.pwa.canPrompt;
  protected readonly platform = this.pwa.platform;
  protected readonly visible = computed(() => this.pwa.isAvailable());

  protected install(): void {
    void this.pwa.promptInstall();
  }
}
