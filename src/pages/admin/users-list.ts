import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  TemplateRef,
  viewChild,
  WritableSignal,
} from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { TuiIdentityMatcher, tuiIsString } from '@taiga-ui/cdk';
import {
  TuiAppearance,
  TuiButton,
  TuiCell,
  TuiDataList,
  type TuiDialogContext,
  TuiDialogService,
  TuiDropdown,
  TuiFilterByInputPipe,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiLink,
  TuiOptGroup,
  TuiScrollbar,
  TuiTextfield,
  TuiTitle,
} from '@taiga-ui/core';
import {
  TuiAvatar,
  TuiBadge,
  TuiBadgedContentComponent,
  TuiBadgedContentDirective,
  TuiBadgeNotification,
  TuiChevron,
  TuiComboBox,
  TuiDataListWrapper,
  TuiInputChip,
  TuiMultiSelect,
  TuiSkeleton,
} from '@taiga-ui/kit';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom, type Observer } from 'rxjs';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { CacheService } from '../../services/cache.service';
import { IndoorService } from '../../services/indoor.service';
import { OutdoorDataService } from '../../services/outdoor-data.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';

import {
  createCardWindowController,
  DEFAULT_CARD_WINDOW,
} from '../../components/ui/card-window.controller';
import { EmptyStateComponent } from '../../components/ui/empty-state';
import { InfiniteScrollTriggerComponent } from '../../components/ui/infinite-scroll-trigger';

import { AreaListItem, IndoorCenterDto } from '../../models';

import { CACHE_KEYS } from '../../constants';
import { AvatarUrlPipe } from '../../pipes';
import { matchesQuery, waitForResource } from '../../utils';

import { IS_BROWSER } from '../../app/is-browser';

export type UserRoleFilter =
  'all' | 'admins' | 'areaAdmins' | 'centerAdmins' | 'routesetters';

export type UserSortOption = 'role' | 'name' | 'email' | 'permissions';

export interface UserWithRole {
  id: string;
  name: string | null;
  email: string | null;
  avatar: string | null;
  is_admin: boolean;
  canDelete: boolean;
  assignedAreas: AreaListItem[];
  assignedCenters: IndoorCenterDto[];
  routesetterCenters: IndoorCenterDto[];
  expandedAreas?: boolean;
  expandedCenters?: boolean;
  expandedRoutesetters?: boolean;
}

interface UserListItemView extends UserWithRole {
  isCurrent: boolean;
  hasPermissions: boolean;
  permissionsCount: number;
  visibleAreas: AreaListItem[];
  hiddenAreasCount: number;
  visibleCenters: IndoorCenterDto[];
  hiddenCentersCount: number;
  visibleRoutesetters: IndoorCenterDto[];
  hiddenRoutesettersCount: number;
}

interface RoleFilterChip {
  id: UserRoleFilter;
  labelKey: string;
  count: number;
}

interface SortOptionItem {
  id: UserSortOption;
  labelKey: string;
}

const MAX_COLLAPSED_BADGES = 3;

const SORT_OPTIONS: readonly SortOptionItem[] = [
  { id: 'role', labelKey: 'admin.users.sort.role' },
  { id: 'name', labelKey: 'admin.users.sort.name' },
  { id: 'email', labelKey: 'admin.users.sort.email' },
  { id: 'permissions', labelKey: 'admin.users.sort.permissions' },
];

