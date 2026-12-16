import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  OnDestroy,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import {
  TuiAppearance,
  TuiButton,
  TuiDataList,
  TuiDialogContext,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiScrollbar,
} from '@taiga-ui/core';
import { TuiAvatar, TuiBadgeNotification, TuiSkeleton } from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe } from '@ngx-translate/core';
import { RealtimeChannel } from '@supabase/supabase-js';

import { debounceTime, distinctUntilChanged, from, of, switchMap } from 'rxjs';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { BlockingService } from '../../services/blocking.service';
import { MessagingService } from '../../services/messaging.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { UserProfilesService } from '../../services/user-profiles.service';
import { UserReportsService } from '../../services/user-reports.service';

import {
  ChatMessageDto,
  ChatRoomWithParticipant,
  UserProfileBasicDto,
} from '../../models';

import { AvatarUrlPipe } from '../../pipes';

import { reactToObservable } from '../../utils';

import { ChatInputComponent } from '../chat/chat-input';

import { ChatMessageListComponent } from '../chat/chat-message-list';

import { EmptyStateComponent } from '../ui/empty-state';

export interface ChatDialogData {
  userId?: string;
  roomId?: string;
}

@Component({
  selector: 'app-chat-dialog',
  imports: [
    AvatarUrlPipe,
    ChatInputComponent,
    ChatMessageListComponent,
    DatePipe,
    EmptyStateComponent,
    FormsModule,
    ReactiveFormsModule,
    TranslatePipe,
    TuiAppearance,
    TuiAvatar,
    TuiBadgeNotification,
    TuiButton,
    TuiDataList,
    TuiIcon,
    TuiInput,
    TuiLabel,
    TuiScrollbar,
    TuiSkeleton,
  ],
  template: `
    <div class="flex h-[82dvh] min-h-[600px] -m-4">
      <!-- Sidebar: rooms list -->
      <div
        class="flex flex-col w-80 max-md:w-full border-r border-(--tui-border-normal) min-w-0 min-h-0"
        [class.max-md:hidden]="!!selectedRoom()"
      >
        <div class="p-4 border-b border-(--tui-border-normal) relative z-50">
          <tui-textfield
            class="w-full"
            tuiTextfieldSize="m"
            [tuiTextfieldCleaner]="true"
          >
            <label tuiLabel for="user-search">{{
              'searchUser' | translate
            }}</label>
            <input
              tuiInput
              id="user-search"
              autocomplete="off"
              [value]="userSearchValue()"
              (input)="userSearchValue.set(toValue($event))"
            />
            <tui-icon icon="@tui.search" />
          </tui-textfield>

          @if (searchResults().length > 0) {
            <div
              class="absolute left-4 right-4 mt-1 shadow-2xl rounded-xl overflow-hidden border border-(--tui-border-normal) bg-(--tui-background-base) z-100"
            >
              <tui-data-list>
                @for (user of searchResults(); track user.id) {
                  <button
                    tuiOption
                    new
                    type="button"
                    (click)="onSelectUser(user)"
                  >
                    <span tuiAvatar size="xs" class="mr-2">
                      @if (user.avatar; as avatar) {
                        <img [src]="avatar | avatarUrl" alt="avatar" />
                      } @else {
                        <tui-icon icon="@tui.user" />
                      }
                    </span>
                    {{ user.name }}
                  </button>
                }
              </tui-data-list>
            </div>
          }
        </div>

        <tui-scrollbar class="grow min-h-0">
          <div class="flex flex-col">
            @for (room of rooms(); track room.id) {
              <button
                class="flex items-center gap-4 p-4 text-left hover:bg-(--tui-background-neutral-1) transition-colors border-b border-(--tui-border-normal) last:border-0 w-full"
                (click)="onSelectRoom(room)"
              >
                <span tuiAvatar size="m">
                  @if (room.participant?.avatar; as avatar) {
                    <img [src]="avatar | avatarUrl" alt="avatar" />
                  } @else {
                    <tui-icon icon="@tui.user" />
                  }
                </span>
                <div class="flex-1 min-w-0">
                  <div class="flex justify-between items-center gap-2">
                    <span class="font-bold truncate">{{
                      room.participant?.name
                    }}</span>
                    @if (room.last_message) {
                      <span class="text-[10px] opacity-50 whitespace-nowrap">
                        {{ room.last_message.created_at | date: 'd/M/yy' }}
                      </span>
                    }
                  </div>
                  <div class="flex justify-between items-center gap-2">
                    <p
                      class="text-sm opacity-70 line-clamp-1 min-w-0 flex-1 wrap-anywhere"
                    >
                      {{ room.last_message?.text || '...' }}
                    </p>
                    @if (room.unread_count > 0) {
                      <tui-badge-notification tuiAppearance="accent" size="s">
                        {{ room.unread_count }}
                      </tui-badge-notification>
                    }
                  </div>
                </div>
              </button>
            } @empty {
              @if (!loadingRooms()) {
                <div class="py-20">
                  <app-empty-state icon="@tui.send" />
                </div>
              }
            }

            @if (loadingRooms()) {
              <div class="flex flex-col" aria-busy="true">
                @for (i of [1, 2, 3, 4, 5]; track i) {
                  <div
                    class="flex items-center gap-3 p-4 border-b border-(--tui-border-normal)"
                  >
                    <div
                      [tuiSkeleton]="true"
                      class="w-10 h-10 rounded-full shrink-0"
                    ></div>
                    <div class="flex flex-col gap-2 grow min-w-0">
                      <div
                        [tuiSkeleton]="true"
                        class="h-4 w-32 max-w-full rounded-full"
                      ></div>
                      <div
                        [tuiSkeleton]="true"
                        class="h-3 w-44 max-w-full rounded-full"
                      ></div>
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        </tui-scrollbar>
      </div>

      <!-- Main content: messages or empty state -->
      <div class="flex flex-col flex-1 min-w-0 min-h-0">
        @if (selectedRoom(); as room) {
          <!-- Messages header -->
          <div
            class="flex items-center p-2 border-b border-(--tui-border-normal) gap-2"
          >
            <!-- Back button: mobile only -->
            <button
              tuiIconButton
              type="button"
              appearance="flat-grayscale"
              size="s"
              iconStart="@tui.chevron-left"
              (click)="selectedRoom.set(null)"
              class="md:hidden!"
            >
              {{ 'back' | translate }}
            </button>
            <button
              type="button"
              class="flex items-center gap-2 min-w-0 flex-1 hover:opacity-70 transition-opacity cursor-pointer bg-transparent border-0 p-0 text-left"
              (click)="goToParticipantProfile(room.participant?.id)"
            >
              <span tuiAvatar size="s">
                @if (room.participant?.avatar; as avatar) {
                  <img [src]="avatar | avatarUrl" alt="avatar" />
                } @else {
                  <tui-icon icon="@tui.user" />
                }
              </span>
              <span class="font-bold truncate text-sm">{{
                room.participant?.name
              }}</span>
            </button>
            <div class="ml-auto flex items-center gap-1">
              <button
                tuiIconButton
                type="button"
                appearance="flat-grayscale"
                size="s"
                iconStart="@tui.flag"
                (click)="room.participant && openReportDialog(room.participant)"
                [attr.aria-label]="'reportUser' | translate"
              >
                {{ 'reportUser' | translate }}
              </button>
              <button
                tuiIconButton
                type="button"
                [appearance]="
                  isBlockedByMe() ? 'primary-destructive' : 'flat-grayscale'
                "
                size="s"
                [iconStart]="isBlockedByMe() ? '@tui.lock' : '@tui.lock-open'"
                (click)="room.participant && toggleBlock(room.participant.id)"
              >
                {{ (isBlockedByMe() ? 'unblock' : 'block') | translate }}
              </button>
            </div>
          </div>

          <!-- Messages List -->
          <app-chat-message-list
            #messageList
            [messages]="messages()"
            [hasMore]="hasMore()"
            [loadingMessages]="loadingMessages()"
            [accumulatedMessagesCount]="accumulatedMessages().length"
            [authUserId]="supabase.authUserId()"
            (loadMore)="loadMoreMessages()"
            (listScroll)="onScroll($event)"
          />

          <!-- Input area -->
          <app-chat-input
            #chatInput
            [newMessage]="newMessage()"
            (newMessageChange)="newMessage.set($event)"
            [isBlockedByMe]="isBlockedByMe()"
            [isRequestPending]="isRequestPending()"
            (sendMessage)="onSendMessage()"
            (unblockUser)="room.participant && toggleBlock(room.participant.id)"
          />
        } @else {
          <!-- Empty state -->
          <div class="max-md:hidden! grow flex items-center justify-center">
            <app-empty-state
              icon="@tui.message-circle"
              message="selectConversation"
            />
          </div>
        }
      </div>
    </div>
  `,
})
export class ChatDialogComponent implements OnDestroy {
  protected readonly supabase = inject(SupabaseService);
  protected readonly messagingService = inject(MessagingService);
  protected readonly userProfilesService = inject(UserProfilesService);
  protected readonly blockingService = inject(BlockingService);
  protected readonly toast = inject(ToastService);
  private readonly appDialogs = inject(AppDialogsService);
  protected readonly userReportsService = inject(UserReportsService);
  private readonly router = inject(Router);
  protected readonly context =
    injectContext<TuiDialogContext<void, ChatDialogData>>();

