import { PLATFORM_ID, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TuiDialogService } from '@taiga-ui/core';
import { provideEventPlugins } from '@taiga-ui/event-plugins';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { AscentsService } from '../../services/ascents.service';
import { IndoorService } from '../../services/indoor.service';
import { RoutesService } from '../../services/routes.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { UnsavedChangesService } from '../../services/unsaved-changes.service';

import { AscentTypes, RouteAscentWithExtras } from '../../models';

import { IS_BROWSER } from '../../app/is-browser';
import { MockSupabaseService } from '../../testing/mock-supabase.service';
import AscentFormComponent from './ascent-form';

interface AscentFormInternals {
  isAttemptsDisabled: () => boolean;
  minAttempts: () => number;
  attemptsErrorKey: () => string | null;
  priorAttemptCount: () => number;
}

describe('AscentFormComponent - Attempts validation & prior attempts', () => {
  let fixture: ComponentFixture<AscentFormComponent>;
  let component: AscentFormComponent;
  let internals: AscentFormInternals;
  let getUserRouteAttemptCount: ReturnType<typeof vi.fn>;
  let confirmMock: ReturnType<typeof vi.fn>;

  async function setup(
    priorAttempts = 0,
    existingAscent?: RouteAscentWithExtras,
  ) {
    getUserRouteAttemptCount = vi.fn().mockResolvedValue(priorAttempts);
    confirmMock = vi.fn().mockResolvedValue(true);
    const mockSupabase = new MockSupabaseService();
    mockSupabase.setSession({
      access_token: 'tok',
      refresh_token: 'ref',
      expires_in: 3600,
      expires_at: Date.now() + 3600000,
      token_type: 'bearer',
      user: { id: 'user-1', email: 'test@test.com' } as never,
    });

    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [AscentFormComponent, TranslateModule.forRoot()],
      providers: [
        provideEventPlugins(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        {
          provide: AscentsService,
          useValue: {
            ascentInfo: signal({
              os: {
                icon: '@tui.eye',
                background: 'green',
                backgroundSubtle: 'lightgreen',
              },
              f: {
                icon: '@tui.zap',
                background: 'orange',
                backgroundSubtle: 'wheat',
              },
              rp: {
                icon: '@tui.circle',
                background: 'red',
                backgroundSubtle: 'pink',
              },
              attempt: {
                icon: '@tui.circle-dashed',
                background: 'gray',
                backgroundSubtle: 'lightgray',
              },
              default: {
                icon: '@tui.circle',
                background: 'gray',
                backgroundSubtle: 'lightgray',
              },
            }),
            getUserRouteAttemptCount,
            create: vi.fn(),
            update: vi.fn(),
            delete: vi.fn(),
            uploadPhoto: vi.fn(),
            deletePhoto: vi.fn(),
          },
        },
        {
          provide: SupabaseService,
          useValue: mockSupabase,
        },
        {
          provide: RoutesService,
          useValue: { removeRouteProject: vi.fn() },
        },
        {
          provide: IndoorService,
          useValue: {
            createRouteAscent: vi.fn(),
            updateRouteAscent: vi.fn(),
            deleteRouteAscent: vi.fn(),
            uploadPhoto: vi.fn(),
            deletePhoto: vi.fn(),
          },
        },
        {
          provide: AppDialogsService,
          useValue: { confirm: confirmMock },
        },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn() },
        },
        {
          provide: TuiDialogService,
          useValue: { open: vi.fn() },
        },
        {
          provide: UnsavedChangesService,
          useValue: {
            register: vi.fn().mockReturnValue({
              markClean: vi.fn(),
              confirmIfDirty: vi.fn().mockResolvedValue(true),
            }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AscentFormComponent);
    component = fixture.componentInstance;
    internals = component as unknown as AscentFormInternals;
    fixture.componentRef.setInput('routeId', 42);
    if (existingAscent) {
      fixture.componentRef.setInput('ascentData', existingAscent);
    }
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await setup(0);
  });

  it('sets attempts to 1 and disables counter for Flash and Onsight', () => {
    component.setType(AscentTypes.OS);
    fixture.detectChanges();

    expect(component.model().attempts).toBe(1);
    expect(internals.isAttemptsDisabled()).toBe(true);
    expect(internals.minAttempts()).toBe(1);
    expect(component.ascentForm.attempts().invalid()).toBe(false);

    // Ignored while disabled
    component.onAttemptsChange(5);
    expect(component.model().attempts).toBe(1);

    component.setType(AscentTypes.F);
    fixture.detectChanges();

    expect(component.model().attempts).toBe(1);
    expect(internals.isAttemptsDisabled()).toBe(true);

    // Switching from Flash (1) to RP sets attempts to the minimum (2)
    component.setType(AscentTypes.RP);
    fixture.detectChanges();

    expect(component.model().attempts).toBe(2);
    expect(internals.isAttemptsDisabled()).toBe(false);
  });

  it('allows null for RP, but requires minimum 2 when a number is entered', () => {
    expect(component.model().type).toBe(AscentTypes.RP);
    expect(component.model().attempts).toBeNull();
    expect(internals.isAttemptsDisabled()).toBe(false);
    expect(internals.minAttempts()).toBe(2);
    expect(component.ascentForm.attempts().invalid()).toBe(false);

    component.onAttemptsChange(1);
    fixture.detectChanges();
    expect(component.ascentForm.attempts().invalid()).toBe(true);
    expect(internals.attemptsErrorKey()).toBe('errors.minValue');

    const submitBtn = fixture.nativeElement.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    component.onAttemptsChange(2);
    fixture.detectChanges();
    expect(component.ascentForm.attempts().invalid()).toBe(false);
    expect(internals.attemptsErrorKey()).toBeNull();
    expect(submitBtn.disabled).toBe(false);
  });

  it('requires attempts >= 1 and disallows null for ATTEMPT type', async () => {
    component.setType(AscentTypes.ATTEMPT);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.model().type).toBe(AscentTypes.ATTEMPT);
    expect(component.model().attempts).toBe(1);
    expect(internals.isAttemptsDisabled()).toBe(false);
    expect(internals.minAttempts()).toBe(1);
    expect(component.ascentForm.attempts().invalid()).toBe(false);

    component.onAttemptsChange(null);
    fixture.detectChanges();
    expect(component.ascentForm.attempts().invalid()).toBe(true);
    expect(internals.attemptsErrorKey()).toBe('errors.required');

    const submitBtn = fixture.nativeElement.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    component.onAttemptsChange(0);
    fixture.detectChanges();
    expect(component.ascentForm.attempts().invalid()).toBe(true);
    expect(internals.attemptsErrorKey()).toBe('errors.minValue');

    component.onAttemptsChange(1);
    fixture.detectChanges();
    expect(component.ascentForm.attempts().invalid()).toBe(false);
    expect(submitBtn.disabled).toBe(false);
  });

  it('adds prior attempt count + 1 to minimum and default attempts for RP when logging a route with existing attempts', async () => {
    await setup(3);

    expect(getUserRouteAttemptCount).toHaveBeenCalledWith(42, 'user-1', false);
    expect(internals.priorAttemptCount()).toBe(3);
    expect(internals.minAttempts()).toBe(4);

    // Defaults to prior(3) + 1 = 4 automatically
    expect(component.model().attempts).toBe(4);
    expect(component.ascentForm.attempts().invalid()).toBe(false);

    // RP still allows clearing to null manually
    component.onAttemptsChange(null);
    fixture.detectChanges();
    expect(component.model().attempts).toBeNull();
    expect(component.ascentForm.attempts().invalid()).toBe(false);

    // 3 is below prior(3) + 1 = 4
    component.onAttemptsChange(3);
    fixture.detectChanges();
    expect(component.ascentForm.attempts().invalid()).toBe(true);
    expect(internals.attemptsErrorKey()).toBe('errors.minValue');

    // 4 is valid
    component.onAttemptsChange(4);
    fixture.detectChanges();
    expect(component.ascentForm.attempts().invalid()).toBe(false);

    // Rapidly toggling RP <-> Flash <-> OS keeps attempts and disabled state in sync
    for (let i = 0; i < 4; i++) {
      component.setType(AscentTypes.F);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const inputEl = fixture.nativeElement.querySelector(
        'app-counter input',
      ) as HTMLInputElement;
      expect(component.model().attempts).toBe(1);
      expect(internals.isAttemptsDisabled()).toBe(true);
      expect(inputEl.disabled).toBe(true);
      expect(inputEl.value).toBe('1');

      component.setType(AscentTypes.RP);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(component.model().attempts).toBe(4);
      expect(internals.isAttemptsDisabled()).toBe(false);
      expect(inputEl.disabled).toBe(false);
      expect(inputEl.value).toBe('4');
    }
  });

  it('does not query prior attempts when editing an existing ascent', async () => {
    await setup(5, {
      id: 99,
      route_id: 42,
      user_id: 'user-1',
      type: AscentTypes.RP,
      date: '2026-12-10',
      attempts: 2,
    } as RouteAscentWithExtras);

    expect(getUserRouteAttemptCount).not.toHaveBeenCalled();
    expect(internals.minAttempts()).toBe(2);
    expect(component.ascentForm.attempts().invalid()).toBe(false);
  });
});
