import { PLATFORM_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it } from 'vitest';

import { SupabaseService } from '../../services/supabase.service';

import { IS_BROWSER } from '../../app/is-browser';
import { MockSupabaseService } from '../../testing/mock-supabase.service';
import { RouteMetaLinksComponent } from './route-meta-links';

describe('RouteMetaLinksComponent', () => {
  let fixture: ComponentFixture<RouteMetaLinksComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RouteMetaLinksComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        { provide: SupabaseService, useClass: MockSupabaseService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RouteMetaLinksComponent);
  });

  it('hides host when equippers is empty', () => {
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    expect(hostEl.classList.contains('hidden')).toBe(true);
    expect(hostEl.querySelectorAll('a')).toHaveLength(0);
    expect(hostEl.textContent?.trim()).toBe('');
  });

  it('renders equippers with and without avatars linking to /equipper/:id', () => {
    fixture.componentRef.setInput('equippers', [
      { id: 1, name: 'Ana', avatar: 'avatars/ana.jpg' },
      { id: 2, name: 'Luis', avatar: null },
    ]);
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    expect(hostEl.classList.contains('hidden')).toBe(false);
    expect(hostEl.textContent).toContain('equippers');

    const links = Array.from(
      hostEl.querySelectorAll('a'),
    ) as HTMLAnchorElement[];
    expect(links).toHaveLength(2);
    expect(links[0].getAttribute('href')).toBe('/equipper/1');
    expect(links[0].textContent).toContain('Ana');
    expect(links[0].querySelector('img')).not.toBeNull();
    expect(links[0].querySelector('img')?.getAttribute('alt')).toBe('Ana');

    expect(links[1].getAttribute('href')).toBe('/equipper/2');
    expect(links[1].textContent).toContain('Luis');
    expect(links[1].querySelector('img')).toBeNull();
  });

  it('renders the creator link together with the route creation date', () => {
    fixture.componentRef.setInput('creator', {
      id: 'user-1',
      name: 'Ana',
      avatar: null,
    });
    fixture.componentRef.setInput('createdAt', '2026-03-15T12:00:00Z');
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    expect(hostEl.classList.contains('hidden')).toBe(false);
    const creatorLink = hostEl.querySelector(
      'a[href="/profile/user-1"]',
    ) as HTMLAnchorElement | null;
    expect(creatorLink).not.toBeNull();
    expect(creatorLink?.textContent).toContain('Ana');
    expect(hostEl.textContent).toContain('15/03/2026');
  });
});
