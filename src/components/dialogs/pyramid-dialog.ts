import { Component } from '@angular/core';

import { TuiDialogContext, TuiScrollbar } from '@taiga-ui/core';
import { injectContext } from '@taiga-ui/polymorpheus';

import { PyramidComponent } from '../charts/pyramid';

export interface PyramidDialogData {
  userId: string;
  startingYear?: number | null;
}

@Component({
  selector: 'app-pyramid-dialog',
  imports: [PyramidComponent, TuiScrollbar],
  template: `
    <div class="flex flex-col max-h-[75dvh] min-h-0 w-full overflow-hidden">
      <tui-scrollbar class="w-full flex-1 min-h-0 overflow-x-hidden!">
        <div class="w-full min-w-0 pr-1">
          <app-pyramid
            [userId]="context.data.userId"
            [startingYear]="context.data.startingYear"
            (routeSelected)="context.completeWith()"
          />
        </div>
      </tui-scrollbar>
    </div>
  `,
  host: { class: 'flex flex-col max-h-[75dvh] min-h-0 w-full overflow-hidden' },
})
export class PyramidDialogComponent {
  protected readonly context =
    injectContext<TuiDialogContext<void, PyramidDialogData>>();
}
