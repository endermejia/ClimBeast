import { effect, inject, Injectable, signal } from '@angular/core';

import { FeedItem, NewsItem } from '../models';

import { reactToObservable } from '../utils';

import { AscentsService } from './ascents.service';
import { FollowsService } from './follows.service';

export interface HomeFeedSnapshot {
  filterKey: string;
  ascents: FeedItem[];
  outdoorPage: number;
  indoorPage: number;
  newsFeedPage: number;
  outdoorHasMore: boolean;
  indoorHasMore: boolean;
  newsFeedHasMore: boolean;
  hasMore: boolean;
  feedAnchorDate: string | null;
  newsItems: NewsItem[];
  newsPage: number;
  newsHasMore: boolean;
  scrollTop: number;
  savedAt: number;
}

@Injectable({
  providedIn: 'root',
})
export class HomeFeedStateService {
  private readonly ascentsService = inject(AscentsService);
  private readonly followsService = inject(FollowsService);

  private readonly _snapshot = signal<HomeFeedSnapshot | null>(null);
  readonly snapshot = this._snapshot.asReadonly();

  readonly hasNewPosts = signal(false);

  private lastFollowChange = 0;

  constructor() {
    this.lastFollowChange = this.followsService.followChange();

    // If the user logs a new ascent while on another page, invalidate the
    // snapshot so returning to /home shows their new ascent at the top.
    reactToObservable(this.ascentsService.ascentCreated, () => {
      this.clear();
    });

    // Keep cached snapshot consistent if an ascent is deleted from a detail page.
    reactToObservable(this.ascentsService.ascentDeleted, (id) => {
      this._snapshot.update((snap) => {
        if (!snap) return null;
        return {
          ...snap,
          ascents: snap.ascents.filter(
            (item) => String(item.id) !== String(id),
          ),
        };
      });
    });

    // If an ascent is edited while away from /home, patch it in-place in the snapshot.
    reactToObservable(this.ascentsService.ascentUpdated, ({ id, changes }) => {
      this._snapshot.update((snap) => {
        if (!snap) return null;
        return {
          ...snap,
          ascents: snap.ascents.map((item) =>
            String(item.id) === String(id)
              ? ({ ...item, ...changes, kind: 'ascent' } as FeedItem)
              : item,
          ),
        };
      });
    });

    // If follow list changes while away, invalidate snapshot so Following feed updates.
    effect(() => {
      const change = this.followsService.followChange();
      if (change !== this.lastFollowChange) {
        this.lastFollowChange = change;
        this.clear();
      }
    });
  }

  save(snapshot: HomeFeedSnapshot): void {
    this._snapshot.set(snapshot);
  }

  clear(): void {
    this._snapshot.set(null);
    this.hasNewPosts.set(false);
  }
}
