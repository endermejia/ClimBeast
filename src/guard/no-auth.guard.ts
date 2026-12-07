import { inject } from '@angular/core';
import { CanMatchFn, Router, UrlTree } from '@angular/router';

import { SupabaseService } from '../services/supabase.service';

import { IS_BROWSER } from '../app/is-browser';

function isPasswordRecovery(
  router: Router,
  supabase: SupabaseService,
): boolean {
  if (supabase.lastAuthEvent?.() === 'PASSWORD_RECOVERY') {
    return true;
  }
  const navUrl = router.currentNavigation()?.extractedUrl;
  if (navUrl?.queryParams['type'] === 'recovery') {
    return true;
  }
  if (typeof window !== 'undefined') {
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    return hash.includes('type=recovery') || search.includes('type=recovery');
  }
  return false;
}

export const noAuthGuard: CanMatchFn = async (): Promise<boolean | UrlTree> => {
  const router = inject(Router);
  const supabase = inject(SupabaseService);
  const isBrowser = inject(IS_BROWSER);

  if (!isBrowser) {
    return true;
  }

  // Un guard que lanza cancela la navegación y deja la pantalla en blanco.
  try {
    await supabase.whenReady();
    if (isPasswordRecovery(router, supabase)) {
      return true;
    }

    const session = supabase.session();

    if (session) {
      return router.createUrlTree(['/home']);
    }

    return true;
  } catch (e) {
    // Ruta pública: se muestra aunque falle la comprobación de sesión.
    console.warn('[noAuthGuard] Unexpected error, allowing access', e);
    return true;
  }
};
