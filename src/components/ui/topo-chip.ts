import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { TuiIcon } from '@taiga-ui/core';

export type TopoChipSize = 'xs' | 's';
export type TopoChipAppearance = 'info' | 'warning';

@Component({
  selector: 'app-topo-chip',
  imports: [RouterLink, TuiIcon],
  template: `
    @if (link(); as routerLink) {
      <a
        [routerLink]="routerLink"
        [queryParams]="queryParams()"
        [class]="chipClasses()"
        [attr.data-appearance]="appearance()"
        [title]="name()"
      >
        <tui-icon
          icon="/image/topo.svg"
          [class]="iconClasses()"
          [style.font-size.rem]="iconSizeRem()"
          aria-hidden="true"
        />
        <span class="truncate leading-[1.2]">{{ name() }}</span>
      </a>
    } @else {
      <span
        [class]="chipClasses()"
        [attr.data-appearance]="appearance()"
        [title]="name()"
      >
        <tui-icon
          icon="/image/topo.svg"
          [class]="iconClasses()"
          [style.font-size.rem]="iconSizeRem()"
          aria-hidden="true"
        />
        <span class="truncate leading-[1.2]">{{ name() }}</span>
      </span>
    }
  `,
  host: { class: 'inline-flex max-w-full min-w-0' },
})
export class TopoChipComponent {
  readonly name = input.required<string>();
  readonly link = input<(string | number)[] | null>(null);
  readonly queryParams = input<Record<string, string | number> | null>(null);
  readonly size = input<TopoChipSize>('s');
  readonly appearance = input<TopoChipAppearance>('info');
  readonly interactive = input(false);

  protected readonly chipClasses = computed(() => {
    const isInteractive = this.link() !== null || this.interactive();
    const isWarning = this.appearance() === 'warning';
    const isCompact = this.size() === 'xs';

    const sizeClasses = isCompact
      ? 'gap-1 px-1.5 py-0.5 rounded-md text-[11px] leading-[1.2]'
      : 'gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold leading-tight';

    const colorClasses = isWarning
      ? isInteractive
        ? 'bg-(--tui-status-warning-pale) hover:bg-(--tui-status-warning-pale-hover) group-hover:bg-(--tui-status-warning-pale-hover) text-(--tui-status-warning)'
        : 'bg-(--tui-status-warning-pale) text-(--tui-status-warning)'
      : isInteractive
        ? 'bg-(--tui-status-info-pale) hover:bg-(--tui-status-info-pale-hover) group-hover:bg-(--tui-status-info-pale-hover) text-(--tui-text-primary)'
        : 'bg-(--tui-status-info-pale) text-(--tui-text-primary)';

    return `inline-flex items-center min-w-0 max-w-full no-underline ${sizeClasses} ${colorClasses}`;
  });

  protected readonly iconClasses = computed(() =>
    this.size() === 'xs'
      ? 'block! w-3! h-3! shrink-0 opacity-80'
      : 'block! w-3.5! h-3.5! shrink-0 opacity-85',
  );

  protected readonly iconSizeRem = computed(() =>
    this.size() === 'xs' ? 0.75 : 0.875,
  );
}
