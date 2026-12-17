import { Component, input, output, TemplateRef } from '@angular/core';
import { FormsModule } from '@angular/forms';

import {
  TuiAppearance,
  TuiButton,
  TuiError,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiNotification,
  TuiScrollbar,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiPassword } from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';
import { Observer } from 'rxjs';

@Component({
  selector: 'app-profile-danger-zone',
  imports: [
    FormsModule,
    TranslatePipe,
    TuiAppearance,
    TuiButton,
    TuiError,
    TuiIcon,
    TuiInput,
    TuiLabel,
    TuiNotification,
    TuiPassword,
    TuiScrollbar,
    TuiTextfield,
  ],
  template: `
    <div class="flex flex-col gap-3">
      <h2 class="text-lg font-bold m-0 text-(--tui-text-primary)">
        {{ 'securityAndSession' | translate }}
      </h2>

      <div class="flex flex-col divide-y divide-(--tui-border-normal)/60">
        <!-- Set new password -->
        <div class="flex items-center justify-between gap-3 py-3.5 first:pt-1">
          <div class="flex items-start gap-3 min-w-0">
            <tui-icon
              icon="@tui.lock"
              size="s"
              class="mt-0.5 shrink-0 text-(--tui-text-secondary)"
            />
            <div class="flex flex-col gap-0.5 min-w-0">
              <span class="text-sm font-semibold text-(--tui-text-primary)">
                {{ 'auth.setNewPassword' | translate }}
              </span>
              <span class="text-xs text-(--tui-text-secondary) leading-snug">
                {{ 'profile.accountActions.passwordHint' | translate }}
              </span>
            </div>
          </div>
          <button
            tuiButton
            appearance="outline"
            type="button"
            size="s"
            class="shrink-0"
            (click)="openChangePassword.emit(changePasswordDialog)"
          >
            {{ 'profile.accountActions.changeAction' | translate }}
          </button>
        </div>

        <!-- Logout -->
        <div class="flex items-center justify-between gap-3 py-3.5">
          <div class="flex items-start gap-3 min-w-0">
            <tui-icon
              icon="@tui.log-out"
              size="s"
              class="mt-0.5 shrink-0 text-(--tui-text-secondary)"
            />
            <div class="flex flex-col gap-0.5 min-w-0">
              <span class="text-sm font-semibold text-(--tui-text-primary)">
                {{ 'auth.logout' | translate }}
              </span>
              <span class="text-xs text-(--tui-text-secondary) leading-snug">
                {{ 'profile.accountActions.logoutHint' | translate }}
              </span>
            </div>
          </div>
          <button
            tuiButton
            appearance="outline"
            type="button"
            size="s"
            class="shrink-0"
            (click)="logout.emit()"
          >
            {{ 'auth.logout' | translate }}
          </button>
        </div>
      </div>

      <!-- Delete account (highlighted danger container via Taiga appearance) -->
      <div
        tuiAppearance="negative"
        class="mt-2 flex items-center justify-between gap-3 p-3.5 rounded-xl"
      >
        <div class="flex items-start gap-3 min-w-0">
          <tui-icon icon="@tui.trash" size="s" class="mt-0.5 shrink-0" />
          <div class="flex flex-col gap-0.5 min-w-0">
            <span class="text-sm font-semibold">
              {{ 'profile.deleteAccount.button' | translate }}
            </span>
            <span class="text-xs opacity-80 leading-snug">
              {{ 'profile.accountActions.deleteAccountHint' | translate }}
            </span>
          </div>
        </div>
        <button
          tuiButton
          appearance="primary-destructive"
          type="button"
          size="s"
          class="shrink-0"
          (click)="openDeleteAccount.emit(deleteDialog)"
        >
          {{ 'profile.deleteAccount.button' | translate }}
        </button>
      </div>
    </div>

    <!-- Change Password Dialog Template -->
    <ng-template #changePasswordDialog let-observer>
      <form class="lw-form-sheet" (ngSubmit)="onSubmitChangePassword(observer)">
        <tui-scrollbar class="lw-form-sheet-body">
          <div class="flex flex-col gap-4">
            <tui-textfield class="block">
              <label tuiLabel for="newPasswordInput">{{
                'newPassword' | translate
              }}</label>
              <input
                id="newPasswordInput"
                name="newPassword"
                tuiInput
                type="password"
                [ngModel]="passwordModel().newPassword"
                (ngModelChange)="onPasswordModelChange('newPassword', $event)"
                autocomplete="new-password"
              />
              <tui-icon tuiPassword />
            </tui-textfield>

            <tui-textfield class="block">
              <label tuiLabel for="confirmPasswordInput">{{
                'confirmPassword' | translate
              }}</label>
              <input
                id="confirmPasswordInput"
                name="confirmPassword"
                tuiInput
                type="password"
                [ngModel]="passwordModel().confirmPassword"
                (ngModelChange)="
                  onPasswordModelChange('confirmPassword', $event)
                "
                autocomplete="new-password"
              />
              <tui-icon tuiPassword />
            </tui-textfield>

            @if (passwordError(); as errorMsg) {
              <div tuiNotification appearance="negative">
                {{ errorMsg }}
              </div>
            }
          </div>
        </tui-scrollbar>

        <div class="lw-form-sheet-footer">
          <button
            tuiButton
            size="m"
            appearance="flat"
            type="button"
            (click)="observer.complete()"
          >
            {{ 'cancel' | translate }}
          </button>
          <button
            tuiButton
            size="m"
            appearance="primary"
            type="submit"
            [disabled]="
              isUpdatingPassword() ||
              !passwordModel().newPassword ||
              !passwordModel().confirmPassword ||
              !!passwordError()
            "
          >
            {{ 'accept' | translate }}
          </button>
        </div>
      </form>
    </ng-template>

    <!-- Delete Account Dialog Template -->
    <ng-template #deleteDialog let-observer>
      <form class="lw-form-sheet" (ngSubmit)="onSubmitDeleteAccount(observer)">
        <tui-scrollbar class="lw-form-sheet-body">
          <div class="flex flex-col gap-4">
            <p class="text-(--tui-text-negative) font-bold">
              {{ 'profile.deleteAccount.warning' | translate }}
            </p>
            <p>
              {{ 'profile.deleteAccount.instruction_prefix' | translate }}
              <strong>{{ userEmail() }}</strong>
              {{ 'profile.deleteAccount.instruction_suffix' | translate }}
            </p>

            <tui-textfield class="block">
              <label tuiLabel for="deleteEmailInput">{{
                'email' | translate
              }}</label>
              <input
                id="deleteEmailInput"
                name="deleteEmail"
                tuiInput
                type="email"
                [ngModel]="deleteEmail()"
                (ngModelChange)="updateDeleteEmail.emit($event)"
                (paste)="$event.preventDefault()"
                [invalid]="deleteEmailInvalid()"
                autocomplete="off"
                placeholder="email@example.com"
              />
            </tui-textfield>
            @if (deleteEmailError(); as err) {
              <tui-error [error]="err" />
            }
          </div>
        </tui-scrollbar>

        <div class="lw-form-sheet-footer">
          <button
            tuiButton
            size="m"
            appearance="flat"
            type="button"
            (click)="observer.complete()"
          >
            {{ 'cancel' | translate }}
          </button>
          <button
            tuiButton
            size="m"
            appearance="primary-destructive"
            type="submit"
            [disabled]="deleteEmail() !== userEmail()"
          >
            {{ 'profile.deleteAccount.button' | translate }}
          </button>
        </div>
      </form>
    </ng-template>
  `,
})
export class ProfileDangerZoneComponent {
  readonly userEmail = input<string>('');
  readonly passwordModel = input.required<{
    newPassword: string;
    confirmPassword: string;
  }>();
  readonly passwordError = input<string | null>(null);
  readonly isUpdatingPassword = input<boolean>(false);
  readonly deleteEmail = input<string>('');
  readonly deleteEmailError = input<string | null>(null);
  readonly deleteEmailInvalid = input<boolean>(false);

  readonly updatePasswordModel = output<{ field: string; value: string }>();
  readonly updateDeleteEmail = output<string>();
  readonly openChangePassword = output<TemplateRef<unknown>>();
  readonly confirmChangePassword = output<Observer<void>>();
  readonly logout = output<void>();
  readonly openDeleteAccount = output<TemplateRef<unknown>>();
  readonly confirmDeleteAccount = output<Observer<void>>();

  protected onPasswordModelChange(field: string, value: string): void {
    this.updatePasswordModel.emit({ field, value });
  }

  protected onSubmitChangePassword(observer: Observer<void>): void {
    if (
      this.isUpdatingPassword() ||
      !this.passwordModel().newPassword ||
      !this.passwordModel().confirmPassword ||
      !!this.passwordError()
    ) {
      return;
    }
    this.confirmChangePassword.emit(observer);
  }

  protected onSubmitDeleteAccount(observer: Observer<void>): void {
    if (this.deleteEmail() !== this.userEmail()) {
      return;
    }
    this.confirmDeleteAccount.emit(observer);
  }
}