  protected readonly messageList = viewChild(ChatMessageListComponent);
  protected readonly chatInput = viewChild(ChatInputComponent);

  private roomSubscription?: RealtimeChannel | null;
  private roomsSubscription?: RealtimeChannel | null;
  private scrollTimeout?: ReturnType<typeof setTimeout>;

  protected readonly selectedRoom = signal<ChatRoomWithParticipant | null>(
    null,
  );
  protected newMessage = signal('');
  protected readonly isBlockedByMe = signal(false);
  protected readonly messagesOffset = signal(0);
  protected readonly limit = 20;

  protected readonly userSearchValue = signal('');
  protected readonly searchResults = signal<UserProfileBasicDto[]>([]);

  protected readonly roomsResource = resource({
    loader: () => this.messagingService.getRooms(),
  });

  protected readonly rooms = computed(() => this.roomsResource.value() ?? []);
  protected readonly loadingRooms = computed(() =>
    this.roomsResource.isLoading(),
  );

  protected readonly messagesResource = resource({
    params: () => ({
      roomId: this.selectedRoom()?.id,
      offset: this.messagesOffset(),
    }),
    loader: ({ params }) => {
      if (!params.roomId) return Promise.resolve([] as ChatMessageDto[]);
      return this.messagingService.getMessages(
        params.roomId,
        this.limit,
        params.offset,
      );
    },
  });

