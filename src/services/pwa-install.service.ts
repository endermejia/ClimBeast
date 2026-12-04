import { computed, inject, Injectable, signal } from '@angular/core';

import { IS_BROWSER } from '../app/is-browser';

import { STORAGE_KEYS } from '../constants';

import { LocalStorage } from './local-storage';

/** Evento no tipado en la librería DOM estándar (solo Chromium lo emite). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
}

export type InstallPlatform = 'ios' | 'safari' | 'chromium' | 'unsupported';

/**
 * Centraliza la instalación de la PWA:
 *
 * - Chromium (Chrome/Edge/Opera) emite `beforeinstallprompt`; guardamos el
 *   evento para poder lanzar el diálogo nativo cuando el usuario lo pida.
 * - Safari/iOS no lo emite: se muestran instrucciones manuales (Compartir →
 *   Añadir a pantalla de inicio / Archivo → Añadir al Dock).
 *
 * Debe instanciarse al arrancar (ver `provideAppInitializer` en app.config)
 * para no perder un `beforeinstallprompt` temprano.
 */
@Injectable({ providedIn: 'root' })
export class PwaInstallService {
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly storage = inject(LocalStorage);

  private deferredPrompt: BeforeInstallPromptEvent | null = null;

  private readonly _canPrompt = signal(false);
  private readonly _isInstalled = signal(this.detectInstalled());
  private readonly _dismissed = signal(
    this.storage.getItem(STORAGE_KEYS.installPromptDismissed) === 'true',
  );
  private readonly _platform = signal<InstallPlatform>(this.detectPlatform());

  /** El navegador permite lanzar el diálogo nativo de instalación. */
  readonly canPrompt = this._canPrompt.asReadonly();
  /** La app ya se está ejecutando instalada (standalone). */
  readonly isInstalled = this._isInstalled.asReadonly();
  /** El usuario descartó el aviso (solo afecta al snackbar, no al botón). */
  readonly dismissed = this._dismissed.asReadonly();
  readonly platform = this._platform.asReadonly();

  /** Hay alguna forma de instalar en este navegador y no está instalada. */
  readonly isAvailable = computed(
    () => this._platform() !== 'unsupported' && !this._isInstalled(),
  );

  /** El snackbar solo se ofrece si hay una acción clara (nativa o manual). */
  readonly shouldOfferInstall = computed(
    () =>
      this.isAvailable() &&
      !this._dismissed() &&
      (this._canPrompt() ||
        this._platform() === 'ios' ||
        this._platform() === 'safari'),
  );

  constructor() {
    if (!this.isBrowser) return;

    window.addEventListener('beforeinstallprompt', this.onBeforeInstallPrompt);
    window.addEventListener('appinstalled', this.onAppInstalled);

    const media = window.matchMedia?.('(display-mode: standalone)');
    media?.addEventListener?.('change', this.onDisplayModeChange);
  }

  /**
   * Lanza el diálogo nativo de instalación.
   *
   * @returns `accepted`/`dismissed` según la decisión del usuario, o
   * `unavailable` si el navegador no ofreció el prompt.
   */
  async promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    const prompt = this.deferredPrompt;
    if (!prompt) return 'unavailable';

    this.deferredPrompt = null;
    this._canPrompt.set(false);

    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === 'accepted') {
        this._isInstalled.set(true);
        this.clearDismissed();
      } else {
        this.dismiss();
      }
      return outcome;
    } catch {
      return 'unavailable';
    }
  }

  /** Oculta el aviso y recuerda la decisión para próximas visitas. */
  dismiss(): void {
    this._dismissed.set(true);
    this.storage.setItem(STORAGE_KEYS.installPromptDismissed, 'true');
  }

  private readonly onBeforeInstallPrompt = (event: Event): void => {
    event.preventDefault();
    this.deferredPrompt = event as BeforeInstallPromptEvent;
    this._canPrompt.set(true);
  };

  private readonly onAppInstalled = (): void => {
    this.deferredPrompt = null;
    this._canPrompt.set(false);
    this._isInstalled.set(true);
    this.clearDismissed();
  };

  private readonly onDisplayModeChange = (): void => {
    this._isInstalled.set(this.detectInstalled());
  };

  private detectInstalled(): boolean {
    if (!this.isBrowser) return false;

    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ?? false;
    const iosStandalone =
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
      true;

    return standalone || iosStandalone;
  }

  private detectPlatform(): InstallPlatform {
    if (!this.isBrowser) return 'unsupported';

    const ua = window.navigator.userAgent;
    const nav = window.navigator as Navigator & {
      platform?: string;
      maxTouchPoints?: number;
    };

    const isIos =
      /iPad|iPhone|iPod/.test(ua) ||
      (nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1);
    if (isIos) return 'ios';

    const isSafari =
      ua.includes('Safari') &&
      !/Chrome|CriOS|Chromium|Edg|OPR|Firefox|FxiOS/.test(ua);
    if (isSafari) return 'safari';

    const isChromium = /Chrome|CriOS|Chromium|Edg|OPR/.test(ua);
    return isChromium ? 'chromium' : 'unsupported';
  }

  private clearDismissed(): void {
    this._dismissed.set(false);
    this.storage.removeItem(STORAGE_KEYS.installPromptDismissed);
  }
}
