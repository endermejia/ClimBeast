import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';

import { TuiAppearance, TuiDropdown, TuiIcon } from '@taiga-ui/core';
import {
  TuiBadgedContent,
  TuiBadgeNotification,
  TuiPulse,
  TuiSkeleton,
} from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

import { filter, map } from 'rxjs';

import { AdminPendingService } from '../../services/admin-pending.service';
import { AppNotificationsService } from '../../services/app-notifications.service';
import { AuthStateService } from '../../services/auth-state.service';
import { CartService } from '../../services/cart.service';
import {
  ExploreTabService,
  isExploreContext,
} from '../../services/explore-tab.service';
import { LayoutService } from '../../services/layout.service';
import { MessagingService } from '../../services/messaging.service';
import { ScrollService } from '../../services/scroll.service';
import { TourService, TourStep } from '../../services/tour.service';

import { MenuOptionsButtonComponent } from './menu-options-button';
import { NotificationBadgeComponent } from './notification-badge';
import { SearchDropdownComponent } from './search-dropdown';
import { TourHintComponent } from './tour-hint';

@Component({
  selector: 'app-navbar',
  host: {
    class: 'z-100 relative md:w-20 md:h-full md:flex md:items-center',
  },
  imports: [
    MenuOptionsButtonComponent,
    NgOptimizedImage,
    NotificationBadgeComponent,
    RouterLink,
    RouterLinkActive,
    SearchDropdownComponent,
    TourHintComponent,
    TranslatePipe,
    TuiAppearance,
    TuiBadgeNotification,
    TuiBadgedContent,
    TuiDropdown,
    TuiIcon,
    TuiPulse,
    TuiSkeleton,
  ],
  styles: `
    ::ng-deep nav tui-icon svg {
      stroke-width: 2.5 !important;
    }
  `,
  template: `
    <aside
      class="w-full md:w-20 md:hover:w-64 md:h-full bg-(--tui-background-base) transition-[width] duration-300 z-100 group flex flex-col border-t md:border xl:border-none border-(--tui-border-normal) md:absolute md:left-0 md:top-0 md:bottom-0 overflow-hidden sm:rounded-2xl select-none"
    >
      <div
        class="flex md:flex-col justify-between w-full h-full p-2 md:p-4 gap-2 md:gap-4"
      >
        <!-- Desktop Logo -->
        <button
          class="hidden md:block shrink-0 rounded-xl transition-colors cursor-pointer w-fit"
          type="button"
          tuiAppearance="flat-grayscale"
          routerLink="/home"
          (click)="scrollToTop($event)"
        >
          <img
            ngSrc="/logo/climbeast-small.svg"
            alt="ClimBeast"
            [style.width.px]="40"
            [style.height.px]="40"
            [class.rounded-full]="loading()"
            width="40"
            height="40"
            [tuiSkeleton]="loading()"
          />
        </button>

        <!-- Navigation Links (Middle) -->
        <nav
          class="w-full flex md:flex-col gap-2 md:gap-4 justify-around md:justify-start overflow-hidden md:overflow-y-auto md:overflow-x-hidden my-auto"
        >
          <!-- Home -->
          <a
            #home="routerLinkActive"
            routerLink="/home"
            routerLinkActive
            tuiAppearance="flat-grayscale"
            [tuiSkeleton]="loading()"
            class="flex items-center gap-4 p-3 md:p-3 no-underline text-inherit rounded-xl transition-colors w-fit md:w-full relative group"
            (click)="scrollToTop($event)"
            [attr.aria-label]="'nav.home' | translate"
          >
            <div
              class="absolute inset-0 pointer-events-none"
              [tuiDropdown]="tourHint"
              [tuiDropdownManual]="
                tourService.isActive() && tourService.step() === TourStep.HOME
              "
              tuiDropdownDirection="bottom"
            ></div>
            @if (
              tourService.isActive() && tourService.step() === TourStep.HOME
            ) {
              <span
                class="absolute bottom-2 left-2 pointer-events-none z-10 size-0"
              >
                <tui-pulse />
              </span>
            }
            <app-notification-badge>
              <tui-icon
                icon="@tui.home"
                [style.color]="
                  home.isActive
                    ? 'var(--tui-text-negative)'
                    : 'var(--tui-text-primary)'
                "
              />
            </app-notification-badge>

            <span
              class="hidden md:group-hover:block transition-opacity duration-300 whitespace-nowrap overflow-hidden"
            >
              {{ 'nav.home' | translate }}
            </span>
          </a>

          <!-- Explore -->
          <a
            [routerLink]="exploreTab.target()"
            [class.active]="isExploreActive()"
            tuiAppearance="flat-grayscale"
            [tuiSkeleton]="loading()"
            class="flex items-center gap-4 p-3 md:p-3 no-underline text-inherit rounded-xl transition-colors w-fit md:w-full relative group"
            [attr.aria-label]="'nav.explore' | translate"
            (click)="onExploreClick($event)"
          >
            <div
              class="absolute inset-0 pointer-events-none"
              [tuiDropdown]="tourHint"
              [tuiDropdownManual]="
                tourService.isActive() &&
                tourService.step() === TourStep.EXPLORE
              "
              tuiDropdownDirection="bottom"
            ></div>
            @if (
              tourService.isActive() && tourService.step() === TourStep.EXPLORE
            ) {
              <span
                class="absolute bottom-2 left-2 pointer-events-none z-10 size-0"
              >
                <tui-pulse />
              </span>
            }
            <tui-icon
              icon="@tui.compass"
              [style.color]="
                isExploreActive()
                  ? 'var(--tui-text-negative)'
                  : 'var(--tui-text-primary)'
              "
            />
            <span
              class="hidden md:group-hover:block transition-opacity duration-300 whitespace-nowrap overflow-hidden"
            >
              {{ 'nav.explore' | translate }}
            </span>
          </a>

          <!-- Messages -->
          <button
            type="button"
            tuiAppearance="flat-grayscale"
            [tuiSkeleton]="loading()"
            class="flex items-center gap-4 p-3 md:p-3 no-underline text-inherit rounded-xl transition-colors w-fit md:w-full cursor-pointer relative group"
            (click)="openChat()"
            [attr.aria-label]="'messages' | translate"
          >
            <tui-badged-content>
              @if (messagingService.unreadMessagesCount(); as unreadMessages) {
                <ng-container tuiSlot="top">
                  <tui-badge-notification tuiAppearance="accent" size="s">
                    {{ unreadMessages }}
                  </tui-badge-notification>
                </ng-container>
              }
              <tui-icon
                icon="@tui.send"
                [style.color]="
                  messagingService.chatOpen()
                    ? 'var(--tui-text-negative)'
                    : 'var(--tui-text-primary)'
                "
              />
            </tui-badged-content>
            <span
              class="hidden md:group-hover:block transition-opacity duration-300 whitespace-nowrap overflow-hidden"
            >
              {{ 'messages' | translate }}
            </span>
          </button>

          @if (authState.isAdmin()) {
            <!-- Administration -->
            <a
              #adminNav="routerLinkActive"
              routerLink="/admin"
              routerLinkActive
              tuiAppearance="flat-grayscale"
              class="hidden md:flex items-center gap-4 p-3 md:p-3 no-underline text-inherit rounded-xl transition-colors w-fit md:w-full group"
              [attr.aria-label]="'admin.title' | translate"
            >
              <tui-badged-content>
                @if (adminPending.totalPendingCount(); as pendingAdmin) {
                  <ng-container tuiSlot="top">
                    <tui-badge-notification tuiAppearance="accent" size="s">
                      {{ pendingAdmin }}
                    </tui-badge-notification>
                  </ng-container>
                }
                <tui-icon
                  icon="@tui.shield"
                  [style.color]="
                    adminNav.isActive
                      ? 'var(--tui-text-negative)'
                      : 'var(--tui-text-primary)'
                  "
                />
              </tui-badged-content>
              <span
                class="hidden md:group-hover:block transition-opacity duration-300 whitespace-nowrap overflow-hidden"
              >
                {{ 'admin.title' | translate }}
              </span>
            </a>
          }

          @if (!authState.isAdmin() && authState.isAreaAdmin()) {
            <!-- Manage My Areas -->
            <a
              #myAreasNav="routerLinkActive"
              routerLink="/my-areas"
              routerLinkActive
              tuiAppearance="flat-grayscale"
              class="hidden md:flex items-center gap-4 p-3 md:p-3 no-underline text-inherit rounded-xl transition-colors w-fit md:w-full group"
              [attr.aria-label]="'admin.manageMyAreas' | translate"
            >
              <tui-icon
                icon="@tui.map-pin"
                [style.color]="
                  myAreasNav.isActive
                    ? 'var(--tui-text-negative)'
                    : 'var(--tui-text-primary)'
                "
              />
              <span
                class="hidden md:group-hover:block transition-opacity duration-300 whitespace-nowrap overflow-hidden"
              >
                {{ 'admin.manageMyAreas' | translate }}
              </span>
            </a>
          }

          @if (authState.isIndoorAdmin()) {
            <!-- Mis rocódromos -->
            <a
              #myGymsNav="routerLinkActive"
              routerLink="/my-indoor-centers"
              routerLinkActive
              tuiAppearance="flat-grayscale"
              class="hidden md:flex items-center gap-4 p-3 md:p-3 no-underline text-inherit rounded-xl transition-colors w-fit md:w-full group"
              [attr.aria-label]="'nav.my-indoor-centers' | translate"
            >
              <tui-icon
                icon="@tui.dumbbell"
                [style.color]="
                  myGymsNav.isActive
                    ? 'var(--tui-text-negative)'
                    : 'var(--tui-text-primary)'
                "
              />
              <span
                class="hidden md:group-hover:block transition-opacity duration-300 whitespace-nowrap overflow-hidden"
              >
                {{ 'nav.my-indoor-centers' | translate }}
              </span>
            </a>
          }

          @if (authState.isIndoorRoutesetter()) {
            <!-- Routesetting -->
            <a
              #routesettingNav="routerLinkActive"
              routerLink="/routesetting"
              routerLinkActive
              tuiAppearance="flat-grayscale"
              class="hidden md:flex items-center gap-4 p-3 md:p-3 no-underline text-inherit rounded-xl transition-colors w-fit md:w-full group"
              [attr.aria-label]="'nav.routesetting' | translate"
            >
              <tui-icon
                icon="@tui.wrench"
                [style.color]="
                  routesettingNav.isActive
                    ? 'var(--tui-text-negative)'
                    : 'var(--tui-text-primary)'
                "
              />
              <span
                class="hidden md:group-hover:block transition-opacity duration-300 whitespace-nowrap overflow-hidden"
              >
                {{ 'nav.routesetting' | translate }}
              </span>
            </a>
          }

          <!-- Search -->
          @defer (on idle; when searchRequested() || tourService.isActive()) {
            <app-search-dropdown
              [loading]="loading()"
              [autoOpen]="searchRequested()"
            />
          } @placeholder {
            <div class="flex flex-col gap-2 overflow-hidden flex-none relative">
              <button
                type="button"
                tuiAppearance="flat-grayscale"
                [tuiSkeleton]="loading()"
                class="flex items-center gap-4 p-3 md:p-3 no-underline text-inherit rounded-xl transition-colors w-fit md:w-full cursor-pointer relative group"
                (click)="searchRequested.set(true)"
                [attr.aria-label]="'search' | translate"
              >
                <tui-icon
                  icon="@tui.search"
                  [style.color]="'var(--tui-text-primary)'"
                />
                <span
                  class="hidden md:group-hover:block transition-opacity duration-300 whitespace-nowrap overflow-hidden"
                >
                  {{ 'search' | translate }}
                </span>
              </button>
            </div>
          } @error {
            <!-- Silently degrade if deferred search chunk fails to load -->
          }

          <!-- Profile Menu Button -->
          <div class="relative w-fit md:w-full lg:mt-auto">
            <div
              class="absolute inset-0 pointer-events-none"
              [tuiDropdown]="tourHint"
              [tuiDropdownManual]="
                tourService.isActive() &&
                tourService.step() === TourStep.PROFILE
              "
              tuiDropdownDirection="top"
            ></div>
            <app-menu-options-button
              appearance="flat-grayscale"
              [avatarMode]="true"
              [avatarUrl]="authState.userAvatar()"
              [userName]="authState.userProfile()?.name"
              [isActive]="isProfileActive()"
              [hasPulse]="
                tourService.isActive() &&
                tourService.step() === TourStep.PROFILE
              "
              [label]="'nav.profile' | translate"
              [showNavigationOptions]="true"
              [showLogout]="false"
              [loading]="loading()"
              direction="top"
            />
          </div>
        </nav>

        <!-- Desktop Bottom Options -->
        <div class="hidden md:flex flex-col gap-4 w-full shrink-0">
          @if (authState.merchandisingFeature()) {
            <!-- Shop -->
            <a
              #shop="routerLinkActive"
              routerLink="/merchandising"
              routerLinkActive
              tuiAppearance="flat-grayscale"
              class="flex items-center gap-4 p-3 md:p-3 no-underline text-inherit rounded-xl transition-colors w-fit md:w-full group"
              [attr.aria-label]="'nav.merchandising' | translate"
            >
              <tui-badged-content>
                @if (cart.totalItems(); as totalItems) {
                  <ng-container tuiSlot="top">
                    <tui-badge-notification tuiAppearance="accent" size="s">
                      {{ totalItems }}
                    </tui-badge-notification>
                  </ng-container>
                }
                <tui-icon
                  icon="@tui.store"
                  [style.color]="
                    shop.isActive
                      ? 'var(--tui-text-negative)'
                      : 'var(--tui-text-primary)'
                  "
                />
              </tui-badged-content>
              <span
                class="hidden md:group-hover:block transition-opacity duration-300 whitespace-nowrap overflow-hidden text-sm"
              >
                {{ 'nav.merchandising' | translate }}
              </span>
            </a>
          }
          <app-menu-options-button
            appearance="flat-grayscale"
            [showNavigationOptions]="true"
            [showAdminOptions]="false"
            [showLogout]="false"
            [loading]="loading()"
            direction="top"
          />
        </div>
      </div>
    </aside>

    <ng-template #tourHint>
      @defer (when tourService.isActive()) {
        <app-tour-hint
          class="w-72 max-w-[calc(100vw-2rem)] block"
          [description]="tourDescription() | translate"
          [isLast]="tourService.step() === TourStep.PROFILE"
          (next)="onTourNext()"
          (skip)="tourService.finish()"
        />
      } @error {
        <!-- Silently degrade if deferred tour chunk fails to load -->
      }
    </ng-template>
  `,
})
export class NavbarComponent {
  readonly isLoading = input<boolean>(false);
  protected readonly searchRequested = signal(false);
  protected readonly loading = computed(
    () => this.isLoading() || this.layoutService.isNavLoading(),
  );
  protected readonly adminPending = inject(AdminPendingService);
  protected readonly layoutService = inject(LayoutService);
  protected readonly authState = inject(AuthStateService);
  protected readonly messagingService = inject(MessagingService);
  protected readonly cart = inject(CartService);
  protected readonly notificationsService = inject(AppNotificationsService);
  protected readonly tourService = inject(TourService);
  protected readonly TourStep = TourStep;
  protected readonly tourDescription = computed(() => {
    const step = this.tourService.step();
    switch (step) {
      case TourStep.EXPLORE:
        return 'tour.explore.description';
      case TourStep.PROFILE:
        return 'tour.profile.description';
      case TourStep.HOME:
      default:
        return 'tour.home.description';
    }
  });
  protected readonly exploreTab = inject(ExploreTabService);