@Component({
  selector: 'app-users-list-admin',
  imports: [
    AvatarUrlPipe,
    EmptyStateComponent,
    FormsModule,
    InfiniteScrollTriggerComponent,
    NgTemplateOutlet,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    TuiAppearance,
    TuiAvatar,
    TuiBadge,
    TuiBadgedContentComponent,
    TuiBadgedContentDirective,
    TuiBadgeNotification,
    TuiButton,
    TuiCell,
    TuiChevron,
    TuiComboBox,
    TuiDataList,
    TuiDataListWrapper,
    TuiDropdown,
    TuiFilterByInputPipe,
    TuiIcon,
    TuiInput,
    TuiInputChip,
    TuiLabel,
    TuiLink,
    TuiMultiSelect,
    TuiOptGroup,
    TuiScrollbar,
    TuiSkeleton,
    TuiTextfield,
    TuiTitle,
  ],
  template: `
    <tui-scrollbar #scrollbar class="flex grow">
      <section class="flex flex-col w-full max-w-5xl mx-auto p-4 pb-24 gap-4">
        <header class="flex items-center justify-between gap-2">
          <h1 class="text-2xl font-bold m-0">
            <a
              routerLink="/admin"
              class="no-underline text-inherit flex items-center gap-2"
            >
              <tui-icon icon="@tui.arrow-left" />
              <tui-badged-content [style.--tui-radius.%]="50" class="shrink-0">
                @if (users().length; as usersCount) {
                  <ng-container tuiSlot="top">
                    <tui-badge-notification tuiAppearance="accent" size="s">
                      {{ usersCount }}
                    </tui-badge-notification>
                  </ng-container>
                }
                <div
                  class="w-11 h-11 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0"
                >
                  <tui-icon icon="@tui.users" />
                </div>
              </tui-badged-content>
              {{ 'admin.users.title' | translate }}
            </a>
          </h1>
        </header>

        <p class="m-0 text-sm text-(--tui-text-secondary)">
          {{ 'admin.users.description' | translate }}
        </p>

        <!-- Sticky Search + Filter/Sort Controls -->
        <div
          class="sticky top-0 z-10 -mx-4 px-4 py-2 bg-(--tui-background-base)/95 backdrop-blur-xs flex items-center gap-2"
        >
          <tui-textfield
            class="grow min-w-0"
            tuiTextfieldSize="m"
            [tuiTextfieldCleaner]="true"
          >
            <label tuiLabel for="user-search">{{ 'search' | translate }}</label>
            <input
              id="user-search"
              tuiInput
              type="text"
              autocomplete="off"
              [ngModel]="searchQuery()"
              (ngModelChange)="searchQuery.set($event)"
              [placeholder]="'admin.users.searchPlaceholder' | translate"
            />
          </tui-textfield>

          <button
            tuiButton
            type="button"
            size="m"
            class="shrink-0"
            [appearance]="
              showLocationFilters() || activeLocationFiltersCount() > 0
                ? 'primary'
                : 'secondary'
            "
            iconStart="@tui.sliders-horizontal"
            [title]="'filters' | translate"
            (click.zoneless)="toggleLocationFilters()"
          >
            <span class="hidden sm:inline">{{ 'filters' | translate }}</span>
            @if (activeLocationFiltersCount(); as activeCount) {
              <span
                class="inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full text-xs font-bold bg-white/20"
              >
                {{ activeCount }}
              </span>
            }
          </button>

          <button
            tuiButton
            type="button"
            size="m"
            appearance="secondary"
            class="shrink-0"
            iconStart="@tui.arrow-up-down"
            [title]="'sortBy' | translate"
            [tuiDropdown]="sortDropdown"
            [tuiDropdownOpen]="sortDropdownOpen()"
            (tuiDropdownOpenChange)="sortDropdownOpen.set($event)"
            (click.zoneless)="toggleSortDropdown()"
          >
            <span class="hidden sm:inline">{{
              activeSortLabelKey() | translate
            }}</span>
          </button>

          <ng-template #sortDropdown>
            <tui-data-list>
              @for (option of sortOptions; track option.id) {
                <button
                  tuiOption
                  new
                  type="button"
                  (click.zoneless)="selectSort(option.id)"
                >
                  <span class="flex items-center justify-between gap-3 w-full">
                    <span>{{ option.labelKey | translate }}</span>
                    @if (sortBy() === option.id) {
                      <tui-icon icon="@tui.check" size="s" />
                    }
                  </span>
                </button>
              }
            </tui-data-list>
          </ng-template>
        </div>

        <!-- Collapsible Area & Center Filters -->
        @if (showLocationFilters()) {
          <div
            class="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-2xl bg-(--tui-background-neutral-1) border border-(--tui-border-normal)"
          >
            <tui-textfield
              class="w-full"
              tuiTextfieldSize="m"
              [stringify]="stringifyAreaFilter"
            >
              <label tuiLabel for="area-filter">{{
                'areas' | translate
              }}</label>
              <input
                id="area-filter"
                tuiComboBox
                [ngModel]="filterArea()"
                (ngModelChange)="filterArea.set($event)"
                autocomplete="off"
              />
              <tui-data-list-wrapper
                *tuiDropdown
                new
                [items]="areaFilterOptions() | tuiFilterByInput"
              />
            </tui-textfield>

            <tui-textfield
              class="w-full"
              tuiTextfieldSize="m"
              [stringify]="stringifyCenterFilter"
            >
              <label tuiLabel for="center-filter">{{
                'indoor.title' | translate
              }}</label>
              <input
                id="center-filter"
                tuiComboBox
                [ngModel]="filterCenter()"
                (ngModelChange)="filterCenter.set($event)"
                autocomplete="off"
              />
              <tui-data-list-wrapper
                *tuiDropdown
                new
                [items]="centerFilterOptions() | tuiFilterByInput"
              />
            </tui-textfield>
          </div>
        }

        <!-- Quick Role Filter Chips -->
        <div class="flex items-center gap-2 overflow-x-auto pb-1">
          @for (chip of roleFilterChips(); track chip.id) {
            <button
              tuiButton
              type="button"
              size="s"
              class="shrink-0"
              [appearance]="roleFilter() === chip.id ? 'primary' : 'secondary'"
              (click.zoneless)="roleFilter.set(chip.id)"
            >
              <span>{{ chip.labelKey | translate }}</span>
              <span class="opacity-75 text-xs font-mono">{{ chip.count }}</span>
            </button>
          }
        </div>

        <!-- Active Filters & Results Summary -->
        @if (hasActiveFilters()) {
          <div
            class="flex flex-wrap items-center justify-between gap-2 text-xs text-(--tui-text-secondary)"
          >
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-medium">
                {{ filteredUsers().length }} / {{ users().length }}
              </span>

              @if (filterArea(); as selectedArea) {
                <button
                  type="button"
                  tuiBadge
                  appearance="neutral"
                  size="s"
                  class="cursor-pointer flex items-center gap-1"
                  (click.zoneless)="filterArea.set(null)"
                >
                  <tui-icon icon="@tui.map-pinned" size="xs" />
                  <span>{{ selectedArea.name }}</span>
                  <tui-icon icon="@tui.x" size="xs" />
                </button>
              }

              @if (filterCenter(); as selectedCenter) {
                <button
                  type="button"
                  tuiBadge
                  appearance="neutral"
                  size="s"
                  class="cursor-pointer flex items-center gap-1"
                  (click.zoneless)="filterCenter.set(null)"
                >
                  <tui-icon icon="@tui.dumbbell" size="xs" />
                  <span>{{ selectedCenter.name }}</span>
                  <tui-icon icon="@tui.x" size="xs" />
                </button>
              }
            </div>

            <button
              tuiButton
              type="button"
              size="xs"
              appearance="flat"
              iconStart="@tui.x"
              (click.zoneless)="clearFilters()"
            >
              {{ 'clear' | translate }}
            </button>
          </div>
        }

        <!-- List Content -->
        @if (loading()) {
          <div class="flex flex-col gap-2.5" aria-busy="true">
            @for (_item of skeletons; track $index) {
              <div
                class="flex flex-col gap-3 p-4 rounded-2xl border border-(--tui-border-normal) bg-(--tui-background-base)"
              >
                <div class="flex items-center justify-between gap-3">
                  <div class="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      [tuiSkeleton]="true"
                      class="w-10 h-10 rounded-full shrink-0"
                    ></div>
                    <div class="flex flex-col gap-1.5 min-w-0 flex-1">
                      <div
                        [tuiSkeleton]="true"
                        class="h-4 w-36 max-w-full rounded-full"
                      ></div>
                      <div
                        [tuiSkeleton]="true"
                        class="h-3 w-48 max-w-full rounded-full"
                      ></div>
                    </div>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <div [tuiSkeleton]="true" class="h-7 w-16 rounded-xl"></div>
                    <div [tuiSkeleton]="true" class="h-7 w-8 rounded-xl"></div>
                  </div>
                </div>
              </div>
            }
          </div>
        } @else if (visibleUsers().length > 0) {
          <div class="flex flex-col gap-2.5">
            @for (user of visibleUsers(); track user.id) {
              <article
                class="flex flex-col gap-3 p-3.5 sm:p-4 rounded-2xl border border-(--tui-border-normal) bg-(--tui-background-base) hover:border-(--tui-border-hover) transition-colors"
                [class.is-current]="user.isCurrent"
              >
                <!-- User Identity + Primary Actions -->
                <div
                  class="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div class="flex items-center gap-3 min-w-0 flex-1">
                    <a [routerLink]="['/profile', user.id]" class="shrink-0">
                      <span tuiAvatar size="m">
                        @if (user.avatar; as avatar) {
                          <img [src]="avatar | avatarUrl" alt="avatar" />
                        } @else {
                          <tui-icon icon="@tui.user" />
                        }
                      </span>
                    </a>

                    <div class="flex flex-col min-w-0 flex-1 gap-0.5">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <a
                          tuiLink
                          [routerLink]="['/profile', user.id]"
                          class="font-semibold text-sm sm:text-base truncate max-w-full"
                        >
                          {{ user.name || ('anonymous' | translate) }}
                        </a>
                        @if (user.isCurrent) {
                          <span
                            class="text-xs text-(--tui-text-secondary) shrink-0"
                          >
                            ({{ 'you' | translate }})
                          </span>
                        }
                        @if (user.is_admin) {
                          <span
                            tuiBadge
                            appearance="primary"
                            size="s"
                            class="shrink-0"
                          >
                            Admin
                          </span>
                        }
                      </div>

                      <span
                        class="text-xs text-(--tui-text-secondary) font-mono truncate"
                      >
                        {{ user.email || '—' }}
                      </span>
                    </div>
                  </div>

                  <div
                    class="flex items-center justify-end gap-1.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-(--tui-border-normal)"
                  >
                    <button
                      tuiButton
                      type="button"
                      size="xs"
                      [appearance]="user.is_admin ? 'primary' : 'flat'"
                      [disabled]="user.isCurrent"
                      (click.zoneless)="toggleAdminStatus(user)"
                      [title]="
                        user.isCurrent
                          ? ('admin.users.cannotRemoveSelf' | translate)
                          : user.is_admin
                            ? ('admin.users.revokeAdmin' | translate)
                            : ('admin.users.makeAdmin' | translate)
                      "
                    >
                      <tui-icon
                        [icon]="
                          user.is_admin ? '@tui.shield' : '@tui.shield-off'
                        "
                        size="s"
                      />
                      Admin
                    </button>

                    <button
                      tuiButton
                      type="button"
                      size="xs"
                      appearance="secondary"
                      iconStart="@tui.sliders-horizontal"
                      [title]="'admin.users.editRoles' | translate"
                      (click.zoneless)="openEditPermissions(user)"
                    >
                      <span>{{ 'admin.users.editRoles' | translate }}</span>
                    </button>

                    @if (user.canDelete) {
                      <button
                        size="xs"
                        appearance="negative"
                        iconStart="@tui.trash"
                        tuiIconButton
                        type="button"
                        class="shrink-0"
                        [title]="'admin.users.delete' | translate"
                        (click.zoneless)="deleteUser(user)"
                      >
                        {{ 'admin.users.delete' | translate }}
                      </button>
                    }
                  </div>
                </div>

                <!-- Assigned Permissions (only shown when present) -->
                @if (user.hasPermissions) {
                  <div
                    role="button"
                    tabindex="0"
                    class="flex flex-col gap-2 pt-2.5 border-t border-(--tui-border-normal) cursor-pointer rounded-xl -mx-1 px-1 py-1 hover:bg-(--tui-background-neutral-1) transition-colors"
                    [title]="'admin.users.editRoles' | translate"
                    (click.zoneless)="openEditPermissions(user)"
                    (keydown.enter)="openEditPermissions(user)"
                  >
                    @if (user.visibleAreas.length > 0) {
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span
                          class="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 shrink-0 mr-1"
                        >
                          <tui-icon icon="@tui.map-pinned" size="xs" />
                          {{ 'admin.users.adminInArea' | translate }}:
                        </span>
                        @for (area of user.visibleAreas; track area.id) {
                          <span
                            tuiBadge
                            appearance="neutral"
                            size="s"
                            class="max-w-[160px] truncate"
                          >
                            {{ area.name }}
                          </span>
                        }
                        @if (user.hiddenAreasCount > 0) {
                          <button
                            type="button"
                            tuiBadge
                            appearance="accent"
                            size="s"
                            class="cursor-pointer hover:opacity-80 transition-opacity"
                            [title]="'showMore' | translate"
                            (click.zoneless)="
                              toggleExpand(user, 'areas', $event)
                            "
                          >
                            +{{ user.hiddenAreasCount }}
                          </button>
                        }
                      </div>
                    }

                    @if (user.visibleCenters.length > 0) {
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span
                          class="inline-flex items-center gap-1 text-xs font-medium text-cyan-600 dark:text-cyan-400 shrink-0 mr-1"
                        >
                          <tui-icon icon="@tui.dumbbell" size="xs" />
                          {{ 'admin.users.adminInCenter' | translate }}:
                        </span>
                        @for (center of user.visibleCenters; track center.id) {
                          <span
                            tuiBadge
                            appearance="neutral"
                            size="s"
                            class="max-w-[160px] truncate"
                          >
                            {{ center.name }}
                          </span>
                        }
                        @if (user.hiddenCentersCount > 0) {
                          <button
                            type="button"
                            tuiBadge
                            appearance="accent"
                            size="s"
                            class="cursor-pointer hover:opacity-80 transition-opacity"
                            [title]="'showMore' | translate"
                            (click.zoneless)="
                              toggleExpand(user, 'centers', $event)
                            "
                          >
                            +{{ user.hiddenCentersCount }}
                          </button>
                        }
                      </div>
                    }

                    @if (user.visibleRoutesetters.length > 0) {
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span
                          class="inline-flex items-center gap-1 text-xs font-medium text-violet-600 dark:text-violet-400 shrink-0 mr-1"
                        >
                          <tui-icon icon="@tui.wrench" size="xs" />
                          {{ 'admin.users.routesetterIn' | translate }}:
                        </span>
                        @for (
                          center of user.visibleRoutesetters;
                          track center.id
                        ) {
                          <span
                            tuiBadge
                            appearance="neutral"
                            size="s"
                            class="max-w-[160px] truncate"
                          >
                            {{ center.name }}
                          </span>
                        }
                        @if (user.hiddenRoutesettersCount > 0) {
                          <button
                            type="button"
                            tuiBadge
                            appearance="accent"
                            size="s"
                            class="cursor-pointer hover:opacity-80 transition-opacity"
                            [title]="'showMore' | translate"
                            (click.zoneless)="
                              toggleExpand(user, 'routesetters', $event)
                            "
                          >
                            +{{ user.hiddenRoutesettersCount }}
                          </button>
                        }
                      </div>
                    }
                  </div>
                }
              </article>
            }

            @if (hasMoreUsers()) {
              <div class="flex justify-center pt-2">
                <app-infinite-scroll-trigger (intersect)="showMoreUsers()" />
              </div>
            }
          </div>
        } @else {
          <app-empty-state icon="@tui.users" />
        }
      </section>
    </tui-scrollbar>

    <!-- Edit Permissions Dialog -->
    <ng-template #editPermissionsDialog let-observer>
      @if (editingUser(); as user) {
        <form
          class="lw-form-sheet"
          (submit.zoneless)="
            $event.preventDefault(); submitPermissions(observer)
          "
        >
          <tui-scrollbar class="lw-form-sheet-body">
            <div class="flex flex-col gap-4">
              <div
                class="flex items-center gap-3 p-3 bg-neutral-50 dark:bg-neutral-800/50 rounded-xl"
              >
                <span tuiAvatar size="m">
                  @if (user.avatar; as avatar) {
                    <img [src]="avatar | avatarUrl" alt="avatar" />
                  } @else {
                    <tui-icon icon="@tui.user" />
                  }
                </span>
                <div class="flex flex-col min-w-0">
                  <span class="font-semibold truncate">
                    {{ user.name || ('anonymous' | translate) }}
                  </span>
                  <span class="text-xs text-neutral-500 font-mono truncate">
                    {{ user.email || '-' }}
                  </span>
                </div>
              </div>

              <ng-container
                *ngTemplateOutlet="
                  permissionsMultiSelect;
                  context: {
                    id: 'edit-areas-select',
                    labelKey: 'admin.users.adminInArea',
                    groupLabelKey: 'areas',
                    control: editAreasControl,
                    kind: 'areas',
                    stringify: stringifyArea,
                    identityMatcher: areaIdentityMatcher,
                  }
                "
              />

              <ng-container
                *ngTemplateOutlet="
                  permissionsMultiSelect;
                  context: {
                    id: 'edit-centers-select',
                    labelKey: 'admin.users.adminInCenter',
                    groupLabelKey: 'indoor.title',
                    control: editCentersControl,
                    kind: 'centers',
                    stringify: stringifyCenter,
                    identityMatcher: centerIdentityMatcher,
                  }
                "
              />

              <ng-container
                *ngTemplateOutlet="
                  permissionsMultiSelect;
                  context: {
                    id: 'edit-routesetters-select',
                    labelKey: 'admin.users.routesetterIn',
                    groupLabelKey: 'indoor.title',
                    control: editRoutesettersControl,
                    kind: 'centers',
                    stringify: stringifyCenter,
                    identityMatcher: centerIdentityMatcher,
                  }
                "
              />
            </div>
          </tui-scrollbar>

          <div class="lw-form-sheet-footer">
            <button
              tuiButton
              type="button"
              appearance="flat"
              size="m"
              [disabled]="isSavingPermissions()"
              (click.zoneless)="observer.complete()"
            >
              {{ 'cancel' | translate }}
            </button>
            <button
              tuiButton
              type="submit"
              appearance="primary"
              size="m"
              [disabled]="isSavingPermissions()"
            >
              {{ 'save' | translate }}
            </button>
          </div>
        </form>
      }
    </ng-template>

    <ng-template
      #permissionsMultiSelect
      let-id="id"
      let-labelKey="labelKey"
      let-groupLabelKey="groupLabelKey"
      let-control="control"
      let-kind="kind"
      let-stringify="stringify"
      let-identityMatcher="identityMatcher"
    >
      <tui-textfield
        multi
        tuiChevron
        [stringify]="stringify"
        [disabledItemHandler]="strings"
        [identityMatcher]="identityMatcher"
      >
        <label tuiLabel [for]="id">{{ labelKey | translate }}</label>
        <input
          tuiInputChip
          [id]="id"
          [formControl]="control"
          [placeholder]="'select' | translate"
          autocomplete="off"
        />
        <tui-input-chip *tuiItem />
        <tui-data-list *tuiDropdown>
          <tui-opt-group
            [label]="groupLabelKey | translate"
            tuiMultiSelectGroup
          >
            @if (kind === 'areas') {
              @for (
                item of availableAreas() | tuiFilterByInput;
                track item.id
              ) {
                <button type="button" new tuiOption [value]="item">
                  <div tuiCell size="s">
                    <div tuiTitle>{{ item.name }}</div>
                  </div>
                </button>
              }
            } @else {
              @for (
                item of availableCenters() | tuiFilterByInput;
                track item.id
              ) {
                <button type="button" new tuiOption [value]="item">
                  <div tuiCell size="s">
                    <div tuiTitle>{{ item.name }}</div>
                  </div>
                </button>
              }
            }
          </tui-opt-group>
        </tui-data-list>
      </tui-textfield>
    </ng-template>
  `,
  styles: [
    `
      .is-current {
        background-color: var(--tui-status-info-pale);
        border-color: var(--tui-status-info);
      }
    `,
  ],
  host: { class: 'flex grow min-h-0' },
})
export class AdminUsersListComponent {
  protected readonly supabase = inject(SupabaseService);
  private readonly indoor = inject(IndoorService);
  private readonly outdoorData = inject(OutdoorDataService);
  private readonly appDialogs = inject(AppDialogsService);
  private readonly dialogs = inject(TuiDialogService);
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly cache = inject(CacheService);

