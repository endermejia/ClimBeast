import { inject, Injectable, signal } from '@angular/core';

import { RealtimeChannel } from '@supabase/supabase-js';

import {
  NotificationInsertDto,
  NotificationTypes,
  NotificationWithActor,
  UserProfileDto,
} from '../models';

import { connectRealtimeChannel } from '../utils';

import { IS_BROWSER } from '../app/is-browser';
import { AppDialogsService } from './app-dialogs.service';

import { SupabaseService } from './supabase.service';

@Injectable({
  providedIn: 'root',
})
export class AppNotificationsService {
  private readonly supabase = inject(SupabaseService);
  private readonly appDialogs = inject(AppDialogsService);
  private readonly isBrowser = inject(IS_BROWSER);

  readonly unreadCount = signal(0);
  readonly readVersion = signal(0);

  async getNotifications(): Promise<NotificationWithActor[]> {
    if (!this.isBrowser) return [];
    await this.supabase.whenReady();
    const userId = this.supabase.authUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase.client
      .from('notifications')
      .select('*, actor:user_profiles!notifications_actor_id_fkey(*)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      console.error('[AppNotificationsService] getNotifications error', error);
      return [];
    }

    const typedData = data as (NotificationWithActor & {
      actor: UserProfileDto | UserProfileDto[];
      resource_id: number;
    })[];

    // Fetch related resource info (e.g. ascent route name)
    const notifications = typedData.map((d) => ({
      ...d,
      actor: Array.isArray(d.actor) ? d.actor[0] : d.actor,
    }));

    // Collect ascent IDs to fetch route names
    const ascentIds = notifications
      .filter(
        (n) =>
          (n.type === NotificationTypes.LIKE ||
            n.type === NotificationTypes.COMMENT ||
            n.type === NotificationTypes.MENTION ||
            n.type === NotificationTypes.LIKED_COMMENT) &&
          n.resource_id,
      )
      .map((n) => Number(n.resource_id));

    if (ascentIds.length > 0) {
      const { data: ascents } = await this.supabase.client
        .from('route_ascents')
        .select('id, routes(name)')
        .in('id', ascentIds);

      if (ascents) {
        const ascentMap = new Map(
          ascents.map((a) => [
            a.id,
            (a.routes as { name: string } | null | undefined)?.name,
          ]),
        );
        notifications.forEach((n) => {
          if (
            (n.type === NotificationTypes.LIKE ||
              n.type === NotificationTypes.COMMENT ||
              n.type === NotificationTypes.MENTION ||
              n.type === NotificationTypes.LIKED_COMMENT) &&
            n.resource_id
          ) {
            const routeName = ascentMap.get(Number(n.resource_id));
            if (routeName) {
              (
                n as NotificationWithActor & {
                  resource_name: string;
                }
              ).resource_name = routeName;
            }
          }
        });
      }
    }

    return notifications;
  }

  async createNotification(payload: NotificationInsertDto): Promise<void> {
    if (!this.isBrowser) return;
    await this.supabase.whenReady();

    // Don't notify yourself
    if (payload.user_id === payload.actor_id) return;

    const { error } = await this.supabase.client
      .from('notifications')
      .insert(payload);

    if (error) {
      console.error(
        '[AppNotificationsService] createNotification error',
        error,
      );
    } else {
      // We could emit something here or rely on polling/realtime
    }
  }

  async createNotifications(payloads: NotificationInsertDto[]): Promise<void> {
    if (!this.isBrowser) return;
    await this.supabase.whenReady();

    const validPayloads = payloads.filter((p) => p.user_id !== p.actor_id);
    if (validPayloads.length === 0) return;

    const { error } = await this.supabase.client
      .from('notifications')
      .insert(validPayloads);

    if (error) {
      console.error(
        '[AppNotificationsService] createNotifications error',
        error,
      );
    } else {
      // We could emit something here or rely on polling/realtime
    }
  }

  async markAsRead(id: string): Promise<void> {
    await this.markManyAsRead([id]);
  }

  async markManyAsRead(
    ids: string[],
    options: { bumpReadVersion?: boolean } = {},
  ): Promise<void> {
    if (!this.isBrowser) return;
    const uniqueIds = [...new Set(ids.filter(Boolean))];
    if (uniqueIds.length === 0) return;

    await this.supabase.whenReady();

    const { error } = await this.supabase.client
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .in('id', uniqueIds)
      .is('read_at', null);

    if (error) {
      console.error('[AppNotificationsService] markManyAsRead error', error);
    } else {
      if (options.bumpReadVersion ?? true) {
        this.readVersion.update((v) => v + 1);
      }
      await this.refreshUnreadCount();
    }
  }

  async markAscentNotificationsAsRead(
    ascentId: number | string,
  ): Promise<void> {
    if (!this.isBrowser) return;
    await this.supabase.whenReady();
    const userId = this.supabase.authUserId();
    if (!userId) return;

    const resourceId = String(ascentId).trim();
    if (!resourceId) return;

    const { error } = await this.supabase.client
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('resource_id', resourceId)
      .in('type', [
        NotificationTypes.LIKE,
        NotificationTypes.COMMENT,
        NotificationTypes.MENTION,
        NotificationTypes.LIKED_COMMENT,
        'liked_comment',
      ])
      .is('read_at', null);

    if (error) {
      console.error(
        '[AppNotificationsService] markAscentNotificationsAsRead error',
        error,
      );
    } else {
      this.readVersion.update((v) => v + 1);
      await this.refreshUnreadCount();
    }
  }

  async markAllAsRead(): Promise<void> {
    if (!this.isBrowser) return;
    await this.supabase.whenReady();
    const userId = this.supabase.authUserId();
    if (!userId) return;

    const { error } = await this.supabase.client
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', userId)
      .is('read_at', null);

    if (error) {
      console.error('[AppNotificationsService] markAllAsRead error', error);
    } else {
      this.unreadCount.set(0);
      this.readVersion.update((v) => v + 1);
    }
  }

  async refreshUnreadCount(): Promise<void> {
    if (!this.isBrowser) return;
    await this.supabase.whenReady();
    const userId = this.supabase.authUserId();
    if (!userId) return;

    const { count, error } = await this.supabase.client
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('read_at', null);

    if (!error) {
      this.unreadCount.set(count ?? 0);
    }
  }

  watchNotifications(
    callback: (payload: NotificationInsertDto) => void,
  ): RealtimeChannel | null {
    if (!this.isBrowser || !this.supabase.hasClient) return null;
    const userId = this.supabase.authUserId();
    if (!userId) return null;

    const channel = this.supabase.client.channel(`notifications-${userId}`).on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        callback(payload.new as NotificationInsertDto);
      },
    );

    return connectRealtimeChannel(channel);
  }

  openNotifications(): void {
    this.appDialogs.openNotificationsDialog();
  }
}
