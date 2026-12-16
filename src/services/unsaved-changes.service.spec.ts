import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom, isObservable } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { IS_BROWSER } from '../app/is-browser';

import { AppDialogsService } from './app-dialogs.service';
import {
  GuardableDialogContext,
  UnsavedChangesService,
} from './unsaved-changes.service';

function createMockDestroyRef(): {
  destroyRef: DestroyRef;
  triggerDestroy: () => void;
} {
  const callbacks: (() => void)[] = [];
  const destroyRef: DestroyRef = {
    destroyed: false,
    onDestroy(callback: () => void) {
      callbacks.push(callback);
      return () => {
        const idx = callbacks.indexOf(callback);
        if (idx >= 0) callbacks.splice(idx, 1);
      };
    },
  };
  return {
    destroyRef,
    triggerDestroy: () => {
      for (const cb of [...callbacks]) cb();
    },
  };
}

describe('UnsavedChangesService', () => {
  function setup(confirmResult = true) {
    const confirmMock = vi.fn().mockResolvedValue(confirmResult);
    TestBed.configureTestingModule({
      providers: [
        UnsavedChangesService,
        { provide: IS_BROWSER, useValue: true },
        { provide: AppDialogsService, useValue: { confirm: confirmMock } },
      ],
    });
    const service = TestBed.inject(UnsavedChangesService);
    return { service, confirmMock };
  }

  it('allows closing without confirmation when clean', async () => {
    const { service, confirmMock } = setup(false);
    const { destroyRef, triggerDestroy } = createMockDestroyRef();

    const handle = service.register(() => false, { destroyRef });
    expect(service.hasUnsavedChanges()).toBe(false);
    await expect(handle.confirmIfDirty()).resolves.toBe(true);
    await expect(service.confirmNavigation()).resolves.toBe(true);
    expect(confirmMock).not.toHaveBeenCalled();

    triggerDestroy();
  });

  it('prompts for confirmation when dirty and respects cancel/confirm', async () => {
    const { service, confirmMock } = setup(false);
    const { destroyRef, triggerDestroy } = createMockDestroyRef();

    const handle = service.register(() => true, { destroyRef });
    expect(service.hasUnsavedChanges()).toBe(true);

    // User clicks "Keep editing"
    await expect(handle.confirmIfDirty()).resolves.toBe(false);
    expect(confirmMock).toHaveBeenCalledTimes(1);

    // User clicks "Discard changes"
    confirmMock.mockResolvedValueOnce(true);
    await expect(handle.confirmIfDirty()).resolves.toBe(true);
    expect(confirmMock).toHaveBeenCalledTimes(2);

    // Once discarded/bypassed, does not prompt again
    expect(service.hasUnsavedChanges()).toBe(false);
    await expect(handle.confirmIfDirty()).resolves.toBe(true);
    expect(confirmMock).toHaveBeenCalledTimes(2);

    triggerDestroy();
  });

  it('skips confirmation after markClean()', async () => {
    const { service, confirmMock } = setup(false);
    const { destroyRef, triggerDestroy } = createMockDestroyRef();

    const handle = service.register(() => true, { destroyRef });
    handle.markClean();

    expect(service.hasUnsavedChanges()).toBe(false);
    await expect(handle.confirmIfDirty()).resolves.toBe(true);
    expect(confirmMock).not.toHaveBeenCalled();

    triggerDestroy();
  });

  it('wraps Taiga dialog context closable and dismissible when true', async () => {
    const { service, confirmMock } = setup(false);
    const { destroyRef, triggerDestroy } = createMockDestroyRef();
    let dirty = true;

    const dialogContext: GuardableDialogContext = {
      closable: true,
      dismissible: true,
    };

    service.register(() => dirty, { dialogContext, destroyRef });

    expect(isObservable(dialogContext.closable)).toBe(true);
    expect(isObservable(dialogContext.dismissible)).toBe(true);

    if (isObservable(dialogContext.closable)) {
      await expect(firstValueFrom(dialogContext.closable)).resolves.toBe(false);
    }
    expect(confirmMock).toHaveBeenCalledTimes(1);

    dirty = false;
    if (isObservable(dialogContext.dismissible)) {
      await expect(firstValueFrom(dialogContext.dismissible)).resolves.toBe(
        true,
      );
    }
    expect(confirmMock).toHaveBeenCalledTimes(1);

    triggerDestroy();
  });

  it('unregisters automatically when DestroyRef destroys', () => {
    const { service } = setup(false);
    const { destroyRef, triggerDestroy } = createMockDestroyRef();

    service.register(() => true, { destroyRef });
    expect(service.hasUnsavedChanges()).toBe(true);

    triggerDestroy();
    expect(service.hasUnsavedChanges()).toBe(false);
  });

  it('guards Back navigation and beforeunload while a form/editor dialog is open even before edits', async () => {
    const { service, confirmMock } = setup(false);
    const { destroyRef, triggerDestroy } = createMockDestroyRef();

    const dialogContext: GuardableDialogContext = {
      closable: false,
      dismissible: false,
    };

    const handle = service.register(() => false, {
      dialogContext,
      destroyRef,
    });

    // Explicit cancel when clean closes without prompting
    await expect(handle.confirmIfDirty()).resolves.toBe(true);
    expect(confirmMock).not.toHaveBeenCalled();

    // Browser Back / navigation while dialog is open asks for confirmation
    expect(service.hasNavigationGuard()).toBe(true);
    await expect(service.confirmNavigation()).resolves.toBe(false);
    expect(confirmMock).toHaveBeenCalledTimes(1);

    // Browser Refresh (beforeunload) calls preventDefault while open
    const unloadEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unloadEvent);
    expect(unloadEvent.defaultPrevented).toBe(true);

    // After markClean (e.g. saved), navigation and refresh are allowed
    handle.markClean();
    expect(service.hasNavigationGuard()).toBe(false);
    await expect(service.confirmNavigation()).resolves.toBe(true);

    triggerDestroy();
  });
});
