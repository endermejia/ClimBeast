import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Database } from '../models/supabase-generated';

import { IS_BROWSER } from '../app/is-browser';
import { MockLocalStorage } from '../testing';
import { LocalStorage } from './local-storage';
import { SupabaseStorageService } from './supabase-storage.service';

describe('SupabaseStorageService (batch signing, deduplication & invalidation)', () => {
  let service: SupabaseStorageService;
  let storage: MockLocalStorage;

  beforeEach(() => {
    storage = new MockLocalStorage();
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        { provide: LocalStorage, useValue: storage },
      ],
    });
    service = TestBed.inject(SupabaseStorageService);
  });

  function createMockClient(overrides?: {
    createSignedUrl?: ReturnType<typeof vi.fn>;
    createSignedUrls?: ReturnType<typeof vi.fn>;
  }) {
    const createSignedUrl =
      overrides?.createSignedUrl ??
      vi.fn().mockImplementation(async (path: string) => ({
        data: {
          signedUrl: `https://climbeast-storage.climbeast.workers.dev/storage/v1/object/sign/route-ascent-photos/${path}?token=single`,
        },
        error: null,
      }));
    const createSignedUrls =
      overrides?.createSignedUrls ??
      vi.fn().mockImplementation(async (paths: string[]) => ({
        data: paths.map((p) => ({
          path: p,
          signedUrl: `https://climbeast-storage.climbeast.workers.dev/storage/v1/object/sign/route-ascent-photos/${p}?token=batch`,
          error: null,
        })),
        error: null,
      }));

    const from = vi.fn().mockReturnValue({
      createSignedUrl,
      createSignedUrls,
    });

    return {
      client: { storage: { from } } as unknown as SupabaseClient<Database>,
      from,
      createSignedUrl,
      createSignedUrls,
    };
  }

  it('batches uncached ascent paths by bucket and shares in-flight promises with getAscentSignedUrl', async () => {
    let resolveBatch!: (value: unknown) => void;
    const batchDeferred = new Promise((resolve) => {
      resolveBatch = resolve;
    });
    const createSignedUrls = vi.fn().mockReturnValue(batchDeferred);
    const { client, from, createSignedUrl } = createMockClient({
      createSignedUrls,
    });

    const prefetchPromise = service.prefetchAscentSignedUrls(
      client,
      async () => undefined,
      ['u1/1.webp', 'u1/2.webp', 'u1/1.webp', null, undefined],
    );

    // Concurrent single lookup should attach to the in-flight batch, not call createSignedUrl
    const singlePromise = service.getAscentSignedUrl(
      client,
      async () => undefined,
      'u1/1.webp',
    );

    resolveBatch({
      data: [
        {
          path: 'u1/1.webp',
          signedUrl:
            'https://climbeast-storage.climbeast.workers.dev/storage/v1/object/sign/route-ascent-photos/u1/1.webp?token=batch1',
          error: null,
        },
        {
          path: 'u1/2.webp',
          signedUrl:
            'https://climbeast-storage.climbeast.workers.dev/storage/v1/object/sign/route-ascent-photos/u1/2.webp?token=batch2',
          error: null,
        },
      ],
      error: null,
    });

    await prefetchPromise;
    const resolvedUrl = await singlePromise;

    expect(from).toHaveBeenCalledWith('route-ascent-photos');
    expect(createSignedUrls).toHaveBeenCalledTimes(1);
    expect(createSignedUrls).toHaveBeenCalledWith(
      ['u1/1.webp', 'u1/2.webp'],
      604800,
    );
    expect(createSignedUrl).not.toHaveBeenCalled();
    expect(resolvedUrl).toContain('token=batch1');

    // Subsequent lookup hits cache without any network call
    const cachedUrl = await service.getAscentSignedUrl(
      client,
      async () => undefined,
      'u1/2.webp',
    );
    expect(cachedUrl).toContain('token=batch2');
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it('invalidates cached signed URL so next lookup fetches a fresh URL', async () => {
    const createSignedUrl = vi
      .fn()
      .mockResolvedValueOnce({
        data: {
          signedUrl:
            'https://climbeast-storage.climbeast.workers.dev/storage/v1/object/sign/route-ascent-photos/u1/9.webp?token=old',
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          signedUrl:
            'https://climbeast-storage.climbeast.workers.dev/storage/v1/object/sign/route-ascent-photos/u1/9.webp?token=new',
        },
        error: null,
      });
    const { client } = createMockClient({ createSignedUrl });

    const first = await service.getAscentSignedUrl(
      client,
      async () => undefined,
      'u1/9.webp',
    );
    expect(first).toContain('token=old');
    expect(createSignedUrl).toHaveBeenCalledTimes(1);

    service.invalidateAscentSignedUrl('u1/9.webp');

    const second = await service.getAscentSignedUrl(
      client,
      async () => undefined,
      'u1/9.webp',
    );
    expect(second).toContain('token=new');
    expect(createSignedUrl).toHaveBeenCalledTimes(2);
  });
});
