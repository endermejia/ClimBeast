import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  forwardRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { TuiButton, TuiHint } from '@taiga-ui/core';
import { TuiAvatar, TuiBadge } from '@taiga-ui/kit';
import { TuiHeader } from '@taiga-ui/layout';

import { TranslatePipe } from '@ngx-translate/core';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { FollowsService } from '../../services/follows.service';
import { SupabaseService } from '../../services/supabase.service';
import { UserProfilesService } from '../../services/user-profiles.service';

import { AscentDatePipe, AvatarUrlPipe, InitialsPipe } from '../../pipes';

import { UserInfoHintComponent } from '../ui/user-info-hint';

export interface AscentCardUser {
  name?: string | null;
  avatar?: string | null;
}

@Component({
  selector: 'app-ascent-card-header',
  imports: [
    AscentDatePipe,
    AvatarUrlPipe,
    InitialsPipe,
    NgTemplateOutlet,
    RouterLink,
    TranslatePipe,
    TuiAvatar,
    TuiBadge,
    TuiButton,
    TuiHeader,
    TuiHint,
    forwardRef(() => UserInfoHintComponent),
  ],
  template: `
    <header
      tuiHeader
      class="flex flex-wrap justify-between items-center gap-x-2 gap-y-0"
    >
      @if (showUser()) {
        <div
          class="flex items-center gap-3"
          [tuiHint]="userHintTemplate"
          (contextmenu.zoneless)="$event.preventDefault()"
        >
          <span class="flex items-center cursor-pointer select-none">
            <span tuiAvatar size="s">
              @if (user()?.avatar; as avatar) {
                <img [src]="avatar | avatarUrl" [alt]="user()?.name || ''" />
              } @else {
                {{ user()?.name | initials }}
              }
            </span>
          </span>
          <div class="flex flex-col select-none">
            <a
              [routerLink]="['/profile', userId()]"
              class="font-bold text-sm no-underline text-inherit cursor-pointer hover:underline"
            >
              {{ user()?.name || 'User' }}
            </a>
            @if (showDate() && date()) {
              <button
                type="button"
                class="text-xs text-left bg-transparent border-0 p-0 text-inherit cursor-pointer hover:underline w-fit"
                (click)="openCalendar($event)"
              >
                {{ date() ?? '' | ascentDate }}
              </button>
            }
          </div>
        </div>
        <ng-template #userHintTemplate>
          <app-user-info-hint
            [userId]="userId()"
            [fallbackName]="user()?.name"
            [fallbackAvatar]="user()?.avatar"
          />
        </ng-template>

        @if (userId() !== supabase.authUserId()) {
          @if (isFollowed()) {
            <button
              tuiButton
              size="s"
              appearance="secondary-grayscale"
              class="rounded-full!"
              [disabled]="loading()"
              [iconStart]="loading() ? '@tui.loader' : ''"
              (click)="unfollow(userId(), user()?.name || 'User')"
            >
              {{ 'followingStatus' | translate }}
            </button>
          } @else {
            <button
              tuiButton
              size="s"
              appearance="action"
              class="rounded-full!"
              [disabled]="loading()"
              [iconStart]="loading() ? '@tui.loader' : ''"
              (click)="follow(userId())"
            >
              {{ 'follow' | translate }}
            </button>
          }
        } @else if (showEdit()) {
          <ng-container *ngTemplateOutlet="editAction" />
        }
      } @else {
        <div class="flex justify-between items-center w-full">
          <div class="flex flex-col">
            @if (showDate() && date()) {
              <button
                type="button"
                class="text-xs text-gray-400 text-left bg-transparent border-0 p-0 cursor-pointer hover:underline w-fit"
                (click)="openCalendar($event)"
              >
                {{ date() ?? '' | ascentDate }}
              </button>
            }
          </div>
          @if (userId() === supabase.authUserId() && showEdit()) {
            <ng-container *ngTemplateOutlet="editAction" />
          }
        </div>
      }
    </header>

    <ng-template #editAction>
      <div class="flex flex-col items-end gap-1">
        <button
          tuiButton
          size="s"
          appearance="secondary-grayscale"
          class="rounded-full!"
          (click)="editClick.emit()"
        >
          {{ 'edit' | translate }}
        </button>
        @if (isPrivate()) {
          <span tuiBadge appearance="accent" class="text-xs">
            {{ 'private' | translate }}
          </span>
        }
      </div>
    </ng-template>
  `,
})
export class AscentCardHeaderComponent {
  protected readonly supabase = inject(SupabaseService);
  private readonly followsService = inject(FollowsService);
  private readonly appDialogs = inject(AppDialogsService);
  private readonly userProfilesService = inject(UserProfilesService);

  constructor() {
    if ('ensureFollowedIdsLoaded' in this.followsService) {
      void this.followsService['ensureFollowedIdsLoaded']();
    }
  }

  userId = input.required<string>();
  user = input<AscentCardUser | null | undefined>(null);
  date = input<string | null | undefined>(null);
  showUser = input(true);
  showDate = input(true);
  showEdit = input(false);
  isPrivate = input(false);

  editClick = output<void>();

  protected readonly loading = signal(false);

  protected readonly isFollowed = computed(() => {
    return this.followsService.followedIds().has(this.userId());
  });

  protected openCalendar(event: Event): void {
    event.stopPropagation();
    const uid = this.userId();
    const d = this.date();
    if (!uid || !d) return;
    const u = this.user();
    this.userProfilesService.openAscentCalendarDialog(
      uid,
      u
        ? {
            id: uid,
            name: u.name ?? '',
            avatar: u.avatar ?? null,
          }
        : null,
      d,
    );
  }

  async follow(userId: string) {
    if (this.loading()) return;
    this.loading.set(true);
    try {
      await this.followsService.follow(userId);
    } finally {
      this.loading.set(false);
    }
  }

  async unfollow(userId: string, name: string) {
    if (this.loading()) return;
    const confirmed = await this.appDialogs.confirm({
      labelKey: 'unfollow',
      contentKey: 'unfollowConfirm',
      contentParams: { name },
      yesKey: 'unfollow',
      appearance: 'negative',
    });

    if (confirmed) {
      this.loading.set(true);
      try {
        await this.followsService.unfollow(userId);
      } finally {
        this.loading.set(false);
      }
    }
  }
}