  private readonly router = inject(Router);
  private readonly scrollService = inject(ScrollService);

  private readonly currentPath = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly isProfileActive = computed(() =>
    this.currentPath().startsWith('/profile'),
  );

  /**
   * El botón "Explorar" engloba el mapa (/explore) y los dos listados del
   * segmented (áreas e indoor, incluidas sus subrutas), sea cual sea el
   * destino actual del enlace dinámico.
   */
  protected readonly isExploreActive = computed(() =>
    isExploreContext(this.currentPath().split('?')[0]),
  );

  protected scrollToTop(event: MouseEvent): void {
    const current = this.router.url.split('?')[0].split('#')[0];
    if (current === '/home') {
      event.preventDefault();
      this.scrollService.scrollToTop();
    }
  }

  protected onTourNext(): void {
    this.tourService.next();
  }

  protected onExploreClick(event: MouseEvent): void {
    if (
      this.tourService.isActive() &&
      this.tourService.step() === TourStep.EXPLORE
    ) {
      void this.tourService.next();
    }
    const current = this.router.url.split('?')[0].split('#')[0];
    const target = this.exploreTab.target();
    if (current === target && (current === '/area' || current === '/indoor')) {
      event.preventDefault();
      this.scrollService.scrollToTop();
    }
  }

  protected openChat(): void {
    this.messagingService.openChatDialog();
  }

  protected openNotifications(): void {
    this.notificationsService.openNotifications();
  }
}
