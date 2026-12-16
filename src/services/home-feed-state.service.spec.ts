import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { FeedItem } from '../models';

import { createSignalEvent, SignalEventBus } from '../utils';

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
  let ascentCreatedBus: SignalEventBus<unknown>;
  let ascentDeletedBus: SignalEventBus<number | string>;
  let ascentUpdatedBus: SignalEventBus<{
    id: number | string;
    changes: Record<string, unknown>;
  }>;
  let followChangeSig: ReturnType<typeof signal<number>>;

  beforeEach(() => {
    ascentCreatedBus = createSignalEvent<unknown>();
    ascentDeletedBus = createSignalEvent<number | string>();
    ascentUpdatedBus = createSignalEvent<{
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
            ascentCreated: ascentCreatedBus.signal,
            ascentDeleted: ascentDeletedBus.signal,
            ascentUpdated: ascentUpdatedBus.signal,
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
    ascentCreatedBus.emit({ id: 2 });
    TestBed.tick();
    expect(service.snapshot()).toBeNull();
  });

  it('removes deleted ascent from saved snapshot without clearing other items', () => {
    service.save(
      createSnapshot([
        { id: 1, kind: 'ascent', date: '2026-12-10' } as FeedItem,
        { id: 2, kind: 'ascent', date: '2026-12-09' } as FeedItem,
      ]),
    );
    ascentDeletedBus.emit(1);
    TestBed.tick();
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
    ascentUpdatedBus.emit({ id: 1, changes: { comment: 'updated' } });
    TestBed.tick();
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
