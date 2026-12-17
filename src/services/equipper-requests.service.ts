import { inject, Injectable, signal } from '@angular/core';

import { EquipperRequestDto, EquipperRequestWithDetails } from '../models';

import { SupabaseService } from './supabase.service';

import { ToastService } from './toast.service';

@Injectable({ providedIn: 'root' })
export class EquipperRequestsService {
  private readonly supabase = inject(SupabaseService);
  private readonly toast = inject(ToastService);

  readonly pendingCount = signal<number>(0);

  private get client() {
    return this.supabase.client;
  }

  /** Solicitar vinculación como equipador */
  async requestEquipper(equipperId: number): Promise<boolean> {
    const userId = this.supabase.authUser()?.id;
    if (!userId) return false;

    const { error } = await this.client
      .from('equipper_requests')
      .insert({ user_id: userId, equipper_id: equipperId });

    if (error) {
      if (error.code === '23505') {
        this.toast.error('equipperRequest.alreadyRequested');
      } else {
        this.toast.error('errors.unexpected');
      }
      return false;
    }

    this.toast.success('equipperRequest.success');
    return true;
  }

  /** Cancelar solicitud pendiente propia */
  async cancelRequest(equipperId: number): Promise<boolean> {
    const userId = this.supabase.authUser()?.id;
    if (!userId) return false;

    const { error } = await this.client
      .from('equipper_requests')
      .delete()
      .eq('user_id', userId)
      .eq('equipper_id', equipperId)
      .eq('status', 'pending');

    if (error) {
      this.toast.error('errors.unexpected');
      return false;
    }

    this.toast.success('equipperRequest.cancelled');
    return true;
  }

  /** Consultar solicitud del usuario actual para un equipador */
  async getMyRequestForEquipper(
    equipperId: number,
  ): Promise<EquipperRequestDto | null> {
    const userId = this.supabase.authUser()?.id;
    if (!userId) return null;

    const { data } = await this.client
      .from('equipper_requests')
      .select('*')
      .eq('user_id', userId)
      .eq('equipper_id', equipperId)
      .eq('status', 'pending')
      .maybeSingle();

    return data as EquipperRequestDto | null;
  }

  /** Obtener todas las solicitudes pendientes para el panel admin */
  async getAllPendingRequests(): Promise<EquipperRequestWithDetails[]> {
    await this.supabase.whenReady();

    const { data, error } = await this.client
      .from('equipper_requests')
      .select(
        `
        id,
        user_id,
        equipper_id,
        status,
        created_at,
        user:user_profiles!user_id(id, name, avatar),
        equipper:equippers!equipper_id(id, name, description)
      `,
      )
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) {
      console.error(
        '[EquipperRequestsService] Error fetching requests:',
        error,
      );
      return [];
    }

