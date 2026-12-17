import { Component, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { TuiAppearance, TuiIcon } from '@taiga-ui/core';
import { TuiBadgeNotification, TuiSegmented } from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

import { AdminPendingService } from '../../services/admin-pending.service';
import { AuthStateService } from '../../services/auth-state.service';
import { ScrollService } from '../../services/scroll.service';
import { SupabaseService } from '../../services/supabase.service';
import { ThemeService } from '../../services/theme.service';
import { ToastService } from '../../services/toast.service';
import { UserProfilesService } from '../../services/user-profiles.service';

import { Themes } from '../../models';

import { ThemeTransitionEvent } from '../../utils';

@Component({
  selector: 'app-menu-options-dropdown',
  imports: [
    FormsModule,
    TranslatePipe,
    TuiAppearance,
    TuiBadgeNotification,
    TuiIcon,
    TuiSegmented,
  ],
  template: `
    <div
      role="menu"
      tabindex="0"
      (click)="$event.stopPropagation()"
      (keydown)="$event.stopPropagation()"
      class="flex flex-col p-1.5 bg-(--tui-background-base) rounded-xl shadow-2xl min-w-56 border border-(--tui-border-normal)"
    >
      @if (showNavigationOptions()) {
        @if (showProfile()) {
          <!-- Profile -->
          <button
            type="button"
            (click)="navigateToProfile()"
            class="flex items-center gap-3 px-3 py-2 text-sm hover:bg-(--tui-background-neutral-hover) rounded-lg transition-colors text-left text-inherit outline-none cursor-pointer"
          >
            <tui-icon icon="@tui.user" class="opacity-70" />
            {{ 'nav.profile' | translate }}
          </button>
        }

        <!-- Projects -->
        <button
          type="button"
          (click)="openProjects()"
          class="flex items-center gap-3 px-3 py-2 text-sm hover:bg-(--tui-background-neutral-hover) rounded-lg transition-colors text-left text-inherit outline-none cursor-pointer"
        >
          <tui-icon icon="@tui.target" class="opacity-70" />
          {{ 'projects' | translate }}
        </button>

        <!-- Pyramid -->
        <button
          type="button"
          (click)="openPyramid()"
          class="flex items-center gap-3 px-3 py-2 text-sm hover:bg-(--tui-background-neutral-hover) rounded-lg transition-colors text-left text-inherit outline-none cursor-pointer"
        >
          <tui-icon icon="@tui.pyramid" class="opacity-70" />
          {{ 'projects.pyramid' | translate }}
        </button>

        <!-- Favorites -->
        <button
          type="button"
          (click)="openFavorites()"
          class="flex items-center gap-3 px-3 py-2 text-sm hover:bg-(--tui-background-neutral-hover) rounded-lg transition-colors text-left text-inherit outline-none cursor-pointer"
        >
          <tui-icon icon="@tui.heart" class="opacity-70" />
          {{ 'likes' | translate }}
        </button>

        <!-- Ascent Logbook / Calendar -->
        <button
          type="button"
          (click)="openAscentsCalendar()"
          class="flex items-center gap-3 px-3 py-2 text-sm hover:bg-(--tui-background-neutral-hover) rounded-lg transition-colors text-left text-inherit outline-none cursor-pointer"
        >
          <tui-icon icon="@tui.calendar" class="opacity-70" />
          {{ 'ascentCalendar' | translate }}
        </button>

        <div class="h-px bg-(--tui-border-normal) my-1 mx-2"></div>
      }

      @let hasAdminRoles =
        authState.isAdmin() ||
        authState.isAreaAdmin() ||
        authState.isIndoorAdmin() ||
        authState.isIndoorRoutesetter();
      @if (showAdminOptions() && hasAdminRoles) {
        @if (authState.isAdmin()) {
          <!-- Administration -->
          <button
            type="button"
            (click)="navigateToAdmin()"
            class="flex items-center gap-3 px-3 py-2 text-sm hover:bg-(--tui-background-neutral-hover) rounded-lg transition-colors text-left text-inherit outline-none cursor-pointer"
          >
            <tui-icon icon="@tui.shield" class="opacity-70" />
            <span>{{ 'admin.title' | translate }}</span>
            @if (adminPending.totalPendingCount(); as pendingAdmin) {
              <tui-badge-notification
                tuiAppearance="accent"
                size="s"
                class="ml-auto"
              >
                {{ pendingAdmin }}
              </tui-badge-notification>
            }
          </button>
        }

        @if (authState.isAreaAdmin()) {
          <!-- Manage My Areas -->
          <button
            type="button"
            (click)="navigateToMyAreas()"
            class="flex items-center gap-3 px-3 py-2 text-sm hover:bg-(--tui-background-neutral-hover) rounded-lg transition-colors text-left text-inherit outline-none cursor-pointer"
          >
            <tui-icon icon="@tui.map-pin" class="opacity-70" />
            {{ 'admin.manageMyAreas' | translate }}
          </button>
        }

        @if (authState.isIndoorAdmin()) {
          <!-- Manage My Indoor Centers -->
          <button
            type="button"
            (click)="navigateToMyIndoorCenters()"
            class="flex items-center gap-3 px-3 py-2 text-sm hover:bg-(--tui-background-neutral-hover) rounded-lg transition-colors text-left text-inherit outline-none cursor-pointer"
          >
            <tui-icon icon="@tui.dumbbell" class="opacity-70" />
            {{ 'nav.my-indoor-centers' | translate }}
          </button>
        }

        @if (authState.isIndoorRoutesetter()) {
          <!-- Routesetting -->
          <button
            type="button"
            (click)="navigateToRoutesetting()"
            class="flex items-center gap-3 px-3 py-2 text-sm hover:bg-(--tui-background-neutral-hover) rounded-lg transition-colors text-left text-inherit outline-none cursor-pointer"
          >
            <tui-icon icon="@tui.wrench" class="opacity-70" />
            {{ 'nav.routesetting' | translate }}
          </button>
        }

        <div class="h-px bg-(--tui-border-normal) my-1 mx-2"></div>
      }

      <!-- User Config -->
      <button
        type="button"
        (click)="openConfig()"
        class="flex items-center gap-3 px-3 py-2 text-sm hover:bg-(--tui-background-neutral-hover) rounded-lg transition-colors text-left text-inherit outline-none cursor-pointer"
      >
        <tui-icon icon="@tui.settings" class="opacity-70" />
        {{ 'config' | translate }}
      </button>

      <!-- Theme Selection -->
      <div
        class="flex items-center justify-between gap-4 px-3 py-2 w-full hover:bg-(--tui-background-neutral-hover) rounded-lg transition-colors"
      >
        <div class="flex items-center gap-3 text-sm">
          <tui-icon icon="@tui.palette" class="opacity-70" />
          {{ 'theme' | translate }}
        </div>
        <tui-segmented
          size="s"
          [activeItemIndex]="themeService.theme() === Themes.DARK ? 1 : 0"
          (pointerdown)="lastEvent = $event"
          (mousedown)="lastEvent = $event"
          (activeItemIndexChange)="toggleTheme($event === 1)"
        >
          <button title="light" type="button" (click)="lastEvent = $event">
            <tui-icon icon="@tui.sun" />
          </button>
          <button title="dark" type="button" (click)="lastEvent = $event">
            <tui-icon icon="@tui.moon" />
          </button>
        </tui-segmented>
      </div>

      @if (showLogout()) {
        <div class="h-px bg-(--tui-border-normal) my-1 mx-2"></div>

        <!-- Logout -->
        <button
          type="button"
          [tuiAppearance]="'secondary'"
          (click)="logout()"
          class="flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors text-left outline-none cursor-pointer"
        >
          <tui-icon icon="@tui.log-out" class="opacity-70" />
          {{ 'auth.logout' | translate }}
        </button>
      }
    </div>
  `,
})
export class MenuOptionsDropdownComponent {
  showNavigationOptions = input<boolean>(false);
  showProfile = input<boolean>(false);
  showLogout = input<boolean>(true);
  showAdminOptions = input<boolean>(true);

  readonly closeDropdown = output<void>();

  protected lastEvent?: ThemeTransitionEvent;
  protected readonly adminPending = inject(AdminPendingService);
  protected readonly authState = inject(AuthStateService);
  protected readonly themeService = inject(ThemeService);
  protected readonly Themes = Themes;
  private readonly router = inject(Router);
  private readonly supabase = inject(SupabaseService);
  private readonly userProfilesService = inject(UserProfilesService);
  private readonly toast = inject(ToastService);
  private readonly scrollService = inject(ScrollService);

  protected navigateToProfile(): void {
    this.closeDropdown.emit();
    const current = this.router.url.split('?')[0].split('#')[0];
    const ownId = this.authState.userProfile()?.id;
    if (current === '/profile' || (ownId && current === `/profile/${ownId}`)) {
      this.scrollService.scrollToTop();
      return;
    }
    void this.router.navigate(['/profile']);
  }

  protected openProjects(): void {
    this.closeDropdown.emit();
    this.userProfilesService.openProjectsDialog();
  }

  protected openPyramid(): void {
    this.closeDropdown.emit();
    this.userProfilesService.openPyramidDialog();
  }

  protected openFavorites(): void {
    this.closeDropdown.emit();
    this.userProfilesService.openFavoritesDialog();
  }

  protected openAscentsCalendar(): void {
    this.closeDropdown.emit();
    this.userProfilesService.openAscentCalendarDialog();
  }

  protected navigateToAdmin(): void {
    this.closeDropdown.emit();
    void this.router.navigate(['/admin']);
  }

  protected navigateToMyAreas(): void {
    this.closeDropdown.emit();
    void this.router.navigate(['/my-areas']);
  }

  protected navigateToMyIndoorCenters(): void {
    this.closeDropdown.emit();
    void this.router.navigate(['/my-indoor-centers']);
  }

  protected navigateToRoutesetting(): void {
    this.closeDropdown.emit();
    void this.router.navigate(['/routesetting']);
  }

  protected openConfig(): void {
    this.closeDropdown.emit();
    this.userProfilesService.openUserProfileConfigForm();
  }

  protected async logout(): Promise<void> {
    this.closeDropdown.emit();
    await this.supabase.logout();
  }

  protected async toggleTheme(dark: boolean): Promise<void> {
    const theme = dark ? Themes.DARK : Themes.LIGHT;
    await this.themeService.setTheme(theme, this.lastEvent);
    const res = await this.userProfilesService.updateUserProfile({
      theme,
    });
    if (res.success) {
      this.toast.success('profile.updated.theme');
    } else {
      console.error(
        '[MenuOptionsDropdownComponent] Error updating theme:',
        res.error,
      );
      this.toast.error('profile.saveError');
    }
  }
}
