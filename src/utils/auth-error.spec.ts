import { describe, expect, it } from 'vitest';

import { classifyAuthError } from './auth-error';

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
