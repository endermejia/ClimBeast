import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { TranslateModule } from '@ngx-translate/core';
import { describe, expect, it, vi } from 'vitest';

import { AuthStateService } from '../../services/auth-state.service';
import { AvatarImageCacheService } from '../../services/avatar-image-cache.service';
import { ScrollService } from '../../services/scroll.service';

import { MenuOptionsButtonComponent } from './menu-options-button';

describe('MenuOptionsButtonComponent', () => {
  async function setup() {
    await TestBed.configureTestingModule({
      imports: [MenuOptionsButtonComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        {
          provide: AvatarImageCacheService,
          useValue: { resolve: vi.fn().mockResolvedValue(null) },
        },
        {
          provide: AuthStateService,
          useValue: {
            isAdmin: signal(false),
            isAreaAdmin: signal(false),
            isIndoorAdmin: signal(false),
            isIndoorRoutesetter: signal(false),
            userProfile: signal(null),
          },
        },
        {
          provide: ScrollService,
          useValue: {
            scrollToTop: vi.fn(),
            scrollToTopSeq: signal(0),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(MenuOptionsButtonComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('closes the menu on document click outside and on Escape key via host bindings', async () => {
    const fixture = await setup();
    const comp = fixture.componentInstance as unknown as {
      open: { (): boolean; set: (v: boolean) => void };
    };
    const hostEl = fixture.nativeElement as HTMLElement;

    comp.open.set(true);
    expect(comp.open()).toBe(true);

    // Click inside host keeps menu open
    hostEl.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(comp.open()).toBe(true);

    // Click outside closes menu
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(comp.open()).toBe(false);

    // Reopen and close with Escape
    comp.open.set(true);
    expect(comp.open()).toBe(true);
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(comp.open()).toBe(false);
  });
});
