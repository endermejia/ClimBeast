import {
  Component,
  computed,
  effect,
  inject,
  resource,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  TuiButton,
  TuiDialogContext,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiScrollbar,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiAvatar, TuiSkeleton } from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe } from '@ngx-translate/core';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { AscentsService } from '../../services/ascents.service';

import { FollowsService } from '../../services/follows.service';
import { SupabaseService } from '../../services/supabase.service';

import { UserProfileBasicDto, UserProfileDto } from '../../models';

import { AvatarUrlPipe } from '../../pipes';

import { IS_BROWSER } from '../../app/is-browser';

import { EmptyStateComponent } from '../ui/empty-state';

export type UserListType =
  'followers' | 'following' | 'ascent-likes' | 'comment-likes';

export interface UserListDialogData {
  userId?: string;
  ascentId?: number;
  commentId?: number;
  type: UserListType;
}

@Component({
  selector: 'app-user-list-dialog',
  imports: [
    AvatarUrlPipe,
    EmptyStateComponent,
    RouterLink,
    TranslatePipe,
    TuiAvatar,
    TuiButton,
    TuiIcon,
    TuiInput,
    TuiLabel,
    TuiScrollbar,
    TuiSkeleton,
    TuiTextfield,
  ],
  template: `
    <div class="flex flex-col h-[60dvh] min-h-[400px] -m-4">
      <!-- Search Header -->
      <div class="sticky top-0 z-10">
        <tui-textfield
          tuiTextfieldSize="m"
          class="w-full bg-(--tui-background-base)"
        >
          <label tuiLabel for="user-search">
            {{ 'search' | translate }}
          </label>
          <input
            tuiInput
            #userSearch
            id="user-search"
            autocomplete="off"
            [value]="query()"
            (input)="query.set(userSearch.value)"
          />
        </tui-textfield>
      </div>

      <tui-scrollbar class="grow min-h-0">
        <div class="flex flex-col gap-1">
          @for (user of users(); track user.id) {
            <a
              class="flex items-center gap-3 p-3 hover:bg-(--tui-background-neutral-1) transition-colors rounded-xl cursor-pointer"
              [routerLink]="['/profile', user.id]"
              (click)="context.completeWith(true)"
            >
              <span tuiAvatar size="m" class="flex-none">
                @if (user.avatar) {
                  <img [src]="user.avatar | avatarUrl" [alt]="user.name" />
                } @else {
                  <tui-icon icon="@tui.user" />
                }
              </span>
              <div class="flex flex-col grow min-w-0">
                <span class="font-bold text-text truncate">{{
                  user.name
                }}</span>
                @if (user.city) {
                  <span class="text-xs opacity-50 truncate">{{
                    user.city
                  }}</span>
                }
              </div>

              @if (user.id !== supabase.authUserId()) {
                @if (followedIds().has(user.id)) {
                  <button
                    tuiButton
                    appearance="secondary-grayscale"
                    size="s"
                    type="button"
                    (click)="onUnfollow(user, $event)"
                  >
                    {{ 'followingStatus' | translate }}
                  </button>
                } @else {
                  <button
                    tuiButton
                    appearance="action"
                    size="s"
                    type="button"
                    (click)="onFollow(user, $event)"
                  >
                    {{ 'follow' | translate }}
                  </button>
                }
              }
            </a>
          } @empty {
            @if (!loading()) {
              <div class="py-12">
                <app-empty-state [icon]="emptyIcon()" />
              </div>
            }
          }

          @if (loading()) {
            <div class="flex flex-col gap-1" aria-busy="true">
              @for (i of [1, 2, 3, 4, 5]; track i) {
                <div class="flex items-center gap-3 p-3 rounded-xl">
                  <div
                    [tuiSkeleton]="true"
                    class="w-10 h-10 rounded-full shrink-0"
                  ></div>
                  <div class="flex flex-col gap-1.5 grow min-w-0">
                    <div
                      [tuiSkeleton]="true"
                      class="h-4 w-36 rounded-full"
                    ></div>
                    <div
                      [tuiSkeleton]="true"
                      class="h-3 w-24 rounded-full"
                    ></div>
                  </div>
                  <div
                    [tuiSkeleton]="true"
                    class="h-8 w-20 rounded-full shrink-0"
                  ></div>
                </div>
              }
            </div>
          }

          @if (hasMore() && !loading()) {
            <div
              class="flex items-center gap-3 p-3 rounded-xl"
              aria-busy="true"
            >
              <div
                [tuiSkeleton]="true"
                class="w-10 h-10 rounded-full shrink-0"
              ></div>
              <div class="flex flex-col gap-1.5 grow min-w-0">
                <div [tuiSkeleton]="true" class="h-4 w-36 rounded-full"></div>
                <div [tuiSkeleton]="true" class="h-3 w-24 rounded-full"></div>
              </div>
            </div>
          }
        </div>
      </tui-scrollbar>
    </div>
  `,
})
export class UserListDialogComponent {
  private readonly isBrowser = inject(IS_BROWSER);
  protected readonly supabase = inject(SupabaseService);
  private readonly followsService = inject(FollowsService);
  private readonly ascentsService = inject(AscentsService);
  protected readonly context =
    injectContext<TuiDialogContext<boolean, UserListDialogData>>();
  private readonly appDialogs = inject(AppDialogsService);

