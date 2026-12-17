import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  resource,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  TuiAppearance,
  TuiDialogContext,
  TuiIcon,
  TuiScrollbar,
} from '@taiga-ui/core';
import { TuiAvatar, TuiBadgeNotification, TuiSkeleton } from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { firstValueFrom } from 'rxjs';

import { AppNotificationsService } from '../../services/app-notifications.service';
import { AscentsService } from '../../services/ascents.service';
import { LanguageService } from '../../services/language.service';
import { MessagingService } from '../../services/messaging.service';
import { SupabaseService } from '../../services/supabase.service';

import {
  NotificationWithActor,
  NotificationTypes,
  NotificationType,
} from '../../models';

import { AvatarUrlPipe } from '../../pipes';

import { EmptyStateComponent } from '../ui/empty-state';

interface GroupedNotification {
  id: string;
  type: NotificationType | string;
  resource_id?: string | number;
  resource_name?: string;
  actors: { name: string; avatar?: string | null }[];
  actor_id: string;
  created_at: string;
  read_at?: string;
  ids: string[];
  count: number;
  hasUnread: boolean;
  actorsText?: string;
  notificationTextKey?: string;
}

@Component({
  selector: 'app-notifications-dialog',
  imports: [
    AvatarUrlPipe,
    DatePipe,
    EmptyStateComponent,
    TranslatePipe,
    TuiAppearance,
    TuiAvatar,
    TuiBadgeNotification,
    TuiIcon,
    TuiScrollbar,
    TuiSkeleton,
  ],
  template: `
    <div class="flex flex-col h-[60dvh] min-h-[400px] -m-4">
      <tui-scrollbar #scrollContainer class="grow min-h-0">
        <div class="flex flex-col">
          @for (group of groupedNotifications(); track group.id) {
            <button
              #notifRow
              [attr.data-group-id]="group.id"
              class="relative flex gap-3 p-4 border-b border-(--tui-border-normal) last:border-0 text-left transition-colors w-full hover:bg-(--tui-background-neutral-1)"
              (click)="onNotificationClick(group)"
            >
              <span tuiAvatar size="s">
                @if (group.actors[0]?.avatar; as avatar) {
                  <img [src]="avatar | avatarUrl" alt="avatar" />
                } @else {
                  <tui-icon icon="@tui.user" />
                }
              </span>
              <div class="flex flex-col grow min-w-0">
                <div class="flex justify-between items-start gap-2">
                  <span class="text-sm">
                    <span class="font-bold">{{ group.actorsText }}</span>
                    {{
                      group.notificationTextKey
                        | translate: { routeName: group.resource_name || '' }
                    }}
                  </span>
                  <div class="flex flex-col items-end gap-1">
                    <span
                      class="text-[10px] opacity-50 whitespace-nowrap pt-0.5"
                    >
                      {{ group.created_at | date: 'd/M/yy, HH:mm' }}
                    </span>
                    @if (group.hasUnread) {
                      <tui-badge-notification tuiAppearance="accent" size="m">
                        {{ group.count }}
                      </tui-badge-notification>
                    }
                  </div>
                </div>
              </div>
            </button>
          } @empty {
            @if (!loading()) {
              <div class="py-20">
                <app-empty-state icon="@tui.bell" />
              </div>
            }
          }

          @if (loading()) {
            <div class="flex flex-col" aria-busy="true">
              @for (i of [1, 2, 3, 4, 5]; track i) {
                <div
                  class="flex gap-3 p-4 border-b border-(--tui-border-normal) last:border-0"
                >
                  <div
                    [tuiSkeleton]="true"
                    class="w-8 h-8 rounded-full shrink-0"
                  ></div>
                  <div class="flex flex-col gap-2 grow min-w-0">
                    <div
                      [tuiSkeleton]="true"
                      class="h-4 w-3/4 rounded-full"
                    ></div>
                    <div
                      [tuiSkeleton]="true"
                      class="h-3 w-1/2 rounded-full"
                    ></div>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      </tui-scrollbar>
    </div>
  `,
})
export class NotificationsDialogComponent {
  protected readonly supabase = inject(SupabaseService);
  private readonly notificationsService = inject(AppNotificationsService);
  private readonly translate = inject(TranslateService);
  protected readonly context = injectContext<TuiDialogContext<void, void>>();
  private readonly ascentsService = inject(AscentsService);
  protected readonly languageService = inject(LanguageService);
  protected readonly messagingService = inject(MessagingService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly scrollContainer = viewChild('scrollContainer', {
    read: ElementRef,
  });
  private readonly notifRows =
    viewChildren<ElementRef<HTMLElement>>('notifRow');

  private readonly markedIds = new Set<string>();
  private readonly pendingReadIds = new Set<string>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly notificationsResource = resource<
    NotificationWithActor[],
    number
  >({
    params: () => this.notificationsService.readVersion(),
    loader: () => this.notificationsService.getNotifications(),
  });

  protected readonly groupedNotifications = computed(() => {
    this.languageService.i18nTick();
    const notifications = this.notificationsResource.value() ?? [];
    return this.groupNotifications(notifications).map((group) => ({
      ...group,
      actorsText: this.getActorsText(group),
      notificationTextKey: this.getNotificationText(group),
    }));
  });

  protected readonly loading = computed(() =>
    this.notificationsResource.isLoading(),
  );

  constructor() {
    effect((onCleanup) => {
      const rows = this.notifRows();
      const rootEl = this.scrollContainer()?.nativeElement as
        HTMLElement | undefined;
      const groups = untracked(() => this.groupedNotifications());
      const rawNotifications = untracked(
        () => this.notificationsResource.value() ?? [],
      );
      if (rows.length === 0 || groups.length === 0) return;

      const unreadSet = new Set(
        rawNotifications.filter((n) => !n.read_at).map((n) => n.id),
      );
      if (unreadSet.size === 0) return;

      const groupUnreadIds = new Map<string, string[]>();
      for (const g of groups) {
        const ids = g.ids.filter(
          (id) => unreadSet.has(id) && !this.markedIds.has(id),
        );
        if (ids.length > 0) {
          groupUnreadIds.set(g.id, ids);
        }
      }
      if (groupUnreadIds.size === 0) return;

      if (typeof IntersectionObserver === 'undefined') {
        for (const ids of groupUnreadIds.values()) {
          this.queueReadIds(ids);
        }
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const el = entry.target as HTMLElement;
            const groupId = el.dataset['groupId'];
            if (groupId) {
              const ids = groupUnreadIds.get(groupId);
              if (ids) {
                this.queueReadIds(ids);
                groupUnreadIds.delete(groupId);
              }
            }
            observer.unobserve(el);
          }
        },
        {
          root: rootEl ?? null,
          threshold: 0.4,
        },
      );

      for (const row of rows) {
        const el = row.nativeElement;
        const groupId = el.dataset['groupId'];
        if (groupId && groupUnreadIds.has(groupId)) {
          observer.observe(el);
        }
      }

      onCleanup(() => observer.disconnect());
    });

