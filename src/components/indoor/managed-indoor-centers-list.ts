import {
  Component,
  computed,
  inject,
  input,
  signal,
  WritableSignal,
} from '@angular/core';

import {
  TuiAppearance,
  TuiInput,
  TuiLabel,
  TuiNotification,
  TuiScrollbar,
  TuiTextfield,
} from '@taiga-ui/core';
import {
  TuiAvatar,
  TuiBadgedContent,
  TuiBadgeNotification,
} from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

import { AuthStateService } from '../../services/auth-state.service';
import { IndoorCentersDataService } from '../../services/indoor-centers-data.service';
import { OnlineStatusService } from '../../services/online-status.service';

import { AreaCardSkeletonComponent } from '../../components/area/area-card-skeleton';
import { EmptyStateComponent } from '../../components/ui/empty-state';
import { OfflineNotCachedComponent } from '../../components/ui/offline-not-cached';
import { PlaceCardComponent } from '../../components/ui/place-card';

import { matchesQuery } from '../../utils';

@Component({
  selector: 'app-managed-indoor-centers-list',
  imports: [
    AreaCardSkeletonComponent,
    EmptyStateComponent,
    OfflineNotCachedComponent,
    PlaceCardComponent,
    TranslatePipe,
    TuiAppearance,
    TuiAvatar,
    TuiBadgedContent,
    TuiBadgeNotification,
    TuiInput,
    TuiLabel,
    TuiNotification,
    TuiScrollbar,
    TuiTextfield,
  ],
  template: `
    <tui-scrollbar class="flex grow">
      <section class="w-full max-w-[1600px] mx-auto p-4 pb-32">
        <header class="flex items-center justify-between gap-2">
          @let centersCount = filtered().length;
          <h1
            class="text-2xl font-bold w-full sm:w-auto flex items-center gap-2"
          >
            <tui-badged-content [style.--tui-radius.%]="50">
              @if (centersCount > 0) {
                <tui-badge-notification
                  tuiAppearance="accent"
                  size="s"
                  tuiSlot="top"
                >
                  {{ centersCount }}
                </tui-badge-notification>
              }
              <span
                [tuiAvatar]="icon()"
                tuiThumbnail
                size="l"
                class="self-center"
                [attr.aria-label]="ariaLabelKey() | translate"
              ></span>
            </tui-badged-content>
            <span>{{ titleKey() | translate }}</span>
          </h1>
        </header>

        <div tuiNotification size="m" class="my-4">
          {{ notificationKey() | translate }}
        </div>

        <div class="sticky top-0 z-10 py-4 flex items-end gap-2">
          <tui-textfield
            class="grow block bg-(--tui-background-base)"
            tuiTextfieldSize="l"
            [tuiTextfieldCleaner]="true"
          >
            <label tuiLabel [for]="searchInputId()">
              {{ 'searchPlaceholder' | translate }}
            </label>
            <input
              tuiInput
              #searchInput
              [id]="searchInputId()"
              autocomplete="off"
              [value]="query()"
              (input)="onQuery(searchInput.value)"
            />
          </tui-textfield>
        </div>

        @if (!loading()) {
          <div class="grid gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
            @for (center of filtered(); track center.id) {
              <app-place-card kind="indoor" [item]="center" />
            } @empty {
              <div class="col-span-full">
                @if (onlineStatus.isOffline()) {
                  <!-- Sin red no hay nada que filtrar: ofrecemos volver. -->
                  <app-offline-not-cached fallbackUrl="/home" />
                } @else {
                  <app-empty-state [icon]="icon()" [message]="emptyKey()" />
                }
              </div>
            }
          </div>
        } @else {
          <div
            class="grid gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
            aria-busy="true"
          >
            @for (i of [1, 2, 3, 4, 5, 6]; track i) {
              <app-area-card-skeleton />
            }
          </div>
        }
      </section>
    </tui-scrollbar>
  `,
  host: { class: 'flex grow min-h-0' },
})
export class ManagedIndoorCentersListComponent {
  protected readonly authState = inject(AuthStateService);
  protected readonly indoorCentersData = inject(IndoorCentersDataService);
  protected readonly onlineStatus = inject(OnlineStatusService);

  readonly icon = input.required<string>();
  readonly titleKey = input.required<string>();
  readonly ariaLabelKey = input.required<string>();
  readonly notificationKey = input.required<string>();
  readonly emptyKey = input.required<string>();
  readonly searchInputId = input<string>('managed-gyms-search');
  readonly centerIds = input<readonly (string | number)[]>([]);
  readonly roleLoading = input<boolean>(false);

  readonly loading = computed(
    () =>
      this.indoorCentersData.indoorCentersResource.isLoading() ||
      this.indoorCentersData.indoorCentersResource.value() === undefined ||
      this.authState.userProfileResource.isLoading() ||
      this.authState.userProfileResource.value() === undefined ||
      (!this.authState.isAdmin() && this.roleLoading()),
  );

  readonly query: WritableSignal<string> = signal('');

  readonly centers = computed(() => {
    if (this.authState.isAdmin()) {
      return this.indoorCentersData.indoorCentersList();
    }
    const ids = new Set(this.centerIds().map((id) => String(id)));
    return this.indoorCentersData
      .indoorCentersList()
      .filter((c) => ids.has(String(c.id)));
  });

  readonly filtered = computed(() => {
    const q = this.query().trim();
    const list = this.centers();
    if (!q) return list;
    return list.filter(
      (c) =>
        matchesQuery(c.name, q) ||
        (c.slug && matchesQuery(c.slug, q)) ||
        (c.city && matchesQuery(c.city, q)),
    );
  });

  protected onQuery(val: string): void {
    this.query.set(val);
  }
}
