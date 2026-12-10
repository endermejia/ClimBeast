import { WeatherDay, WeatherHour } from '../models';

export type ClimbingConditionLevel = 'ideal' | 'good' | 'fair' | 'poor';

export interface ClimbingConditionStyle {
  level: ClimbingConditionLevel;
  labelKey: string;
  dotClass: string;
  barClass: string;
  cardClass: string;
  selectedCardClass: string;
  textClass: string;
}

const LEVEL_SCORE: Record<ClimbingConditionLevel, number> = {
  ideal: 3,
  good: 2,
  fair: 1,
  poor: 0,
};

export const CLIMBING_CONDITION_STYLES: Record<
  ClimbingConditionLevel,
  ClimbingConditionStyle
> = {
  ideal: {
    level: 'ideal',
    labelKey: 'weather.conditions.ideal',
    dotClass: 'bg-emerald-500',
    barClass: 'bg-emerald-500',
    cardClass:
      'bg-emerald-500/8 border-emerald-500/30 opacity-80 hover:opacity-100',
    selectedCardClass:
      'bg-emerald-500/25 border-emerald-500 ring-2 ring-emerald-500/80 shadow-sm',
    textClass: 'text-emerald-600 dark:text-emerald-400',
  },
  good: {
    level: 'good',
    labelKey: 'weather.conditions.good',
    dotClass: 'bg-neutral-400 dark:bg-neutral-500',
    barClass: 'bg-neutral-400/70 dark:bg-neutral-500/70',
    cardClass:
      'bg-(--tui-background-base) border-(--tui-border-normal) opacity-85 hover:opacity-100',
    selectedCardClass:
      'bg-(--tui-background-neutral-1) border-(--tui-text-secondary) ring-2 ring-(--tui-text-tertiary)/60 shadow-sm',
    textClass: 'text-(--tui-text-primary)',
  },
  fair: {
    level: 'fair',
    labelKey: 'weather.conditions.fair',
    dotClass: 'bg-amber-400',
    barClass: 'bg-amber-400',
    cardClass:
      'bg-amber-400/10 border-amber-400/35 opacity-80 hover:opacity-100',
    selectedCardClass:
      'bg-amber-400/25 border-amber-400 ring-2 ring-amber-400/80 shadow-sm',
    textClass: 'text-amber-500 dark:text-amber-400',
  },
  poor: {
    level: 'poor',
    labelKey: 'weather.conditions.poor',
    dotClass: 'bg-red-500',
    barClass: 'bg-red-500',
    cardClass: 'bg-red-500/8 border-red-500/30 opacity-80 hover:opacity-100',
    selectedCardClass:
      'bg-red-500/25 border-red-500 ring-2 ring-red-500/80 shadow-sm',
    textClass: 'text-red-600 dark:text-red-400',
  },
};

export const CLIMBING_CONDITION_SCALE: readonly ClimbingConditionStyle[] = [
  CLIMBING_CONDITION_STYLES.ideal,
  CLIMBING_CONDITION_STYLES.good,
  CLIMBING_CONDITION_STYLES.fair,
  CLIMBING_CONDITION_STYLES.poor,
];

function scoreTemperature(temp: number): ClimbingConditionLevel {
  if (temp >= 6 && temp <= 16) return 'ideal';
  if (temp >= 3 && temp <= 22) return 'good';
  if (temp >= 0 && temp <= 28) return 'fair';
  return 'poor';
}

function scoreHumidity(humidity: number): ClimbingConditionLevel {
  if (humidity <= 55) return 'ideal';
  if (humidity <= 70) return 'good';
  if (humidity <= 85) return 'fair';
  return 'poor';
}

function scorePrecipitation(
  precipProb: number,
  code: number,
): ClimbingConditionLevel {
  // WMO >= 61: rain, snow, showers, thunderstorm
  if (code >= 61 || precipProb > 50) return 'poor';
  // WMO 51-57: drizzle
  if (code >= 51 || precipProb > 25) return 'fair';
  // WMO 45-48: fog
  if (code >= 45 || precipProb > 10) return 'good';
  return 'ideal';
}

function scoreWind(windSpeed: number): ClimbingConditionLevel {
  if (windSpeed <= 25) return 'ideal';
  if (windSpeed <= 35) return 'good';
  if (windSpeed <= 50) return 'fair';
  return 'poor';
}

function minLevel(...levels: ClimbingConditionLevel[]): ClimbingConditionLevel {
  let worst: ClimbingConditionLevel = 'ideal';
  for (const level of levels) {
    if (LEVEL_SCORE[level] < LEVEL_SCORE[worst]) {
      worst = level;
    }
  }
  return worst;
}

function scoreToLevel(avg: number): ClimbingConditionLevel {
  if (avg >= 2.5) return 'ideal';
  if (avg >= 1.75) return 'good';
  if (avg >= 0.75) return 'fair';
  return 'poor';
}

/**
 * Evaluates hourly climbing conditions for fanatic outdoor climbers
 * (prime friction: cool temps 6-16°C, low humidity <= 55%, dry, light breeze).
 */
export function evaluateHourlyClimbingCondition(
  hour: Pick<
    WeatherHour,
    'temp' | 'humidity' | 'precipProb' | 'windSpeed' | 'code'
  >,
): ClimbingConditionLevel {
  return minLevel(
    scoreTemperature(hour.temp),
    scoreHumidity(hour.humidity),
    scorePrecipitation(hour.precipProb, hour.code),
    scoreWind(hour.windSpeed),
  );
}

/**
 * Evaluates daily climbing conditions using daytime climbing hours (08:00–20:00)
 * when available, capped by significant daily rainfall.
 */
export function evaluateDailyClimbingCondition(
  day: Pick<
    WeatherDay,
    'maxTemp' | 'minTemp' | 'precipitation' | 'code' | 'hourly'
  >,
): ClimbingConditionLevel {
  if (day.precipitation >= 5 || day.code >= 95) {
    return 'poor';
  }

  const hourly = day.hourly ?? [];
  const climbingHours = hourly.filter((h) => {
    const hour = h.time.getHours();
    return hour >= 8 && hour <= 20;
  });
  const sample = climbingHours.length > 0 ? climbingHours : hourly;

  let level: ClimbingConditionLevel;
  if (sample.length > 0) {
    const sum = sample.reduce(
      (acc, h) => acc + LEVEL_SCORE[evaluateHourlyClimbingCondition(h)],
      0,
    );
    level = scoreToLevel(sum / sample.length);
  } else {
    const avgTemp = (day.minTemp + day.maxTemp) / 2;
    level = minLevel(
      scoreTemperature(avgTemp),
      scorePrecipitation(day.precipitation > 0 ? 40 : 0, day.code),
    );
  }

  if (day.precipitation >= 2 && LEVEL_SCORE[level] > LEVEL_SCORE.fair) {
    return 'fair';
  }

  return level;
}

export function getClimbingConditionStyle(
  level: ClimbingConditionLevel,
): ClimbingConditionStyle {
  return CLIMBING_CONDITION_STYLES[level];
}
