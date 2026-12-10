import { WeatherDay, WeatherHour } from '../models';

export type ClimbingConditionLevel = 'ideal' | 'good' | 'fair' | 'poor';
export type RockDrynessLevel = 'dry' | 'damp' | 'wet';

export interface ClimbingConditionStyle {
  level: ClimbingConditionLevel;
  labelKey: string;
  dotClass: string;
  barClass: string;
  badgeClass: string;
  textClass: string;
}

export interface RockDrynessStyle {
  level: RockDrynessLevel;
  labelKey: string;
  textClass: string;
  dotClass: string;
}

export interface ClimbingWindow {
  startIdx: number;
  endIdx: number;
  startLabel: string;
  endLabel: string;
  avgTemp: number;
  avgHumidity: number;
  avgWind: number;
  windDirIcon: string;
  level: ClimbingConditionLevel;
  condition: ClimbingConditionStyle;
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
    badgeClass:
      'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
    textClass: 'text-emerald-600 dark:text-emerald-400',
  },
  good: {
    level: 'good',
    labelKey: 'weather.conditions.good',
    dotClass: 'bg-neutral-400 dark:bg-neutral-500',
    barClass: 'bg-neutral-400/75 dark:bg-neutral-500/75',
    badgeClass:
      'bg-(--tui-background-neutral-1) text-(--tui-text-secondary) border-(--tui-border-normal)',
    textClass: 'text-(--tui-text-primary)',
  },
  fair: {
    level: 'fair',
    labelKey: 'weather.conditions.fair',
    dotClass: 'bg-amber-400',
    barClass: 'bg-amber-400',
    badgeClass:
      'bg-amber-400/15 text-amber-700 dark:text-amber-400 border-amber-400/35',
    textClass: 'text-amber-500 dark:text-amber-400',
  },
  poor: {
    level: 'poor',
    labelKey: 'weather.conditions.poor',
    dotClass: 'bg-red-500',
    barClass: 'bg-red-500',
    badgeClass:
      'bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30',
    textClass: 'text-red-600 dark:text-red-400',
  },
};

export const ROCK_DRYNESS_STYLES: Record<RockDrynessLevel, RockDrynessStyle> = {
  dry: {
    level: 'dry',
    labelKey: 'weather.rockStatus.dry',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    dotClass: 'bg-emerald-500',
  },
  damp: {
    level: 'damp',
    labelKey: 'weather.rockStatus.damp',
    textClass: 'text-amber-600 dark:text-amber-400',
    dotClass: 'bg-amber-400',
  },
  wet: {
    level: 'wet',
    labelKey: 'weather.rockStatus.wet',
    textClass: 'text-red-600 dark:text-red-400',
    dotClass: 'bg-red-500',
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
 * Continuous 0..100 score for tie-breaking between hours of the same level
 * when selecting the best 3-hour climbing window (peak friction around 11°C,
 * low humidity, dry, light breeze ~8 km/h).
 */
function fineHourlyScore(
  hour: Pick<
    WeatherHour,
    'temp' | 'humidity' | 'precipProb' | 'windSpeed' | 'code'
  >,
): number {
  const level = evaluateHourlyClimbingCondition(hour);
  const base = LEVEL_SCORE[level] * 25;
  const tempPenalty = Math.min(12, Math.abs(hour.temp - 11) * 0.8);
  const humPenalty = Math.min(8, Math.max(0, hour.humidity - 35) * 0.15);
  const rainPenalty = Math.min(10, hour.precipProb * 0.2);
  const windPenalty = Math.min(5, Math.max(0, hour.windSpeed - 12) * 0.15);
  return Math.max(
    0,
    base + 25 - tempPenalty - humPenalty - rainPenalty - windPenalty,
  );
}

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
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

/**
 * Estimates rock dryness from today's precipitation, weighted rainfall over the
 * preceding 48 hours (`recentRainMm`), and average daytime humidity.
 */
export function evaluateRockDryness(
  day: Pick<WeatherDay, 'precipitation' | 'recentRainMm' | 'hourly'>,
): RockDrynessStyle {
  const todayRain = day.precipitation ?? 0;
  const recentRain = day.recentRainMm ?? 0;

  const daytime = (day.hourly ?? []).filter((h) => {
    const hr = h.time.getHours();
    return hr >= 8 && hr <= 20;
  });
  const avgHumidity =
    daytime.length > 0
      ? daytime.reduce((sum, h) => sum + h.humidity, 0) / daytime.length
      : 55;

  if (
    todayRain >= 3 ||
    recentRain >= 10 ||
    (recentRain >= 5 && avgHumidity >= 75)
  ) {
    return ROCK_DRYNESS_STYLES.wet;
  }

  if (
    todayRain >= 0.5 ||
    recentRain >= 2 ||
    (recentRain >= 1 && avgHumidity >= 70)
  ) {
    return ROCK_DRYNESS_STYLES.damp;
  }

  return ROCK_DRYNESS_STYLES.dry;
}

/**
 * Finds the best contiguous 3-hour climbing window within the provided hours
 * (typically 08:00–20:00).
 */
export function findBestClimbingWindow(
  hours: readonly WeatherHour[],
): ClimbingWindow | null {
  if (hours.length === 0) return null;

  const windowSize = Math.min(3, hours.length);
  let bestStart = 0;
  let bestScore = -1;

  for (let i = 0; i <= hours.length - windowSize; i++) {
    let sum = 0;
    for (let j = i; j < i + windowSize; j++) {
      sum += fineHourlyScore(hours[j]);
    }
    const avg = sum / windowSize;
    if (avg > bestScore) {
      bestScore = avg;
      bestStart = i;
    }
  }

  const endIdx = bestStart + windowSize - 1;
  const slice = hours.slice(bestStart, endIdx + 1);
  const avgTemp = slice.reduce((sum, h) => sum + h.temp, 0) / slice.length;
  const avgHumidity =
    slice.reduce((sum, h) => sum + h.humidity, 0) / slice.length;
  const avgWind = slice.reduce((sum, h) => sum + h.windSpeed, 0) / slice.length;
  const avgLevelScore =
    slice.reduce(
      (sum, h) => sum + LEVEL_SCORE[evaluateHourlyClimbingCondition(h)],
      0,
    ) / slice.length;
  const level = scoreToLevel(avgLevelScore);
  const mid = slice[Math.floor(slice.length / 2)];

  return {
    startIdx: bestStart,
    endIdx,
    startLabel: formatHour(slice[0].time.getHours()),
    endLabel: formatHour((slice[slice.length - 1].time.getHours() + 1) % 24),
    avgTemp,
    avgHumidity,
    avgWind,
    windDirIcon: mid.windDirIcon,
    level,
    condition: CLIMBING_CONDITION_STYLES[level],
  };
}

export function getClimbingConditionStyle(
  level: ClimbingConditionLevel,
): ClimbingConditionStyle {
  return CLIMBING_CONDITION_STYLES[level];
}
