import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';

import {
  TuiDialogService,
  TuiInput,
  TuiLabel,
  TuiScrollbar,
} from '@taiga-ui/core';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { firstValueFrom } from 'rxjs';

import { ProfileDataService } from '../../services/profile-data.service';

import { FilterDialog, FilterDialogComponent } from '../dialogs/filter-dialog';
import { FilterButtonComponent } from '../ui/filter-button';
import { UserProfileProjectsListComponent } from './projects/projects-list';

import { ORDERED_GRADE_VALUES } from '../../models';

import {
  categoryMatchesRoute,
  gradeMatchesRoute,
  matchesQuery,
  textMatchesRoute,
} from '../../utils';

@Component({
  selector: 'app-user-profile-projects',
  imports: [
    FilterButtonComponent,
    TranslatePipe,
    TuiInput,
    TuiLabel,
    TuiScrollbar,
    UserProfileProjectsListComponent,
  ],
  template: `
    <div
      class="flex flex-col gap-4 w-full lg:h-full min-w-0 lg:min-h-0 lg:overflow-hidden"
    >
      <!-- Search and Filters Bar -->
      <div class="shrink-0 flex items-end gap-2">
        <tui-textfield
          appearance="floating"
          class="grow block min-w-0"
          tuiTextfieldSize="l"
          [tuiTextfieldCleaner]="true"
        >
          <label tuiLabel for="projects-search">{{
            'searchPlaceholder' | translate
          }}</label>
          <input
            tuiInput
            #projectsSearch
            id="projects-search"
            autocomplete="off"
            [value]="query()"
            (input.zoneless)="query.set(projectsSearch.value)"
          />
        </tui-textfield>
        <app-filter-button
          [hasActiveFilters]="hasActiveFilters()"
          (clicked)="openFilters()"
        />
      </div>

      <!-- Projects List -->
      <div
        class="flex flex-col w-full lg:flex-1 min-w-0 lg:min-h-0 lg:overflow-hidden"
      >
        <tui-scrollbar class="w-full lg:flex-1 lg:min-h-0">
          <div class="w-full min-w-0 pr-2">
            <app-user-profile-projects-list
              [projects]="filteredProjects()"
              [loading]="profileData.userProjectsLoading()"
            />
          </div>
        </tui-scrollbar>
      </div>
    </div>
  `,
  host: {
    class: 'block w-full min-w-0 lg:flex lg:flex-col lg:h-full lg:min-h-0',
  },
})
export class UserProfileProjectsComponent {
  userId = input.required<string>();

  protected readonly profileData = inject(ProfileDataService);
  private readonly dialogs = inject(TuiDialogService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly query = signal('');
  readonly selectedCategories = signal<number[]>([]);
  readonly selectedGradeRange = signal<[number, number]>([
    0,
    ORDERED_GRADE_VALUES.length - 1,
  ]);

  readonly hasActiveFilters = computed(() => {
    const [lo, hi] = this.selectedGradeRange();
    const gradeActive = !(lo === 0 && hi === ORDERED_GRADE_VALUES.length - 1);
    return gradeActive || this.selectedCategories().length > 0;
  });

  constructor() {
    effect(() => {
      this.profileData.projectsUserId.set(this.userId());
    });

    this.destroyRef.onDestroy(() => {
      this.profileData.projectsUserId.set(null);
    });
  }

  readonly filteredProjects = computed(() => {
    const query = this.query().trim();
    const [minIdx, maxIdx] = this.selectedGradeRange();
    const categories = this.selectedCategories();
    const projects = this.profileData.userProjects();

    return projects.filter((project) => {
      const textMatch =
        !query ||
        textMatchesRoute(project, query) ||
        matchesQuery(project.area_name, query) ||
        matchesQuery(project.crag_name, query);

      return (
        textMatch &&
        gradeMatchesRoute(project, minIdx, maxIdx) &&
        categoryMatchesRoute(project, categories)
      );
    });
  });

  protected openFilters(): void {
    const data: FilterDialog = {
      categories: this.selectedCategories(),
      gradeRange: this.selectedGradeRange(),
      showCategories: true,
      showGradeRange: true,
      showShade: false,
      showIndoorOutdoor: false,
    };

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
      this.selectedCategories.set(result.categories ?? []);
      if (result.gradeRange) {
        this.selectedGradeRange.set(result.gradeRange);
      }
    });
  }
}
