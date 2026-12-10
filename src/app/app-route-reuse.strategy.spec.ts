import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, DetachedRouteHandle } from '@angular/router';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SupabaseService } from '../services/supabase.service';

import { AppRouteReuseStrategy } from './app-route-reuse.strategy';
import { IS_BROWSER } from './is-browser';

function makeRoute(path: string, reuse?: boolean): ActivatedRouteSnapshot {
  return {
    routeConfig: {
      path,
      data: reuse ? { reuse: true } : undefined,
    },
  } as unknown as ActivatedRouteSnapshot;
}

describe('AppRouteReuseStrategy', () => {
  let authUserIdSig: ReturnType<typeof signal<string | null>>;
  let strategy: AppRouteReuseStrategy;

  beforeEach(() => {
    authUserIdSig = signal<string | null>('user-1');

    TestBed.configureTestingModule({
      providers: [
        AppRouteReuseStrategy,
        { provide: IS_BROWSER, useValue: true },
        {
          provide: SupabaseService,
          useValue: { authUserId: authUserIdSig },
        },
      ],
    });

    strategy = TestBed.inject(AppRouteReuseStrategy);
  });

  it('detaches, stores, and retrieves only routes with data.reuse = true', () => {
    const homeRoute = makeRoute('home', true);
    const otherRoute = makeRoute('area/:slug');
    const destroySpy = vi.fn();
    const handle = {
      componentRef: { destroy: destroySpy },
    } as unknown as DetachedRouteHandle;

    expect(strategy.shouldDetach(homeRoute)).toBe(true);
    expect(strategy.shouldDetach(otherRoute)).toBe(false);

    strategy.store(homeRoute, handle);
    expect(strategy.shouldAttach(homeRoute)).toBe(true);
    expect(strategy.retrieve(homeRoute)).toBe(handle);
    // Angular calls store(route, null) right after retrieve() before attaching;
    // it must remove the entry WITHOUT destroying the ComponentRef.
    strategy.store(homeRoute, null);
    expect(destroySpy).not.toHaveBeenCalled();
    expect(strategy.shouldAttach(homeRoute)).toBe(false);
    expect(strategy.shouldAttach(otherRoute)).toBe(false);
  });

  it('destroys stored handles when auth user logs out or switches accounts', () => {
    const homeRoute = makeRoute('home', true);
    const destroySpy = vi.fn();
    const handle = {
      componentRef: { destroy: destroySpy },
    } as unknown as DetachedRouteHandle;

    strategy.store(homeRoute, handle);
    expect(strategy.shouldAttach(homeRoute)).toBe(true);

    authUserIdSig.set(null);
    TestBed.flushEffects();

    expect(destroySpy).toHaveBeenCalledTimes(1);
    expect(strategy.shouldAttach(homeRoute)).toBe(false);
    expect(strategy.retrieve(homeRoute)).toBeNull();
  });

  it('never detaches or stores routes on SSR (IS_BROWSER = false)', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        AppRouteReuseStrategy,
        { provide: IS_BROWSER, useValue: false },
        {
          provide: SupabaseService,
          useValue: { authUserId: signal<string | null>('user-1') },
        },
      ],
    });

    const ssrStrategy = TestBed.inject(AppRouteReuseStrategy);
    const homeRoute = makeRoute('home', true);
    expect(ssrStrategy.shouldDetach(homeRoute)).toBe(false);
    expect(ssrStrategy.shouldAttach(homeRoute)).toBe(false);
  });
});