  private readonly scrollbar = viewChild<ElementRef<HTMLElement>>('scrollbar');
  private readonly editPermissionsDialog = viewChild<
    TemplateRef<TuiDialogContext<boolean>>
  >('editPermissionsDialog');

  protected readonly sortOptions = SORT_OPTIONS;

  protected readonly searchQuery = signal('');
  protected readonly filterArea = signal<AreaListItem | null>(null);
  protected readonly filterCenter = signal<IndoorCenterDto | null>(null);
  protected readonly roleFilter = signal<UserRoleFilter>('all');
  protected readonly sortBy = signal<UserSortOption>('role');
  protected readonly showLocationFilters = signal(false);
  protected readonly sortDropdownOpen = signal(false);

  protected readonly currentUserId = computed(
    () => this.supabase.authUser()?.id,
  );
  protected readonly loading: WritableSignal<boolean> = signal(true);
  protected readonly users: WritableSignal<UserWithRole[]> = signal([]);
  protected readonly skeletons = Array(8).fill(0);

  protected readonly availableAreas = computed(() =>
    this.outdoorData.areasList(),
  );
  protected readonly stringifyArea = (a: AreaListItem) => a.name;
  protected readonly areaIdentityMatcher: TuiIdentityMatcher<AreaListItem> = (
    a,
    b,
  ) => a.id === b.id;

