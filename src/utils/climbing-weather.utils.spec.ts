import { describe, expect, it } from 'vitest';

import { WeatherDay, WeatherHour } from '../models';

import {
  CLIMBING_CONDITION_SCALE,
  evaluateDailyClimbingCondition,
  evaluateHourlyClimbingCondition,
  evaluateRockDryness,
  findBestClimbingWindow,
  getClimbingConditionStyle,
} from './climbing-weather.utils';

function makeHour(
  hour: number,
  overrides: Partial<WeatherHour> = {},
): WeatherHour {
  const time = new Date(2026, 2, 15, hour, 0, 0);
  return {
    time,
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

describe('climbing-weather.utils', () => {
  it('rates cool, dry, low-humidity, calm hours as ideal (green)', () => {
    expect(
      evaluateHourlyClimbingCondition(
        makeHour(11, {
          temp: 11,
          humidity: 42,
          precipProb: 0,
          windSpeed: 12,
          code: 1,
        }),
      ),
    ).toBe('ideal');
  });

  it('rates mildly warm or slightly humid hours as good (yellow)', () => {
    expect(evaluateHourlyClimbingCondition(makeHour(14, { temp: 20 }))).toBe(
      'good',
    );
    expect(
      evaluateHourlyClimbingCondition(makeHour(10, { humidity: 65 })),
    ).toBe('good');
  });

  it('rates hot, very humid, very windy, or risky drizzle hours as fair (orange)', () => {
    expect(evaluateHourlyClimbingCondition(makeHour(15, { temp: 26 }))).toBe(
      'fair',
    );
    expect(evaluateHourlyClimbingCondition(makeHour(9, { humidity: 80 }))).toBe(
      'fair',
    );
    expect(
      evaluateHourlyClimbingCondition(makeHour(13, { windSpeed: 42 })),
    ).toBe('fair');
    expect(
      evaluateHourlyClimbingCondition(makeHour(13, { precipProb: 40 })),
    ).toBe('fair');
  });

  it('rates rain, freezing, scorching, soaked, or gale conditions as poor (red)', () => {
    expect(
      evaluateHourlyClimbingCondition(
        makeHour(12, { code: 63, precipProb: 80 }),
      ),
    ).toBe('poor');
    expect(evaluateHourlyClimbingCondition(makeHour(15, { temp: 31 }))).toBe(
      'poor',
    );
    expect(evaluateHourlyClimbingCondition(makeHour(8, { temp: -2 }))).toBe(
      'poor',
    );
    expect(
      evaluateHourlyClimbingCondition(makeHour(10, { humidity: 92 })),
    ).toBe('poor');
    expect(
      evaluateHourlyClimbingCondition(makeHour(12, { windSpeed: 60 })),
    ).toBe('poor');
  });

  it('evaluates daily condition from climbing hours (08:00-20:00) and caps heavy rain days as poor', () => {
    const primeDay: WeatherDay = {
      date: new Date(2026, 2, 15),
      code: 1,
      maxTemp: 15,
      minTemp: 4,
      precipitation: 0,
      icon: '@tui.cloud-sun',
      hourly: [
        // Freezing night shouldn't ruin daytime prime conditions
        makeHour(3, { temp: -3 }),
        makeHour(10, { temp: 10, humidity: 45 }),
        makeHour(13, { temp: 14, humidity: 40 }),
        makeHour(17, { temp: 12, humidity: 50 }),
      ],
    };
    expect(evaluateDailyClimbingCondition(primeDay)).toBe('ideal');

    const rainyDay: WeatherDay = {
      ...primeDay,
      precipitation: 8,
    };
    expect(evaluateDailyClimbingCondition(rainyDay)).toBe('poor');
  });

  it('exposes the 4-color scale (emerald, neutral, amber, red)', () => {
    expect(CLIMBING_CONDITION_SCALE.map((s) => s.level)).toEqual([
      'ideal',
      'good',
      'fair',
      'poor',
    ]);
    expect(getClimbingConditionStyle('ideal').dotClass).toContain('emerald');
    expect(getClimbingConditionStyle('good').dotClass).toContain('neutral');
    expect(getClimbingConditionStyle('fair').dotClass).toContain('amber');
    expect(getClimbingConditionStyle('poor').dotClass).toContain('red');
  });

  it('estimates rock dryness from recent 48h rainfall and today precipitation', () => {
    expect(
      evaluateRockDryness({
        precipitation: 0,
        recentRainMm: 0,
        hourly: [makeHour(12, { humidity: 45 })],
      }).level,
    ).toBe('dry');

    expect(
      evaluateRockDryness({
        precipitation: 0,
        recentRainMm: 3,
        hourly: [makeHour(12, { humidity: 55 })],
      }).level,
    ).toBe('damp');

    expect(
      evaluateRockDryness({
        precipitation: 0,
        recentRainMm: 12,
        hourly: [makeHour(12, { humidity: 55 })],
      }).level,
    ).toBe('wet');
  });

  it('finds the best contiguous 3-hour climbing window', () => {
    const hours = [
      makeHour(8, { temp: 4, humidity: 75 }),
      makeHour(9, { temp: 8, humidity: 60 }),
      makeHour(10, { temp: 11, humidity: 42 }),
      makeHour(11, { temp: 12, humidity: 40 }),
      makeHour(12, { temp: 13, humidity: 42 }),
      makeHour(13, { temp: 21, humidity: 55 }),
      makeHour(14, { temp: 25, humidity: 60 }),
    ];

    const window = findBestClimbingWindow(hours);
    expect(window).not.toBeNull();
    expect(window?.startLabel).toBe('10:00');
    expect(window?.endLabel).toBe('13:00');
    expect(window?.level).toBe('ideal');
  });
});
