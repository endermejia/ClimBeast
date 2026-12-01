import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { beforeEach, describe, expect, it } from 'vitest';

import { TopoChipComponent } from './topo-chip';

describe('TopoChipComponent', () => {
  let fixture: ComponentFixture<TopoChipComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TopoChipComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(TopoChipComponent);
    fixture.componentRef.setInput('name', 'Placa Principal');
  });

  it('renders regular pill link in default s size with info appearance', () => {
    fixture.componentRef.setInput('link', ['/area', 'a', 'c', 'topo', 1]);
    fixture.detectChanges();

    const anchor = fixture.nativeElement.querySelector(
      'a',
    ) as HTMLAnchorElement;
    expect(anchor).toBeTruthy();
    expect(anchor.getAttribute('href')).toBe('/area/a/c/topo/1');
    expect(anchor.className).toContain('rounded-full');
    expect(anchor.className).toContain('bg-(--tui-status-info-pale)');
    expect(anchor.className).toContain('text-(--tui-text-primary)');
    expect(
      anchor.querySelector('tui-icon[icon="/image/topo.svg"]'),
    ).toBeTruthy();
    expect(anchor.textContent?.trim()).toBe('Placa Principal');
  });

  it('renders compact xs chip with warning appearance and non-link span when link is null', () => {
    fixture.componentRef.setInput('size', 'xs');
    fixture.componentRef.setInput('appearance', 'warning');
    fixture.componentRef.setInput('link', null);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    const span = fixture.nativeElement.querySelector('span') as HTMLSpanElement;
    expect(span.className).toContain('text-[11px]');
    expect(span.className).toContain('rounded-md');
    expect(span.className).toContain('bg-(--tui-status-warning-pale)');
    expect(span.className).toContain('text-(--tui-status-warning)');
  });
});