  protected readonly availableCenters = signal<IndoorCenterDto[]>([]);
  protected readonly stringifyCenter = (c: IndoorCenterDto) => c.name;
  protected readonly centerIdentityMatcher: TuiIdentityMatcher<IndoorCenterDto> =
    (a, b) => a.id === b.id;

  protected readonly strings = tuiIsString;

  protected readonly areaFilterOptions = computed(() => {
    const areas = this.availableAreas();
    const assignedIds = new Set(
      this.users().flatMap((u) => u.assignedAreas.map((a) => a.id)),
    );
    return areas.filter((a) => assignedIds.has(a.id));
  });

  protected readonly centerFilterOptions = computed(() => {
    const centers = this.availableCenters();
    const assignedIds = new Set(
      this.users().flatMap((u) => [
        ...u.assignedCenters.map((c) => c.id),
        ...u.routesetterCenters.map((c) => c.id),
      ]),
    );
    return centers.filter((c) => assignedIds.has(c.id));
  });

  protected readonly stringifyAreaFilter = (a: AreaListItem | null) =>
    a?.name ?? '';
  protected readonly stringifyCenterFilter = (c: IndoorCenterDto | null) =>
    c?.name ?? '';

  protected readonly roleFilterChips = computed<RoleFilterChip[]>(() => {
    const list = this.users();
    let admins = 0;
    let areaAdmins = 0;
    let centerAdmins = 0;
    let routesetters = 0;

    for (const u of list) {
      if (u.is_admin) admins++;
      if (u.assignedAreas.length > 0) areaAdmins++;
      if (u.assignedCenters.length > 0) centerAdmins++;
      if (u.routesetterCenters.length > 0) routesetters++;
    }

    return [
      { id: 'all', labelKey: 'all', count: list.length },
      {
        id: 'admins',
        labelKey: 'admin.users.roleFilter.admins',
        count: admins,
      },
      {
        id: 'areaAdmins',
        labelKey: 'admin.users.roleFilter.areaAdmins',
        count: areaAdmins,
      },
      {
        id: 'centerAdmins',
        labelKey: 'admin.users.roleFilter.centerAdmins',
        count: centerAdmins,
      },
      {
        id: 'routesetters',
        labelKey: 'admin.users.roleFilter.routesetters',
        count: routesetters,
      },
    ];
  });

