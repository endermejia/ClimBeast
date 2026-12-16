import { TestBed } from '@angular/core/testing';

import { describe, expect, it, vi } from 'vitest';

import { createSignalEvent, onSignalEvent } from './signal-event.utils';

describe('signal-event.utils', () => {
  it('delivers emitted payloads including consecutive identical values', () => {
    const bus = createSignalEvent<number>();
    const received: number[] = [];

    TestBed.runInInjectionContext(() => {
      onSignalEvent(bus.signal, (value) => received.push(value));
    });

    TestBed.tick();
    expect(received).toEqual([]);

    bus.emit(42);
    TestBed.tick();
    bus.emit(42);
    TestBed.tick();

    expect(received).toEqual([42, 42]);
  });

  it('ignores emissions that occurred before onSignalEvent was registered', () => {
    const bus = createSignalEvent<string>();
    bus.emit('before-mount');

    const spy = vi.fn();
    TestBed.runInInjectionContext(() => {
      onSignalEvent(bus.signal, spy);
    });

    TestBed.tick();
    expect(spy).not.toHaveBeenCalled();

    bus.emit('after-mount');
    TestBed.tick();
    expect(spy).toHaveBeenCalledExactlyOnceWith('after-mount');
  });
});
