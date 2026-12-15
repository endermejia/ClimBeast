import { inject, Injectable } from '@angular/core';

import { TuiDialogService } from '@taiga-ui/core';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';

import { TranslateService } from '@ngx-translate/core';

import { firstValueFrom } from 'rxjs';

import {
  TopoPathEditorConfig,
  TopoPathEditorDialogComponent,
} from '../components/dialogs/topo-path-editor-dialog';
import TopoFormComponent from '../components/forms/topo-form';

import type {
  TopoDetail,
  TopoDto,
  TopoInsertDto,
  TopoPath,
  TopoPathEditorResult,
  TopoRouteInsertDto,
  TopoUpdateDto,
} from '../models';
import { topoPathToJson } from '../models/topo.model';

import { generateThumbnail } from '../utils';

import { IS_BROWSER } from '../app/is-browser';

import { OutdoorDataService } from './outdoor-data.service';
import { SupabaseService } from './supabase.service';
import { ToastService } from './toast.service';

@Injectable({ providedIn: 'root' })
export class ToposService {
  private readonly isBrowser = inject(IS_BROWSER);
  private readonly supabase = inject(SupabaseService);
  private readonly outdoorData = inject(OutdoorDataService);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(TuiDialogService);
  private readonly translate = inject(TranslateService);

  openTopoForm(data: {
    cragId?: number;
    outdoorData?: TopoDetail;
    initialRouteIds?: (string | number)[];
  }): void {
    const isEdit = !!data.outdoorData;
    void firstValueFrom(
      this.dialogs.open<string | null>(
        new PolymorpheusComponent(TopoFormComponent),
        {
          label: this.translate.instant(
            isEdit ? 'topos.editTitle' : 'topos.newTitle',
          ),
          size: 'l',
          data,
          dismissible: false,
        },
      ),
      { defaultValue: null },
    ).then((result) => {
      if (result) {
        this.outdoorData.cragDetailResource.reload();
        if (this.outdoorData.selectedTopoId()) {
          this.outdoorData.topoDetailResource.reload();
        }
      }
    });
  }

  async create(
    payload: Omit<TopoInsertDto, 'created_at' | 'id'>,
  ): Promise<TopoDto | null> {
    if (!this.isBrowser) return null;
    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client
      .from('topos')
      .insert(payload)
      .select('*')
      .single();
    if (error) {
      console.error('[ToposService] create error', error);
      throw error;
    }
    this.outdoorData.cragDetailResource.reload();
    this.toast.success('messages.toasts.topoCreated');
    return data as TopoDto;
  }

  async update(
    id: string | number,
    payload: Partial<Omit<TopoUpdateDto, 'id' | 'created_at'>>,
  ): Promise<TopoDto | null> {
    if (!this.isBrowser) return null;
    await this.supabase.whenReady();
    const { data, error } = await this.supabase.client
      .from('topos')
      .update(payload)
      .eq('id', id as number)
      .select('*')
      .single();
    if (error) {
      console.error('[ToposService] update error', error);
      throw error;
    }
    this.outdoorData.cragDetailResource.reload();
    this.outdoorData.topoDetailResource.reload();
    this.toast.success('messages.toasts.topoUpdated');
    return data as TopoDto;
  }

  async delete(id: string | number): Promise<boolean> {
    if (!this.isBrowser) return false;
    await this.supabase.whenReady();

    // 1. Delete photo from storage via Edge Function if exists
    // We do this BEFORE deleting the topo record to ensure permissions
    try {
      await this.deletePhoto(id, false);
    } catch (e) {
      console.warn(
        '[ToposService] Could not delete photo during topo deletion',
        e,
      );
    }

    const { error } = await this.supabase.client
      .from('topos')
      .delete()
      .eq('id', id as number);

    if (error) {
      console.error('[ToposService] delete error', error);
      throw error;
    }

    if (this.outdoorData.selectedTopoId() === String(id)) {
      this.outdoorData.selectedTopoId.set(null);
    }
    this.outdoorData.cragDetailResource.reload();
    this.toast.success('messages.toasts.topoDeleted');
    return true;
  }

