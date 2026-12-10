import {
  Component,
  computed,
  effect,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { TuiIcon, TuiLink, TuiScrollbar } from '@taiga-ui/core';
import { TuiAvatar, TuiSkeleton } from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

import { FollowsService } from '../../services/follows.service';
import { SupabaseService } from '../../services/supabase.service';

import { AscentTypeComponent } from '../../components/ascent/ascent-type';

import { AscentType, AscentTypes } from '../../models';

import { AscentDatePipe, AvatarUrlPipe, InitialsPipe } from '../../pipes';
import { safeResourceValue } from '../../utils';

import { IS_BROWSER } from '../../app/is-browser';

export interface FriendRouteAscent {
  id: number | string;
  userId: string;
  userName: string;
  userAvatar: string | null;
  type: AscentType | null;
  date: string | null;
}

interface RawFriendAscentRow {
  id: number | string;
  user_id: string;
  type: AscentType | null;
  date: string | null;
}

interface FriendProfileRow {
  id: string;
  name: string | null;
  avatar: string | null;
}

@Component({
  selector: 'app-route-friends-ascents-hint',
  imports: [
    AscentDatePipe,
    AscentTypeComponent,
    AvatarUrlPipe,
    InitialsPipe,
    RouterLink,
    TranslatePipe,
    TuiAvatar,
    TuiIcon,
    TuiLink,
    TuiScrollbar,
    TuiSkeleton,
  ],
  host: {
    class: 'block w-72 max-w-full',
    '[attr.data-hint-loading]': 'isReady() ? null : ""',
    '[attr.data-hint-ready]': 'isReady() ? "" : null',
  },
  template: `
    <div
      class="w-full p-2 text-(--tui-text-primary) overflow-hidden min-w-0 flex flex-col gap-2"
    >
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-semibold opacity-75 truncate">
          {{ 'ascent.friendsAscents' | translate }}
        </span>
        @if (!ascentsResource.isLoading() && friends().length > 0) {
          <span class="text-xs font-bold opacity-75 shrink-0">
            {{ friends().length }}
          </span>
        }
      </div>

      @if (ascentsResource.isLoading()) {
        <div class="flex flex-col gap-2">
          @for (item of skeletonRows; track item) {
            <div class="flex items-center gap-2">
              <div
                [tuiSkeleton]="true"
                class="w-7 h-7 rounded-full shrink-0"
              ></div>
              <div class="flex flex-col gap-1 flex-1 min-w-0">
                <div [tuiSkeleton]="true" class="h-3.5 w-28 rounded-full"></div>
                <div [tuiSkeleton]="true" class="h-2.5 w-16 rounded-full"></div>
              </div>
              <div
                [tuiSkeleton]="true"
                class="h-5 w-11 rounded-full shrink-0"
              ></div>
            </div>
          }
        </div>
      } @else if (friends().length > 0) {
        <tui-scrollbar class="max-h-60">
          <div class="flex flex-col gap-2 pr-1">
            @for (friend of friends(); track friend.userId) {
              <div class="flex items-center justify-between gap-2 min-w-0">
                <a
                  tuiLink
                  [routerLink]="['/profile', friend.userId]"
                  class="flex items-center gap-2 min-w-0 flex-1 no-underline!"
                >
                  <span tuiAvatar size="s" class="rounded-full! shrink-0">
                    @if (friend.userAvatar; as avatar) {
                      <img
                        [src]="avatar | avatarUrl"
                        [alt]="friend.userName"
                        class="w-full h-full object-cover rounded-full!"
                      />
                    } @else if (friend.userName) {
                      {{ friend.userName | initials }}
                    } @else {
                      <tui-icon icon="@tui.user" />
                    }
                  </span>
                  <div class="flex flex-col min-w-0">
                    <span
                      class="text-sm font-medium truncate text-(--tui-text-primary)"
                    >
                      {{ friend.userName }}
                    </span>
                    @if (friend.date) {
                      <span class="text-[11px] opacity-60 truncate">
                        {{ friend.date | ascentDate }}
                      </span>
                    }
                  </div>
                </a>
                @if (friend.type) {
                  <app-ascent-type
                    [type]="friend.type"
                    size="xs"
                    class="shrink-0"
                  />
                }
              </div>
            }
          </div>
        </tui-scrollbar>
      } @else {
        <div class="text-xs opacity-65 py-1">
          {{ 'ascent.noFriendsAscents' | translate }}
        </div>
      }
    </div>
  `,
})
export class RouteFriendsAscentsHintComponent {
  routeId = input<number | string | null | undefined>();
  isIndoor = input<boolean>(false);

  private readonly supabase = inject(SupabaseService);
  private readonly follows = inject(FollowsService);
  private readonly isBrowser = inject(IS_BROWSER);

  protected readonly skeletonRows = [0, 1];

  protected readonly ascentsResource = resource({
    params: () => ({
      routeId: this.routeId(),
      isIndoor: this.isIndoor(),
      authUserId: this.supabase.authUserId(),
      followVersion: this.follows.followChange(),
    }),
    loader: async ({ params }): Promise<FriendRouteAscent[]> => {
      const { routeId, isIndoor, authUserId } = params;
      if (!routeId || !authUserId) return [];

      await this.supabase.whenReady();
      await this.follows.ensureFollowedIdsLoaded();

      const followedIds = Array.from(this.follows.followedIds());
      if (followedIds.length === 0) return [];

      const client = await this.supabase.getClient();

      let rawAscents: RawFriendAscentRow[] = [];
      if (isIndoor) {
        const { data, error } = await client
          .from('indoor_ascents')
          .select('id, user_id, type, date')
          .eq('route_id', String(routeId))
          .in('user_id', followedIds)
          .neq('type', AscentTypes.ATTEMPT)
          .order('date', { ascending: false });

        if (error) {
          console.error(
            '[RouteFriendsAscentsHint] Error loading indoor ascents:',
            error,
          );
          return [];
        }
        rawAscents = (data || []) as RawFriendAscentRow[];
      } else {
        const { data, error } = await client
          .from('route_ascents')
          .select('id, user_id, type, date')
          .eq('route_id', Number(routeId))
          .in('user_id', followedIds)
          .neq('type', AscentTypes.ATTEMPT)
          .order('date', { ascending: false });

        if (error) {
          console.error(
            '[RouteFriendsAscentsHint] Error loading route ascents:',
            error,
          );
          return [];
        }
        rawAscents = (data || []) as RawFriendAscentRow[];
      }

      if (rawAscents.length === 0) return [];

      // Deduplicate by user_id keeping the most recent send
      const latestByUser = new Map<string, RawFriendAscentRow>();
      for (const ascent of rawAscents) {
        if (!latestByUser.has(ascent.user_id)) {
          latestByUser.set(ascent.user_id, ascent);
        }
      }

      const userIds = Array.from(latestByUser.keys());
      const { data: profilesData, error: profilesError } = await client
        .from('user_profiles')
        .select('id, name, avatar')
        .in('id', userIds);

      if (profilesError) {
        console.error(
          '[RouteFriendsAscentsHint] Error loading user profiles:',
          profilesError,
        );
      }

      const profileMap = new Map<string, FriendProfileRow>(
        ((profilesData || []) as FriendProfileRow[]).map((p) => [p.id, p]),
      );

      return Array.from(latestByUser.values()).map((ascent) => {
        const profile = profileMap.get(ascent.user_id);
        return {
          id: ascent.id,
          userId: ascent.user_id,
          userName: profile?.name || '',
          userAvatar: profile?.avatar || null,
          type: ascent.type,
          date: ascent.date,
        };
      });
    },
  });

  protected readonly friends = computed(
    () => safeResourceValue(this.ascentsResource) ?? [],
  );

  protected readonly isReady = signal(false);

  constructor() {
    effect((onCleanup) => {
      if (this.ascentsResource.isLoading()) {
        this.isReady.set(false);
        return;
      }

      if (!this.isBrowser || typeof requestAnimationFrame === 'undefined') {
        this.isReady.set(true);
        return;
      }

      let frame1: number | null = null;
      let frame2: number | null = null;

      frame1 = requestAnimationFrame(() => {
        frame1 = null;
        frame2 = requestAnimationFrame(() => {
          frame2 = null;
          this.isReady.set(true);
        });
      });

      onCleanup(() => {
        if (frame1 !== null) cancelAnimationFrame(frame1);
        if (frame2 !== null) cancelAnimationFrame(frame2);
      });
    });
  }
}