  protected readonly userId = this.context.data.userId;
  protected readonly ascentId = this.context.data.ascentId;
  protected readonly commentId = this.context.data.commentId;
  protected readonly type = this.context.data.type;

  protected readonly query = signal('');
  protected readonly page = signal(0);
  protected readonly pageSize = 20;

  protected readonly followedIds = signal<Set<string>>(new Set());

  protected readonly usersResource = resource({
    params: () => ({
      userId: this.userId,
      ascentId: this.ascentId,
      commentId: this.commentId,
      type: this.type,
      query: this.query(),
      page: this.page(),
    }),
    loader: async ({ params }) => {
      if (!this.isBrowser) return { items: [], total: 0 };

      switch (params.type) {
        case 'followers':
          if (!params.userId) return { items: [], total: 0 };
          return await this.followsService.getFollowersPaginated(
            params.userId,
            params.page,
            this.pageSize,
            params.query,
          );
        case 'following':
          if (!params.userId) return { items: [], total: 0 };
          return await this.followsService.getFollowingPaginated(
            params.userId,
            params.page,
            this.pageSize,
            params.query,
          );
        case 'ascent-likes':
          if (!params.ascentId) return { items: [], total: 0 };
          return await this.ascentsService.getLikesPaginated(
            params.ascentId,
            params.page,
            this.pageSize,
            params.query,
          );
        case 'comment-likes':
          if (!params.commentId) return { items: [], total: 0 };
          return await this.ascentsService.getCommentLikesPaginated(
            params.commentId,
            params.page,
            this.pageSize,
            params.query,
          );
        default:
          return { items: [], total: 0 };
      }
    },
  });

  protected readonly users = signal<
    (UserProfileBasicDto & Partial<UserProfileDto>)[]
  >([]);
  protected readonly total = computed(
    () => this.usersResource.value()?.total ?? 0,
  );
  protected readonly loading = computed(() => this.usersResource.isLoading());
  protected readonly hasMore = computed(
    () => this.users().length < this.total(),
  );
  protected readonly emptyIcon = computed(() => {
    switch (this.type) {
      case 'ascent-likes':
      case 'comment-likes':
        return '@tui.heart';
      default:
        return '@tui.users';
    }
  });

  constructor() {
    effect(() => {
      this.followsService.followChange();
      if (this.isBrowser) {
        void this.loadFollowedIds();
      }
    });

    // Reset users when query changes
    effect(() => {
      this.query();
      this.page.set(0);
      this.users.set([]);
    });

    // Append users when resource updates
    effect(() => {
      const res = this.usersResource.value();
      if (res && res.items.length > 0) {
        this.users.update((current) => {
          const currentIds = new Set(current.map((u) => u.id));
          const newItems = res.items.filter((u) => !currentIds.has(u.id));
          return [...current, ...newItems];
        });
      }
    });
  }

  onIntersection(entries: IntersectionObserverEntry[]) {
    if (entries[0].isIntersecting && this.hasMore() && !this.loading()) {
      this.page.update((p) => p + 1);
    }
  }

  protected async loadFollowedIds() {
    if (!this.isBrowser) return;
    const ids = await this.followsService.getFollowedIds();
    this.followedIds.set(new Set(ids));
  }

  protected onFollow(
    user: UserProfileBasicDto & Partial<UserProfileDto>,
    event: Event,
  ) {
    event.preventDefault();
    event.stopPropagation();
    void this.followsService.follow(user.id);
    // followedIds and followChange signal will be updated by followsService
    this.followedIds.update((ids) => {
      const next = new Set(ids);
      next.add(user.id);
      return next;
    });
  }

  protected async onUnfollow(
    user: UserProfileBasicDto & Partial<UserProfileDto>,
    event: Event,
  ) {
    event.preventDefault();
    event.stopPropagation();

    const confirmed = await this.appDialogs.confirm({
      labelKey: 'unfollow',
      contentKey: 'unfollowConfirm',
      contentParams: { name: user.name },
      yesKey: 'unfollow',
      noKey: 'cancel',
      appearance: 'negative',
    });

    if (confirmed) {
      const success = await this.followsService.unfollow(user.id);
      if (success) {
        this.followedIds.update((ids) => {
          const next = new Set(ids);
          next.delete(user.id);
          return next;
        });
        // If we are in the "following" list of our own profile, we might want to remove the user from the list
        // but the user didn't ask for that, they just asked for the button.
        // Usually, the button would change to "Follow" or the user would disappear.
        // For now, I'll just update followedIds which will change the button if it were Followers list.
        // In Following list, the button stays "Unfollow" unless we remove the user.
      }
    }
  }
}
