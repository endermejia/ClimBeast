import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { InfiniteScrollTriggerComponent } from './infinite-scroll-trigger';

interface MockObserverRecord {
  callback: IntersectionObserverCallback;
  options?: IntersectionObserverInit;
  observed: Element[];
  disconnected: boolean;
}

@Component({
  standalone: true,
  imports: [InfiniteScrollTriggerComponent],
  template: `
    <div class="scroll-host" style="overflow-y: auto; height: 400px;">
      <div style="height: 2000px;"></div>
      <app-infinite-scroll-trigger
        [rootMargin]="rootMargin()"
        [requireScroll]="requireScroll()"
        (intersect)="onIntersect()"
      />
    </div>
  `,
})
class TestHostComponent {
  rootMargin = signal('1000px');
  requireScroll = signal(true);
  emitCount = 0;

  onIntersect(): void {
    this.emitCount++;
  }
}

describe('InfiniteScrollTriggerComponent', () => {
  const originalIO = globalThis.IntersectionObserver;
  let records: MockObserverRecord[];

  beforeEach(async () => {
    records = [];

    class MockIntersectionObserver implements IntersectionObserver {
      readonly root: Element | Document | null;
      readonly rootMargin: string;
      readonly scrollMargin = '0px';
      readonly thresholds: readonly number[];
      private readonly record: MockObserverRecord;

      constructor(
        callback: IntersectionObserverCallback,
        options?: IntersectionObserverInit,
      ) {
        this.root = options?.root ?? null;
        this.rootMargin = options?.rootMargin ?? '0px';
        this.thresholds = [0];
        this.record = {
          callback,
          options,
          observed: [],
          disconnected: false,
        };
        records.push(this.record);
      }

      observe(target: Element): void {
        this.record.observed.push(target);
      }

      unobserve(): void {
        // noop
      }

      disconnect(): void {
        this.record.disconnected = true;
      }

      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
    }

    globalThis.IntersectionObserver = MockIntersectionObserver;

    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();
  });

  afterEach(() => {
    globalThis.IntersectionObserver = originalIO;
  });

  it('uses the nearest scrollable ancestor as IntersectionObserver root with custom rootMargin', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const scrollHost = fixture.nativeElement.querySelector(
      '.scroll-host',
    ) as HTMLElement;
    expect(records.length).toBe(1);
    expect(records[0].options?.root).toBe(scrollHost);
    expect(records[0].options?.rootMargin).toBe('1000px');
  });

  it('waits for user scroll when requireScroll is true and content overflows, then emits on scroll', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const scrollHost = fixture.nativeElement.querySelector(
      '.scroll-host',
    ) as HTMLElement;
    Object.defineProperty(scrollHost, 'scrollHeight', {
      value: 2000,
      configurable: true,
    });
    Object.defineProperty(scrollHost, 'clientHeight', {
      value: 400,
      configurable: true,
    });
    scrollHost.scrollTop = 0;

    // Trigger intersection before user has scrolled
    records[0].callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
    expect(fixture.componentInstance.emitCount).toBe(0);

    // User scrolls down -> emits immediately
    scrollHost.scrollTop = 120;
    scrollHost.dispatchEvent(new Event('scroll'));
    expect(fixture.componentInstance.emitCount).toBe(1);

    // Subsequent scroll events do not re-emit until next intersection
    scrollHost.scrollTop = 240;
    scrollHost.dispatchEvent(new Event('scroll'));
    expect(fixture.componentInstance.emitCount).toBe(1);
  });

  it('emits immediately when requireScroll is false and disconnects on destroy', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.componentInstance.requireScroll.set(false);
    fixture.detectChanges();

    records[0].callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
    expect(fixture.componentInstance.emitCount).toBe(1);

    fixture.destroy();
    expect(records[0].disconnected).toBe(true);
  });
});
