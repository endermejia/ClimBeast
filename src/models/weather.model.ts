export interface WeatherForecast {
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_sum: number[];
  };
  hourly: {
    time: string[];
    temperature_2m: number[];
    weather_code: number[];
    precipitation_probability: number[];
    relative_humidity_2m: number[];
    wind_speed_10m: number[];
    wind_direction_10m: number[];
  };
}

export interface WeatherDay {
  date: Date;
  code: number;
  maxTemp: number;
  minTemp: number;
  precipitation: number;
  /** Weighted rainfall (mm) from the 2 preceding days to estimate rock dryness. */
  recentRainMm?: number;
  icon: string;
  hourly?: WeatherHour[];
}

export interface WeatherHour {
  time: Date;
  temp: number;
  code: number;
  icon: string;
  humidity: number;
  precipProb: number;
  windSpeed: number;
  windDir: number;
  windDirIcon: string;
}
