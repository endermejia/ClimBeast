import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IS_BROWSER } from '../app/is-browser';
import { MockSupabaseService } from '../testing/mock-supabase.service';
import { AppDialogsService } from './app-dialogs.service';
import { MessagingService } from './messaging.service';
import { SupabaseService } from './supabase.service';

describe('MessagingService', () => {
  let service: MessagingService;
  let mockSupabase: MockSupabaseService;

  beforeEach(() => {
    mockSupabase = new MockSupabaseService();

    TestBed.configureTestingModule({
      providers: [
        MessagingService,
        { provide: IS_BROWSER, useValue: true },
        { provide: SupabaseService, useValue: mockSupabase },
        { provide: AppDialogsService, useValue: { openChat: vi.fn() } },
      ],
    });

    service = TestBed.inject(MessagingService);
  });

  it('skips chat_participants queries when session or access_token is missing', async () => {
    const fromSpy = vi.fn();
    mockSupabase.client.from =
      fromSpy as unknown as typeof mockSupabase.client.from;

    // Even if authUserId is stale/set without an access_token, never query as anon
    Object.defineProperty(mockSupabase, 'authUserId', {
      value: signal('user-1'),
    });
    mockSupabase.setSession(null);

    expect(await service.getRooms()).toEqual([]);
    expect(await service.getMessages('room-1')).toEqual([]);
    expect(await service.getOrCreateRoom('user-2')).toBeNull();
    await service.refreshUnreadCount();

    expect(fromSpy).not.toHaveBeenCalled();
  });

  it('aborts getOrCreateRoom without calling create_chat_room RPC when participant lookup fails', async () => {
    mockSupabase.setSession({
      access_token: 'valid-token',
      refresh_token: 'ref',
      expires_in: 3600,
      expires_at: Date.now() + 3600000,
      token_type: 'bearer',
      user: { id: 'user-1', email: 'test@test.com' } as never,
    });

    const rpcSpy = vi.fn();
    Object.assign(mockSupabase.client, { rpc: rpcSpy });
    mockSupabase.client.from = ((table: string) => {
      if (table === 'chat_participants') {
        return {
          select: () => ({
            eq: () =>
              Promise.resolve({
                data: null,
                error: { code: '42501', message: 'permission denied' },
              }),
          }),
        };
      }
      return {};
    }) as unknown as typeof mockSupabase.client.from;

    const roomId = await service.getOrCreateRoom('user-2');

    expect(roomId).toBeNull();
    expect(rpcSpy).not.toHaveBeenCalled();
  });

  it('preserves unreadMessagesCount when refreshUnreadCount fails on chat_participants', async () => {
    mockSupabase.setSession({
      access_token: 'valid-token',
      refresh_token: 'ref',
      expires_in: 3600,
      expires_at: Date.now() + 3600000,
      token_type: 'bearer',
      user: { id: 'user-1', email: 'test@test.com' } as never,
    });
    service.unreadMessagesCount.set(4);

    mockSupabase.client.from = (() => ({
      select: () => ({
        eq: () =>
          Promise.resolve({
            data: null,
            error: { code: '401', message: 'Unauthorized' },
          }),
      }),
    })) as unknown as typeof mockSupabase.client.from;

    await service.refreshUnreadCount();

    expect(service.unreadMessagesCount()).toBe(4);
  });
});
