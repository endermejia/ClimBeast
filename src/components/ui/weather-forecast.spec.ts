import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { TuiHintDirective } from '@taiga-ui/core';

import { TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LanguageService } from '../../services/language.service';
import { WeatherService } from '../../services/weather.service';

import { WeatherDay, WeatherHour } from '../../models';

import { WeatherForecastComponent } from './weather-forecast';

registerLocaleData(localeEs);

function makeHour(
  hour: number,
  overrides: Partial<WeatherHour> = {},
): WeatherHour {
  return {
    time: new Date(2026, 2, 15, hour, 0, 0),
    temp: 12,
    code: 0,
    icon: '@tui.sun',
    humidity: 45,
    precipProb: 0,
    windSpeed: 10,
    windDir: 0,
    windDirIcon: '@tui.arrow-up',
    ...overrides,
  };
}

function makeFullDay(overrides: Partial<WeatherDay> = {}): WeatherDay {
  const hourly = Array.from({ length: 24 }, (_, h) =>
    makeHour(h, {
      // Make 10:00-12:00 peak ideal, others warmer
      temp: h >= 10 && h <= 12 ? 11 : 21,
      humidity: h >= 10 && h <= 12 ? 40 : 62,
    }),
  );
  return {
    date: new Date(2026, 2, 15),
    code: 0,
    maxTemp: 21,
    minTemp: 8,
    precipitation: 0,
    recentRainMm: 0,
    icon: '@tui.sun',
    hourly,
    ...overrides,
  };
}

describe('WeatherForecastComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WeatherForecastComponent, TranslateModule.forRoot()],
      providers: [
        {
          provide: LanguageService,
          useValue: { selectedLanguage: signal('es') },
        },
        {
          provide: WeatherService,
          useValue: {
            getForecast: vi.fn().mockReturnValue(of([makeFullDay()])),
          },
        },
      ],
    }).compileComponents();
  });

  it('shows only 08:00-20:00 hours (13 slots), renders best 3h window & rock status, and avoids tuiHint on day/hour cards', async () => {
    const fixture = TestBed.createComponent(WeatherForecastComponent);
    fixture.componentRef.setInput('coords', { lat: 38.25, lng: -0.8 });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;

    // Only 08:00..20:00 (13 hourly cards)
    const hourCards = el.querySelectorAll('.hour-item');
    expect(hourCards.length).toBe(13);
    expect(hourCards[0].textContent).toContain('08:00');
    expect(hourCards[12].textContent).toContain('20:00');
    expect(el.textContent).not.toContain('03:00');
    expect(el.textContent).not.toContain('22:00');

    // Best 3h window & dry rock KPI rendered
    expect(el.textContent).toContain('10:00 – 13:00');
    expect(el.textContent).toContain('weather.rockStatus.dry');

    // Day buttons and hour card containers must NOT carry TuiHintDirective
    // (prevents accumulating hints on hover).
    const dayButtons = fixture.debugElement.queryAll(
      By.css('button.min-w-\\[68px\\]'),
    );
    expect(dayButtons.length).toBe(1);
    for (const btn of dayButtons) {
      expect(btn.injector.get(TuiHintDirective, null)).toBeNull();
    }

    const hourDebugEls = fixture.debugElement.queryAll(By.css('.hour-item'));
    for (const card of hourDebugEls) {
      expect(card.injector.get(TuiHintDirective, null)).toBeNull();
    }
  });
});
