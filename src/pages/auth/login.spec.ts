import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';

import { TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ErrorLogService } from '../../services/error-log.service';
import { LocalStorage } from '../../services/local-storage';
import { SupabaseService } from '../../services/supabase.service';

import { IS_BROWSER } from '../../app/is-browser';
import { MockLocalStorage, MockSupabaseService } from '../../testing';
import { LoginComponent } from './login';

describe('LoginComponent email confirmation & auth callback flows', () => {
  let mockSupabase: MockSupabaseService;
  let errorLogSpy: { logAuthError: ReturnType<typeof vi.fn> };

  function setup(queryParams: Record<string, string> = {}) {
    errorLogSpy = { logAuthError: vi.fn(() => Promise.resolve()) };

    TestBed.configureTestingModule({
      imports: [LoginComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        { provide: SupabaseService, useClass: MockSupabaseService },
        { provide: LocalStorage, useClass: MockLocalStorage },
        { provide: ErrorLogService, useValue: errorLogSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParams: of(queryParams),
            snapshot: { queryParams },
          },
        },
      ],
    });

    mockSupabase = TestBed.inject(
      SupabaseService,
    ) as unknown as MockSupabaseService;

    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    return {
      fixture,
      component: fixture.componentInstance,
      router: TestBed.inject(Router),
    };
  }

  beforeEach(() => {
    window.history.replaceState({}, '', '/login');
  });

  afterEach(() => {
    window.history.replaceState({}, '', '/');
    vi.restoreAllMocks();
  });

  it('displays auth.errorLinkExpired and enables resend when redirected with otp_expired query params', async () => {
    const { fixture, component } = setup({
      error: 'access_denied',
      error_code: 'otp_expired',
      error_description: 'Email link is invalid or has expired',
    });
    await fixture.whenStable();

    expect(component.error()).toBe('auth.errorLinkExpired');
    expect(component.showResendConfirmation()).toBe(true);
    expect(errorLogSpy.logAuthError).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'otp_expired' }),
      expect.stringContaining('auth.callback:urlError'),
    );
  });

  it('enables resend confirmation button when login fails with email_not_confirmed', async () => {
    const { component } = setup();
    mockSupabase.login.mockResolvedValueOnce({
      data: { session: null, user: null },
      error: {
        code: 'email_not_confirmed',
        message: 'Email not confirmed',
        status: 400,
      },
    });

    component.email.set('climber@example.com');
    component.password.set('ValidP@ss1');
    await component.submit();

    expect(component.error()).toBe('auth.verifyEmail');
    expect(component.showResendConfirmation()).toBe(true);
  });

  it('clears password, shows positive message, and starts resend cooldown after registration', async () => {
    const { component, router } = setup({ register: 'true' });
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.isRegister.set(true);
    component.email.set('new@example.com');
    component.password.set('StrongP@ss1');
    component.confirmPassword.set('StrongP@ss1');
    component.acceptTerms.set(true);
    component.acceptPrivacy.set(true);

    await component.submitRegister();

    expect(mockSupabase.register).toHaveBeenCalledWith(
      'new@example.com',
      'StrongP@ss1',
      expect.objectContaining({
        emailRedirectTo: `${window.location.origin}/`,
      }),
    );
    expect(component.successMessage()).toBe('auth.registrationSuccess');
    expect(component.error()).toBeNull();
    expect(component.isRegister()).toBe(false);
    expect(component.password()).toBe('');
    expect(component.confirmPassword()).toBe('');
    expect(component.showResendConfirmation()).toBe(true);
    expect(component.resendCooldownSeconds()).toBe(60);
    expect(component.resendDisabled()).toBe(true);
    expect(navSpy).toHaveBeenCalledWith(['/login'], { replaceUrl: true });
  });

  it('resends confirmation email and enforces cooldown afterwards', async () => {
    const { component } = setup();
    component.canResendConfirmation.set(true);
    component.email.set('climber@example.com');

    await component.resendConfirmation();

    expect(mockSupabase.resendConfirmationEmail).toHaveBeenCalledWith(
      'climber@example.com',
      `${window.location.origin}/`,
    );
    expect(component.successMessage()).toBe('auth.confirmationResent');
    expect(component.resendCooldownSeconds()).toBe(60);
    expect(component.resendDisabled()).toBe(true);

    // Calling again during cooldown should be a no-op
    await component.resendConfirmation();
    expect(mockSupabase.resendConfirmationEmail).toHaveBeenCalledTimes(1);
  });

  it('asks for an email before resending if email input is empty', async () => {
    const { component } = setup();
    component.canResendConfirmation.set(true);
    component.email.set('');

    await component.resendConfirmation();

    expect(mockSupabase.resendConfirmationEmail).not.toHaveBeenCalled();
    expect(component.error()).toBe('auth.provideEmail');
  });
});
