import { describe, expect, it } from 'vitest';

import {
  classifyAuthError,
  hasUrlAuthCallback,
  readUrlAuthError,
} from './auth-error';

describe('classifyAuthError', () => {
  it('detects a missing recovery session', () => {
    const err = Object.assign(new Error('Auth session missing!'), {
      name: 'AuthSessionMissingError',
      status: 400,
    });
    const res = classifyAuthError(err);
    expect(res.kind).toBe('session_missing');
    expect(res.severity).toBe('warning');
  });

  it('detects same_password and weak_password by code', () => {
    expect(
      classifyAuthError({ code: 'same_password', status: 422, message: 'x' })
        .kind,
    ).toBe('same_password');
    expect(
      classifyAuthError({ code: 'weak_password', status: 422, message: 'x' })
        .kind,
    ).toBe('weak_password');
  });

  it('detects expired links', () => {
    expect(
      classifyAuthError({ code: 'otp_expired', message: 'Email link expired' })
        .kind,
    ).toBe('link_expired');
  });

  it('detects rate limiting', () => {
    expect(classifyAuthError({ status: 429, message: 'slow down' }).kind).toBe(
      'rate_limited',
    );
  });

  it('classifies network failures as errors', () => {
    const res = classifyAuthError(new TypeError('Failed to fetch'));
    expect(res.kind).toBe('network');
    expect(res.severity).toBe('error');
  });

  it('falls back to unknown', () => {
    const res = classifyAuthError(new Error('boom'));
    expect(res.kind).toBe('unknown');
    expect(res.messageKey).toBe('errors.unexpected');
    expect(res.severity).toBe('error');
  });
});

describe('readUrlAuthError', () => {
  it('parses error parameters from a Supabase hash fragment', () => {
    const err = readUrlAuthError(
      '',
      '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    );
    expect(err).toEqual({
      code: 'otp_expired',
      error: 'access_denied',
      message: 'Email link is invalid or has expired',
    });
  });

  it('parses error parameters from query string', () => {
    const err = readUrlAuthError(
      '?error_code=otp_expired&error_description=Link+expired',
      '',
    );
    expect(err).toEqual({
      code: 'otp_expired',
      error: null,
      message: 'Link expired',
    });
  });

  it('returns null when no auth error params are present', () => {
    expect(readUrlAuthError('?register=true', '#access_token=abc')).toBeNull();
  });
});

describe('hasUrlAuthCallback', () => {
  it('detects implicit tokens, PKCE codes, and auth redirect errors', () => {
    expect(hasUrlAuthCallback('', '#access_token=abc&type=signup')).toBe(true);
    expect(hasUrlAuthCallback('?code=pkce-123', '')).toBe(true);
    expect(
      hasUrlAuthCallback('', '#error=access_denied&error_code=otp_expired'),
    ).toBe(true);
    expect(hasUrlAuthCallback('?register=true', '')).toBe(false);
  });
});
