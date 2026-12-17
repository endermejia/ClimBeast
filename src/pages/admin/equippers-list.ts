import {
  Component,
  computed,
  inject,
  resource,
  signal,
  TemplateRef,
  viewChild,
  WritableSignal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import {
  TuiAppearance,
  TuiButton,
  type TuiDialogContext,
  TuiDialogService,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiLink,
  TuiScrollbar,
  TuiTextfield,
} from '@taiga-ui/core';
import {
  TuiAvatar,
  TuiBadge,
  TuiBadgedContentComponent,
  TuiBadgedContentDirective,
  TuiBadgeNotification,
  TuiComboBox,
  TuiDataListWrapper,
  TuiSkeleton,
} from '@taiga-ui/kit';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { debounceTime, firstValueFrom } from 'rxjs';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { OutdoorDataService } from '../../services/outdoor-data.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';

import { EmptyStateComponent } from '../../components/ui/empty-state';

import { EquipperDto } from '../../models';

import { AvatarUrlPipe } from '../../pipes';
import { handleErrorToast, matchesQuery, safeResourceValue } from '../../utils';

import { IS_BROWSER } from '../../app/is-browser';

@Component({
  selector: 'app-admin-equippers-list',
  imports: [
    AvatarUrlPipe,
    EmptyStateComponent,
    FormsModule,
    RouterLink,
    TranslatePipe,
    TuiAppearance,
    TuiAvatar,
    TuiBadge,
    TuiBadgedContentComponent,
    TuiBadgedContentDirective,
    TuiBadgeNotification,
    TuiButton,
    TuiComboBox,
    TuiDataListWrapper,
    TuiIcon,
    TuiInput,
    TuiLabel,
    TuiLink,
    TuiScrollbar,
    TuiSkeleton,
    TuiTextfield,
  ],
  template: `
    <tui-scrollbar class="flex grow">
      <section class="flex flex-col w-full max-w-5xl mx-auto p-4 pb-24 gap-4">
        <header class="flex items-center justify-between gap-2">
          <h1 class="text-2xl font-bold m-0">
            <a
              routerLink="/admin"
              class="no-underline text-inherit flex items-center gap-2"
            >
              <tui-icon icon="@tui.arrow-left" />
              <tui-badged-content [style.--tui-radius.%]="50" class="shrink-0">
                @if (equippers().length; as equippersCount) {
                  <ng-container tuiSlot="top">
                    <tui-badge-notification tuiAppearance="accent" size="s">
                      {{ equippersCount }}
                    </tui-badge-notification>
                  </ng-container>
                }
                <div
                  class="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0"
                >
                  <tui-icon icon="@tui.hammer" />
                </div>
              </tui-badged-content>
              {{ 'admin.equippers.title' | translate }}
            </a>
          </h1>

          <button
            tuiButton
            size="s"
            appearance="textfield"
            iconStart="@tui.plus"
            (click.zoneless)="addNewEquipper()"
          >
            {{ 'new' | translate }}
          </button>
        </header>

        <p class="m-0 text-sm text-(--tui-text-secondary)">
          {{ 'admin.equippers.description' | translate }}
        </p>

        <!-- Sticky Search Bar -->
        <div
          class="sticky top-0 z-10 -mx-4 px-4 py-2 bg-(--tui-background-base)/95 backdrop-blur-xs flex items-center gap-2"
        >
          <tui-textfield
            class="grow min-w-0"
            tuiTextfieldSize="m"
            [tuiTextfieldCleaner]="true"
          >
            <label tuiLabel for="equipper-search">{{
              'search' | translate
            }}</label>
            <input
              id="equipper-search"
              tuiInput
              type="text"
              [ngModel]="searchQuery()"
              (ngModelChange)="searchQuery.set($event)"
              [placeholder]="'name' | translate"
              autocomplete="off"
            />
          </tui-textfield>
        </div>

        <!-- List Content -->
        @if (loading()) {
          <div class="flex flex-col gap-2.5" aria-busy="true">
            @for (_item of skeletons; track $index) {
              <div
                class="flex items-center justify-between gap-3 p-4 rounded-2xl border border-(--tui-border-normal) bg-(--tui-background-base)"
              >
                <div class="flex flex-col gap-1.5 min-w-0 flex-1">
                  <div
                    [tuiSkeleton]="true"
                    class="h-4 w-40 max-w-full rounded-full"
                  ></div>
                  <div
                    [tuiSkeleton]="true"
                    class="h-3 w-56 max-w-full rounded-full"
                  ></div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <div [tuiSkeleton]="true" class="h-7 w-16 rounded-xl"></div>
                  <div [tuiSkeleton]="true" class="h-8 w-8 rounded-xl"></div>
                </div>
              </div>
            }
          </div>
        } @else if (filteredEquippers().length > 0) {
          <div class="flex flex-col gap-2.5">
            @for (item of filteredEquippers(); track item.id) {
              <article
                class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl border border-(--tui-border-normal) bg-(--tui-background-base) hover:border-(--tui-border-hover) transition-colors"
              >
                <div class="flex flex-col min-w-0 flex-1 gap-1">
                  <div class="flex items-center gap-2 min-w-0">
                    <a
                      tuiLink
                      [routerLink]="['/equipper', item.id]"
                      class="font-semibold text-sm sm:text-base truncate"
                    >
                      {{ item.name }}
                    </a>
                  </div>

                  @if (item.user_id && item.userName) {
                    <a
                      tuiLink
                      [routerLink]="['/profile', item.user_id]"
                      class="inline-flex items-center gap-1.5 text-xs min-w-0 w-fit"
                    >
                      <span tuiAvatar size="xs" class="shrink-0">
                        @if (item.userAvatar; as avatar) {
                          <img [src]="avatar | avatarUrl" alt="avatar" />
                        } @else {
                          <tui-icon icon="@tui.user" />
                        }
                      </span>
                      <span class="truncate">{{ item.userName }}</span>
                    </a>
                  }

                  @if (item.description) {
                    <p
                      class="m-0 text-xs text-(--tui-text-tertiary) line-clamp-2"
                    >
                      {{ item.description }}
                    </p>
                  }
                </div>

                <div
                  class="flex items-center gap-1.5 shrink-0 self-end sm:self-center"
                >
                  <span
                    tuiBadge
                    appearance="neutral"
                    size="s"
                    class="shrink-0 tabular-nums"
                  >
                    {{ item.routes_count }} {{ 'routes' | translate }}
                  </span>

                  <button
                    tuiIconButton
                    type="button"
                    size="s"
                    appearance="secondary"
                    iconStart="@tui.pencil"
                    [title]="'edit' | translate"
                    [attr.aria-label]="'edit' | translate"
                    (click.zoneless)="openEditEquipper(item)"
                  >
                    {{ 'edit' | translate }}
                  </button>

                  @if (item.routes_count === 0) {
                    <button
                      tuiIconButton
                      type="button"
                      size="s"
                      appearance="negative"
                      iconStart="@tui.trash"
                      [title]="'delete' | translate"
                      [attr.aria-label]="'delete' | translate"
                      (click.zoneless)="deleteEquipper(item)"
                    >
                      {{ 'delete' | translate }}
                    </button>
                  }
                </div>
              </article>
            }
          </div>
        } @else {
          <app-empty-state icon="@tui.hammer" />
        }
      </section>
    </tui-scrollbar>

    <!-- Shared modal dialog for creating or editing an equipper -->
    <ng-template #equipperFormDialog let-observer>
      <form
        class="lw-form-sheet"
        (submit.zoneless)="
          $event.preventDefault();
          observer.next({
            name: editName().trim(),
            user: editUser(),
            description: editDescription().trim() || null,
          });
          observer.complete()
        "
      >
        <tui-scrollbar class="lw-form-sheet-body">
          <div class="flex flex-col gap-4">
            <tui-textfield>
              <label tuiLabel for="equipper-form-name">{{
                'name' | translate
              }}</label>
              <input
                id="equipper-form-name"
                name="equipperFormName"
                tuiInput
                type="text"
                [ngModel]="editName()"
                (ngModelChange)="editName.set($event)"
                [placeholder]="'name' | translate"
                autocomplete="off"
                required
              />
            </tui-textfield>

            <ng-template #userOptionTpl let-user>
              <div class="flex items-center gap-2 min-w-0">
                <span tuiAvatar size="xs" class="shrink-0">
                  @if (user.avatar; as avatar) {
                    <img [src]="avatar | avatarUrl" [alt]="user.name || ''" />
                  } @else {
                    <tui-icon icon="@tui.user" />
                  }
                </span>
                <span class="truncate">{{ user.name || user.id }}</span>
              </div>
            </ng-template>

            <tui-textfield
              [stringify]="userStringify"
              [identityMatcher]="userIdMatcher"
              [tuiTextfieldCleaner]="true"
            >
              <label tuiLabel for="equipper-form-user">{{
                'user' | translate
              }}</label>
              <input
                id="equipper-form-user"
                name="equipperFormUser"
                tuiComboBox
                [matcher]="null"
                [placeholder]="'searchUser' | translate"
                [ngModel]="editUser()"
                (ngModelChange)="onEditUserChange($event)"
                (input.zoneless)="userSearchQuery.set(equipperUserInput.value)"
                #equipperUserInput
                autocomplete="off"
              />
              <tui-data-list-wrapper
                *tuiDropdown
                [items]="userSearchOptions()"
                [itemContent]="userOptionTpl"
              />
            </tui-textfield>

            <tui-textfield>
              <label tuiLabel for="equipper-form-desc">{{
                'description' | translate
              }}</label>
              <input
                id="equipper-form-desc"
                name="equipperFormDesc"
                tuiInput
                type="text"
                [ngModel]="editDescription()"
                (ngModelChange)="editDescription.set($event)"
                [placeholder]="'description' | translate"
                autocomplete="off"
              />
            </tui-textfield>
          </div>
        </tui-scrollbar>

        <div class="lw-form-sheet-footer">
          <button
            tuiButton
            type="button"
            appearance="flat"
            size="m"
            (click.zoneless)="observer.complete()"
          >
            {{ 'cancel' | translate }}
          </button>
          <button
            tuiButton
            type="submit"
            appearance="primary"
            size="m"
            [disabled]="!editName().trim()"
          >
            {{ (isEditingEquipper() ? 'save' : 'create') | translate }}
          </button>
        </div>
      </form>
    </ng-template>
  `,
  host: { class: 'flex grow min-h-0' },
})
export class AdminEquippersListComponent {
  protected readonly outdoorData = inject(OutdoorDataService);
  protected readonly supabase = inject(SupabaseService);
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly appDialogs = inject(AppDialogsService);
  private readonly dialogs = inject(TuiDialogService);

  private readonly equipperFormDialog = viewChild<
    TemplateRef<
      TuiDialogContext<{
        name: string;
        user: {
          id: string;
          name: string | null;
          avatar: string | null;
        } | null;
        description: string | null;
      }>
    >
  >('equipperFormDialog');

  protected readonly isEditingEquipper = signal(false);
  protected readonly editName = signal('');
  protected readonly editUser = signal<{
    id: string;
    name: string | null;
    avatar: string | null;
  } | null>(null);
  protected readonly editDescription = signal('');
  protected readonly userSearchQuery = signal('');
  private readonly debouncedUserSearchQuery = toSignal(
    toObservable(this.userSearchQuery).pipe(debounceTime(250)),
    { initialValue: '' },
  );
  private readonly knownUsers = signal<
    Record<string, { id: string; name: string | null; avatar: string | null }>
  >({});

  private readonly linkedUserIds = computed(() => {
    const ids = new Set<string>();
    for (const e of this.equippers()) {
      if (e.user_id) ids.add(e.user_id);
    }
    return [...ids].sort();
  });

  protected readonly linkedUsersResource = resource({
    params: () => (this.isBrowser ? this.linkedUserIds() : []),
    loader: async ({ params: ids }) => {
      if (ids.length === 0) return [];
      await this.supabase.whenReady();
      const { data, error } = await this.supabase.client
        .from('user_profiles')
        .select('id, name, avatar')
        .in('id', ids);
      if (error) return [];
      return data || [];
    },
  });

  protected readonly searchedUsersResource = resource({
    params: () => {
      if (!this.isBrowser) return '';
      return this.debouncedUserSearchQuery().trim();
    },
    loader: async ({ params: query }) => {
      if (!query) return [];
      await this.supabase.whenReady();
      const { data, error } = await this.supabase.client
        .from('user_profiles')
        .select('id, name, avatar')
        .ilike('name', `%${query}%`)
        .order('name')
        .limit(20);
      if (error) return [];
      return data || [];
    },
  });

  protected readonly userSearchOptions = computed(() =>
    safeResourceValue(this.searchedUsersResource, []),
  );

  protected onEditUserChange(
    value:
      | { id: string; name: string | null; avatar: string | null }
      | string
      | null,
  ): void {
    if (!value || typeof value === 'string') {
      this.editUser.set(null);
      return;
    }
    this.editUser.set(value);
  }

  protected readonly userStringify = (
    user: { id: string; name: string | null } | string | null,
  ): string => {
    if (!user) return '';
    if (typeof user === 'string') return user;
    return user.name || user.id;
  };

  protected readonly userIdMatcher = (
    a: { id: string } | string | null,
    b: { id: string } | string | null,
  ) => {
    const idA = typeof a === 'string' ? a : a?.id;
    const idB = typeof b === 'string' ? b : b?.id;
    return idA === idB;
  };

  protected readonly loading = signal(true);
  protected readonly equippers: WritableSignal<
    (EquipperDto & { routes_count: number })[]
  > = signal([]);
  protected readonly searchQuery = signal('');
  protected readonly skeletons = Array(8).fill(0);

  protected readonly filteredEquippers = computed(() => {
    const query = this.searchQuery();
    const userById = new Map<
      string,
      { id: string; name: string | null; avatar: string | null }
    >(Object.entries(this.knownUsers()));
    for (const u of safeResourceValue(this.linkedUsersResource, [])) {
      userById.set(u.id, u);
    }
    return this.equippers()
      .filter(
        (e) =>
          matchesQuery(e.name, query) || matchesQuery(e.description, query),
      )
      .sort(
        (a, b) =>
          a.routes_count - b.routes_count || a.name.localeCompare(b.name),
      )
      .map((e) => {
        const user = e.user_id ? userById.get(e.user_id) : undefined;
        return {
          ...e,
          userName: e.user_id ? user?.name || e.user_id : null,
          userAvatar: user?.avatar ?? null,
        };
      });
  });

  protected async openEditEquipper(
    item: EquipperDto & {
      routes_count: number;
      userName: string | null;
      userAvatar: string | null;
    },
  ): Promise<void> {
    const dialog = this.equipperFormDialog();
    if (!dialog) return;

    this.isEditingEquipper.set(true);
    this.editName.set(item.name);
    this.editUser.set(
      item.user_id
        ? {
            id: item.user_id,
            name: item.userName,
            avatar: item.userAvatar,
          }
        : null,
    );
    this.editDescription.set(item.description ?? '');
    this.userSearchQuery.set('');

    try {
      const result = await firstValueFrom(
        this.dialogs.open<{
          name: string;
          user: {
            id: string;
            name: string | null;
            avatar: string | null;
          } | null;
          description: string | null;
        }>(dialog, {
          size: 's',
          label: this.translate.instant('edit'),
        }),
        { defaultValue: undefined },
      );

      if (!result || !result.name.trim()) return;

      const selectedUser = result.user;
      if (selectedUser) {
        this.knownUsers.update((map) => ({
          ...map,
          [selectedUser.id]: selectedUser,
        }));
      }

      await this.updateEquipper(item.id, {
        name: result.name.trim(),
        user_id: selectedUser?.id ?? null,
        description: result.description,
      });
    } catch (e) {
      handleErrorToast(e, this.toast);
    }
  }

  constructor() {
    this.outdoorData.clearSelection();
    if (this.isBrowser) {
      void this.loadEquippers();
    }
  }

  private async loadEquippers(): Promise<void> {
    try {
      this.loading.set(true);
      await this.supabase.whenReady();
      const { data, error } = await this.supabase.client
        .from('equippers')
        .select('*, route_equippers(count), indoor_route_equippers(count)');

      if (error) throw error;
      const rows = (data || []).map((row) => {
        const outdoorCount =
          (row.route_equippers as { count: number }[] | null)?.[0]?.count ?? 0;
        const indoorCount =
          (row.indoor_route_equippers as { count: number }[] | null)?.[0]
            ?.count ?? 0;
        const {
          route_equippers: _re,
          indoor_route_equippers: _ire,
          ...equipper
        } = row;
        return {
          ...equipper,
          routes_count: outdoorCount + indoorCount,
        };
      });
      this.equippers.set(rows);
    } catch (e) {
      console.error('[AdminEquippersList] Error loading equippers:', e);
      handleErrorToast(e, this.toast);
    } finally {
      this.loading.set(false);
    }
  }

  protected async addNewEquipper(): Promise<void> {
    const dialog = this.equipperFormDialog();
    if (!dialog) return;

    this.isEditingEquipper.set(false);
    this.editName.set('');
    this.editUser.set(null);
    this.editDescription.set('');
    this.userSearchQuery.set('');

    try {
      const result = await firstValueFrom(
        this.dialogs.open<{
          name: string;
          user: {
            id: string;
            name: string | null;
            avatar: string | null;
          } | null;
          description: string | null;
        }>(dialog, {
          size: 's',
          label: this.translate.instant('admin.equippers.newEquipperTitle'),
        }),
        { defaultValue: undefined },
      );

      if (!result || !result.name.trim()) return;

      const selectedUser = result.user;
      if (selectedUser) {
        this.knownUsers.update((map) => ({
          ...map,
          [selectedUser.id]: selectedUser,
        }));
      }

      const { data, error } = await this.supabase.client
        .from('equippers')
        .insert({
          name: result.name.trim(),
          user_id: selectedUser?.id ?? null,
          description: result.description,
        })
        .select()
        .single();

      if (error) throw error;
      if (data) {
        this.equippers.update((list) => [
          ...list,
          { ...(data as EquipperDto), routes_count: 0 },
        ]);
      }
    } catch (e) {
      handleErrorToast(e, this.toast);
    }
  }

  protected async updateEquipper(
    id: number,
    patch: Partial<EquipperDto>,
  ): Promise<void> {
    const previousList = this.equippers();

    if (patch.name !== undefined && !patch.name.trim()) {
      this.toast.error(this.translate.instant('admin.equippers.nameRequired'));
      this.equippers.set([...previousList]);
      setTimeout(() => {
        this.equippers.update((list) =>
          list.map((e) => (e.id === id ? { ...e } : e)),
        );
      }, 0);
      return;
    }

    const normalizedPatch: Partial<EquipperDto> = { ...patch };
    if (
      normalizedPatch.user_id &&
      typeof (normalizedPatch.user_id as unknown) === 'object'
    ) {
      normalizedPatch.user_id = (
        normalizedPatch.user_id as unknown as { id: string }
      ).id;
    }

    try {
      // Optimistic update
      this.equippers.update((list) =>
        list.map((e) => (e.id === id ? { ...e, ...normalizedPatch } : e)),
      );

      const { error } = await this.supabase.client
        .from('equippers')
        .update(normalizedPatch)
        .eq('id', id);

      if (error) throw error;
    } catch (e) {
      handleErrorToast(e, this.toast);
      // Revert to previous state
      this.equippers.set(previousList);
      // Force a second update with a new reference to ensure Angular detects the change
      // especially for ngModel with updateOn: 'blur'
      setTimeout(() => {
        this.equippers.update((list) =>
          list.map((e) => (e.id === id ? { ...e } : e)),
        );
      }, 0);
    }
  }

  protected deleteEquipper(equipper: EquipperDto): void {
    void this.appDialogs
      .confirm({
        labelKey: 'admin.equippers.deleteTitle',
        contentKey: 'admin.equippers.deleteConfirm',
        contentParams: { name: equipper.name },
        yesKey: 'delete',
        noKey: 'cancel',
        appearance: 'primary-destructive',
      })
      .then((confirmed) => {
        if (!confirmed) return;
        this.performDelete(equipper.id);
      });
  }

  private async performDelete(id: number): Promise<void> {
    try {
      const { error } = await this.supabase.client
        .from('equippers')
        .delete()
        .eq('id', id);

      if (error) throw error;
      this.equippers.update((list) => list.filter((e) => e.id !== id));
    } catch (e) {
      handleErrorToast(e, this.toast);
    }
  }
}

export default AdminEquippersListComponent;
