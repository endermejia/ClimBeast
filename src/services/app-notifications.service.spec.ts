import { TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NotificationTypes } from '../models';

import { IS_BROWSER } from '../app/is-browser';
import { AppDialogsService } from './app-dialogs.service';
import { AppNotificationsService } from './app-notifications.service';
import { SupabaseService } from './supabase.service';

describe('AppNotificationsService', () => {
  let service: AppNotificationsService;
  let updateEqUser: ReturnType<typeof vi.fn>;
  let updateEqResource: ReturnType<typeof vi.fn>;
  let updateInTypes: ReturnType<typeof vi.fn>;
  let updateInIds: ReturnType<typeof vi.fn>;
  let updateIsNull: ReturnType<typeof vi.fn>;
  let countResult: { count: number; error: null };
  let authUserId: string | null;

  beforeEach(() => {
    authUserId = 'user-1';
    countResult = { count: 0, error: null };

    updateIsNull = vi.fn().mockResolvedValue({ error: null });
    updateInIds = vi.fn().mockReturnValue({ is: updateIsNull });
    updateInTypes = vi.fn().mockReturnValue({ is: updateIsNull });
    updateEqResource = vi.fn().mockReturnValue({ in: updateInTypes });
    updateEqUser = vi.fn().mockReturnValue({ eq: updateEqResource });

    const selectIsNull = vi.fn().mockImplementation(async () => countResult);
    const selectEqUser = vi.fn().mockReturnValue({ is: selectIsNull });

    const from = vi.fn().mockReturnValue({
      update: vi.fn().mockReturnValue({ eq: updateEqUser, in: updateInIds }),
      select: vi.fn().mockReturnValue({ eq: selectEqUser }),
    });

    TestBed.configureTestingModule({
      providers: [
        AppNotificationsService,
        { provide: IS_BROWSER, useValue: true },
        {
          provide: AppDialogsService,
          useValue: { openNotificationsDialog: vi.fn() },
        },
        {
          provide: SupabaseService,
          useValue: {
            whenReady: vi.fn().mockResolvedValue(undefined),
            authUserId: () => authUserId,
            hasClient: true,
            client: { from },
          },
        },
      ],
    });

    service = TestBed.inject(AppNotificationsService);
  });

  it('marks unread ascent notifications as read, bumps readVersion and refreshes unreadCount', async () => {
    service.unreadCount.set(3);
    countResult = { count: 1, error: null };

    await service.markAscentNotificationsAsRead(42);

    expect(updateEqUser).toHaveBeenCalledWith('user_id', 'user-1');
    expect(updateEqResource).toHaveBeenCalledWith('resource_id', '42');
    expect(updateInTypes).toHaveBeenCalledWith('type', [
      NotificationTypes.LIKE,
      NotificationTypes.COMMENT,
      NotificationTypes.MENTION,
      NotificationTypes.LIKED_COMMENT,
      'liked_comment',
    ]);
    expect(updateIsNull).toHaveBeenCalledWith('read_at', null);
    expect(service.readVersion()).toBe(1);
    expect(service.unreadCount()).toBe(1);
  });

  it('skips update when user is not authenticated or ascentId is blank', async () => {
    authUserId = null;
    await service.markAscentNotificationsAsRead(42);
    expect(updateEqUser).not.toHaveBeenCalled();

    authUserId = 'user-1';
    await service.markAscentNotificationsAsRead('   ');
    expect(updateEqUser).not.toHaveBeenCalled();
  });

  it('batches markManyAsRead with deduplicated ids and optional readVersion bump', async () => {
    service.unreadCount.set(4);
    countResult = { count: 2, error: null };

    await service.markManyAsRead(['n1', 'n2', 'n1'], {
      bumpReadVersion: false,
    });

    expect(updateInIds).toHaveBeenCalledWith('id', ['n1', 'n2']);
    expect(updateIsNull).toHaveBeenCalledWith('read_at', null);
    expect(service.readVersion()).toBe(0);
    expect(service.unreadCount()).toBe(2);
  });
});