  protected readonly activeLocationFiltersCount = computed(
    () => (this.filterArea() ? 1 : 0) + (this.filterCenter() ? 1 : 0),
  );

  protected readonly hasActiveFilters = computed(
    () =>
      this.searchQuery().trim().length > 0 ||
      this.roleFilter() !== 'all' ||
      this.filterArea() !== null ||
      this.filterCenter() !== null,
  );

  protected readonly activeSortLabelKey = computed(
    () =>
      SORT_OPTIONS.find((opt) => opt.id === this.sortBy())?.labelKey ??
      'admin.users.sort.role',
  );

  protected readonly filteredUsers = computed<UserListItemView[]>(() => {
    const query = this.searchQuery().trim();
    const role = this.roleFilter();
    const area = this.filterArea();
    const center = this.filterCenter();
    const sort = this.sortBy();
    const currentId = this.currentUserId();

    let list = this.users();

    if (role !== 'all') {
      list = list.filter((u) => {
        if (role === 'admins') return u.is_admin;
        if (role === 'areaAdmins') return u.assignedAreas.length > 0;
        if (role === 'centerAdmins') return u.assignedCenters.length > 0;
        return u.routesetterCenters.length > 0;
      });
    }

    if (query) {
      list = list.filter(
        (u) =>
          matchesQuery(u.name, query) ||
          (u.email ? matchesQuery(u.email, query) : false) ||
          u.assignedAreas.some((a) => matchesQuery(a.name, query)) ||
          u.assignedCenters.some((c) => matchesQuery(c.name, query)) ||
          u.routesetterCenters.some((c) => matchesQuery(c.name, query)),
      );
    }

    if (area) {
      list = list.filter((u) => u.assignedAreas.some((a) => a.id === area.id));
    }

    if (center) {
      list = list.filter(
        (u) =>
          u.assignedCenters.some((c) => c.id === center.id) ||
          u.routesetterCenters.some((c) => c.id === center.id),
      );
    }

    const sorted = [...list].sort((a, b) => {
      if (sort === 'name') {
        return (a.name || a.email || '').localeCompare(b.name || b.email || '');
      }
      if (sort === 'email') {
        return (a.email || '').localeCompare(b.email || '');
      }
      if (sort === 'permissions') {
        const countA =
          a.assignedAreas.length +
          a.assignedCenters.length +
          a.routesetterCenters.length;
        const countB =
          b.assignedAreas.length +
          b.assignedCenters.length +
          b.routesetterCenters.length;
        if (countA !== countB) return countB - countA;
        if (a.is_admin !== b.is_admin) return a.is_admin ? -1 : 1;
        return (a.name || '').localeCompare(b.name || '');
      }
      // Default: 'role' (admins first, then alphabetical by name)
      if (a.is_admin !== b.is_admin) {
        return a.is_admin ? -1 : 1;
      }
      return (a.name || '').localeCompare(b.name || '');
    });

    return sorted.map((u) => {
      const visibleAreas = u.expandedAreas
        ? u.assignedAreas
        : u.assignedAreas.slice(0, MAX_COLLAPSED_BADGES);
      const visibleCenters = u.expandedCenters
        ? u.assignedCenters
        : u.assignedCenters.slice(0, MAX_COLLAPSED_BADGES);
      const visibleRoutesetters = u.expandedRoutesetters
        ? u.routesetterCenters
        : u.routesetterCenters.slice(0, MAX_COLLAPSED_BADGES);
      const permissionsCount =
        u.assignedAreas.length +
        u.assignedCenters.length +
        u.routesetterCenters.length;

      return {
        ...u,
        isCurrent: u.id === currentId,
        hasPermissions: permissionsCount > 0,
        permissionsCount,
        visibleAreas,
        hiddenAreasCount: Math.max(
          0,
          u.assignedAreas.length - visibleAreas.length,
        ),
        visibleCenters,
        hiddenCentersCount: Math.max(
          0,
          u.assignedCenters.length - visibleCenters.length,
        ),
        visibleRoutesetters,
        hiddenRoutesettersCount: Math.max(
          0,
          u.routesetterCenters.length - visibleRoutesetters.length,
        ),
      };
    });
  });

