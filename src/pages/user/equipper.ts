import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import {
  TuiButton,
  TuiCheckbox,
  TuiHint,
  TuiLink,
  TuiScrollbar,
} from '@taiga-ui/core';
import { TuiCountryIsoCode } from '@taiga-ui/i18n';
import { TuiSkeleton } from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { EquipperRequestsService } from '../../services/equipper-requests.service';
import { EquipperService } from '../../services/equipper.service';
import { LayoutService } from '../../services/layout.service';
import { OnlineStatusService } from '../../services/online-status.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';

import { IndoorRoutesTableComponent } from '../../components/route/indoor-routes-table';
import { OutdoorRoutesTableComponent } from '../../components/route/outdoor-routes-table';
import { OfflineNotCachedComponent } from '../../components/ui/offline-not-cached';
import { UserInfoComponent } from '../../components/ui/user-info';

import { EquipperRequestDto } from '../../models';

import { STORAGE_KEYS } from '../../constants';
import { safeResourceValue } from '../../utils';

@Component({
  selector: 'app-equipper',
  imports: [
    FormsModule,
    IndoorRoutesTableComponent,
    OfflineNotCachedComponent,
    OutdoorRoutesTableComponent,
    RouterLink,
    TranslatePipe,
    TuiButton,
    TuiCheckbox,
    TuiHint,
    TuiLink,
    TuiScrollbar,
    TuiSkeleton,
    UserInfoComponent,
  ],
  styles: `
    :host > tui-scrollbar {
      overflow-x: hidden !important;
    }
    :host > tui-scrollbar ::ng-deep > .t-content {
      min-inline-size: 0 !important;
      max-inline-size: 100% !important;
      overflow-x: clip !important;
    }
  `,
  template: `
    <tui-scrollbar class="w-full h-full min-h-0 min-w-0">
      <section
        class="w-full min-w-0 max-w-[1600px] mx-auto grid grid-cols-1 gap-6 px-4 py-4 pb-6 sm:px-6 lg:px-8 lg:pb-2 overflow-x-clip sm:[--lw-table-bleed:1.5rem]"
      >
        @if (showOfflineFallback()) {
          <app-offline-not-cached fallbackUrl="/home" class="w-full" />
        } @else {
          @let equipper = equipperService.equipperDetailResource.value();
          @let loading = equipperService.equipperDetailResource.isLoading();
          @if (loading) {
            <div class="flex items-center gap-4">
              <div
                class="w-16 h-16 rounded-full border border-white/10"
                [tuiSkeleton]="true"
              ></div>
              <div class="space-y-2">
                <div
                  class="w-48 h-6 rounded border border-white/10"
                  [tuiSkeleton]="true"
                ></div>
                <div
                  class="w-32 h-4 rounded border border-white/10"
                  [tuiSkeleton]="true"
                ></div>
              </div>
            </div>
          } @else if (equipper) {
            <app-user-info
              [name]="equipper.user_profile?.name || equipper.name"
              [avatar]="equipper.user_profile?.avatar"
              [country]="profileCountry()"
              [city]="equipper.user_profile?.city"
              [bio]="equipper.user_profile?.bio"
              [age]="profileAge()"
              [startingClimbingYear]="
                equipper.user_profile?.starting_climbing_year
              "
              [nameClickable]="!!equipper.user_id"
              [avatarClickable]="!!equipper.user_id"
              (nameClick)="navigateToUserProfile(equipper.user_id)"
              (avatarClick)="navigateToUserProfile(equipper.user_id)"
            >
              @if (equipper.user_id === null) {
                <button
                  nameActions
                  tuiIconButton
                  type="button"
                  appearance="action-grayscale"
                  size="s"
                  iconStart="@tui.circle-help"
                  [tuiHint]="'equipperRequest.unclaimedInfo' | translate"
                  [attr.aria-label]="
                    'equipperRequest.requestButton' | translate
                  "
                  (click.zoneless)="
                    openRequestDialog(equipper.id, equipper.name)
                  "
                ></button>
              } @else {
                <!--
                  Reserves the space of the options button shown by user-profile,
                  so the name wraps and the header row keep the same size on both
                  pages (avoids the jump when navigating between them).
                -->
                <span
                  nameActions
                  aria-hidden="true"
                  class="w-[var(--tui-height-s)] h-[var(--tui-height-s)] shrink-0"
                ></span>
              }
              @if (equipper.user_id) {
                <div extraInfo class="mt-2">
                  <a tuiLink [routerLink]="['/profile', equipper.user_id]">
                    {{ 'nav.viewProfile' | translate }}
                  </a>
                </div>
              }
            </app-user-info>
          }

          <!-- Equipper Routes Table -->
          <section class="min-w-0">
            <h2 class="text-xl font-bold mb-4">
              {{ 'equipper.routes' | translate }} ({{
                equipperService.equipperRoutesResource.value()?.length || 0
              }})
            </h2>
            <app-outdoor-routes-table
              [data]="equipperService.equipperRoutesResource.value() || []"
              [showArea]="true"
              [showLocation]="true"
              (routeUpdated)="equipperService.equipperRoutesResource.reload()"
            />
          </section>

          <!-- Equipper Indoor Routes -->
          @if (indoorRoutes().length > 0) {
            <section class="min-w-0">
              <div
                class="flex flex-wrap items-center justify-between gap-2 mb-4"
              >
                <h2 class="text-xl font-bold">
                  {{ 'equipper.indoorRoutes' | translate }} ({{
                    visibleIndoorRoutes().length
                  }})
                </h2>
                <label class="flex items-center gap-2 cursor-pointer">
                  <input
                    tuiCheckbox
                    type="checkbox"
                    [ngModel]="showLegacyRoutes()"
                    (ngModelChange)="showLegacyRoutes.set($event)"
                    autocomplete="off"
                  />
                  <span class="text-xs opacity-75 select-none">{{
                    'indoor.showLegacyRoutes' | translate
                  }}</span>
                </label>
              </div>
              <app-indoor-routes-table
                [data]="visibleIndoorRoutes()"
                [showLocation]="true"
                [showAddRouteToTopo]="false"
                (routeUpdated)="
                  equipperService.equipperIndoorRoutesResource.reload()
                "
              />
            </section>
          }
        }
      </section>
    </tui-scrollbar>
  `,
  host: { class: 'flex flex-col w-full h-full min-h-0 min-w-0' },
})
export class EquipperComponent {
  private readonly appDialogs = inject(AppDialogsService);
  protected readonly equipperService = inject(EquipperService);
  protected readonly equipperRequests = inject(EquipperRequestsService);
  protected readonly layoutService = inject(LayoutService);
  protected readonly onlineStatus = inject(OnlineStatusService);
  protected readonly supabase = inject(SupabaseService);
  private readonly toast = inject(ToastService);
  protected readonly router = inject(Router);

