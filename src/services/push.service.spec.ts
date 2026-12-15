import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { IS_BROWSER } from '../app/is-browser';
import { MockSupabaseService } from '../testing/mock-supabase.service';
import { PushService } from './push.service';
import { SupabaseService } from './supabase.service';

describe('PushService', () => {
  let service: PushService;
  let mockSupabase: MockSupabaseService;

  const originalServiceWorker = Object.getOwnPropertyDescriptor(
    navigator,
    'serviceWorker',
  );
  const originalPushManager = Object.getOwnPropertyDescriptor(
    window,
    'PushManager',
  );

  beforeEach(() => {
    mockSupabase = new MockSupabaseService();
    mockSupabase.setSession({
      access_token: 'tok',
      refresh_token: 'ref',
      expires_in: 3600,
      expires_at: Date.now() + 3600000,
      token_type: 'bearer',
      user: { id: 'user-1', email: 'test@test.com' } as never,
    });

    TestBed.configureTestingModule({
      providers: [
        PushService,
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        { provide: SupabaseService, useValue: mockSupabase },
      ],
    });
    service = TestBed.inject(PushService);
  });

  afterEach(() => {
    if (originalServiceWorker) {
      Object.defineProperty(navigator, 'serviceWorker', originalServiceWorker);
    } else {
      Reflect.deleteProperty(navigator, 'serviceWorker');
    }

    if (originalPushManager) {
      Object.defineProperty(window, 'PushManager', originalPushManager);
    } else {
      Reflect.deleteProperty(window, 'PushManager');
    }
  });

  it('deletes push_subscriptions rows by primary key id when unsubscribing instead of eq(subscription, object)', async () => {
    const endpoint = 'https://fcm.googleapis.com/fcm/send/sub-123';
    const unsubscribeSpy = vi.fn().mockResolvedValue(true);
    const fakeSubscription = {
      endpoint,
      toJSON: () => ({ endpoint, keys: { p256dh: 'k1', auth: 'k2' } }),
      unsubscribe: unsubscribeSpy,
    } as unknown as PushSubscription;

    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: class {},
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        ready: Promise.resolve({
          pushManager: {
            getSubscription: vi.fn().mockResolvedValue(fakeSubscription),
          },
        }),
      },
    });

    const selectEqSpy = vi.fn().mockResolvedValue({
      data: [
        { id: 'row-match', subscription: { endpoint } },
        {
          id: 'row-other',
          subscription: { endpoint: 'https://fcm.googleapis.com/other' },
        },
      ],
      error: null,
    });
    const deleteInSpy = vi.fn().mockResolvedValue({ error: null });
    const deleteEqSpy = vi.fn();

    mockSupabase.client.from = ((table: string) => {
      expect(table).toBe('push_subscriptions');
      return {
        select: (cols: string) => {
          expect(cols).toBe('id, subscription');
          return { eq: selectEqSpy };
        },
        delete: () => ({
          in: deleteInSpy,
          eq: deleteEqSpy,
        }),
      };
    }) as unknown as typeof mockSupabase.client.from;

    await service.unsubscribeFromPush();

    expect(selectEqSpy).toHaveBeenCalledWith('user_id', 'user-1');
    expect(deleteInSpy).toHaveBeenCalledWith('id', ['row-match']);
    expect(deleteEqSpy).not.toHaveBeenCalled();
    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
    expect(service.isSubscribed()).toBe(false);
  });
});