  private readonly visibleCount = signal(DEFAULT_CARD_WINDOW);
  private readonly filterKey = computed(
    () =>
      `${this.searchQuery()}|${this.roleFilter()}|${this.filterArea()?.id ?? ''}|${this.filterCenter()?.id ?? ''}|${this.sortBy()}`,
  );

  private readonly cardWindow = createCardWindowController<UserListItemView>({
    items: this.filteredUsers,
    visibleCount: this.visibleCount,
    filterKey: this.filterKey,
    scrollbar: this.scrollbar,
  });

  protected readonly visibleUsers = this.cardWindow.visibleItems;
  protected readonly hasMoreUsers = this.cardWindow.hasMore;
  protected readonly showMoreUsers = this.cardWindow.showMore;

  // Edit dialog state
  protected readonly editingUser = signal<UserWithRole | null>(null);
  protected readonly editAreasControl = new FormControl<AreaListItem[]>([], {
    nonNullable: true,
  });
  protected readonly editCentersControl = new FormControl<IndoorCenterDto[]>(
    [],
    { nonNullable: true },
  );
  protected readonly editRoutesettersControl = new FormControl<
    IndoorCenterDto[]
  >([], { nonNullable: true });
  protected readonly isSavingPermissions = signal<boolean>(false);

  constructor() {
    this.outdoorData.clearSelection();
    if (this.isBrowser) {
      void this.loadUsers();
    }
  }

  protected toggleLocationFilters(): void {
    this.showLocationFilters.update((v) => !v);
  }

  protected toggleSortDropdown(): void {
    this.sortDropdownOpen.update((v) => !v);
  }

  protected selectSort(option: UserSortOption): void {
    this.sortBy.set(option);
    this.sortDropdownOpen.set(false);
  }

  protected clearFilters(): void {
    this.searchQuery.set('');
    this.roleFilter.set('all');
    this.filterArea.set(null);
    this.filterCenter.set(null);
  }

