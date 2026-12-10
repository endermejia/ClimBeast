import { inject, Injectable } from '@angular/core';

import { TuiDialogService } from '@taiga-ui/core';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';

import { TranslateService } from '@ngx-translate/core';

import { firstValueFrom } from 'rxjs';

import {
  FilterDialog,
  FilterDialogComponent,
} from '../components/dialogs/filter-dialog';

import { ORDERED_GRADE_VALUES } from '../models';

import { clamp } from '../utils';

import { FilterStateService } from './filter-state.service';

@Injectable({ providedIn: 'root' })
export class FiltersService {
  private readonly dialogs = inject(TuiDialogService);
  private readonly translate = inject(TranslateService);
  private readonly filterState = inject(FilterStateService);

  openFilters(
    options: {
      showShade?: boolean;
      showCategories?: boolean;
      showGradeRange?: boolean;
      showIndoorOutdoor?: boolean;
      showToposOnly?: boolean;
      showClimbed?: boolean;
    } = {},
  ): void {
    const data: FilterDialog = {
      categories: this.filterState.areaListCategories(),
      gradeRange: this.filterState.areaListGradeRange(),
      selectedShade: this.filterState.areaListShade(),
      indoor: this.filterState.areaListShowIndoor(),
      outdoor: this.filterState.areaListShowOutdoor(),
      toposOnly: this.filterState.areaListToposOnly(),
      showCategories: options.showCategories ?? true,
      showShade: options.showShade ?? true,
      showGradeRange: options.showGradeRange ?? true,
      showIndoorOutdoor: options.showIndoorOutdoor ?? false,
      showToposOnly: options.showToposOnly ?? false,
      showClimbed: options.showClimbed ?? false,
      showClimbedValue: this.filterState.areaListShowClimbed(),
    };

    this.openFilterDialog(data, (result, gradeRange) => {
      this.filterState.areaListGradeRange.set(gradeRange);
      this.filterState.areaListCategories.set(result.categories ?? []);
      this.filterState.areaListShade.set(result.selectedShade ?? []);

      if (result.indoor !== undefined) {
        this.filterState.areaListShowIndoor.set(result.indoor);
      }
      if (result.outdoor !== undefined) {
        this.filterState.areaListShowOutdoor.set(result.outdoor);
      }
      if (result.toposOnly !== undefined) {
        this.filterState.areaListToposOnly.set(result.toposOnly);
      }
      if (options.showClimbed && result.showClimbedValue !== undefined) {
        this.filterState.areaListShowClimbed.set(result.showClimbedValue);
      }
    });
  }

  openIndoorListFilters(): void {
    const data: FilterDialog = {
      categories: [],
      gradeRange: this.filterState.indoorListGradeRange(),
      toposOnly: this.filterState.indoorListToposOnly(),
      showCategories: false,
      showShade: false,
      showGradeRange: true,
      showIndoorOutdoor: false,
      showToposOnly: true,
    };

    this.openFilterDialog(data, (result, gradeRange) => {
      this.filterState.indoorListGradeRange.set(gradeRange);

      if (result.toposOnly !== undefined) {
        this.filterState.indoorListToposOnly.set(result.toposOnly);
      }
    });
  }

  openIndoorRouteFilters(): void {
    const data: FilterDialog = {
      categories: this.filterState.indoorRoutesCategories(),
      gradeRange: this.filterState.indoorRoutesGradeRange(),
      toposOnly: this.filterState.indoorRoutesToposOnly(),
      showCategories: true,
      showShade: false,
      showGradeRange: true,
      showIndoorOutdoor: false,
      showToposOnly: true,
      showClimbed: true,
      showClimbedValue: this.filterState.indoorRoutesShowClimbed(),
    };

    this.openFilterDialog(data, (result, gradeRange) => {
      this.filterState.indoorRoutesGradeRange.set(gradeRange);
      this.filterState.indoorRoutesCategories.set(result.categories ?? []);

      if (result.toposOnly !== undefined) {
        this.filterState.indoorRoutesToposOnly.set(result.toposOnly);
      }
      if (result.showClimbedValue !== undefined) {
        this.filterState.indoorRoutesShowClimbed.set(result.showClimbedValue);
      }
    });
  }

  private openFilterDialog(
    data: FilterDialog,
    onResult: (result: FilterDialog, gradeRange: [number, number]) => void,
  ): void {
    void firstValueFrom(
      this.dialogs.open<FilterDialog>(
        new PolymorpheusComponent(FilterDialogComponent),
        {
          label: this.translate.instant('filters'),
          size: 'l',
          data,
          dismissible: false,
        },
      ),
      { defaultValue: null },
    ).then((result) => {
      if (!result) return;
      onResult(result, this.clampGradeRange(result.gradeRange));
    });
  }

  private clampGradeRange(range?: [number, number]): [number, number] {
    const maxIndex = ORDERED_GRADE_VALUES.length - 1;
    const [a, b] = range ?? [0, maxIndex];
    const lo = clamp(Math.round(a), 0, maxIndex);
    const hi = clamp(Math.round(b), 0, maxIndex);
    return [Math.min(lo, hi), Math.max(lo, hi)];
  }
}
