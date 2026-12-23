import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';

import { SupabaseService } from '../services/supabase.service';

import { readUrlAuthError } from '../utils';

import { IS_BROWSER } from '../app/is-browser';

/**
 * Guard that redirects authenticated users to /home and non-authenticated users to /info.
 * If Supabase redirected back to `/` with an auth error (e.g. expired signup confirmation
 * link `#error=access_denied&error_code=otp_expired`), forward it to `/login` so the user
 * sees the error message and can request a new confirmation email.
 */
export const rootRedirectGuard: CanActivateFn = async (): Promise<
  boolean | UrlTree
> => {
  const router = inject(Router);
  const supabase = inject(SupabaseService);
  const isBrowser = inject(IS_BROWSER);

  // On the server, allow rendering `/` (LandingComponent) without an HTTP 302
  // to `/info` so the browser can inspect the local session and redirect
  // authenticated users straight to `/home` (and guests to `/info`).
  if (!isBrowser) {
    return true;
  }

  // Un guard que lanza cancela la navegación y deja la pantalla en blanco.
  try {
    // Wait for client init (resolves from localStorage, no network call needed).
    await supabase.whenReady();
    const session = supabase.session();

    if (session) {
      // Authenticated user (o sesión conservada en modo offline) -> /home
      return router.createUrlTree(['/home']);
    }

    const urlAuthError =
      typeof window !== 'undefined'
        ? readUrlAuthError(window.location.search, window.location.hash)
        : null;
    if (urlAuthError) {
      const queryParams: Record<string, string> = {};
      if (urlAuthError.code) {
        queryParams['error_code'] = urlAuthError.code;
      }
      if (urlAuthError.error) {
        queryParams['error'] = urlAuthError.error;
      }
      if (urlAuthError.message) {
        queryParams['error_description'] = urlAuthError.message;
      }
      return router.createUrlTree(['/login'], { queryParams });
    }

    // Non-authenticated user (online o sin conexión) -> /info
    return router.createUrlTree(['/info']);
  } catch (e) {
    console.warn('[rootRedirectGuard] Unexpected error, going to /info', e);
    return router.createUrlTree(['/info']);
  }
};
