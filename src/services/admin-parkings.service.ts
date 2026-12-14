import { inject, Injectable, resource } from '@angular/core';

import { ParkingDto } from '../models';

import { IS_BROWSER } from '../app/is-browser';

import { ErrorLogService } from './error-log.service';
import { SupabaseService } from './supabase.service';

/**
 * Manages admin parkings data.
 * Extracted from GlobalData for better separation of concerns.
 */
@Injectable({
  providedIn: 'root',
})
export class AdminParkingsService {
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly supabase = inject(SupabaseService);
  private readonly errorLog = inject(ErrorLogService);

  readonly adminParkingsResource = resource({
    loader: async () => {
      if (!this.isBrowser) return [];
      try {
        await this.supabase.whenReady();
        const { data, error } = await this.supabase.client
          .from('parkings')
          .select('*')
          .order('name');
        if (error) {
          this.errorLog.logError(error, 'error', 'AdminParkings.list');
          return [];
        }
        return (data as ParkingDto[]) ?? [];
      } catch (e) {
        this.errorLog.logError(e, 'error', 'AdminParkings.list');
        return [];
      }
    },
  });
}