    const list = (data || []) as unknown as EquipperRequestWithDetails[];
    this.pendingCount.set(list.length);
    return list;
  }

  /**
   * Aprobar solicitud: si el usuario ya tiene otro equipador asignado, unifica
   * el equipador solicitado dentro del existente (reasignando vías outdoor e
   * indoor y eliminando el duplicado); en caso contrario, asigna user_id.
   */
  async approveRequest(
    requestId: number,
    equipperId: number,
    userId: string,
  ): Promise<boolean> {
    await this.supabase.whenReady();

    // Comprobar si el usuario ya está vinculado a otro equipador
    const { data: existingEquipper, error: existingError } = await this.client
      .from('equippers')
      .select('id')
      .eq('user_id', userId)
      .neq('id', equipperId)
      .maybeSingle();

    if (existingError) {
      this.toast.error('errors.unexpected');
      return false;
    }

    if (existingEquipper) {
      const merged = await this.mergeEquipperInto(
        equipperId,
        existingEquipper.id,
      );
      if (!merged) {
        this.toast.error('errors.unexpected');
        return false;
      }
    } else {
      // 1. Asignar el propietario al equipador
      const { error: updateError } = await this.client
        .from('equippers')
        .update({ user_id: userId })
        .eq('id', equipperId);

      if (updateError) {
        this.toast.error('errors.unexpected');
        return false;
      }

      // 2. Eliminar la solicitud aprobada
      await this.client.from('equipper_requests').delete().eq('id', requestId);
    }

    this.pendingCount.update((c) => Math.max(0, c - 1));
    this.toast.success('adminEquipperRequests.approveSuccess');
    return true;
  }

  /**
   * Unifica `sourceEquipperId` dentro de `targetEquipperId`, moviendo sus
   * relaciones en `route_equippers` e `indoor_route_equippers` sin duplicados
   * y eliminando el equipador origen y sus solicitudes pendientes.
   */
  private async mergeEquipperInto(
    sourceEquipperId: number,
    targetEquipperId: number,
  ): Promise<boolean> {
    // 1. Reasignar vías outdoor (route_equippers)
    const [{ data: sourceOutdoor }, { data: targetOutdoor }] =
      await Promise.all([
        this.client
          .from('route_equippers')
          .select('route_id')
          .eq('equipper_id', sourceEquipperId),
        this.client
          .from('route_equippers')
          .select('route_id')
          .eq('equipper_id', targetEquipperId),
      ]);

    const targetOutdoorIds = new Set(
      (targetOutdoor ?? []).map((r) => r.route_id),
    );
    const outdoorToInsert = (sourceOutdoor ?? [])
      .filter((r) => !targetOutdoorIds.has(r.route_id))
      .map((r) => ({ route_id: r.route_id, equipper_id: targetEquipperId }));

    if (outdoorToInsert.length > 0) {
      const { error } = await this.client
        .from('route_equippers')
        .insert(outdoorToInsert);
      if (error) return false;
    }

    const { error: delOutdoorError } = await this.client
      .from('route_equippers')
      .delete()
      .eq('equipper_id', sourceEquipperId);
    if (delOutdoorError) return false;

    // 2. Reasignar vías indoor (indoor_route_equippers)
    const [{ data: sourceIndoor }, { data: targetIndoor }] = await Promise.all([
      this.client
        .from('indoor_route_equippers')
        .select('route_id')
        .eq('equipper_id', sourceEquipperId),
      this.client
        .from('indoor_route_equippers')
        .select('route_id')
        .eq('equipper_id', targetEquipperId),
    ]);

    const targetIndoorIds = new Set(
      (targetIndoor ?? []).map((r) => r.route_id),
    );
    const indoorToInsert = (sourceIndoor ?? [])
      .filter((r) => !targetIndoorIds.has(r.route_id))
      .map((r) => ({
        route_id: r.route_id,
        equipper_id: targetEquipperId,
      }));

    if (indoorToInsert.length > 0) {
      const { error } = await this.client
        .from('indoor_route_equippers')
        .insert(indoorToInsert);
      if (error) return false;
    }

    const { error: delIndoorError } = await this.client
      .from('indoor_route_equippers')
      .delete()
      .eq('equipper_id', sourceEquipperId);
    if (delIndoorError) return false;

    // 3. Eliminar solicitudes pendientes y el equipador duplicado
    await this.client
      .from('equipper_requests')
      .delete()
      .eq('equipper_id', sourceEquipperId);

    const { error: delEquipperError } = await this.client
      .from('equippers')
      .delete()
      .eq('id', sourceEquipperId);
    return !delEquipperError;
  }

  /** Rechazar solicitud: borra la solicitud pendiente */
  async rejectRequest(requestId: number): Promise<boolean> {
    await this.supabase.whenReady();

    const { error } = await this.client
      .from('equipper_requests')
      .delete()
      .eq('id', requestId);

    if (error) {
      this.toast.error('errors.unexpected');
      return false;
    }

    this.pendingCount.update((c) => Math.max(0, c - 1));
    this.toast.success('adminEquipperRequests.rejectSuccess');
    return true;
  }
}
