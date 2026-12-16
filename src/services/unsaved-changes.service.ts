import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable } from '@angular/core';

import { defer, from, Observable } from 'rxjs';

import { IS_BROWSER } from '../app/is-browser';

import { AppDialogsService } from './app-dialogs.service';

export interface GuardableDialogContext {
  readonly closable?: boolean | Observable<boolean>;
  readonly dismissible?: boolean | Observable<boolean>;
}

interface MutableDialogContext {
  closable?: boolean | Observable<boolean>;
  dismissible?: boolean | Observable<boolean>;
}

export interface UnsavedChangesOptions {
  /**
   * Optional Taiga UI dialog context. When provided, `closable` (X button)
   * and `dismissible` (Esc/backdrop, if enabled) are automatically wrapped so
   * closing asks for confirmation when dirty.
   */
  dialogContext?: GuardableDialogContext | null;
  /**
   * When true, browser Back / route navigation and Refresh (`beforeunload`)
   * always warn while this form/editor is open — even before edits are made.
   * Defaults to `true` when `dialogContext` is provided, `false` otherwise.
   */
  guardNavigationWhileOpen?: boolean;
  /** Explicit DestroyRef when called outside an injection context. */
  destroyRef?: DestroyRef;
}

export interface UnsavedChangesHandle {
  /**
   * Checks whether this guard has unsaved changes; if so, opens the standard
   * confirmation dialog. Returns `true` when safe to close/discard.
   */
  confirmIfDirty(): Promise<boolean>;
  /** Marks this guard as clean/bypassed (e.g. right after saving). */
  markClean(): void;
  /** Unregisters this guard manually (also happens automatically on destroy). */
  unregister(): void;
}

interface UnsavedChangesEntry {
  isDirty: () => boolean;
  guardNavigationWhileOpen: boolean;
  bypassed: boolean;
}

@Injectable({ providedIn: 'root' })
export class UnsavedChangesService {
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly document = inject(DOCUMENT);
  private readonly appDialogs = inject(AppDialogsService);

  private readonly entries = new Set<UnsavedChangesEntry>();
  private beforeUnloadAttached = false;
  private pendingConfirm: Promise<boolean> | null = null;

  private readonly onBeforeUnload = (event: BeforeUnloadEvent): void => {
    if (!this.hasNavigationGuard()) return;
    event.preventDefault();
    event.returnValue = '';
  };

  /** Returns true if any active form/dialog currently has unsaved edits. */
  hasUnsavedChanges(): boolean {
    for (const entry of this.entries) {
      if (!entry.bypassed && entry.isDirty()) {
        return true;
      }
    }
    return false;
  }

  /**
   * Returns true if browser Refresh (`beforeunload`) or Back / route
   * navigation (`unsavedChangesGuard`) should prompt before leaving.
   */
  hasNavigationGuard(): boolean {
    for (const entry of this.entries) {
      if (
        !entry.bypassed &&
        (entry.isDirty() || entry.guardNavigationWhileOpen)
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Registers an active form or dialog for unsaved-changes protection:
   * - Browser refresh / tab close (`beforeunload`)
   * - Browser back / Angular Router navigation (`unsavedChangesGuard`)
   * - Taiga UI dialog X / Esc close (when `dialogContext` is provided)
   * - Explicit Cancel buttons via `handle.confirmIfDirty()`
   */
  register(
    isDirty: () => boolean,
    options?: UnsavedChangesOptions,
  ): UnsavedChangesHandle {
    const destroyRef = options?.destroyRef ?? inject(DestroyRef);
    const entry: UnsavedChangesEntry = {
      isDirty,
      guardNavigationWhileOpen:
        options?.guardNavigationWhileOpen ?? Boolean(options?.dialogContext),
      bypassed: false,
    };

    this.entries.add(entry);
    this.syncBeforeUnloadListener();

    const unregister = (): void => {
      if (this.entries.delete(entry)) {
        this.syncBeforeUnloadListener();
      }
    };

    const handle: UnsavedChangesHandle = {
      confirmIfDirty: async (): Promise<boolean> => {
        if (entry.bypassed || !entry.isDirty()) {
          return true;
        }
        const confirmed = await this.confirmDiscard();
        if (confirmed) {
          entry.bypassed = true;
        }
        return confirmed;
      },
      markClean: (): void => {
        entry.bypassed = true;
      },
      unregister,
    };

    if (options?.dialogContext) {
      const ctx = options.dialogContext as MutableDialogContext;
      const closeGuard$ = defer(() => from(handle.confirmIfDirty()));
      if (ctx.closable === true) {
        ctx.closable = closeGuard$;
      }
      if (ctx.dismissible === true) {
        ctx.dismissible = closeGuard$;
      }
    }

    destroyRef.onDestroy(unregister);

    return handle;
  }

  /**
   * Called by `unsavedChangesGuard` on route deactivation (including browser
   * Back/Forward while a dirty form or dialog is open).
   */
  async confirmNavigation(): Promise<boolean> {
    if (!this.hasNavigationGuard()) {
      return true;
    }
    const confirmed = await this.confirmDiscard();
    if (confirmed) {
      for (const entry of this.entries) {
        entry.bypassed = true;
      }
    }
    return confirmed;
  }

  /** Opens the standard confirmation dialog (deduplicated if already open). */
  private confirmDiscard(): Promise<boolean> {
    if (this.pendingConfirm) {
      return this.pendingConfirm;
    }

    const promise = this.appDialogs
      .confirm({
        labelKey: 'unsavedChanges.title',
        contentKey: 'unsavedChanges.message',
        yesKey: 'unsavedChanges.discard',
        noKey: 'unsavedChanges.stay',
        appearance: 'primary-destructive',
        dismissible: false,
      })
      .finally(() => {
        if (this.pendingConfirm === promise) {
          this.pendingConfirm = null;
        }
      });

    this.pendingConfirm = promise;
    return promise;
  }

  private syncBeforeUnloadListener(): void {
    if (!this.isBrowser) return;
    const win = this.document.defaultView;
    if (!win) return;

    const shouldAttach = this.entries.size > 0;
    if (shouldAttach && !this.beforeUnloadAttached) {
      win.addEventListener('beforeunload', this.onBeforeUnload);
      this.beforeUnloadAttached = true;
    } else if (!shouldAttach && this.beforeUnloadAttached) {
      win.removeEventListener('beforeunload', this.onBeforeUnload);
      this.beforeUnloadAttached = false;
    }
  }
}
