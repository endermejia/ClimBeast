import { DecimalPipe } from '@angular/common';
import {
  Component,
  computed,
  inject,
  input,
  TemplateRef,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';

import { TuiButton, TuiDialogService, TuiIcon } from '@taiga-ui/core';

import { TranslatePipe } from '@ngx-translate/core';
import { catchError, filter, firstValueFrom, of, switchMap } from 'rxjs';

import { WeatherService } from '../../services/weather.service';

import { WeatherForecastComponent } from '../../components/ui/weather-forecast';

import {
  evaluateDailyClimbingCondition,
  getClimbingConditionStyle,
} from '../../utils';

@Component({
  selector: 'app-meteo-button',
  imports: [
    DecimalPipe,
    TranslatePipe,
    TuiButton,
    TuiIcon,
    WeatherForecastComponent,
  ],
  template: `
    @if (todayWeather(); as today) {
      @let condition = todayCondition();
      <button
        appearance="flat-grayscale"
        size="m"
        tuiButton
        type="button"
        (click.zoneless)="openDialog()"
        [attr.aria-label]="'weather.title' | translate"
      >
        <tui-icon
          [icon]="today.icon"
          class="size-5! shrink-0"
          [class]="condition?.textClass ?? ''"
        />
        {{ today.minTemp | number: '1.0-0' }}° /
        {{ today.maxTemp | number: '1.0-0' }}°
      </button>
    }
    <ng-template #dialogTpl>
      @if (coords(); as c) {
        <app-weather-forecast [coords]="c" />
      }
    </ng-template>
  `,
})
export class MeteoButtonComponent {
  private readonly dialogs = inject(TuiDialogService);
  private readonly weatherService = inject(WeatherService);

  latitude = input<number>();
  longitude = input<number>();

  private readonly dialogTpl = viewChild<TemplateRef<unknown>>('dialogTpl');

  protected readonly coords = computed(() => {
    const lat = this.latitude();
    const lng = this.longitude();
    if (lat == null || lng == null) return null;
    return { lat, lng };
  });

  protected readonly weatherForecast = toSignal(
    toObservable(this.coords).pipe(
      filter((c): c is { lat: number; lng: number } => !!c),
      switchMap((c) => this.weatherService.getForecast(c.lat, c.lng)),
      catchError(() => of(null)),
    ),
  );

  protected readonly todayWeather = computed(() => {
    const days = this.weatherForecast();
    return days?.[0];
  });

  protected readonly todayCondition = computed(() => {
    const today = this.todayWeather();
    if (!today) return null;
    return getClimbingConditionStyle(evaluateDailyClimbingCondition(today));
  });

  protected openDialog(): void {
    const tpl = this.dialogTpl();
    if (!tpl) return;
    void firstValueFrom(this.dialogs.open(tpl, { size: 'l' }), {
      defaultValue: undefined,
    });
  }
}
