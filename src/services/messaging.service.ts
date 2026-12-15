import { inject, Injectable, signal } from '@angular/core';

import { RealtimeChannel } from '@supabase/supabase-js';

import { ChatDialogData } from '../components/dialogs/chat-dialog';

import {
  ChatMessageDto,
  ChatMessageInsertDto,
  ChatRoomWithParticipant,
  UserProfileBasicDto,
} from '../models';

import { connectRealtimeChannel } from '../utils';

import { IS_BROWSER } from '../app/is-browser';
import { AppDialogsService } from './app-dialogs.service';

import { SupabaseService } from './supabase.service';

@Injectable({
  providedIn: 'root',
})
export class MessagingService {
  private readonly supabase = inject(SupabaseService);
  private readonly appDialogs = inject(AppDialogsService);
  private readonly isBrowser = inject(IS_BROWSER);

  readonly unreadMessagesCount = signal(0);
  readonly chatOpen = signal(false);

  private getAuthenticatedUserId(): string | null {
    const session = this.supabase.session();
    const userId = this.supabase.authUserId() ?? session?.user?.id ?? null;
    if (!userId || !session?.access_token) {
      return null;
    }
    return userId;
  }

  async getRooms(): Promise<ChatRoomWithParticipant[]> {
    if (!this.isBrowser) return [];
    await this.supabase.whenReady();
    const userId = this.getAuthenticatedUserId();
    if (!userId) return [];

    // Get rooms where I am a participant
    const { data: participations, error: partError } =
      await this.supabase.client
        .from('chat_participants')
        .select('room_id')
        .eq('user_id', userId);

    if (partError) {
      console.error(
        '[MessagingService] getRooms participants error',
        partError,
      );
      return [];
    }
    if (!participations?.length) return [];

    const roomIds = participations.map((p) => p.room_id);

    const { data: rooms, error: roomsError } = await this.supabase.client
      .from('chat_rooms')
      .select(
        `
        *,
        participants:chat_participants(user:user_profiles(id, name, avatar)),
        messages:chat_messages(text, created_at, sender_id, read_at)
      `,
      )
      .in('id', roomIds)
      .order('last_message_at', { ascending: false })
      .order('created_at', { referencedTable: 'messages', ascending: false })
      .limit(50, { foreignTable: 'messages' });

    if (roomsError) {
      console.error('[MessagingService] getRooms error', roomsError);
      return [];
    }

    interface RoomQueryResult {
      id: string;
      created_at: string;
      last_message_at: string;
      participants: {
        user: UserProfileBasicDto;
      }[];
      messages: {
        text: string;
        created_at: string;
        sender_id: string;
        read_at: string | null;
      }[];
    }

    const typedRooms = rooms as RoomQueryResult[];

    return typedRooms
      .map((r) => {
        const otherParticipant = r.participants.find(
          (p) => p.user?.id && p.user.id !== userId,
        )?.user;

        // Messages are already sorted by the query (DESC)
        const lastMessage = r.messages[0];

        let unreadCount = 0;
        for (const m of r.messages) {
          if (m.sender_id !== userId && !m.read_at) {
            unreadCount++;
          }
        }

        return {
          id: r.id,
          created_at: r.created_at,
          last_message_at: r.last_message_at,
          participant: otherParticipant,
          last_message: lastMessage,
          unread_count: unreadCount,
        } as ChatRoomWithParticipant;
      })
      .filter((r) => !!r.participant);
  }

  async getMessages(
    roomId: string,
    limit = 20,
    offset = 0,
  ): Promise<ChatMessageDto[]> {
    if (!this.isBrowser) return [];
    await this.supabase.whenReady();
    if (!this.getAuthenticatedUserId()) return [];

    const { data, error } = await this.supabase.client
      .from('chat_messages')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.error('[MessagingService] getMessages error', error);
      return [];
    }

