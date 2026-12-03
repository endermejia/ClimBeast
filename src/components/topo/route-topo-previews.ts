import { Component, computed, input, signal } from '@angular/core';

import type { RouteBasicWithOwnData, TopoPath } from '../../models';

import {
  type CarouselItem,
  CustomCarouselComponent,
} from '../ui/custom-carousel';
import { RouteTopoPreviewComponent } from './route-topo-preview';

export interface RouteTopoPreviewItem {
  id: string | number;
  name: string;
  imageUrl: string;
  link: (string | number)[];
  queryParams?: Record<string, string | number> | null;
  path?: TopoPath | null;
  hasPath?: boolean | null;
}

@Component({
  selector: 'app-route-topo-previews',
  imports: [CustomCarouselComponent, RouteTopoPreviewComponent],
  template: `
    @let items = previews();
    @if (items.length === 1) {
      @let item = items[0];
      <app-route-topo-preview
        [imageUrl]="item.imageUrl"
        [topoName]="item.name"
        [topoId]="item.id"
        [link]="item.link"
        [queryParams]="item.queryParams ?? null"
        [route]="route()"
        [path]="item.path ?? null"
        [hasPath]="item.hasPath"
        [isIndoor]="isIndoor()"
      />
    } @else if (items.length > 1) {
      <div class="w-full max-w-lg mx-auto rounded-2xl overflow-hidden">
        <app-custom-carousel
          [items]="carouselItems()"
          [(index)]="index"
          [slideTemplate]="topoSlide"
        />
      </div>
      <ng-template #topoSlide let-i="index">
        @if (items[i]; as item) {
          <app-route-topo-preview
            [imageUrl]="item.imageUrl"
            [topoName]="item.name"
            [topoId]="item.id"
            [link]="item.link"
            [queryParams]="item.queryParams ?? null"
            [route]="route()"
            [path]="item.path ?? null"
            [hasPath]="item.hasPath"
            [isIndoor]="isIndoor()"
          />
        }
      </ng-template>
    }
  `,
  host: { class: 'block w-full' },
})
export class RouteTopoPreviewsComponent {
  readonly previews = input<readonly RouteTopoPreviewItem[]>([]);
  readonly route = input.required<RouteBasicWithOwnData>();
  readonly isIndoor = input(false);

  protected readonly index = signal(0);

  protected readonly carouselItems = computed<CarouselItem[]>(() =>
    this.previews().map((p) => ({
      type: 'image' as const,
      url: p.imageUrl,
      alt: p.name,
    })),
  );
}