  protected readonly accumulatedMessages = signal<ChatMessageDto[]>([]);
  protected readonly messages = computed(() =>
    [...this.accumulatedMessages()].reverse(),
  );
  protected readonly loadingMessages = computed(() =>
    this.messagesResource.isLoading(),
  );
  protected readonly hasMore = signal(true);

  protected readonly isRequestPending = computed(() => {
    if (this.hasMore()) return false;

    const msgs = this.messages();
    if (msgs.length === 0) return false;

    const myId = this.supabase.authUserId();
    const hasOtherUserMessages = msgs.some((m) => m.sender_id !== myId);

    return !hasOtherUserMessages;
  });

  constructor() {
    const initialUserId = this.context.data?.userId;
    const initialRoomId = this.context.data?.roomId;

    if (initialUserId) {
      void this.openChatWithUser(initialUserId);
    } else if (initialRoomId) {
      void this.openChatWithRoom(initialRoomId);
    }

    reactToObservable(
      toObservable(this.userSearchValue).pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((val: string | null) => {
          if (!val || val.length < 2) return of([]);
          return from(this.userProfilesService.searchUsers(val));
        }),
      ),
      (users: UserProfileBasicDto[]) => {
        this.searchResults.set(users);
      },
    );

    effect(() => {
      const res = this.messagesResource.value();
      if (res) {
        if (this.messagesOffset() === 0) {
          this.accumulatedMessages.set(res);
          this.scrollToBottom();
        } else {
          this.accumulatedMessages.update((prev) => [...prev, ...res]);
        }
        if (res.length < this.limit) {
          this.hasMore.set(false);
        }
      }
    });