    this.destroyRef.onDestroy(() => {
      if (this.flushTimer !== null) {
        clearTimeout(this.flushTimer);
        this.flushTimer = null;
      }
      this.flushPendingReads();
    });
  }

  private queueReadIds(ids: string[]): void {
    let added = false;
    for (const id of ids) {
      if (!this.markedIds.has(id)) {
        this.markedIds.add(id);
        this.pendingReadIds.add(id);
        added = true;
      }
    }
    if (!added) return;
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
    }
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flushPendingReads();
    }, 450);
  }

  private flushPendingReads(): void {
    if (this.pendingReadIds.size === 0) return;
    const batch = Array.from(this.pendingReadIds);
    this.pendingReadIds.clear();
    void this.notificationsService.markManyAsRead(batch, {
      bumpReadVersion: false,
    });
  }

  protected getNotificationText(group: GroupedNotification): string {
    const uniqueActorsCount = new Set(
      group.actors.map((a) => a.name).filter(Boolean),
    ).size;
    const isPlural = uniqueActorsCount > 1;

    switch (group.type) {
      case NotificationTypes.LIKE:
        return isPlural
          ? 'notifications.likedAscentPlural'
          : 'notifications.likedAscent';
      case NotificationTypes.COMMENT:
        return isPlural
          ? 'notifications.commentedAscentPlural'
          : 'notifications.commentedAscent';
      case NotificationTypes.MENTION:
        return isPlural
          ? 'notifications.mentionPlural'
          : 'notifications.mention';
      case NotificationTypes.LIKED_COMMENT:
        return isPlural
          ? 'notifications.likedCommentPlural'
          : 'notifications.likedComment';
      case NotificationTypes.MESSAGE:
        return 'notifications.sentMessage';
      case NotificationTypes.FOLLOW:
        return 'notifications.newFollower';
      case NotificationTypes.FOLLOW_REQUEST:
        return 'notifications.followRequest';
      case NotificationTypes.FOLLOW_ACCEPTED:
        return 'notifications.followAccepted';
      default:
        return 'notifications.unknown';
    }
  }

  protected getActorsText(group: GroupedNotification): string {
    const names = group.actors.map((a) => a.name);
    // Unique names
    const uniqueNames = [...new Set(names)];
    const count = uniqueNames.length;

    const formatter = new Intl.ListFormat(this.translate.currentLang || 'en', {
      style: 'long',
      type: 'conjunction',
    });

    if (count > 3) {
      const othersText = this.translate.instant('notifications.andOthers', {
        count: count - 2,
      });
      return formatter.format([...uniqueNames.slice(0, 2), othersText]);
    }

    return formatter.format(uniqueNames);
  }

  protected onNotificationClick(group: GroupedNotification) {
    // Mark any not-yet-flushed unread IDs in the group as read
    const unreadIds = group.ids.filter(
      (id) =>
        !this.markedIds.has(id) &&
        !this.notificationsResource.value()?.find((n) => n.id === id)?.read_at,
    );

    if (unreadIds.length > 0) {
      unreadIds.forEach((id) => this.markedIds.add(id));
      void this.notificationsService.markManyAsRead(unreadIds);
    }

    if (
      group.type === NotificationTypes.LIKE ||
      group.type === NotificationTypes.COMMENT ||
      group.type === NotificationTypes.MENTION ||
      group.type === NotificationTypes.LIKED_COMMENT
    ) {
      const ascentId = group.resource_id;
      if (
        ascentId !== undefined &&
        ascentId !== null &&
        String(ascentId).trim() !== ''
      ) {
        this.context.completeWith();
        void firstValueFrom(this.ascentsService.openAscentDialog(ascentId), {
          defaultValue: undefined,
        });
      }
    } else if (group.type === NotificationTypes.MESSAGE) {
      this.context.completeWith();
      this.messagingService.openChatDialog(
        group.resource_id
          ? { roomId: String(group.resource_id) }
          : { userId: group.actor_id },
      );
    } else if (
      group.type === NotificationTypes.FOLLOW ||
      group.type === NotificationTypes.FOLLOW_REQUEST ||
      group.type === NotificationTypes.FOLLOW_ACCEPTED
    ) {
      this.context.completeWith();
      void this.router.navigate(['/profile', group.actor_id]);
    }
  }

  private groupNotifications(
    notifications: NotificationWithActor[],
  ): GroupedNotification[] {
    const groups: GroupedNotification[] = [];
    const processedIds = new Set<string>();

    for (const notif of notifications) {
      if (processedIds.has(notif.id)) continue;

      if (
        (notif.type === NotificationTypes.LIKE ||
          notif.type === NotificationTypes.COMMENT ||
          notif.type === NotificationTypes.MENTION ||
          notif.type === NotificationTypes.LIKED_COMMENT) &&
        notif.resource_id
      ) {
        // Group by type and resource_id
        const groupItems = notifications.filter(
          (n) =>
            !processedIds.has(n.id) &&
            n.type === notif.type &&
            n.resource_id === notif.resource_id,
        );

        const ids = groupItems.map((n) => n.id);
        ids.forEach((id) => processedIds.add(id));

        const hasUnread = groupItems.some((n) => !n.read_at);
        const newest = groupItems[0]; // Assuming input is sorted by date desc

        groups.push({
          id: newest.id,
          type: newest.type,
          resource_id: newest.resource_id ?? undefined,
          resource_name: newest.resource_name,
          actors: groupItems.map((n) => ({
            name: n.actor?.name ?? '',
            avatar: n.actor?.avatar,
          })),
          actor_id: newest.actor_id ?? '',
          created_at: newest.created_at ?? '',
          read_at: hasUnread ? undefined : (newest.read_at ?? undefined),
          ids,
          count: groupItems.length,
          hasUnread,
        });
      } else {
        processedIds.add(notif.id);
        groups.push({
          id: notif.id,
          type: notif.type,
          resource_id: notif.resource_id ?? undefined,
          resource_name: notif.resource_name,
          actors: [
            { name: notif.actor?.name ?? '', avatar: notif.actor?.avatar },
          ],
          actor_id: notif.actor_id ?? '',
          created_at: notif.created_at ?? '',
          read_at: notif.read_at ?? undefined,
          ids: [notif.id],
          count: 1,
          hasUnread: !notif.read_at,
        });
      }
    }

    // Ensure sorted by created_at desc
    return groups.sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
  }
}

export default NotificationsDialogComponent;
