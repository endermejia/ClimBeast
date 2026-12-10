import {
  AfterViewInit,
  Component,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
} from '@angular/core';

@Component({
  selector: 'app-infinite-scroll-trigger',
  template: '<div class="h-1 w-full"></div>',
})
export class InfiniteScrollTriggerComponent
  implements AfterViewInit, OnDestroy
{
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  rootMargin = input<string>('600px');
  requireScroll = input<boolean>(false);

  intersect = output<void>();

  private observer?: IntersectionObserver;
  private scrollRoot: HTMLElement | null = null;
  private isIntersecting = false;
  private removeScrollListener: (() => void) | null = null;

  ngAfterViewInit() {
    if (typeof IntersectionObserver === 'undefined') return;
    this.scrollRoot = this.findScrollRoot(this.el.nativeElement);
    this.observer = new IntersectionObserver(
      (entries) => {
        this.isIntersecting = !!entries[0]?.isIntersecting;
        if (this.isIntersecting) {
          this.tryEmit();
        }
      },
      {
        root: this.scrollRoot,
        rootMargin: this.rootMargin(),
      },
    );
    this.observer.observe(this.el.nativeElement);
  }

  ngOnDestroy() {
    this.observer?.disconnect();
    this.removeScrollListener?.();
    this.removeScrollListener = null;
  }

  private tryEmit(): void {
    const root = this.scrollRoot;
    if (
      !this.requireScroll() ||
      !root ||
      root.scrollTop > 0 ||
      root.scrollHeight <= root.clientHeight + 50
    ) {
      this.intersect.emit();
      return;
    }

    if (!this.removeScrollListener) {
      const onScroll = () => {
        if (root.scrollTop > 0 && this.isIntersecting) {
          this.removeScrollListener?.();
          this.removeScrollListener = null;
          this.intersect.emit();
        }
      };
      root.addEventListener('scroll', onScroll, { passive: true });
      this.removeScrollListener = () =>
        root.removeEventListener('scroll', onScroll);
    }
  }

  private findScrollRoot(el: HTMLElement): HTMLElement | null {
    let parent = el.parentElement;
    while (
      parent &&
      parent !== document.body &&
      parent !== document.documentElement
    ) {
      if (parent.tagName.toLowerCase() === 'tui-scrollbar') {
        return parent;
      }
      if (typeof getComputedStyle === 'function') {
        const overflowY = getComputedStyle(parent).overflowY;
        if (overflowY === 'auto' || overflowY === 'scroll') {
          return parent;
        }
      }
      parent = parent.parentElement;
    }
    return null;
  }
}
