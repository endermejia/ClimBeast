import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { TuiButton } from '@taiga-ui/core';
import { TuiAvatar } from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

import { AvatarUrlPipe } from '../../pipes';

export interface RouteMetaEquipper {
  id: string | number;
  name: string;
  avatar?: string | null;
}

export interface RouteMetaCreator {
  id: string;
  name: string;
  avatar?: string | null;
}

@Component({
  selector: 'app-route-meta-links',
  imports: [
    AvatarUrlPipe,
    DatePipe,
    RouterLink,
    TranslatePipe,
    TuiAvatar,
    TuiButton,
  ],
  template: `
    <div class="flex flex-wrap justify-center gap-6">
      @if (equippers().length > 0) {
        <div class="flex flex-col items-center">
          <span
            class="text-xs uppercase opacity-60 font-semibold tracking-wider mb-1"
          >
            {{ 'equippers' | translate }}
          </span>
          <div class="flex flex-wrap gap-2 justify-center">
            @for (e of equippers(); track e.id) {
              <a
                tuiButton
                appearance="secondary"
                size="s"
                class="min-w-fit!"
                [routerLink]="['/equipper', e.id]"
              >
                @if (e.avatar; as avatar) {
                  <span tuiAvatar size="xs" class="shrink-0">
                    <img [src]="avatar | avatarUrl" [alt]="e.name" />
                  </span>
                }
                {{ e.name }}
              </a>
            }
          </div>
        </div>
      }

      @if (creator(); as c) {
        <div class="flex flex-col items-center">
          <span
            class="text-xs uppercase opacity-60 font-semibold tracking-wider mb-1"
          >
            {{ 'routes.creator' | translate }}
          </span>
          <a
            tuiButton
            appearance="secondary"
            size="s"
            class="min-w-fit!"
            [routerLink]="['/profile', c.id]"
          >
            @if (c.avatar; as avatar) {
              <span tuiAvatar size="xs" class="shrink-0">
                <img [src]="avatar | avatarUrl" [alt]="c.name" />
              </span>
            }
            {{ c.name }}
          </a>
        </div>
      }

      @if (createdAt(); as date) {
        <div class="flex flex-col items-center">
          <span
            class="text-xs uppercase opacity-60 font-semibold tracking-wider mb-1"
          >
            {{ 'routes.createdAt' | translate }}
          </span>
          <span class="text-sm font-medium py-2">
            {{ date | date: 'dd/MM/yyyy' }}
          </span>
        </div>
      }
    </div>
  `,
  host: {
    class: 'flex flex-col gap-6',
    '[class.hidden]': '!hasContent()',
  },
})
export class RouteMetaLinksComponent {
  readonly equippers = input<readonly RouteMetaEquipper[]>([]);
  readonly creator = input<RouteMetaCreator | null>(null);
  readonly createdAt = input<string | null>(null);

  protected readonly hasContent = computed(
    () =>
      this.equippers().length > 0 ||
      this.creator() !== null ||
      !!this.createdAt(),
  );
}
