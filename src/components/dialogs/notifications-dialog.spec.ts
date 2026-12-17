import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';

import { TranslateModule } from '@ngx-translate/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppNotificationsService } from '../../services/app-notifications.service';
import { AscentsService } from '../../services/ascents.service';
import { LanguageService } from '../../services/language.service';
import { MessagingService } from '../../services/messaging.service';
import { SupabaseService } from '../../services/supabase.service';

import { NotificationTypes, NotificationWithActor } from '../../models';

import { NotificationsDialogComponent } from './notifications-dialog';

describe('NotificationsDialogComponent', () => {
  let markManyAsRead: ReturnType<typeof vi.fn>;
  let observerCallback: IntersectionObserverCallback | null = null;
  let observedElements: Element[] = [];
  const originalIO = globalThis.IntersectionObserver;

  beforeEach(() => {
    vi.useFakeTimers();
    markManyAsRead = vi.fn().mockResolvedValue(undefined);
    observerCallback = null;
    observedElements = [];

    globalThis.IntersectionObserver = class {
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb;
      }
      observe(el: Element): void {
        observedElements.push(el);
      }
      unobserve = vi.fn();
      disconnect = vi.fn();
      takeRecords = vi.fn(() => []);
      readonly root = null;
      readonly rootMargin = '';
      readonly thresholds = [0.4];
    } as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.IntersectionObserver = originalIO;
    TestBed.resetTestingModule();
  });

  async function setup(notifications: NotificationWithActor[]) {
    await TestBed.configureTestingModule({
      imports: [NotificationsDialogComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: { completeWith: vi.fn() },
        },
        {
          provide: AppNotificationsService,
          useValue: {
            readVersion: signal(0),
            getNotifications: vi.fn().mockResolvedValue(notifications),
            markManyAsRead,
          },
        },
        {
          provide: AscentsService,
          useValue: { openAscentDialog: vi.fn() },
        },
        {
          provide: LanguageService,
          useValue: { i18nTick: signal(0) },
        },
        {
          provide: MessagingService,
          useValue: { openChatDialog: vi.fn() },
        },
        {
          provide: SupabaseService,
          useValue: { getAvatarUrl: vi.fn().mockReturnValue('') },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(NotificationsDialogComponent);
    fixture.detectChanges();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();
    return fixture;
  }

  it('does not render a mark-all-read button and batches visible unread notifications', async () => {
    const notifications: NotificationWithActor[] = [
      {
        id: 'n-unread-1',
        user_id: 'u1',
        actor_id: 'a1',
        type: NotificationTypes.FOLLOW,
        resource_id: null,
        created_at: '2026-12-17T08:00:00Z',
        read_at: null,
        actor: { name: 'Ana', avatar: null } as NotificationWithActor['actor'],
      },
      {
        id: 'n-unread-2',
        user_id: 'u1',
        actor_id: 'a2',
        type: NotificationTypes.FOLLOW,
        resource_id: null,
        created_at: '2026-12-17T07:59:00Z',
        read_at: null,
        actor: { name: 'Luis', avatar: null } as NotificationWithActor['actor'],
      },
      {
        id: 'n-read-1',
        user_id: 'u1',
        actor_id: 'a3',
        type: NotificationTypes.FOLLOW,
        resource_id: null,
        created_at: '2026-12-17T07:50:00Z',
        read_at: '2026-12-17T07:55:00Z',
        actor: {
          name: 'Marta',
          avatar: null,
        } as NotificationWithActor['actor'],
      },
    ];

    const fixture = await setup(notifications);
    const el: HTMLElement = fixture.nativeElement;

    expect(el.textContent).not.toContain('markAllRead');
    // Only the 2 unread rows are observed (not the already-read row)
    expect(observedElements.length).toBe(2);

    // Simulate both unread rows becoming visible in the scroll container
    observerCallback!(
      observedElements.map(
        (target) =>
          ({
            target,
            isIntersecting: true,
          }) as IntersectionObserverEntry,
      ),
      {} as IntersectionObserver,
    );

    // Debounced batch flush
    expect(markManyAsRead).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);

    expect(markManyAsRead).toHaveBeenCalledTimes(1);
    expect(markManyAsRead).toHaveBeenCalledWith(['n-unread-1', 'n-unread-2'], {
      bumpReadVersion: false,
    });
  });

  it('flushes pending visible unread notifications immediately when dialog closes', async () => {
    const notifications: NotificationWithActor[] = [
      {
        id: 'n-unread-1',
        user_id: 'u1',
        actor_id: 'a1',
        type: NotificationTypes.FOLLOW,
        resource_id: null,
        created_at: '2026-12-17T08:00:00Z',
        read_at: null,
        actor: { name: 'Ana', avatar: null } as NotificationWithActor['actor'],
      },
    ];

    const fixture = await setup(notifications);
    observerCallback!(
      [
        {
          target: observedElements[0],
          isIntersecting: true,
        } as IntersectionObserverEntry,
      ],
      {} as IntersectionObserver,
    );

    expect(markManyAsRead).not.toHaveBeenCalled();
    fixture.destroy();

    expect(markManyAsRead).toHaveBeenCalledTimes(1);
    expect(markManyAsRead).toHaveBeenCalledWith(['n-unread-1'], {
      bumpReadVersion: false,
    });
  });
});