  async deletePhoto(topoId: string | number, reload = true): Promise<void> {
    if (!this.isBrowser) return;
    await this.supabase.whenReady();

    const { error } = await this.supabase.client.functions.invoke(
      'delete-topo',
      {
        headers: {
          'topo-id': topoId.toString(),
          'ngsw-bypass': 'true',
        },
      },
    );

    if (error) {
      console.error('[ToposService] deletePhoto error', error);
      throw error;
    }

    this.outdoorData.topoPhotoVersion.update((v) => v + 1);
    if (reload) {
      this.outdoorData.topoDetailResource.reload();
      this.outdoorData.cragDetailResource.reload();
    }
  }

  async addRoute(payload: TopoRouteInsertDto, reload = true): Promise<void> {
    if (!this.isBrowser) return;
    await this.supabase.whenReady();
    // Prevent duplicate: check if route already belongs to this topo
    const { data: existing } = await this.supabase.client
      .from('topo_routes')
      .select('id')
      .eq('topo_id', payload.topo_id)
      .eq('route_id', payload.route_id)
      .limit(1);
    if (existing && existing.length > 0) {
      return;
    }
    const { error } = await this.supabase.client
      .from('topo_routes')
      .insert(payload);
    if (error) {
      console.error('[ToposService] addRoute error', error);
      throw error;
    }
    if (reload) {
      this.outdoorData.topoDetailResource.reload();
      this.toast.success('messages.toasts.routeUpdated');
    }
  }

  async removeRoute(
    topoId: string | number,
    routeId: string | number,
    reload = true,
  ): Promise<void> {
    if (!this.isBrowser) return;
    await this.supabase.whenReady();
    const { error } = await this.supabase.client
      .from('topo_routes')
      .delete()
      .match({ topo_id: topoId, route_id: routeId });
    if (error) {
      console.error('[ToposService] removeRoute error', error);
      throw error;
    }
    if (reload) {
      this.outdoorData.topoDetailResource.reload();
      this.toast.success('messages.toasts.routeUpdated');
    }
  }

  async updateRouteOrder(
    topoId: string | number,
    routeId: string | number,
    number: number,
    reload = true,
  ): Promise<void> {
    if (!this.isBrowser) return;
    await this.supabase.whenReady();
    const { error } = await this.supabase.client
      .from('topo_routes')
      .update({ number })
      .match({ topo_id: topoId, route_id: routeId });
    if (error) {
      console.error('[ToposService] updateRouteOrder error', error);
      throw error;
    }
    if (reload) {
      this.outdoorData.topoDetailResource.reload();
      this.toast.success('messages.toasts.routeUpdated');
    }
  }

  async syncTopoCrags(topoId: number, cragIds: number[]): Promise<void> {
    if (!this.isBrowser || !cragIds.length) return;
    await this.supabase.whenReady();
    const desired = Array.from(new Set(cragIds));

    const { data: existing, error: fetchError } = await this.supabase.client
      .from('topo_crags')
      .select('crag_id')
      .eq('topo_id', topoId);
    if (fetchError) {
      console.error('[ToposService] syncTopoCrags fetch error', fetchError);
      throw fetchError;
    }

    const existingIds = new Set((existing ?? []).map((row) => row.crag_id));
    const desiredSet = new Set(desired);

    const toInsert = desired
      .filter((id) => !existingIds.has(id))
      .map((crag_id) => ({ topo_id: topoId, crag_id }));
    const toDelete = Array.from(existingIds).filter(
      (id) => !desiredSet.has(id),
    );

    if (toInsert.length > 0) {
      const { error } = await this.supabase.client
        .from('topo_crags')
        .insert(toInsert);
      if (error) {
        console.error('[ToposService] syncTopoCrags insert error', error);
        throw error;
      }
    }

    if (toDelete.length > 0) {
      const { error } = await this.supabase.client
        .from('topo_crags')
        .delete()
        .eq('topo_id', topoId)
        .in('crag_id', toDelete);
      if (error) {
        console.error('[ToposService] syncTopoCrags delete error', error);
        throw error;
      }
    }
  }

