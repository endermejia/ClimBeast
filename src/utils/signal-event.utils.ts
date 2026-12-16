import {
  effect,
  EffectRef,
  Injector,
  Signal,
  signal,
  untracked,
} from '@angular/core';

export interface SignalEvent<T> {
  readonly seq: number;
  readonly payload: T;
}

export interface SignalEventBus<T> {
  readonly signal: Signal<SignalEvent<T> | null>;
  emit(payload: T): void;
}

/**
 * Creates a pure-Signal event bus without RxJS Subjects.
 * Each `emit()` increments a monotonic `seq` so consecutive identical payloads
 * are never deduplicated away.
 */
export function createSignalEvent<T>(): SignalEventBus<T> {
  const state = signal<SignalEvent<T> | null>(null);
  let seq = 0;
  return {
    signal: state.asReadonly(),
    emit(payload: T): void {
      state.set({ seq: ++seq, payload });
    },
  };
}

/**
 * Reacts to future emissions on a `SignalEvent` without manual `.subscribe()`.
 * Captures the current `seq` on registration so late-mounted consumers only
 * react to new events, and invokes `callback` inside `untracked()`.
 */
export function onSignalEvent<T>(
  source: Signal<SignalEvent<T> | null>,
  callback: (payload: T) => void,
  injector?: Injector,
): EffectRef {
  let lastSeq = source()?.seq ?? 0;
  return effect(
    () => {
      const evt = source();
      if (evt && evt.seq !== lastSeq) {
        lastSeq = evt.seq;
        untracked(() => callback(evt.payload));
      }
    },
    injector ? { injector } : undefined,
  );
}
