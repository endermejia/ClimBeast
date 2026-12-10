import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { TuiDialogService, TuiHintDirective } from '@taiga-ui/core';

import { TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WeatherService } from '../../services/weather.service';

import { WeatherDay } from '../../models';

import { MeteoButtonComponent } from './meteo-button';

describe('MeteoButtonComponent', () => {
  const idealDay: WeatherDay = {
    date: new Date(2026, 2, 15),
    code: 0,
    maxTemp: 14,
    minTemp: 8,
    precipitation: 0,
    recentRainMm: 0,
    icon: '@tui.sun',
    hourly: [
      {
        time: new Date(2026, 2, 15, 11, 0, 0),
        temp: 12,
        code: 0,
        icon: '@tui.sun',
        humidity: 42,
        precipProb: 0,
        windSpeed: 10,
        windDir: 0,
        windDirIcon: '@tui.arrow-up',
      },
    ],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MeteoButtonComponent, TranslateModule.forRoot()],
      providers: [
        {
          provide: TuiDialogService,
          useValue: { open: vi.fn().mockReturnValue(of(undefined)) },
        },
        {
          provide: WeatherService,
          useValue: {
            getForecast: vi.fn().mockReturnValue(of([idealDay])),
          },
        },
      ],
    }).compileComponents();
  });

  it('keeps flat-grayscale appearance on the button, applies condition color only to the icon, and has no hint on the button', async () => {
    const fixture = TestBed.createComponent(MeteoButtonComponent);
    fixture.componentRef.setInput('latitude', 38.25);
    fixture.componentRef.setInput('longitude', -0.8);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const buttonDe = fixture.debugElement.query(By.css('button'));
    expect(buttonDe).not.toBeNull();
    const buttonEl = buttonDe.nativeElement as HTMLButtonElement;
    expect(buttonEl.getAttribute('appearance')).toBe('flat-grayscale');
    expect(buttonEl.className).not.toContain('bg-emerald');
    expect(buttonDe.injector.get(TuiHintDirective, null)).toBeNull();

    const iconEl = buttonEl.querySelector('tui-icon') as HTMLElement | null;
    expect(iconEl).not.toBeNull();
    expect(iconEl?.className).toContain('text-emerald-600');
  });
});
