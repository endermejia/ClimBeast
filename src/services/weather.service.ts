import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

import { map, Observable } from 'rxjs';

import { WeatherDay, WeatherForecast, WeatherHour } from '../models';

@Injectable({
  providedIn: 'root',
})
export class WeatherService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = 'https://api.open-meteo.com/v1/forecast';

  getForecast(lat: number, lng: number): Observable<WeatherDay[]> {
    const params = {
      latitude: lat.toString(),
      longitude: lng.toString(),
      daily:
        'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum',
      hourly:
        'temperature_2m,weather_code,precipitation_probability,relative_humidity_2m,wind_speed_10m,wind_direction_10m',
      timezone: 'auto',
      past_days: '2',
      forecast_days: '7',
    };

    return this.http.get<WeatherForecast>(this.apiUrl, { params }).pipe(
      map((response) => {
        const totalDays = response.daily.time.length;
        const startIdx = Math.max(0, totalDays - 7);
        const days: WeatherDay[] = [];

        for (let index = startIdx; index < totalDays; index++) {
          const time = response.daily.time[index];
          const [year, month, day] = time.split('-').map(Number);
          const date = new Date(year, month - 1, day);
          const dailyCode = response.daily.weather_code[index];

          const prev1 =
            index > 0 ? (response.daily.precipitation_sum[index - 1] ?? 0) : 0;
          const prev2 =
            index > 1 ? (response.daily.precipitation_sum[index - 2] ?? 0) : 0;
          const recentRainMm = prev1 + prev2 * 0.5;

          const dayHours: WeatherHour[] = [];
          response.hourly.time.forEach((hTime, hIdx) => {
            if (hTime.startsWith(time)) {
              dayHours.push({
                time: new Date(hTime),
                temp: response.hourly.temperature_2m[hIdx],
                code: response.hourly.weather_code[hIdx],
                icon: this.getWeatherIcon(response.hourly.weather_code[hIdx]),
                humidity: response.hourly.relative_humidity_2m[hIdx],
                precipProb: response.hourly.precipitation_probability[hIdx],
                windSpeed: response.hourly.wind_speed_10m[hIdx],
                windDir: response.hourly.wind_direction_10m[hIdx],
                windDirIcon: this.getWindDirectionIcon(
                  response.hourly.wind_direction_10m[hIdx],
                ),
              });
            }
          });

          days.push({
            date,
            code: dailyCode,
            maxTemp: response.daily.temperature_2m_max[index],
            minTemp: response.daily.temperature_2m_min[index],
            precipitation: response.daily.precipitation_sum[index] ?? 0,
            recentRainMm,
            icon: this.getWeatherIcon(dailyCode),
            hourly: dayHours,
          });
        }

        return days;
      }),
    );
  }

  private getWindDirectionIcon(degrees: number): string {
    // Wind direction is where the wind is coming from.
    // 0 = North (blowing South), 90 = East (blowing West), etc.
    // We want the arrow to point in the direction the wind is blowing.
    const normalized = (degrees + 180) % 360;

    // Divide into 8 sectors of 45 degrees each
    // 337.5 to 22.5 is North (0)
    if (normalized >= 337.5 || normalized < 22.5) return '@tui.arrow-up';
    if (normalized >= 22.5 && normalized < 67.5) return '@tui.arrow-up-right';
    if (normalized >= 67.5 && normalized < 112.5) return '@tui.arrow-right';
    if (normalized >= 112.5 && normalized < 157.5)
      return '@tui.arrow-down-right';
    if (normalized >= 157.5 && normalized < 202.5) return '@tui.arrow-down';
    if (normalized >= 202.5 && normalized < 247.5)
      return '@tui.arrow-down-left';
    if (normalized >= 247.5 && normalized < 292.5) return '@tui.arrow-left';
    if (normalized >= 292.5 && normalized < 337.5) return '@tui.arrow-up-left';

    return '@tui.arrow-up';
  }

  private getWeatherIcon(code: number): string {
    if (code === 0) return '@tui.sun';
    if (code <= 3) return '@tui.cloud-sun';
    if (code <= 48) return '@tui.cloud-fog';
    if (code <= 57) return '@tui.cloud-drizzle';
    if (code <= 67) return '@tui.cloud-rain';
    if (code <= 77) return '@tui.cloud-snow';
    if (code <= 82) return '@tui.cloud-rain';
    if (code <= 86) return '@tui.cloud-snow';
    if (code <= 99) return '@tui.cloud-lightning';
    return '@tui.sun';
  }
}