  // Route param
  id = input.required<string>();

  protected readonly myRequest = signal<EquipperRequestDto | null>(null);
  protected readonly requesting = signal(false);

  protected readonly showLegacyRoutes = signal<boolean>(
    (() => {
      try {
        return (
          typeof window !== 'undefined' &&
          localStorage.getItem(STORAGE_KEYS.showLegacyRoutes) === 'true'
        );
      } catch {
        return false;
      }
    })(),
  );

  protected readonly indoorRoutes = computed(
    () => this.equipperService.equipperIndoorRoutesResource.value() ?? [],
  );

  protected readonly visibleIndoorRoutes = computed(() => {
    const routes = this.indoorRoutes();
    return this.showLegacyRoutes() ? routes : routes.filter((r) => !r.legacy);
  });

  readonly profileCountry = computed(
    () =>
      this.equipperService.equipperDetailResource.value()?.user_profile
        ?.country as TuiCountryIsoCode,
  );

  /**
   * Offline and this equipper was never cached: swap the whole section for the
   * fallback with *go back* / *go home* instead of rendering an empty shell
   * ("Equipper routes (0)").
   */
  readonly showOfflineFallback = computed(() => {
    if (!this.onlineStatus.isOffline()) return false;
    const res = this.equipperService.equipperDetailResource;
    return !res.isLoading() && !safeResourceValue(res);
  });

  readonly profileAge = computed(() => {
    const bd =
      this.equipperService.equipperDetailResource.value()?.user_profile
        ?.birth_date;
    if (!bd) return null;
    const d = new Date(bd);
    if (Number.isNaN(d.getTime())) return null;
    const now = new Date();
    let years = now.getFullYear() - d.getFullYear();
    const m = now.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < d.getDate())) years--;
    return years;
  });

  protected navigateToUserProfile(userId: string | null | undefined): void {
    if (userId) {
      void this.router.navigate(['/profile', userId]);
    }
  }

  constructor() {
    effect(() => {
      const idStr = this.id();
      if (idStr) {
        this.equipperService.selectedEquipperId.set(parseInt(idStr, 10));
      }
    });

    effect(() => {
      this.layoutService.isNavLoading.set(
        this.equipperService.equipperDetailResource.isLoading(),
      );
    });

    effect(() => {
      const equipper = this.equipperService.equipperDetailResource.value();
      if (equipper && equipper.user_id === null && this.supabase.authUserId()) {
        void this.loadMyRequest(equipper.id);
      } else {
        this.myRequest.set(null);
      }
    });

    effect(() => {
      try {
        if (typeof window !== 'undefined') {
          localStorage.setItem(
            STORAGE_KEYS.showLegacyRoutes,
            String(this.showLegacyRoutes()),
          );
        }
      } catch {
        // localStorage can be unavailable (SSR or privacy-restricted browsers).
      }
    });
  }

  protected async openRequestDialog(
    equipperId: number,
    equipperName: string,
  ): Promise<void> {
    if (!this.supabase.authUserId()) {
      this.toast.info('equipperRequest.loginRequired');
      return;
    }

    const hasRequest = !!this.myRequest();
    const confirmed = await this.appDialogs.confirm({
      labelKey: hasRequest
        ? 'equipperRequest.pendingTitle'
        : 'equipperRequest.requestTitle',
      contentKey: hasRequest
        ? 'equipperRequest.pendingCancelConfirm'
        : 'equipperRequest.confirmText',
      contentParams: { name: equipperName },
      yesKey: hasRequest ? 'equipperRequest.cancel' : 'accept',
      noKey: 'cancel',
      appearance: hasRequest ? 'negative' : 'primary',
    });

    if (!confirmed) return;

    if (hasRequest) {
      await this.cancelRequest(equipperId);
    } else {
      await this.requestEquipper(equipperId);
    }
  }

  private async loadMyRequest(equipperId: number): Promise<void> {
    const req = await this.equipperRequests.getMyRequestForEquipper(equipperId);
    this.myRequest.set(req);
  }

  protected async requestEquipper(equipperId: number): Promise<void> {
    if (this.requesting()) return;
    this.requesting.set(true);
    try {
      const ok = await this.equipperRequests.requestEquipper(equipperId);
      if (ok) {
        await this.loadMyRequest(equipperId);
      }
    } finally {
      this.requesting.set(false);
    }
  }

  protected async cancelRequest(equipperId: number): Promise<void> {
    if (this.requesting()) return;
    this.requesting.set(true);
    try {
      const ok = await this.equipperRequests.cancelRequest(equipperId);
      if (ok) {
        this.myRequest.set(null);
      }
    } finally {
      this.requesting.set(false);
    }
  }
}
