import { isNetworkError } from './handle-error';

import type { ErrorSeverity } from '../services/error-log.service';

export type AuthErrorKind =
  | 'session_missing'
  | 'link_expired'
  | 'same_password'
  | 'weak_password'
  | 'invalid_credentials'
  | 'user_exists'
  | 'email_not_confirmed'
  | 'rate_limited'
  | 'network'
  | 'unknown';

export interface ClassifiedAuthError {
  kind: AuthErrorKind;
  /** Supabase `error_code` when available (e.g. `same_password`). */
  code: string | null;
  /** HTTP status when available. */
  status: number | null;
  /** Error class name (e.g. `AuthApiError`, `AuthSessionMissingError`). */
  name: string | null;
  /** Translation key to show to the user. */
  messageKey: string;
  /**
   * `warning` for errors caused by the user (wrong password, expired link…),
   * `error` for anything unexpected that we need to investigate.
   */
  severity: ErrorSeverity;
}

function readString(obj: Record<string, unknown>, key: string): string | null {
  const value = obj[key];
  return typeof value === 'string' && value ? value : null;
}

/**
 * Classifies an error returned/thrown by Supabase Auth so each failure mode
 * can be told apart in the UI and in the `error_logs` table.
 */
export function classifyAuthError(error: unknown): ClassifiedAuthError {
  const rec: Record<string, unknown> =
    typeof error === 'object' && error !== null
      ? (error as Record<string, unknown>)
      : {};
  const code = readString(rec, 'code');
  const name = readString(rec, 'name');
  const status = typeof rec['status'] === 'number' ? rec['status'] : null;
  const message = (readString(rec, 'message') ?? '').toLowerCase();

  const build = (
    kind: AuthErrorKind,
    messageKey: string,
    severity: ErrorSeverity,
  ): ClassifiedAuthError => ({
    kind,
    code,
    status,
    name,
    messageKey,
    severity,
  });

  if (
    name === 'AuthSessionMissingError' ||
    code === 'session_not_found' ||
    code === 'session_expired' ||
    /auth session missing/.test(message)
  ) {
    return build('session_missing', 'auth.errorSessionMissing', 'warning');
  }
  if (
    code === 'otp_expired' ||
    code === 'flow_state_expired' ||
    code === 'flow_state_not_found' ||
    /expired|invalid.*(link|token)/.test(message)
  ) {
    return build('link_expired', 'auth.errorLinkExpired', 'warning');
  }
  if (
    code === 'same_password' ||
    /different from the old password/.test(message)
  ) {
    return build('same_password', 'auth.errorSamePassword', 'warning');
  }
  if (
    code === 'weak_password' ||
    /password.*(weak|at least|pwned)/.test(message)
  ) {
    return build('weak_password', 'auth.errorWeakPassword', 'warning');
  }
  if (
    code === 'invalid_credentials' ||
    /invalid login credentials/.test(message)
  ) {
    return build('invalid_credentials', 'errors.invalidCredentials', 'warning');
  }
  if (code === 'user_already_exists' || code === 'email_exists') {
    return build('user_exists', 'auth.registrationError', 'warning');
  }
  if (code === 'email_not_confirmed') {
    return build('email_not_confirmed', 'auth.verifyEmail', 'warning');
  }
  if (
    status === 429 ||
    code === 'over_request_rate_limit' ||
    code === 'over_email_send_rate_limit'
  ) {
    return build('rate_limited', 'auth.errorRateLimited', 'warning');
  }
  if (isNetworkError(error)) {
    return build('network', 'auth.errorNetwork', 'error');
  }
  return build('unknown', 'errors.unexpected', 'error');
}
