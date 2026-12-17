import { Component, input, output } from '@angular/core';

import { TuiButton, TuiIcon } from '@taiga-ui/core';
import { TuiBadge } from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-profile-8a-section',
  imports: [TranslatePipe, TuiBadge, TuiButton, TuiIcon],
  template: `
    <div class="flex flex-col gap-3">
      <h2 class="text-lg font-bold m-0 text-(--tui-text-primary)">
        {{ 'toolsAndManagement' | translate }}
      </h2>

      <div class="flex flex-col divide-y divide-(--tui-border-normal)/60">
        @if (isPrivate()) {
          <div
            class="flex items-center justify-between gap-3 py-3.5 first:pt-1"
          >
            <div class="flex items-start gap-3 min-w-0">
              <tui-icon
                icon="@tui.users"
                size="s"
                class="mt-0.5 shrink-0 text-(--tui-text-secondary)"
              />
              <div class="flex flex-col gap-0.5 min-w-0">
                <span
                  class="text-sm font-semibold text-(--tui-text-primary) flex items-center gap-2"
                >
                  {{ 'followRequests' | translate }}
                  @if (pendingRequestsCount() > 0) {
                    <span tuiBadge appearance="accent" size="s">
                      {{ pendingRequestsCount() }}
                    </span>
                  }
                </span>
                <span class="text-xs text-(--tui-text-secondary) leading-snug">
                  {{ 'profile.accountActions.followRequestsHint' | translate }}
                </span>
              </div>
            </div>
            <button
              tuiButton
              appearance="primary"
              type="button"
              size="s"
              class="shrink-0"
              (click)="openFollowRequests.emit()"
            >
              {{ 'followRequests' | translate }}
            </button>
          </div>
        }

        <!-- View history -->
        <div class="flex items-center justify-between gap-3 py-3.5 first:pt-1">
          <div class="flex items-start gap-3 min-w-0">
            <tui-icon
              icon="@tui.receipt"
              size="s"
              class="mt-0.5 shrink-0 text-(--tui-text-secondary)"
            />
            <div class="flex flex-col gap-0.5 min-w-0">
              <span class="text-sm font-semibold text-(--tui-text-primary)">
                {{ 'purchaseHistory.view' | translate }}
              </span>
              <span class="text-xs text-(--tui-text-secondary) leading-snug">
                {{ 'profile.accountActions.historyHint' | translate }}
              </span>
            </div>
          </div>
          <button
            tuiButton
            appearance="outline"
            iconEnd="@tui.chevron-right"
            type="button"
            size="s"
            class="shrink-0"
            (click)="openPurchaseHistory.emit()"
          >
            {{ 'purchaseHistory.view' | translate }}
          </button>
        </div>

        <!-- Import from 8a.nu -->
        <div class="flex items-center justify-between gap-3 py-3.5">
          <div class="flex items-start gap-3 min-w-0">
            <tui-icon
              icon="@tui.download"
              size="s"
              class="mt-0.5 shrink-0 text-(--tui-text-secondary)"
            />
            <div class="flex flex-col gap-0.5 min-w-0">
              <span class="text-sm font-semibold text-(--tui-text-primary)">
                {{ 'import8a.button' | translate }}
              </span>
              <span class="text-xs text-(--tui-text-secondary) leading-snug">
                {{ 'profile.accountActions.import8aHint' | translate }}
              </span>
            </div>
          </div>
          <button
            tuiButton
            appearance="primary"
            type="button"
            size="s"
            class="shrink-0"
            (click)="openImport8a.emit()"
          >
            {{ 'profile.accountActions.importAction' | translate }}
          </button>
        </div>

        <!-- Restart tour -->
        <div class="flex items-center justify-between gap-3 py-3.5 last:pb-1">
          <div class="flex items-start gap-3 min-w-0">
            <tui-icon
              icon="@tui.compass"
              size="s"
              class="mt-0.5 shrink-0 text-(--tui-text-secondary)"
            />
            <div class="flex flex-col gap-0.5 min-w-0">
              <span class="text-sm font-semibold text-(--tui-text-primary)">
                {{ 'firstSteps.restart' | translate }}
              </span>
              <span class="text-xs text-(--tui-text-secondary) leading-snug">
                {{ 'profile.accountActions.tourHint' | translate }}
              </span>
            </div>
          </div>
          <button
            tuiButton
            appearance="outline"
            type="button"
            size="s"
            class="shrink-0"
            (click)="restartFirstSteps.emit()"
          >
            {{ 'profile.accountActions.startTourAction' | translate }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class Profile8aSectionComponent {
  readonly isPrivate = input<boolean>(false);
  readonly pendingRequestsCount = input<number>(0);

  readonly openFollowRequests = output<void>();
  readonly openPurchaseHistory = output<void>();
  readonly openImport8a = output<void>();
  readonly restartFirstSteps = output<void>();
}
