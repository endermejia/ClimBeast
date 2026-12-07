import { DatePipe } from '@angular/common';
import {
  Component,
  ElementRef,
  input,
  output,
  Signal,
  viewChild,
} from '@angular/core';

import { TuiButton, TuiIcon, TuiScrollbar } from '@taiga-ui/core';
import { TuiMessage, TuiSkeleton } from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

import { ChatMessageDto } from '../../models';

@Component({
  selector: 'app-chat-message-list',
  host: { class: 'grow flex flex-col min-h-0' },
  imports: [
    DatePipe,
    TranslatePipe,
    TuiButton,
    TuiIcon,
    TuiMessage,
    TuiScrollbar,
    TuiSkeleton,
  ],
  template: `
    <tui-scrollbar
      #scrollbar
      class="grow min-h-0"
      (scroll)="listScroll.emit($event)"
    >
      <div class="flex flex-col gap-2 p-4">
        @if (hasMore() && !loadingMessages()) {
          <div class="flex justify-center">
            <button
              tuiButton
              appearance="flat-grayscale"
              size="xs"
              (click)="loadMore.emit()"
            >
              {{ 'loadMore' | translate }}
            </button>
          </div>
        }

        @if (loadingMessages() && accumulatedMessagesCount() === 0) {
          <div class="flex flex-col gap-3 py-4" aria-busy="true">
            <div class="flex justify-start">
              <div [tuiSkeleton]="true" class="h-12 w-56 rounded-2xl"></div>
            </div>
            <div class="flex justify-end">
              <div [tuiSkeleton]="true" class="h-10 w-44 rounded-2xl"></div>
            </div>
            <div class="flex justify-start">
              <div [tuiSkeleton]="true" class="h-14 w-64 rounded-2xl"></div>
            </div>
            <div class="flex justify-end">
              <div [tuiSkeleton]="true" class="h-10 w-52 rounded-2xl"></div>
            </div>
          </div>
        }

        @for (msg of messages(); track msg.id) {
          @let isMe = msg.sender_id === authUserId();
          <div class="flex" [class.justify-end]="isMe">
            <div
              [appearance]="isMe ? 'accent' : 'secondary-grayscale'"
              tuiMessage
              class="max-w-[85%]"
            >
              <p class="whitespace-pre-wrap wrap-anywhere leading-tight">
                {{ msg.text }}
              </p>
              <div
                class="text-[10px] opacity-60 text-right mt-1 flex items-center justify-end gap-1"
              >
                {{ msg.created_at | date: 'HH:mm' }}
                @if (isMe) {
                  <tui-icon
                    [icon]="msg.read_at ? '@tui.check-check' : '@tui.check'"
                    class="w-3! h-3!"
                  />
                }
              </div>
            </div>
          </div>
        }
      </div>
    </tui-scrollbar>
  `,
})
export class ChatMessageListComponent {
  readonly messages = input.required<readonly ChatMessageDto[]>();
  readonly hasMore = input<boolean>(true);
  readonly loadingMessages = input<boolean>(false);
  readonly accumulatedMessagesCount = input<number>(0);
  readonly authUserId = input<string | null>(null);

  readonly loadMore = output<void>();
  readonly listScroll = output<Event>();

  private readonly scrollbar: Signal<ElementRef<HTMLElement> | undefined> =
    viewChild('scrollbar', { read: ElementRef });

  scrollToBottom(): void {
    const el = this.scrollbar()?.nativeElement;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }
}