  private async loadUsers(): Promise<void> {
    try {
      this.loading.set(true);
      await this.supabase.whenReady();

      if (this.outdoorData.areasList().length === 0) {
        await waitForResource(this.outdoorData.areasListResource, 150, 100);
      }
      const areas = this.outdoorData.areasList();
      const areasMap = new Map(areas.map((a) => [a.id, a]));

      const { data: profiles, error: profilesError } =
        await this.supabase.client.rpc('get_admin_users');

      if (profilesError) throw profilesError;
      if (!profiles) {
        this.users.set([]);
        return;
      }

      const { data: mappings, error: mappingsError } =
        await this.supabase.client.from('area_admins').select('*');

      if (mappingsError) throw mappingsError;

      const mappingsByEquipper = new Map<string, number[]>();
      (mappings || []).forEach((m: { user_id: string; area_id: number }) => {
        const list = mappingsByEquipper.get(m.user_id) || [];
        list.push(m.area_id);
        mappingsByEquipper.set(m.user_id, list);
      });

      const { data: centerMappings, error: centerMappingsError } =
        await this.supabase.client.from('indoor_center_admins').select('*');

      if (centerMappingsError) throw centerMappingsError;

      const centerMappingsByEquipper = new Map<string, string[]>();
      (centerMappings || []).forEach(
        (m: { user_id: string | null; center_id: string | null }) => {
          if (!m.user_id || !m.center_id) return;
          const list = centerMappingsByEquipper.get(m.user_id) || [];
          list.push(m.center_id);
          centerMappingsByEquipper.set(m.user_id, list);
        },
      );

      const { data: routesetterMappings, error: routesetterMappingsError } =
        await this.supabase.client
          .from('indoor_center_routesetters')
          .select('*');

      if (routesetterMappingsError) throw routesetterMappingsError;

      const routesetterMappingsByUser = new Map<string, string[]>();
      (routesetterMappings || []).forEach(
        (m: { user_id: string | null; center_id: string | null }) => {
          if (!m.user_id || !m.center_id) return;
          const list = routesetterMappingsByUser.get(m.user_id) || [];
          list.push(m.center_id);
          routesetterMappingsByUser.set(m.user_id, list);
        },
      );

      const centers = await this.indoor.getAllCenters();
      this.availableCenters.set(centers);
      const centersMap = new Map(centers.map((c) => [c.id, c]));

      const currentId = this.currentUserId();
      const usersWithRoles: UserWithRole[] = profiles.map(
        (profile: {
          id: string;
          name: string | null;
          email: string | null;
          avatar: string | null;
          is_admin: boolean;
        }) => {
          const assignedAreaIds = mappingsByEquipper.get(profile.id) || [];
          const assignedAreas = assignedAreaIds
            .map((id) => areasMap.get(id))
            .filter((a): a is AreaListItem => !!a);

          const assignedCenterIds =
            centerMappingsByEquipper.get(profile.id) || [];
          const assignedCenters = assignedCenterIds
            .map((id) => centersMap.get(id))
            .filter((c): c is IndoorCenterDto => !!c);

          const routesetterCenterIds =
            routesetterMappingsByUser.get(profile.id) || [];
          const routesetterCenters = routesetterCenterIds
            .map((id) => centersMap.get(id))
            .filter((c): c is IndoorCenterDto => !!c);

          const isNameSameAsEmail =
            !!profile.name &&
            !!profile.email &&
            profile.name.trim().toLowerCase() ===
              profile.email.trim().toLowerCase();
          const canDelete = isNameSameAsEmail && profile.id !== currentId;

          return {
            id: profile.id,
            name: profile.name,
            email: profile.email,
            avatar: profile.avatar,
            is_admin: !!profile.is_admin,
            canDelete,
            assignedAreas,
            assignedCenters,
            routesetterCenters,
            expandedAreas: false,
            expandedCenters: false,
            expandedRoutesetters: false,
          };
        },
      );

      this.users.set(usersWithRoles);
    } catch (e) {
      console.error('[UsersListAdmin] Exception loading users:', e);
    } finally {
      this.loading.set(false);
    }
  }

  protected toggleExpand(
    user: UserWithRole,
    field: 'areas' | 'centers' | 'routesetters',
    event?: Event,
  ): void {
    event?.stopPropagation();
    this.users.update((list) =>
      list.map((u) => {
        if (u.id !== user.id) return u;
        if (field === 'areas') return { ...u, expandedAreas: true };
        if (field === 'centers') return { ...u, expandedCenters: true };
        return { ...u, expandedRoutesetters: true };
      }),
    );
  }

  protected async openEditPermissions(user: UserWithRole): Promise<void> {
    const dialog = this.editPermissionsDialog();
    if (!dialog) return;

    this.editingUser.set(user);
    this.editAreasControl.setValue([...user.assignedAreas]);
    this.editCentersControl.setValue([...user.assignedCenters]);
    this.editRoutesettersControl.setValue([...user.routesetterCenters]);

    try {
      await firstValueFrom(
        this.dialogs.open<boolean>(dialog, {
          size: 'm',
          label: this.translate.instant('admin.users.editRoles'),
        }),
        { defaultValue: false },
      );
    } catch (e) {
      console.error('[UsersListAdmin] Exception in edit dialog:', e);
    } finally {
      this.editingUser.set(null);
    }
  }

  protected async submitPermissions(
    observer: Observer<boolean>,
  ): Promise<void> {
    const user = this.editingUser();
    if (!user) {
      observer.complete();
      return;
    }

    try {
      this.isSavingPermissions.set(true);
      const newAreas = this.editAreasControl.value;
      const newCenters = this.editCentersControl.value;
      const newRoutesetters = this.editRoutesettersControl.value;

      await Promise.all([
        this.onAreasChange(user.id, newAreas),
        this.onCentersChange(user.id, newCenters),
        this.onRoutesettersChange(user.id, newRoutesetters),
      ]);

      this.users.update((list) =>
        list.map((u) =>
          u.id === user.id
            ? {
                ...u,
                assignedAreas: newAreas,
                assignedCenters: newCenters,
                routesetterCenters: newRoutesetters,
              }
            : u,
        ),
      );

      this.toast.success(this.translate.instant('admin.users.saved'));
      observer.next(true);
      observer.complete();
    } catch (e) {
      console.error('[UsersListAdmin] Error saving permissions:', e);
      this.toast.error(this.translate.instant('admin.users.saveError'));
    } finally {
      this.isSavingPermissions.set(false);
    }
  }

  protected deleteUser(user: UserWithRole): void {
    if (!user.canDelete) return;

    void this.appDialogs
      .confirm({
        labelKey: 'admin.users.deleteConfirmTitle',
        contentKey: 'admin.users.deleteConfirm',
        contentParams: {
          name: user.name || user.email || this.translate.instant('user'),
        },
        yesKey: 'delete',
        noKey: 'cancel',
        appearance: 'primary-destructive',
      })
      .then((confirmed) => {
        if (confirmed) {
          void this.performDeleteUser(user);
        }
      });
  }

  private async performDeleteUser(user: UserWithRole): Promise<void> {
    try {
      const response = await this.supabase.client.functions.invoke(
        'delete-user',
        {
          method: 'POST',
          body: { userId: user.id },
          headers: {
            'ngsw-bypass': 'true',
          },
        },
      );

      if (response.error) {
        console.error('[UsersListAdmin] Error deleting user:', response.error);
        this.toast.error(this.translate.instant('admin.users.deleteError'));
        return;
      }

      this.users.set(this.users().filter((u) => u.id !== user.id));
      this.toast.success(this.translate.instant('admin.users.deleted'));
    } catch (e) {
      console.error('[UsersListAdmin] Exception deleting user:', e);
      this.toast.error(this.translate.instant('admin.users.deleteError'));
    }
  }

