import { DOCUMENT } from '@angular/common';
import {
  Component,
  computed,
  afterNextRender,
  effect,
  inject,
  OnDestroy,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';

import { TuiSwipe } from '@taiga-ui/cdk';
import { TuiRoot } from '@taiga-ui/core';

import { TranslateService } from '@ngx-translate/core';

import { filter, map, merge, startWith } from 'rxjs';

import { CartService } from '../services/cart.service';
import { ConsentService } from '../services/consent.service';
import { LocalStorage } from '../services/local-storage';
import { NotificationService } from '../services/notification.service';
import { OfflineWarmupService } from '../services/offline-warmup.service';
import { PwaInstallService } from '../services/pwa-install.service';
import { RealtimeService } from '../services/realtime.service';
import { ScrollService } from '../services/scroll.service';
import { SeoService } from '../services/seo.service';
import { SupabaseService } from '../services/supabase.service';
import { SwipeNavigationService } from '../services/swipe-navigation.service';
import { ThemeService } from '../services/theme.service';

import { CartOverlayComponent } from '../components/cart-overlay/cart-overlay';
import { NavbarComponent } from '../components/ui/navbar';
import { OfflineBannerComponent } from '../components/ui/offline-banner';

import { STORAGE_KEYS } from '../constants';
import { isRogueHardwareKey, reactToObservable } from '../utils';

import { IS_BROWSER } from './is-browser';

@Component({
  selector: 'app-root',
  imports: [
    OfflineBannerComponent,
    CartOverlayComponent,
    NavbarComponent,
    RouterOutlet,
    TuiRoot,
    TuiSwipe,
  ],
  template: `
    <tui-root [attr.tuiTheme]="isDark() ? 'dark' : 'light'">
      <app-offline-banner />
      <div
        class="fixed inset-0 w-full h-full overflow-hidden flex flex-col-reverse md:flex-row"
      >
        @if (showNavbar()) {
          <app-navbar />
        }
        <main
          data-swipe-host
          class="flex-1 min-h-0 relative flex flex-col overflow-y-auto"
          (tuiSwipe)="swipeNav.onSwipe($event)"
        >
          <router-outlet />
        </main>
      </div>

      @defer (when cartService.showCart()) {
        @if (cartService.showCart()) {
          <app-cart-overlay
            (closeOverlay)="cartService.showCart.set(false)"
            (checkout)="onCheckout()"
          />
        }
      } @error {
        <!-- Silently degrade if deferred cart chunk fails to load -->
      }
    </tui-root>
  `,
})
export class AppComponent implements OnDestroy {
  protected readonly router = inject(Router);
  protected readonly swipeNav = inject(SwipeNavigationService);
  protected readonly scrollService = inject(ScrollService);
  private readonly themeService = inject(ThemeService);
  protected readonly cartService = inject(CartService);
  private swCheckInterval: ReturnType<typeof setInterval> | null = null;
  private suppressRogueSearch: ((e: KeyboardEvent) => void) | null = null;

  protected readonly theme = this.themeService.selectedTheme;
  protected readonly isDark = this.themeService.isDark;

  protected onCheckout(): void {
    this.cartService.showCart.set(false);
    void this.router.navigate(['/merchandising/checkout']);
  }
  private translate = inject(TranslateService);
  private storage = inject(LocalStorage);
  private readonly consent = inject(ConsentService);
  private readonly notifications = inject(NotificationService);
  protected readonly realtime = inject(RealtimeService);
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly doc = inject(DOCUMENT);
  private readonly seo = inject(SeoService);
  private readonly supabase = inject(SupabaseService);
  private readonly swUpdate = inject(SwUpdate);
  private readonly offlineWarmup = inject(OfflineWarmupService);
  private readonly pwaInstall = inject(PwaInstallService);
  private installPromptShown = false;

  /**
   * Ruta actual sin query/hash. El valor inicial sale de la URL de forma
   * síncrona (misma ruta en el servidor y en el cliente) para no esperar a
   * `NavigationEnd`, que llega cuando terminan los guards (con llamada a red).
   */
  private readonly currentPath = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.doc?.location?.pathname ?? '/' },
  );

  /**
   * Se decide por la ruta (y si hay sesión local al arrancar desde `/info`,
   * que es el `start_url` del manifest) para que el navbar aparezca desde el
   * primer frame sin dejar la pantalla vacía mientras redirige a `/home`.
   */
  protected readonly showNavbar = computed(() => {
    const path = this.currentPath().split('?')[0].split('#')[0];
    if (path.startsWith('/info') && this.supabase.session()) {
      return true;
    }
    return ![
      '/login',
      '/signup',
      '/info',
      '/reset-password',
      '/terms',
      '/privacy',
      '/cookies',
      '/legal',
    ].some((p) => path.startsWith(p));
  });

  private readonly langChange = toSignal(
    merge(
      this.translate.onLangChange.pipe(map(() => true)),
      this.translate.onDefaultLangChange.pipe(map(() => true)),
    ).pipe(startWith(true)),
  );

  constructor() {
    effect(() => {
      const path = this.currentPath().split('?')[0].split('#')[0];
      const isLegalPage = ['/terms', '/privacy', '/cookies', '/legal'].some(
        (p) => path.startsWith(p),
      );
      if (this.isBrowser && !isLegalPage && !this.consent.hasDecided()) {
        this.notifications.showGdpr();
      }
    });

    // Oferta de instalación de la PWA: se muestra una sola vez por sesión,
    // después de que el usuario haya decidido sobre las cookies, y solo si
    // hay una acción útil (prompt nativo o pasos manuales en Safari/iOS).
    effect(() => {
      if (
        this.isBrowser &&
        this.showNavbar() &&
        this.consent.hasDecided() &&
        !this.installPromptShown &&
        this.pwaInstall.shouldOfferInstall()
      ) {
        this.installPromptShown = true;
        this.notifications.showInstallApp();
      }
    });

    // Precaché de datos (áreas, etc.) para uso offline: reacciona a la sesión
    // y al estado de conexión (lee señales dentro de warmup()).
    effect(() => {
      this.offlineWarmup.warmup();
    });

    afterNextRender(() => {
      if (
        this.isBrowser &&
        this.storage.getItem(STORAGE_KEYS.updateApplied) === 'true'
      ) {
        this.storage.removeItem(STORAGE_KEYS.updateApplied);
        this.notifications.success('updateApplied');
      }
    });

    effect(() => {
      if (this.langChange()) {
        this.updateSeoTags();
      }
    });

    if (this.isBrowser) {
      // Intercept rogue hardware key events (e.g. OnePlus alert slider / physical mute switches)
      // which fire KEYCODE_F3 (133 / DOM 114) and KEYCODE_SEARCH (84 / DomKey: BrowserSearch / Find),
      // triggering the browser's Find-in-page modal. Note that 84 is also the letter T:
      // `isRogueHardwareKey` only swallows it when the event does not produce the letter.
      this.suppressRogueSearch = (e: KeyboardEvent) => {
        if (isRogueHardwareKey(e)) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
        }
      };

      window.addEventListener('keydown', this.suppressRogueSearch, {
        capture: true,
        passive: false,
      });
      window.addEventListener('keyup', this.suppressRogueSearch, {
        capture: true,
        passive: false,
      });
      if (this.doc) {
        this.doc.addEventListener('keydown', this.suppressRogueSearch, {
          capture: true,
          passive: false,
        });
        this.doc.addEventListener('keyup', this.suppressRogueSearch, {
          capture: true,
          passive: false,
        });
      }
    }

    if (this.isBrowser && this.swUpdate.isEnabled) {
      // Check for updates immediately on startup
      void this.swUpdate.checkForUpdate().catch(() => {
        // Ignore errors
      });

      // Check for updates on navigation
      reactToObservable(
        this.router.events.pipe(
          filter((event) => event instanceof NavigationEnd),
        ),
        () => {
          void this.swUpdate.checkForUpdate().catch(() => {
            // Ignore errors
          });
        },
      );

      // Check for updates every hour
      const oneHour = 60 * 60 * 1000;
      this.swCheckInterval = setInterval(() => {
        void this.swUpdate.checkForUpdate().catch(() => {
          // Ignore errors
        });
      }, oneHour);

      // Auto-apply update and reload
      reactToObservable(
        this.swUpdate.versionUpdates.pipe(
          filter(
            (evt): evt is VersionReadyEvent => evt.type === 'VERSION_READY',
          ),
        ),
        () => {
          this.storage.setItem(STORAGE_KEYS.updateApplied, 'true');
          void this.swUpdate
            .activateUpdate()
            .then(() => {
              window.location.reload();
            })
            .catch(() => {
              window.location.reload();
            });
        },
      );

      // Handle unrecoverable state (corrupted cache). Con throttle y solo con
      // conexión: recargar sin red con la caché corrupta entra en bucle de
      // pantallas en blanco.
      reactToObservable(this.swUpdate.unrecoverable, () => {
        const now = Date.now();
        const last = Number(
          this.storage.getItem(STORAGE_KEYS.unrecoverableReloadTs) || 0,
        );
        if (now - last <= 15000 || !navigator.onLine) return;
        this.storage.setItem(STORAGE_KEYS.unrecoverableReloadTs, String(now));
        this.storage.setItem(STORAGE_KEYS.updateApplied, 'true');
        window.location.reload();
      });
    }
  }

  ngOnDestroy(): void {
    if (this.suppressRogueSearch && typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.suppressRogueSearch, {
        capture: true,
      });
      window.removeEventListener('keyup', this.suppressRogueSearch, {
        capture: true,
      });
      if (this.doc) {
        this.doc.removeEventListener('keydown', this.suppressRogueSearch, {
          capture: true,
        });
        this.doc.removeEventListener('keyup', this.suppressRogueSearch, {
          capture: true,
        });
      }
      this.suppressRogueSearch = null;
    }
    if (this.swCheckInterval !== null) {
      clearInterval(this.swCheckInterval);
      this.swCheckInterval = null;
    }
  }

  private updateSeoTags() {
    const appTitle = this.translate.instant('seo.title');
    const description = this.translate.instant('seo.description');

    if (appTitle === 'seo.title' || !appTitle) return;

    // Update <html lang> attribute to reflect active language
    const lang = this.translate.currentLang || this.translate.defaultLang;
    if (this.doc?.documentElement) {
      this.doc.documentElement.lang = lang ?? 'es';
    }

    this.seo.setPage({
      title: appTitle,
      description,
    });
  }
}
