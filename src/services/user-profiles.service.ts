import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';

import { TuiDialogService } from '@taiga-ui/core';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';

import { TranslateService } from '@ngx-translate/core';

import { defer, firstValueFrom, from, Observable, switchMap } from 'rxjs';

import { ImageEditorDialogComponent } from '../components/dialogs/image-editor-dialog';

import {
  ClimbingKind,
  ClimbingKinds,
  RouteDto,
  UserProfileBasicDto,
  UserProfileDto,
  UserProfileUpdateDto,
  UserPyramidSlotDto,
  UserPyramidSlotInsertDto,
} from '../models';

import { normalizeName } from '../utils';

import { IS_BROWSER } from '../app/is-browser';
import { SupabaseService } from './supabase.service';

@Injectable({
  providedIn: 'root',
})
export class UserProfilesService {
  private readonly isBrowser = inject(IS_BROWSER);
  private supabase = inject(SupabaseService);
  private dialogs = inject(TuiDialogService);
  private translate = inject(TranslateService);
  private router = inject(Router);

  openUserProfileConfigForm(): void {
    void this.router.navigate(['/profile/config']);
  }

  openProjectsDialog(userId?: string, startingYear?: number | null): void {
    const targetUserId = userId || this.supabase.authUserId();
    if (!targetUserId) return;

    // Loaded lazily to avoid a circular dependency between this service and
    // the dialogs (NG0919: component metadata read while the cycle resolves)
    void firstValueFrom(
      defer(() => from(import('../components/dialogs/projects-dialog'))).pipe(
        switchMap(({ ProjectsDialogComponent }) =>
          this.dialogs.open(
            new PolymorpheusComponent(ProjectsDialogComponent),
            {
              label: this.translate.instant('projects'),
              size: 'l',
              data: { userId: targetUserId, startingYear },
            },
          ),
        ),
      ),
      { defaultValue: undefined },
    );
  }

  openPyramidDialog(userId?: string, startingYear?: number | null): void {
    const authUserId = this.supabase.authUserId();
    const targetUserId = userId || authUserId;
    if (!targetUserId) return;

    const resolvedStartingYear =
      startingYear ??
      (targetUserId === authUserId
        ? this.supabase.userProfileResource.value()?.starting_climbing_year
        : undefined);

    void firstValueFrom(
      defer(() => from(import('../components/dialogs/pyramid-dialog'))).pipe(
        switchMap(({ PyramidDialogComponent }) =>
          this.dialogs.open(new PolymorpheusComponent(PyramidDialogComponent), {
            label: this.translate.instant('pyramid.title'),
            size: 'l',
            data: { userId: targetUserId, startingYear: resolvedStartingYear },
          }),
        ),
      ),
      { defaultValue: undefined },
    );
  }

  openFavoritesDialog(userId?: string): void {
    const targetUserId = userId || this.supabase.authUserId();
    if (!targetUserId) return;

    void firstValueFrom(
      defer(() => from(import('../components/dialogs/favorites-dialog'))).pipe(
        switchMap(({ FavoritesDialogComponent }) =>
          this.dialogs.open(
            new PolymorpheusComponent(FavoritesDialogComponent),
            {
              label: this.translate.instant('likes'),
              size: 'l',
              data: { userId: targetUserId },
            },
          ),
        ),
      ),
      { defaultValue: undefined },
    );
  }

  openAscentCalendarDialog(
    userId?: string,
    user?: UserProfileDto | UserProfileBasicDto | null,
    initialDate?: string | null,
  ): void {
    const targetUserId = userId || this.supabase.authUserId();
    if (!targetUserId) return;

    void firstValueFrom(
      defer(() =>
        from(import('../components/dialogs/ascent-calendar-dialog')),
      ).pipe(
        switchMap(({ AscentCalendarDialogComponent }) =>
          this.dialogs.open(
            new PolymorpheusComponent(AscentCalendarDialogComponent),
            {
              label: this.translate.instant('ascentCalendar'),
              size: 'm',
              data: {
                userId: targetUserId,
                user: user || undefined,
                initialDate: initialDate || undefined,
              },
            },
          ),
        ),
      ),
      { defaultValue: undefined },
    );
  }

  openImport8aDialog(): void {
    void firstValueFrom(
      defer(() => from(import('../components/ascent/import-8a'))).pipe(
        switchMap(({ Import8aComponent }) =>
          this.dialogs.open(new PolymorpheusComponent(Import8aComponent), {
            label: this.translate.instant('import8a.searchTitle'),
            size: 'l',
            dismissible: false,
            closable: true,
          }),
        ),
      ),
      { defaultValue: undefined },
    );
  }

