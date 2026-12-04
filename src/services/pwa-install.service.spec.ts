import { TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { STORAGE_KEYS } from '../constants';

import { IS_BROWSER } from '../app/is-browser';

import { LocalStorage } from './local-storage';
import { PwaInstallService } from './pwa-install.service';

interface FakeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
}

function createInstallPromptEvent(
  outcome: 'accepted' | 'dismissed',
): FakeInstallPromptEvent {
  const event = new Event('beforeinstallprompt', {
    cancelable: true,
  }) as FakeInstallPromptEvent;
  event.prompt = vi.fn().mockResolvedValue(undefined);
  event.userChoice = Promise.resolve({ outcome, platform: 'web' });
  return event;
}

describe('PwaInstallService', () => {
  let service: PwaInstallService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        LocalStorage,
        PwaInstallService,
        { provide: IS_BROWSER, useValue: true },
      ],
    });
    service = TestBed.inject(PwaInstallService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
    expect(service.isInstalled()).toBe(false);
    expect(service.canPrompt()).toBe(false);
  });

  it('should capture beforeinstallprompt and launch the native prompt', async () => {
    const event = createInstallPromptEvent('accepted');

    window.dispatchEvent(event);

    expect(service.canPrompt()).toBe(true);
    expect(event.defaultPrevented).toBe(true);

    await expect(service.promptInstall()).resolves.toBe('accepted');
    expect(service.canPrompt()).toBe(false);
    expect(service.isInstalled()).toBe(true);
  });

  it('should mark the prompt as dismissed when the user declines', async () => {
    const event = createInstallPromptEvent('dismissed');

    window.dispatchEvent(event);
    await expect(service.promptInstall()).resolves.toBe('dismissed');

    expect(service.dismissed()).toBe(true);
    expect(localStorage.getItem(STORAGE_KEYS.installPromptDismissed)).toBe(
      'true',
    );
  });

  it('should persist dismissal and expose it on a new instance', () => {
    service.dismiss();

    expect(service.dismissed()).toBe(true);
    expect(localStorage.getItem(STORAGE_KEYS.installPromptDismissed)).toBe(
      'true',
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        LocalStorage,
        PwaInstallService,
        { provide: IS_BROWSER, useValue: true },
      ],
    });
    const fresh = TestBed.inject(PwaInstallService);
    expect(fresh.dismissed()).toBe(true);
  });

  it('should return unavailable when there is no deferred prompt', async () => {
    await expect(service.promptInstall()).resolves.toBe('unavailable');
  });

  it('should detect the installed state from appinstalled', () => {
    window.dispatchEvent(new Event('appinstalled'));
    expect(service.isInstalled()).toBe(true);
  });
});