  async uploadPhoto(topoId: string | number, file: File): Promise<void> {
    if (!this.isBrowser) return;

    if (file.size > 50 * 1024 * 1024) {
      this.toast.error('topos.fileTooLarge');
      throw new Error('File size exceeds 50MB limit');
    }

    const toBase64 = (f: File) =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(f);
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = (error) => reject(error);
      });

    try {
      const base64 = await toBase64(file);
      let thumbnailBase64: string | undefined;
      try {
        const thumbResult = await generateThumbnail(file);
        thumbnailBase64 = thumbResult.base64;
      } catch (thumbErr) {
        console.warn('[ToposService] Could not generate thumbnail:', thumbErr);
      }

      await this.supabase.whenReady();
      const { error } = await this.supabase.client.functions.invoke(
        'upload-topo-photo',
        {
          body: {
            file_name: file.name,
            content_type: file.type,
            base64,
            thumbnail_base64: thumbnailBase64,
          },
          headers: {
            'Topo-Id': topoId.toString(),
            'ngsw-bypass': 'true',
          },
        },
      );

      if (error) throw error;

      this.toast.success('messages.toasts.topoUpdated');
      this.outdoorData.topoPhotoVersion.update((v) => v + 1);
      this.outdoorData.topoDetailResource.reload();
      this.outdoorData.cragDetailResource.reload();
    } catch (e) {
      console.error('[ToposService] uploadPhoto error', e);
      throw e;
    }
  }

  async openTopoPathEditor(
    data: TopoPathEditorConfig,
  ): Promise<TopoPathEditorResult | boolean> {
    if (!this.isBrowser) return false;

    return firstValueFrom(
      this.dialogs.open<TopoPathEditorResult | boolean>(
        new PolymorpheusComponent(TopoPathEditorDialogComponent),
        {
          data,
          appearance: 'fullscreen',
          closable: false,
          dismissible: false,
        },
      ),
      { defaultValue: false },
    ).then((result) => {
      // If standalone (saved directly) it returns true.
      if (result === true && !data.isIndoor) {
        this.outdoorData.topoDetailResource.reload();
      }

      return result;
    });
  }

  async updateRoutePath(
    topoId: string | number,
    routeId: string | number,
    path: TopoPath | null,
    reload = true,
  ): Promise<void> {
    if (!this.isBrowser) return;
    await this.supabase.whenReady();
    const { error } = await this.supabase.client
      .from('topo_routes')
      .update({ path: topoPathToJson(path) })
      .match({ topo_id: topoId, route_id: routeId });

    if (error) {
      console.error('[ToposService] updateRoutePath error', error);
      throw error;
    }

    if (reload) {
      this.outdoorData.topoDetailResource.reload();
    }
  }

  async bulkUpdateRoutePaths(
    topoId: string | number,
    paths: { routeId: string | number; path: TopoPath | null }[],
    reload = true,
  ): Promise<void> {
    if (!this.isBrowser || !paths.length) return;
    await this.supabase.whenReady();

    const results = await Promise.all(
      paths.map(({ routeId, path }) =>
        this.supabase.client
          .from('topo_routes')
          .update({ path: topoPathToJson(path) })
          .match({ topo_id: topoId, route_id: routeId }),
      ),
    );

    const failed = results.find((r) => r.error);
    if (failed?.error) {
      console.error('[ToposService] bulkUpdateRoutePaths error', failed.error);
      throw failed.error;
    }

    if (reload) {
      this.outdoorData.topoDetailResource.reload();
    }
  }
}
