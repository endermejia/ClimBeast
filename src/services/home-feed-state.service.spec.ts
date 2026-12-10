import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { FeedItem } from '../models';

import { AscentsService } from './ascents.service';
import { FollowsService } from './follows.service';
import {
  HomeFeedSnapshot,
  HomeFeedStateService,
} from './home-feed-state.service';

function createSnapshot(ascents: FeedItem[] = []): HomeFeedSnapshot {
  return {
    filterKey: 'following||0-30|0|1|0||',
    ascents,
    outdoorPage: 2,
    indoorPage: 0,
    newsFeedPage: 1,
    outdoorHasMore: true,
    indoorHasMore: true,
    newsFeedHasMore: true,
    hasMore: true,
    feedAnchorDate: null,
    newsItems: [],
    newsPage: 1,
    newsHasMore: true,
    scrollTop: 1450,
    savedAt: Date.now(),
  };
}

describe('HomeFeedStateService', () => {
  let service: HomeFeedStateService;
  let ascentCreated$: Subject<unknown>;
  let ascentDeleted$: Subject<number | string>;
  let ascentUpdated$: Subject<{
    id: number | string;
    changes: Record<string, unknown>;
  }>;
  let followChangeSig: ReturnType<typeof signal<number>>;

  beforeEach(() => {
    ascentCreated$ = new Subject<unknown>();
    ascentDeleted$ = new Subject<number | string>();
    ascentUpdated$ = new Subject<{
      id: number | string;
      changes: Record<string, unknown>;
    }>();
    followChangeSig = signal(0);

    TestBed.configureTestingModule({
      providers: [
        HomeFeedStateService,
        {
          provide: AscentsService,
          useValue: {
            ascentCreated: ascentCreated$.asObservable(),
            ascentDeleted: ascentDeleted$.asObservable(),
            ascentUpdated: ascentUpdated$.asObservable(),
          },
        },
        {
          provide: FollowsService,
          useValue: {
            followChange: followChangeSig,
          },
        },
      ],
    });

    service = TestBed.inject(HomeFeedStateService);
  });

  it('saves and clears snapshot along with hasNewPosts flag', () => {
    const snap = createSnapshot([
      { id: 1, kind: 'ascent', date: '2026-12-10' } as FeedItem,
    ]);
    service.save(snap);
    service.hasNewPosts.set(true);

    expect(service.snapshot()?.scrollTop).toBe(1450);
    expect(service.hasNewPosts()).toBe(true);

    service.clear();
    expect(service.snapshot()).toBeNull();
    expect(service.hasNewPosts()).toBe(false);
  });

  it('invalidates snapshot when a new ascent is created', () => {
    service.save(
      createSnapshot([
        { id: 1, kind: 'ascent', date: '2026-12-10' } as FeedItem,
      ]),
    );
    ascentCreated$.next({ id: 2 });
    expect(service.snapshot()).toBeNull();
  });

  it('removes deleted ascent from saved snapshot without clearing other items', () => {
    service.save(
      createSnapshot([
        { id: 1, kind: 'ascent', date: '2026-12-10' } as FeedItem,
        { id: 2, kind: 'ascent', date: '2026-12-09' } as FeedItem,
      ]),
    );
    ascentDeleted$.next(1);
    expect(service.snapshot()?.ascents.map((a) => a.id)).toEqual([2]);
  });

  it('patches updated ascent in saved snapshot', () => {
    service.save(
      createSnapshot([
        {
          id: 1,
          kind: 'ascent',
          date: '2026-12-10',
          comment: 'old',
        } as unknown as FeedItem,
      ]),
    );
    ascentUpdated$.next({ id: 1, changes: { comment: 'updated' } });
    const first = service.snapshot()?.ascents[0] as unknown as {
      comment: string;
    };
    expect(first.comment).toBe('updated');
  });

  it('invalidates snapshot when follow list changes', () => {
    service.save(
      createSnapshot([
        { id: 1, kind: 'ascent', date: '2026-12-10' } as FeedItem,
      ]),
    );
    followChangeSig.set(1);
    TestBed.flushEffects();
    expect(service.snapshot()).toBeNull();
  });
});
