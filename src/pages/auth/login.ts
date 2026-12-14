import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  inject,
  signal,
  WritableSignal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  TuiButton,
  TuiCheckbox,
  TuiIcon,
  TuiInput,
  TuiNotification,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiPassword } from '@taiga-ui/kit';
import { TuiCardLarge, TuiForm, TuiHeader } from '@taiga-ui/layout';

import { TranslatePipe } from '@ngx-translate/core';

import { ErrorLogService } from '../../services/error-log.service';
import { SupabaseService } from '../../services/supabase.service';

import { CONSENT_VERSION } from '../../models';

import {
  classifyAuthError,
  isComplexPassword,
  isValidEmail,
} from '../../utils';

import { IS_BROWSER } from '../../app/is-browser';

@Component({
  selector: 'app-login',
  imports: [
    FormsModule,
    NgOptimizedImage,
    RouterLink,
    TranslatePipe,
    TuiButton,
    TuiCardLarge,
    TuiCheckbox,
    TuiForm,
    TuiHeader,
    TuiIcon,
    TuiInput,
    TuiNotification,
    TuiPassword,
    TuiTitle,
  ],
  template: `
    <div class="relative h-full flex justify-center items-center">
      <div
        class="relative z-10 w-full md:w-3/5 flex flex-col items-center justify-center p-6"
      >
        <form
          appearance="floating"
          tuiCardLarge
          tuiForm="m"
          class="w-full max-w-sm mx-auto"
          novalidate
          (submit.zoneless)="submit($event)"
        >
          <header tuiHeader>
            <h2 tuiTitle>
              @if (!isRecovery()) {
                @if (!isRegister()) {
                  {{ 'auth.login' | translate }}
                } @else {
                  {{ 'auth.register' | translate }}
                }
              } @else {
                {{ 'auth.setNewPassword' | translate }}
              }
              <span tuiSubtitle>{{ 'appName' | translate }}</span>
            </h2>
          </header>

          @let err = error();
          @if (err) {
            <div tuiNotification appearance="warning">
              <h3 tuiTitle>
                {{ err | translate }}
              </h3>
            </div>
          }

          @if (!isRecovery()) {
            <tui-textfield>
              <label tuiLabel for="emailInput">{{ 'email' | translate }}</label>
              <input
                id="emailInput"
                #emailInput
                tuiInput
                type="text"
                inputmode="email"
                [value]="email()"
                (input.zoneless)="onInputEmail(emailInput.value)"
                [attr.aria-invalid]="showEmailError() ? 'true' : null"
                autocomplete="email"
              />
            </tui-textfield>

            @if (showEmailError()) {
              <div tuiNotification appearance="warning">
                <h3 tuiTitle>{{ 'auth.enterValidEmail' | translate }}</h3>
              </div>
            }

            <tui-textfield>
              <label tuiLabel for="passwordInput">{{
                'password' | translate
              }}</label>
              <input
                id="passwordInput"
                #passwordInput
                tuiInput
                type="password"
                [value]="password()"
                (input.zoneless)="onInputPassword(passwordInput.value)"
                [attr.aria-invalid]="showPasswordError() ? 'true' : null"
                autocomplete="current-password"
              />
              <tui-icon tuiPassword />
            </tui-textfield>

            @if (showRegisterPasswordError()) {
              <div tuiNotification appearance="warning">
                <h3 tuiTitle>
                  {{ 'auth.passwordRequirements' | translate: { min: 6 } }}
                </h3>
              </div>
            } @else if (showLoginPasswordEmptyError()) {
              <div tuiNotification appearance="warning">
                <h3 tuiTitle>{{ 'errors.required' | translate }}</h3>
              </div>
            }

            @if (isRegister()) {
              <tui-textfield>
                <label tuiLabel for="confirmRegPasswordInput">{{
                  'confirmPassword' | translate
                }}</label>
                <input
                  id="confirmRegPasswordInput"
                  #confirmRegPasswordInput
                  tuiInput
                  type="password"
                  [value]="confirmPassword()"
                  (input.zoneless)="
                    confirmPassword.set(confirmRegPasswordInput.value)
                  "
                  [attr.aria-invalid]="
                    showConfirmPasswordError() ? 'true' : null
                  "
                  autocomplete="new-password"
                />
                <tui-icon tuiPassword />
              </tui-textfield>

              @if (showConfirmPasswordError()) {
                <div tuiNotification appearance="warning">
                  <h3 tuiTitle>{{ 'errors.passwordMismatch' | translate }}</h3>
                </div>
              }

              <div class="flex flex-col gap-2.5 my-2 text-xs">
                <label
                  class="flex items-start gap-2.5 cursor-pointer select-none"
                >
                  <input
                    tuiCheckbox
                    type="checkbox"
                    name="acceptTerms"
                    [ngModel]="acceptTerms()"
                    (ngModelChange)="acceptTerms.set($event)"
                    class="mt-0.5 shrink-0"
                  />
                  <span class="leading-snug text-(--tui-text-secondary)">
                    {{ 'auth.acceptTermsPrefix' | translate }}
                    <a
                      routerLink="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-primary font-medium underline hover:opacity-80"
                      (click)="$event.stopPropagation()"
                    >
                      {{ 'auth.acceptTermsLink' | translate }}
                    </a>
                    {{ 'auth.acceptTermsSuffix' | translate }}
                  </span>
                </label>
                @if (showTermsError()) {
                  <div tuiNotification appearance="warning" size="s">
                    <h3 tuiTitle>{{ 'auth.termsRequired' | translate }}</h3>
                  </div>
                }

                <label
                  class="flex items-start gap-2.5 cursor-pointer select-none"
                >
                  <input
                    tuiCheckbox
                    type="checkbox"
                    name="acceptPrivacy"
                    [ngModel]="acceptPrivacy()"
                    (ngModelChange)="acceptPrivacy.set($event)"
                    class="mt-0.5 shrink-0"
                  />
                  <span class="leading-snug text-(--tui-text-secondary)">
                    {{ 'auth.acceptPrivacyPrefix' | translate }}
                    <a
                      routerLink="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-primary font-medium underline hover:opacity-80"
                      (click)="$event.stopPropagation()"
                    >
                      {{ 'auth.acceptPrivacyLink' | translate }}
                    </a>
                    {{ 'auth.acceptCookiesPrefix' | translate }}
                    <a
                      routerLink="/cookies"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-primary font-medium underline hover:opacity-80"
                      (click)="$event.stopPropagation()"
                    >
                      {{ 'auth.acceptCookiesLink' | translate }}
                    </a>
                    {{ 'auth.acceptCookiesSuffix' | translate }}
                  </span>
                </label>
                @if (showPrivacyError()) {
                  <div tuiNotification appearance="warning" size="s">
                    <h3 tuiTitle>{{ 'auth.privacyRequired' | translate }}</h3>
                  </div>
                }
              </div>
            }

            @if (!isRegister()) {
              <div class="flex justify-end mb-2">
                <button
                  type="button"
                  tuiButton
                  appearance="flat"
                  (click.zoneless)="forgotPassword()"
                >
                  {{ 'auth.forgotPassword' | translate }}
                </button>
              </div>
            }

            <footer class="flex flex-col gap-2">
              @if (!isRegister()) {
                <button
                  tuiButton
                  type="submit"
                  class="w-full"
                  [disabled]="loading()"
                >
                  {{ 'signIn' | translate }}
                </button>
                <div class="text-center text-(--tui-text-02)">
                  {{ 'auth.noAccount' | translate }}
                  <button
                    type="button"
                    tuiButton
                    appearance="flat"
                    (click.zoneless)="toggleRegister()"
                  >
                    {{ 'register' | translate }}
                  </button>
                </div>
              } @else {
                <button
                  tuiButton
                  type="button"
                  class="w-full"
                  [disabled]="loading()"
                  (click.zoneless)="submitRegister()"
                >
                  {{ 'register' | translate }}
                </button>
                <div class="text-center text-(--tui-text-02)">
                  {{ 'auth.alreadyAccount' | translate }}
                  <button
                    type="button"
                    tuiButton
                    appearance="flat"
                    (click.zoneless)="toggleRegister(false)"
                  >
                    {{ 'signIn' | translate }}
                  </button>
                </div>
              }
            </footer>
          } @else {
            <!-- Password recovery form -->
            <div tuiNotification appearance="neutral">
              <h3 tuiTitle>{{ 'auth.inRecoveryInfo' | translate }}</h3>
            </div>
            <tui-textfield>
              <label tuiLabel for="newPasswordInput">{{
                'newPassword' | translate
              }}</label>
              <input
                id="newPasswordInput"
                #newPasswordInput
                tuiInput
                type="password"
                [value]="newPassword()"
                (input.zoneless)="newPassword.set(newPasswordInput.value)"
                [attr.aria-invalid]="showNewPasswordError() ? 'true' : null"
                autocomplete="new-password"
              />
              <tui-icon tuiPassword />
            </tui-textfield>

            @if (showNewPasswordError()) {
              <div tuiNotification appearance="warning">
                <h3 tuiTitle>
                  {{ 'auth.passwordRequirements' | translate: { min: 6 } }}
                </h3>
              </div>
            }

            <tui-textfield>
              <label tuiLabel for="confirmPasswordInput">{{
                'confirmPassword' | translate
              }}</label>
              <input
                id="confirmPasswordInput"
                #confirmPasswordInput
                tuiInput
                type="password"
                [value]="confirmPassword()"
                (input.zoneless)="
                  confirmPassword.set(confirmPasswordInput.value)
                "
                [attr.aria-invalid]="
                  showConfirmNewPasswordError() ? 'true' : null
                "
                autocomplete="new-password"
              />
              <tui-icon tuiPassword />
            </tui-textfield>

            @if (showConfirmNewPasswordError()) {
              <div tuiNotification appearance="warning">
                <h3 tuiTitle>{{ 'errors.passwordMismatch' | translate }}</h3>
              </div>
            }

            <footer class="flex flex-col gap-2">
              <button
                tuiButton
                type="button"
                class="w-full"
                (click.zoneless)="submitNewPassword()"
                [disabled]="loading()"
              >
                {{ 'auth.setNewPassword' | translate }}
              </button>
            </footer>
          }
        </form>
        @if (!isRecovery()) {
          <footer
            class="mt-4 text-center text-xs text-(--tui-text-tertiary) flex justify-center gap-2.5 flex-wrap"
          >
            <a routerLink="/terms" class="hover:underline">
              {{ 'legal.tabTerms' | translate }}
            </a>
            <span>•</span>
            <a routerLink="/privacy" class="hover:underline">
              {{ 'legal.tabPrivacy' | translate }}
            </a>
            <span>•</span>
            <a routerLink="/cookies" class="hover:underline">
              {{ 'legal.tabCookies' | translate }}
            </a>
          </footer>
        }
      </div>
      <div
        class="absolute inset-0 md:static w-full md:w-2/5 h-full z-0 pointer-events-none"
      >
        <img
          ngSrc="/image/login-background.webp"
          alt="Background image"
          class="w-full h-full object-cover filter grayscale opacity-40 md:opacity-70"
          height="446"
          width="294"
        />
      </div>
    </div>
  `,
  host: { class: 'h-full' },
})
export class LoginComponent {
  private readonly supabase = inject(SupabaseService);
  private readonly errorLog = inject(ErrorLogService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly isBrowser = inject(IS_BROWSER);

  email: WritableSignal<string> = signal('');
  password: WritableSignal<string> = signal('');
  error: WritableSignal<string | null> = signal<string | null>(null);
  loading: WritableSignal<boolean> = signal(false);
  validate: WritableSignal<boolean> = signal(false);
  isRegister: WritableSignal<boolean> = signal(false);
  acceptTerms: WritableSignal<boolean> = signal(false);
  acceptPrivacy: WritableSignal<boolean> = signal(false);

  // Password recovery state
  readonly isRecovery = computed(() => {
    if (this.supabase.lastAuthEvent() === 'PASSWORD_RECOVERY') return true;
    // Fallback: check URL hash/query for type=recovery (browser only)
    if (this.isBrowser && typeof window !== 'undefined') {
      const hash = window.location.hash || '';
      const search = window.location.search || '';
      return hash.includes('type=recovery') || search.includes('type=recovery');
    }
    return false;
  });
  newPassword: WritableSignal<string> = signal('');
  confirmPassword: WritableSignal<string> = signal('');

  // Validators
  readonly emailValid = computed(() => isValidEmail(this.email()));

  readonly passwordValid = computed(() => isComplexPassword(this.password()));

  readonly newPasswordValid = computed(() =>
    isComplexPassword(this.newPassword()),
  );

  readonly canSignIn = computed(
    () => this.emailValid() && this.password().length > 0,
  );
  readonly canRegister = computed(
    () =>
      this.emailValid() &&
      this.passwordValid() &&
      this.confirmPassword() === this.password() &&
      this.acceptTerms() &&
      this.acceptPrivacy(),
  );

  // Derived validation UI state computed signals to avoid repeated inline signal/function evaluation in template bindings
  readonly showEmailError = computed(
    () => this.validate() && !this.emailValid(),
  );

  readonly showPasswordError = computed(
    () =>
      this.validate() &&
      (this.isRegister()
        ? !this.passwordValid()
        : this.password().length === 0),
  );

  readonly showRegisterPasswordError = computed(
    () => this.validate() && this.isRegister() && !this.passwordValid(),
  );

  readonly showLoginPasswordEmptyError = computed(
    () => this.validate() && !this.isRegister() && this.password().length === 0,
  );

  readonly showConfirmPasswordError = computed(
    () =>
      this.validate() &&
      this.isRegister() &&
      this.confirmPassword() !== this.password(),
  );

  readonly showTermsError = computed(
    () => this.validate() && this.isRegister() && !this.acceptTerms(),
  );

  readonly showPrivacyError = computed(
    () => this.validate() && this.isRegister() && !this.acceptPrivacy(),
  );

  readonly showNewPasswordError = computed(
    () => this.validate() && !this.newPasswordValid(),
  );

  readonly showConfirmNewPasswordError = computed(
    () => this.validate() && this.confirmPassword() !== this.newPassword(),
  );

  private readonly registerQueryParam = toSignal(this.route.queryParams, {
    initialValue: {},
  });

  constructor() {
    effect(() => {
      const params = this.registerQueryParam();
      if (params && 'register' in params && params['register'] === 'true') {
        this.isRegister.set(true);
      }
    });

    // Ensure that when entering from a recovery link, the token is exchanged and there is an active session
    if (this.isBrowser && typeof window !== 'undefined') {
      afterNextRender(() => {
        if (this.isRecovery()) {
          const urlError = this.readUrlAuthError();
          if (urlError) {
            this.reportAuthError(urlError, 'auth.recoveryLink:urlError');
            this.error.set(this.authErrorKey(urlError));
            return;
          }
          void this.supabase.whenReady().then(() => this.supabase.getSession());
        }
      });
    }
  }

  onInputEmail(value: string) {
    this.email.set(value);
  }

  onInputPassword(value: string) {
    this.password.set(value);
  }

  async submit(evt?: Event) {
    evt?.preventDefault?.();
    if (this.loading()) return;
    this.error.set(null);
    this.validate.set(true);
    if (this.isRegister()) {
      return this.submitRegister();
    }
    if (!this.canSignIn()) {
      return; // Do not proceed; show the validation state without native browser errors
    }
    this.loading.set(true);
    try {
      await this.supabase.whenReady();
      const { data, error } = await this.supabase.login(
        this.email(),
        this.password(),
      );
      if (error) {
        // Do not surface provider raw messages; show translated key
        this.reportAuthError(error, 'auth.login');
        this.error.set(this.authErrorKey(error, 'errors.invalidCredentials'));
        return;
      }
      // If email confirmation is required, Supabase may not return session immediately
      if (!data?.session) {
        this.error.set('auth.verifyEmail');
        return;
      }
      this.error.set(null);
      void this.router.navigateByUrl('/home');
    } catch (e) {
      this.reportAuthError(e, 'auth.login:exception');
      this.error.set(this.authErrorKey(e));
    } finally {
      this.loading.set(false);
    }
  }

  toggleRegister(force?: boolean) {
    const next = typeof force === 'boolean' ? force : !this.isRegister();
    this.isRegister.set(next);
    this.validate.set(false);
    this.confirmPassword.set('');
    this.acceptTerms.set(false);
    this.acceptPrivacy.set(false);
  }

  async submitRegister() {
    if (this.loading()) return;
    this.error.set(null);
    this.validate.set(true);
    if (!this.canRegister()) {
      return;
    }
    this.loading.set(true);
    try {
      await this.supabase.whenReady();
      const { error } = await this.supabase.register(
        this.email(),
        this.password(),
        {
          data: {
            terms_accepted: true,
            privacy_accepted: true,
            min_age_confirmed: true,
            terms_version: CONSENT_VERSION,
            accepted_at: new Date().toISOString(),
          },
        },
      );
      if (error) {
        this.reportAuthError(error, 'auth.register');
        this.error.set(this.authErrorKey(error, 'auth.registrationError'));
        return;
      }
      // In most projects, signup requires email confirmation
      this.error.set('auth.registrationSuccess');
      // Switch back to login view
      this.isRegister.set(false);
      this.acceptTerms.set(false);
      this.acceptPrivacy.set(false);
    } catch (e) {
      this.reportAuthError(e, 'auth.register:exception');
      this.error.set(this.authErrorKey(e));
    } finally {
      this.loading.set(false);
    }
  }

  async forgotPassword() {
    this.error.set(null);
    const email = this.email()?.trim();
    if (!email) {
      this.error.set('auth.provideEmail');
      return;
    }
    this.loading.set(true);
    try {
      await this.supabase.whenReady();
      let redirectTo: string | undefined = undefined;
      if (this.isBrowser && typeof window !== 'undefined') {
        // Important: we redirect to /login with recovery_flag to avoid falling into '/home'
        // by the root redirect in both SSR and client router.
        // Supabase will add its hash with tokens and 'type=recovery', which this component detects.
        redirectTo = `${window.location.origin}/login?type=recovery`;
      }
      const { error } = await this.supabase.resetPassword(email, redirectTo);
      if (error) {
        this.reportAuthError(error, 'auth.resetPassword');
        this.error.set(this.authErrorKey(error));
        return;
      }
      this.error.set('auth.resetEmailSent');
    } catch (e) {
      this.reportAuthError(e, 'auth.resetPassword:exception');
      this.error.set(this.authErrorKey(e));
    } finally {
      this.loading.set(false);
    }
  }

  async submitNewPassword() {
    if (this.loading()) return;
    this.error.set(null);
    this.validate.set(true);
    const npw = this.newPassword();
    const cpw = this.confirmPassword();
    if (!npw || !cpw) {
      return;
    }
    if (npw !== cpw) {
      this.error.set('errors.passwordMismatch');
      return;
    }
    if (!this.newPasswordValid()) {
      this.error.set('auth.passwordRequirements');
      return;
    }
    this.loading.set(true);
    // Tracks the failing step so the error log tells apart client-side failures
    // (client not ready, lock, network) from rejections returned by Supabase.
    let step = 'whenReady';
    try {
      await this.supabase.whenReady();
      step = 'updateUser';
      const { error } = await this.supabase.updatePassword(npw);
      if (error) {
        this.reportAuthError(error, `auth.updatePassword:${step}`);
        this.error.set(this.authErrorKey(error));
        return;
      }
      this.error.set('auth.passwordUpdated');
      this.newPassword.set('');
      this.confirmPassword.set('');
      void this.router.navigateByUrl('/home');
    } catch (e) {
      this.reportAuthError(e, `auth.updatePassword:${step}:exception`);
      this.error.set(this.authErrorKey(e));
    } finally {
      this.loading.set(false);
    }
  }

  /** Reads Supabase auth error parameters from the URL hash or query string. */
  private readUrlAuthError(): {
    code: string | null;
    message: string;
  } | null {
    if (!this.isBrowser || typeof window === 'undefined') return null;
    const hashRaw = (window.location.hash || '').replace(/^#/, '');
    const searchRaw = (window.location.search || '').replace(/^\?/, '');
    const hashParams = new URLSearchParams(hashRaw);
    const searchParams = new URLSearchParams(searchRaw);
    const code =
      hashParams.get('error_code') ||
      searchParams.get('error_code') ||
      hashParams.get('error') ||
      searchParams.get('error');
    const description =
      hashParams.get('error_description') ||
      searchParams.get('error_description');
    if (!code && !description) return null;
    return {
      code,
      message: description || code || 'Auth URL error',
    };
  }

  /** Translation key for an auth failure; unknown errors use `fallback`. */
  private authErrorKey(error: unknown, fallback = 'errors.unexpected'): string {
    const { kind, messageKey } = classifyAuthError(error);
    return kind === 'unknown' ? fallback : messageKey;
  }

  /** Stores the auth failure in `error_logs` with session diagnostics. */
  private reportAuthError(error: unknown, context: string): void {
    const hasSession = this.supabase.session() ? 'yes' : 'no';
    const event = this.supabase.lastAuthEvent() ?? 'none';
    const recovery = this.isRecovery() ? 'yes' : 'no';
    void this.errorLog.logAuthError(
      error,
      `${context} (session=${hasSession}, event=${event}, recovery=${recovery})`,
    );
  }
}