  protected toggleAdminStatus(user: UserWithRole): void {
    if (user.id === this.currentUserId()) {
      this.toast.error(this.translate.instant('admin.users.cannotRemoveSelf'));
      return;
    }

    void this.appDialogs
      .confirm({
        labelKey: 'admin.users.confirmTitle',
        contentKey: user.is_admin
          ? 'admin.users.revokeConfirm'
          : 'admin.users.makeConfirm',
        contentParams: {
          name: user.name || this.translate.instant('anonymous'),
        },
        yesKey: 'accept',
        noKey: 'cancel',
        appearance: user.is_admin ? 'negative' : 'primary',
      })
      .then((confirmed) => {
        if (confirmed) {
          void this.performToggleAdminStatus(user);
        }
      });
  }

  private async performToggleAdminStatus(user: UserWithRole): Promise<void> {
    const newAdminStatus = !user.is_admin;
    try {
      const { error } = await this.supabase.client
        .from('user_profiles')
        .update({ is_admin: newAdminStatus })
        .eq('id', user.id);

      if (error) {
        console.error('[UsersListAdmin] Error updating admin status:', error);
        this.toast.error('Error');
        return;
      }

      const updatedUsers = this.users().map((u) =>
        u.id === user.id ? { ...u, is_admin: newAdminStatus } : u,
      );
      this.users.set(updatedUsers);

      const msgKey = newAdminStatus
        ? 'admin.users.makeAdmin'
        : 'admin.users.revokeAdmin';
      this.toast.success(this.translate.instant(msgKey));
    } catch (e) {
      console.error('[UsersListAdmin] Exception updating admin status:', e);
      this.toast.error('Error');
    }
  }

  protected async onAreasChange(
    userId: string,
    newAreas: AreaListItem[],
  ): Promise<void> {
    try {
      const user = this.users().find((u) => u.id === userId);
      if (!user) return;

      const oldAreaIds = user.assignedAreas.map((a) => a.id);
      const newAreaIds = newAreas.map((a) => a.id);

      const toAdd = newAreaIds.filter((id) => !oldAreaIds.includes(id));
      const toRemove = oldAreaIds.filter((id) => !newAreaIds.includes(id));

      if (toAdd.length === 0 && toRemove.length === 0) return;

      if (toAdd.length > 0) {
        const { error: addError } = await this.supabase.client
          .from('area_admins')
          .insert(toAdd.map((area_id) => ({ user_id: userId, area_id })));
        if (addError) throw addError;
      }

      if (toRemove.length > 0) {
        const { error: removeError } = await this.supabase.client
          .from('area_admins')
          .delete()
          .eq('user_id', userId)
          .in('area_id', toRemove);
        if (removeError) throw removeError;
      }

      user.assignedAreas = newAreas;

      if (userId === this.currentUserId()) {
        this.cache.remove(CACHE_KEYS.adminAreas(userId));
        this.supabase.adminAreasResource.reload();
      }
    } catch (e) {
      console.error('[UsersListAdmin] Exception updating areas:', e);
      throw e;
    }
  }

  protected async onCentersChange(
    userId: string,
    newCenters: IndoorCenterDto[],
  ): Promise<void> {
    try {
      const user = this.users().find((u) => u.id === userId);
      if (!user) return;

      const oldCenterIds = user.assignedCenters.map((c) => c.id);
      const newCenterIds = newCenters.map((c) => c.id);

      const toAdd = newCenterIds.filter((id) => !oldCenterIds.includes(id));
      const toRemove = oldCenterIds.filter((id) => !newCenterIds.includes(id));

      if (toAdd.length === 0 && toRemove.length === 0) return;

      if (toAdd.length > 0) {
        const { error: addError } = await this.supabase.client
          .from('indoor_center_admins')
          .insert(
            toAdd.map((center_id) => ({
              user_id: userId,
              center_id,
            })),
          );
        if (addError) throw addError;
      }

      if (toRemove.length > 0) {
        const { error: removeError } = await this.supabase.client
          .from('indoor_center_admins')
          .delete()
          .eq('user_id', userId)
          .in('center_id', toRemove);
        if (removeError) throw removeError;
      }

      user.assignedCenters = newCenters;

      if (userId === this.currentUserId()) {
        this.cache.remove(CACHE_KEYS.adminIndoorCenters(userId));
        this.supabase.adminIndoorCentersResource.reload();
      }
    } catch (e) {
      console.error('[UsersListAdmin] Exception updating centers:', e);
      throw e;
    }
  }

  protected async onRoutesettersChange(
    userId: string,
    newCenters: IndoorCenterDto[],
  ): Promise<void> {
    try {
      const user = this.users().find((u) => u.id === userId);
      if (!user) return;

      const oldCenterIds = user.routesetterCenters.map((c) => c.id);
      const newCenterIds = newCenters.map((c) => c.id);

      const toAdd = newCenterIds.filter((id) => !oldCenterIds.includes(id));
      const toRemove = oldCenterIds.filter((id) => !newCenterIds.includes(id));

      if (toAdd.length === 0 && toRemove.length === 0) return;

      if (toAdd.length > 0) {
        const { error: addError } = await this.supabase.client
          .from('indoor_center_routesetters')
          .insert(
            toAdd.map((center_id) => ({
              user_id: userId,
              center_id,
            })),
          );
        if (addError) throw addError;
      }

      if (toRemove.length > 0) {
        const { error: removeError } = await this.supabase.client
          .from('indoor_center_routesetters')
          .delete()
          .eq('user_id', userId)
          .in('center_id', toRemove);
        if (removeError) throw removeError;
      }

      user.routesetterCenters = newCenters;

      if (userId === this.currentUserId()) {
        this.supabase.routesetterIndoorCentersResource.reload();
      }
    } catch (e) {
      console.error('[UsersListAdmin] Exception updating routesetters:', e);
      throw e;
    }
  }
}

export default AdminUsersListComponent;
