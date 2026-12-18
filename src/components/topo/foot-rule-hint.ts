import { Component, computed, input } from '@angular/core';

import { TuiIcon } from '@taiga-ui/core';

import { TranslatePipe } from '@ngx-translate/core';

import type { GeneratedRouteMetadata, TopoPath } from '../../models';

import {
  footRuleHintChips,
  resolveFootRule,
  type ResolvedFootRule,
} from '../../utils';

/**
 * Foot-rule indication shown instead of drawn feet: free feet, campus
 * (crossed foot) or the types/colours to use when delimiting by type.
 * Marked feet draw on the image and render nothing here.
 */
@Component({
  selector: 'app-foot-rule-hint',
  imports: [TranslatePipe, TuiIcon],
  host: { class: 'inline-flex min-w-0' },
  styles: `
    .campus-icon {
      position: relative;
      display: inline-flex;
      flex-shrink: 0;
    }
    .campus-icon::after {
      content: '';
      position: absolute;
      left: -12%;
      right: -12%;
      top: 50%;
      height: 2px;
      border-radius: 2px;
      background: currentColor;
      transform: rotate(-38deg);
    }
  `,
  template: `
    @if (chips().length > 0) {
      <span
        class="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0"
        data-foot-rule-hint
        [attr.data-foot-rule]="effective()?.rule"
      >
        @if (effective()?.rule === 'campus') {
          <span class="campus-icon" aria-hidden="true">
            <tui-icon icon="@tui.footprints" />
          </span>
        } @else {
          <tui-icon icon="@tui.footprints" class="shrink-0" />
        }
        @if (compact() && effective()?.rule === 'campus') {
          <span class="whitespace-nowrap">{{
            'autoRoutes.footShort.campus' | translate
          }}</span>
        } @else if (compact() && effective()?.rule === 'free') {
          <span class="whitespace-nowrap">{{
            'autoRoutes.footShort.free' | translate
          }}</span>
        } @else {
          @for (chip of chips(); track chip.labelKey + (chip.color ?? '')) {
            <span class="inline-flex items-center gap-1 whitespace-nowrap">
              @if (chip.color) {
                <span
                  class="inline-block w-2.5 h-2.5 rounded-full border border-black/25 shrink-0"
                  [style.background]="chip.color"
                  [title]="chip.labelKey | translate"
                  [attr.aria-label]="
                    compact() ? (chip.labelKey | translate) : null
                  "
                  [attr.aria-hidden]="compact() ? null : true"
                ></span>
              }
              @if (!compact() || !chip.color) {
                {{ chip.labelKey | translate }}
              }
            </span>
          }
        }
      </span>
    }
  `,
})
export class FootRuleHintComponent {
  /** Direct rule, when the caller already knows it (editor, generator). */
  readonly resolved = input<ResolvedFootRule | null>(null);
  /** Or resolve it from a saved path and/or generated metadata. */
  readonly path = input<TopoPath | null | undefined>(undefined);
  readonly metadata = input<GeneratedRouteMetadata | null | undefined>(
    undefined,
  );
  /** Compact button label: drops redundant "feet" prefix and renders color types as dots only. */
  readonly compact = input(false);

  protected readonly effective = computed(
    () => this.resolved() ?? resolveFootRule(this.path(), this.metadata()),
  );
  protected readonly chips = computed(() =>
    footRuleHintChips(this.effective()),
  );
}