    return data;
  }

  async sendMessage(
    roomId: string,
    text: string,
  ): Promise<ChatMessageDto | null> {
    if (!this.isBrowser) return null;
    await this.supabase.whenReady();
    const userId = this.getAuthenticatedUserId();
    if (!userId) return null;

    const payload: ChatMessageInsertDto = {
      room_id: roomId,
      sender_id: userId,
      text,
    };

    const { data, error } = await this.supabase.client
      .from('chat_messages')
      .insert(payload)
      .select('*')
      .single();

    if (error) {
      console.error('[MessagingService] sendMessage error', error);
      return null;
    }

    // Update last_message_at in room
    await this.supabase.client
      .from('chat_rooms')
      .update({ last_message_at: new Date().toISOString() })
      .eq('id', roomId);

    return data;
  }

  async getOrCreateRoom(otherUserId: string): Promise<string | null> {
    if (!this.isBrowser) return null;
    await this.supabase.whenReady();
    const userId = this.getAuthenticatedUserId();
    if (!userId) return null;

    // Check if room already exists between these two
    const { data: myRooms, error: myRoomsError } = await this.supabase.client
      .from('chat_participants')
      .select('room_id')
      .eq('user_id', userId);

    if (myRoomsError) {
      console.error(
        '[MessagingService] getOrCreateRoom myRooms error',
        myRoomsError,
      );
      return null;
    }

    const { data: otherRooms, error: otherRoomsError } =
      await this.supabase.client
        .from('chat_participants')
        .select('room_id')
        .eq('user_id', otherUserId);

    if (otherRoomsError) {
      console.error(
        '[MessagingService] getOrCreateRoom otherRooms error',
        otherRoomsError,
      );
      return null;
    }

    const commonRoomId = myRooms?.find((mr) =>
      otherRooms?.some((or) => or.room_id === mr.room_id),
    )?.room_id;

    if (commonRoomId) return commonRoomId;

    // Create new room using the secure RPC function
    const { data: newRoomId, error } = await this.supabase.client.rpc(
      'create_chat_room',
      {
        other_user_id: otherUserId,
      },
    );

    if (error) {
      console.error('[MessagingService] create room error', error);
      return null;
    }

    return newRoomId;
  }

  async markAsRead(roomId: string): Promise<void> {
    if (!this.isBrowser) return;
    await this.supabase.whenReady();
    const userId = this.getAuthenticatedUserId();
    if (!userId) return;

    const { error } = await this.supabase.client
      .from('chat_messages')
      .update({ read_at: new Date().toISOString() })
      .eq('room_id', roomId)
      .neq('sender_id', userId)
      .is('read_at', null);

    if (!error) {
      this.refreshUnreadCount();
    }
  }

  async refreshUnreadCount(): Promise<void> {
    if (!this.isBrowser) return;
    await this.supabase.whenReady();
    const userId = this.getAuthenticatedUserId();
    if (!userId) return;

    const { data: myRooms, error: myRoomsError } = await this.supabase.client
      .from('chat_participants')
      .select('room_id')
      .eq('user_id', userId);

    if (myRoomsError) {
      console.error(
        '[MessagingService] refreshUnreadCount error',
        myRoomsError,
      );
      return;
    }

    if (!myRooms?.length) {
      this.unreadMessagesCount.set(0);
      return;
    }

    const roomIds = myRooms.map((r) => r.room_id);

    const { count, error } = await this.supabase.client
      .from('chat_messages')
      .select('*', { count: 'exact', head: true })
      .in('room_id', roomIds)
      .neq('sender_id', userId)
      .is('read_at', null);

    if (!error) {
      this.unreadMessagesCount.set(count ?? 0);
    }
  }

  watchMessages(
    roomId: string,
    callback: (message: ChatMessageDto) => void,
  ): RealtimeChannel | null {
    if (!this.isBrowser || !this.supabase.hasClient) return null;
    const channel = this.supabase.client.channel(`room-${roomId}`).on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'chat_messages',
        filter: `room_id=eq.${roomId}`,
      },
      (payload) => {
        callback(payload.new as ChatMessageDto);
      },
    );

    return connectRealtimeChannel(channel);
  }

  watchUnreadCount(
    callback: (payload: ChatMessageDto) => void,
  ): RealtimeChannel | null {
    if (!this.isBrowser || !this.supabase.hasClient) return null;
    const channel = this.supabase.client
      .channel(`unread-messages-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
        },
        (payload) => {
          callback(payload.new as ChatMessageDto);
        },
      );

    return connectRealtimeChannel(channel);
  }

  openChatDialog(data?: ChatDialogData): void {
    this.chatOpen.set(true);
    void this.appDialogs.openChatDialog(data).then(() => {
      this.chatOpen.set(false);
    });
  }
}