  openAvatarCropper(file: File, size = 512): Observable<File | null> {
    return this.dialogs.open<File | null>(
      new PolymorpheusComponent(ImageEditorDialogComponent),
      {
        size: 'l',
        data: {
          file,
          aspectRatios: [{ titleKey: '1:1', descriptionKey: '1:1', ratio: 1 }],
          forceAspectRatio: true,
          resizeToWidth: size,
          imageQuality: 80,
        },
        appearance: 'fullscreen',
        closable: false,
        dismissible: false,
      },
    );
  }

  /**
   * Update the authenticated user profile
   */
  async updateUserProfile(
    updates: Partial<UserProfileDto>,
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.isBrowser) {
      return { success: false, error: 'Not in browser' };
    }
    try {
      await this.supabase.whenReady();
      const userId = this.supabase.authUserId();
      if (!userId) {
        return { success: false, error: 'User not authenticated' };
      }

      const { error } = await this.supabase.client
        .from('user_profiles')
        .update({
          ...(updates as UserProfileUpdateDto),
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);

      if (error) {
        console.error('[UserProfileService] Error updating profile:', error);
        return { success: false, error: error.message };
      }

      // Force profile reload in Supabase service
      this.supabase.userProfileResource.reload();

      return { success: true };
    } catch (e) {
      console.error('[UserProfileService] Exception updating profile:', e);
      return {
        success: false,
        error: e instanceof Error ? e.message : 'Unknown error',
      };
    }
  }

  async searchUsers(query: string): Promise<UserProfileBasicDto[]> {
    if (!this.isBrowser) return [];
    await this.supabase.whenReady();
    const q = `%${query.trim()}%`;
    const qLoose = `%${query
      .trim()
      .split('')
      .map((c) => (/[aeiouáéíóúü]/i.test(c) ? '%' : c))
      .join('')}%`.replace(/%+/g, '%');

    const { data } = await this.supabase.client
      .from('user_profiles')
      .select('id, name, avatar')
      .or(`name.ilike.${q},name.ilike.${qLoose}`)
      .neq('id', this.supabase.authUserId() || '')
      .limit(100);

    const results = data || [];
    const normalizedQuery = normalizeName(query);

    return results
      .filter((u) => normalizeName(u.name).includes(normalizedQuery))
      .slice(0, 10);
  }

  async getUserProfile(userId: string): Promise<UserProfileBasicDto | null> {
    if (!this.isBrowser) return null;
    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client
      .from('user_profiles')
      .select('id, name, avatar')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.error('[UserProfileService] Error getting profile:', error);
      return null;
    }

    return data;
  }

  async getPyramidSlots(
    userId: string,
    year: number,
    climbingKind: ClimbingKind = ClimbingKinds.SPORT,
  ): Promise<
    (UserPyramidSlotDto & {
      route:
        | (RouteDto & { crag?: { slug: string; area?: { slug: string } } })
        | null;
    })[]
  > {
    if (!this.isBrowser) return [];
    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client
      .from('user_pyramid_slots')
      .select('*, route:routes(*, crag:crags(slug, area:areas(slug)))')
      .eq('user_id', userId)
      .eq('year', year)
      .eq('climbing_kind', climbingKind);

    if (error) {
      console.error('[UserProfileService] Error getting pyramid slots:', error);
      return [];
    }

    return (
      (data as (UserPyramidSlotDto & {
        route:
          | (RouteDto & { crag?: { slug: string; area?: { slug: string } } })
          | null;
      })[]) || []
    );
  }

  async updatePyramidSlot(
    slot: UserPyramidSlotInsertDto,
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.isBrowser) {
      return { success: false, error: 'Not in browser' };
    }
    await this.supabase.whenReady();
    const { error } = await this.supabase.client
      .from('user_pyramid_slots')
      .upsert(slot, {
        onConflict: 'user_id,year,climbing_kind,level,position',
      });

    if (error) {
      console.error('[UserProfileService] Error updating pyramid slot:', error);
      return { success: false, error: error.message };
    }

    return { success: true };
  }

  async deletePyramidSlot(
    slotId: string,
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.isBrowser) {
      return { success: false, error: 'Not in browser' };
    }
    await this.supabase.whenReady();
    const { error } = await this.supabase.client
      .from('user_pyramid_slots')
      .delete()
      .eq('id', slotId);

    if (error) {
      console.error('[UserProfileService] Error deleting pyramid slot:', error);
      return { success: false, error: error.message };
    }

    return { success: true };
  }
}
