import { Component, input, model, TemplateRef } from '@angular/core';

import { TuiDropdown, TuiIcon } from '@taiga-ui/core';

@Component({
  selector: 'app-dropdown-button',
  imports: [TuiDropdown, TuiIcon],
  host: {
    class: 'inline-flex min-w-0 max-w-full',
  },
  template: `
    @if (count() > 1) {
      <button
        type="button"
        class="inline-flex items-center gap-x-1 font-bold cursor-pointer hover:opacity-80 transition-opacity min-w-0 max-w-full text-left"
        [class.text-xl]="size() === 'xl'"
        [class.text-2xl]="size() === '2xl'"
        [tuiDropdown]="content()"
        [(tuiDropdownOpen)]="open"
      >
        <span class="truncate min-w-0">{{ label() }}</span>
        <tui-icon
          icon="@tui.chevron-down"
          class="shrink-0"
          [class.rotate-180]="open()"
        />
      </button>
    } @else {
      <span
        class="block truncate font-bold min-w-0 max-w-full"
        [class.text-xl]="size() === 'xl'"
        [class.text-2xl]="size() === '2xl'"
      >
        {{ label() }}
      </span>
    }
  `,
})
export class DropdownButtonComponent {
  label = input.required<string>();
  content = input.required<TemplateRef<Record<string, unknown>> | null>();
  count = input(1);
  size = input<'xl' | '2xl'>('xl');

  open = model(false);
}
