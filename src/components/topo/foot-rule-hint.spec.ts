import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it } from 'vitest';

import type { TopoPath } from '../../models';

import type { ResolvedFootRule } from '../../utils';

import { FootRuleHintComponent } from './foot-rule-hint';

@Component({
  standalone: true,
  imports: [FootRuleHintComponent],
  template: `
    <app-foot-rule-hint
      [resolved]="resolved()"
      [path]="path()"
      [compact]="compact()"
    />
  `,
})
class TestHostComponent {
  resolved = signal<ResolvedFootRule | null>(null);
  path = signal<TopoPath | null>(null);
  compact = signal(false);
}

describe('FootRuleHintComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent, TranslateModule.forRoot()],
    }).compileComponents();
  });

  function render(host: Partial<TestHostComponent>) {
    const fixture = TestBed.createComponent(TestHostComponent);
    Object.assign(fixture.componentInstance, host);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the types/colours to use when delimiting by type', () => {
    const el = render({
      resolved: signal({
        rule: 'type',
        footTypes: ['wooden', '#3B82F6'],
      } as ResolvedFootRule),
    });
    const hint = el.querySelector('[data-foot-rule-hint]');
    expect(hint?.getAttribute('data-foot-rule')).toBe('type');
    expect(hint?.textContent).toContain('autoRoutes.footRule.wooden');
    expect(hint?.textContent).toContain('autoRoutes.footOnly.blue');
  });

  it('shows free feet and campus indications', () => {
    const free = render({
      resolved: signal({ rule: 'free', footTypes: [] } as ResolvedFootRule),
    });
    expect(free.textContent).toContain('autoRoutes.footRule.free');
    const campus = render({
      resolved: signal({ rule: 'campus', footTypes: [] } as ResolvedFootRule),
    });
    expect(campus.textContent).toContain('autoRoutes.footRule.campus');
    expect(campus.querySelector('.campus-icon')).not.toBeNull();
  });

  it('renders nothing for marked feet or no rule', () => {
    const marked = render({
      resolved: signal({ rule: 'marked', footTypes: [] } as ResolvedFootRule),
    });
    expect(marked.querySelector('[data-foot-rule-hint]')).toBeNull();
    const none = render({});
    expect(none.querySelector('[data-foot-rule-hint]')).toBeNull();
  });

  it('resolves the rule from a saved path', () => {
    const el = render({
      path: signal({
        points: [],
        foot_rule: 'type',
        foot_types: ['small'],
      } as TopoPath),
    });
    expect(el.textContent).toContain('autoRoutes.footRule.small');
  });

  it('uses short labels and color dots only in compact mode', () => {
    const campus = render({
      compact: signal(true),
      resolved: signal({ rule: 'campus', footTypes: [] } as ResolvedFootRule),
    });
    expect(campus.querySelector('.campus-icon')).not.toBeNull();
    expect(campus.textContent).toContain('autoRoutes.footShort.campus');

    const free = render({
      compact: signal(true),
      resolved: signal({ rule: 'free', footTypes: [] } as ResolvedFootRule),
    });
    expect(free.textContent).toContain('autoRoutes.footShort.free');

    const byType = render({
      compact: signal(true),
      resolved: signal({
        rule: 'type',
        footTypes: ['wooden', '#3B82F6'],
      } as ResolvedFootRule),
    });
    expect(byType.textContent).toContain('autoRoutes.footRule.wooden');
    expect(byType.textContent).not.toContain('autoRoutes.footOnly.blue');
    expect(
      byType.querySelector('[aria-label="autoRoutes.footOnly.blue"]'),
    ).not.toBeNull();
  });
});
