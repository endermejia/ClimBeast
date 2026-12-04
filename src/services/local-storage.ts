import { inject, Injectable } from '@angular/core';

import { IS_BROWSER } from '../app/is-browser';

/** Prefijo de las claves de caché regenerables (ver `CACHE_KEYS`). */
const CACHE_PREFIX = 'cached_';

/** Fracción de la caché que se descarta cuando el almacenamiento está lleno. */
const EVICT_RATIO = 0.25;

/**
 * Almacenamiento local con reserva en memoria.
 *
 * - Nunca deshabilita `localStorage` para toda la sesión: cada operación
 *   intenta el almacenamiento real y solo cae a memoria si esa operación
 *   concreta falla. Así una escritura fallida no invalida la sesión, el
 *   consentimiento ni las cachés ya persistidas.
 * - Si una escritura falla por cuota llena, descarta las entradas de caché
 *   más antiguas (`cached_*`, regenerables) y reintenta. Nunca elimina la
 *   sesión de Supabase ni el consentimiento de cookies.
 */
@Injectable({
  providedIn: 'root',
})
export class LocalStorage {
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly memoryStorage = new Map<string, string>();
  private warned = false;

  /**
   * Gets an item from localStorage (browser) or memory storage (server/restricted)
   * @param key The key to get
   * @returns The value or null if not found
   */
  getItem(key: string): string | null {
    // La memoria solo contiene escrituras que no pudieron persistirse, así que
    // es más reciente que cualquier copia antigua que quede en localStorage.
    const inMemory = this.memoryStorage.get(key);
    if (inMemory !== undefined) return inMemory;

    if (this.isBrowser) {
      try {
        return localStorage.getItem(key);
      } catch {
        // Fallback to memory if it fails at runtime
      }
    }
    return null;
  }

  /**
   * Sets an item in localStorage (browser) or memory storage (server/restricted)
   * @param key The key to set
   * @param value The value to set
   */
  setItem(key: string, value: string): void {
    if (this.isBrowser && this.writeToBrowserStorage(key, value)) {
      this.memoryStorage.delete(key);
      return;
    }
    this.memoryStorage.set(key, value);
  }

  /**
   * Removes an item from localStorage (browser) or memory storage (server/restricted)
   * @param key The key to remove
   */
  removeItem(key: string): void {
    if (this.isBrowser) {
      try {
        localStorage.removeItem(key);
      } catch {
        // Fallback to memory if it fails at runtime
      }
    }
    this.memoryStorage.delete(key);
  }

  /**
   * Clears all items from localStorage (browser) or memory storage (server/restricted)
   */
  clear(): void {
    if (this.isBrowser) {
      try {
        localStorage.clear();
      } catch {
        // Fallback to memory if it fails at runtime
      }
    }
    this.memoryStorage.clear();
  }

  /**
   * Intenta escribir en el `localStorage` real. Si la cuota está llena,
   * libera espacio descartando cachés regenerables y reintenta.
   *
   * @returns `true` si el valor quedó persistido.
   */
  private writeToBrowserStorage(key: string, value: string): boolean {
    let error: unknown;

    try {
      localStorage.setItem(key, value);
      return true;
    } catch (e) {
      if (!this.isQuotaError(e)) {
        this.warnOnce(e);
        return false;
      }
      error = e;
    }

    while (this.evictOldestCacheEntries(key)) {
      try {
        localStorage.setItem(key, value);
        return true;
      } catch (e) {
        error = e;
        if (!this.isQuotaError(e)) break;
      }
    }

    this.warnOnce(error);
    return false;
  }

  /**
   * Descarta las entradas `cached_*` más antiguas (según su `_ts`) hasta
   * liberar aproximadamente `EVICT_RATIO` de ellas. Nunca toca `protectedKey`.
   *
   * @returns `true` si eliminó alguna entrada (puede haber espacio ahora).
   */
  private evictOldestCacheEntries(protectedKey: string): boolean {
    const entries: { key: string; age: number }[] = [];

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (
          !key ||
          key === protectedKey ||
          !key.startsWith(CACHE_PREFIX) ||
          key.endsWith('_ts') ||
          key.endsWith(':_ts')
        ) {
          continue;
        }

        const rawTs =
          localStorage.getItem(`${key}_ts`) ??
          localStorage.getItem(`${key}:_ts`);
        const ts = Number(rawTs);
        entries.push({
          key,
          age:
            rawTs !== null && Number.isFinite(ts) && ts > 0
              ? Date.now() - ts
              : Number.MAX_SAFE_INTEGER,
        });
      }
    } catch {
      return false;
    }

    if (entries.length === 0) return false;

    entries.sort((a, b) => b.age - a.age);
    const count = Math.max(1, Math.ceil(entries.length * EVICT_RATIO));

    try {
      for (const { key } of entries.slice(0, count)) {
        localStorage.removeItem(key);
        localStorage.removeItem(`${key}_ts`);
        localStorage.removeItem(`${key}:_ts`);
        this.memoryStorage.delete(key);
      }
      return true;
    } catch {
      return false;
    }
  }

  private isQuotaError(error: unknown): boolean {
    const err = error as { name?: string; code?: number } | null;
    return (
      err?.name === 'QuotaExceededError' ||
      err?.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err?.code === 22 ||
      err?.code === 1014
    );
  }

  private warnOnce(error: unknown): void {
    if (this.warned) return;
    this.warned = true;
    console.warn(
      '[LocalStorage] No se pudo persistir el dato; se conserva en memoria.',
      error,
    );
  }
}