    this.roomsSubscription = this.messagingService.watchUnreadCount(() => {
      void this.roomsResource.reload();
      void this.messagingService.refreshUnreadCount();
    });
  }

  protected toValue(event: Event): string {
    return (event.target as HTMLInputElement)?.value ?? '';
  }

  private async openChatWithUser(userId: string) {
    const roomId = await this.messagingService.getOrCreateRoom(userId);
    if (roomId) {
      void this.openChatWithRoom(roomId);
    }
  }

  private async openChatWithRoom(roomId: string) {
    await this.roomsResource.reload();
    let room = this.rooms().find((r) => r.id === roomId);

    if (!room && this.loadingRooms()) {
      await new Promise((resolve) => setTimeout(resolve, 600));
      room = this.rooms().find((r) => r.id === roomId);
    }

    if (room) {
      this.onSelectRoom(room);
    }
  }

  protected onSelectRoom(room: ChatRoomWithParticipant) {
    if (this.selectedRoom()?.id === room.id) {
      void this.messagingService.markAsRead(room.id);
      return;
    }
    this.selectedRoom.set(room);
    this.messagesOffset.set(0);
    this.accumulatedMessages.set([]);
    this.hasMore.set(true);
    this.userSearchValue.set('');
    this.searchResults.set([]);
    void this.messagingService.markAsRead(room.id);

    this.roomSubscription?.unsubscribe();
    this.roomSubscription = this.messagingService.watchMessages(
      room.id,
      (msg) => {
        if (msg.sender_id !== this.supabase.authUserId()) {
          this.accumulatedMessages.update((prev) => [msg, ...prev]);
          void this.messagingService.markAsRead(room.id);
          this.scrollToBottom();
        }
      },
    );
    this.scrollToBottom();
    this.chatInput()?.focusTextarea();
    if (room.participant) {
      this.checkBlockStatus(room.participant.id);
    }
  }

  private async checkBlockStatus(userId: string) {
    const { blockMessages } = await this.blockingService.getBlockState(userId);
    this.isBlockedByMe.set(blockMessages);
  }

  protected async toggleBlock(userId: string) {
    const room = this.selectedRoom();
    const isBlocking = !this.isBlockedByMe();

    const confirmed = await this.appDialogs.confirm({
      labelKey: isBlocking ? 'blockMessages' : 'unblockMessages',
      contentKey: isBlocking
        ? 'blockMessagesConfirm'
        : 'unblockMessagesConfirm',
      contentParams: { name: room?.participant?.name || 'User' },
      yesKey: isBlocking ? 'block' : 'unblock',
      noKey: 'cancel',
      appearance: isBlocking ? 'negative' : 'primary',
    });

    if (!confirmed) return;

    const { blockAscents } = await this.blockingService.getBlockState(userId);

    const success = isBlocking
      ? await this.blockingService.toggleBlockMessages(userId, blockAscents)
      : await this.blockingService.toggleUnblockMessages(userId, blockAscents);

    if (success) {
      this.isBlockedByMe.set(isBlocking);
      this.toast.success(
        isBlocking
          ? 'messages.toasts.messagesBlocked'
          : 'messages.toasts.messagesUnblocked',
      );
    }
  }

  protected goToParticipantProfile(userId: string | undefined) {
    if (!userId) return;
    this.context.completeWith();
    void this.router.navigate(['/profile', userId]);
  }

  protected openReportDialog(participant: UserProfileBasicDto): void {
    void this.userReportsService.openReportDialog({
      userId: participant.id,
      userName: participant.name,
      userAvatar: participant.avatar,
    });
  }

  protected onSelectUser(user: UserProfileBasicDto) {
    void this.openChatWithUser(user.id);
    this.userSearchValue.set('');
    this.searchResults.set([]);
  }

  protected async onSendMessage() {
    const room = this.selectedRoom();
    const text = this.newMessage().trim();
    if (!room || !text || text.length > 250 || this.isRequestPending()) return;

    const tempId = crypto.randomUUID();
    const optimisticMsg: ChatMessageDto = {
      id: tempId,
      room_id: room.id,
      sender_id: this.supabase.authUserId()!,
      text,
      created_at: new Date().toISOString(),
      read_at: null,
    };

    this.newMessage.set('');
    this.accumulatedMessages.update((prev) => [optimisticMsg, ...prev]);
    this.scrollToBottom();
    this.chatInput()?.focusTextarea();

    try {
      const msg = await this.messagingService.sendMessage(room.id, text);
      if (msg) {
        this.accumulatedMessages.update((prev) =>
          prev.map((m) => (m.id === tempId ? msg : m)),
        );
      } else {
        throw new Error('Failed to send');
      }
    } catch (e) {
      this.toast.logError(e, 'error', 'ChatDialog.sendMessage');
      this.accumulatedMessages.update((prev) =>
        prev.filter((m) => m.id !== tempId),
      );
      this.toast.error('errors.unexpected');
    }
  }

  protected loadMoreMessages() {
    if (!this.loadingMessages() && this.hasMore()) {
      this.messagesOffset.update((o) => o + this.limit);
    }
  }

  protected onScroll(event: Event) {
    const target = event.target as HTMLElement;
    if (target.scrollTop === 0 && this.hasMore() && !this.loadingMessages()) {
      this.loadMoreMessages();
    }
  }

  private scrollToBottom() {
    clearTimeout(this.scrollTimeout);
    this.scrollTimeout = setTimeout(() => {
      this.messageList()?.scrollToBottom();
    }, 100);
  }

  ngOnDestroy() {
    this.roomSubscription?.unsubscribe();
    this.roomsSubscription?.unsubscribe();
    if (this.scrollTimeout) clearTimeout(this.scrollTimeout);
  }
}

export default ChatDialogComponent;
