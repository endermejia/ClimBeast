import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { TuiScrollbar } from '@taiga-ui/core';
import { TuiFilter } from '@taiga-ui/kit';

import { TranslatePipe } from '@ngx-translate/core';

import { ProjectClimbingKind } from '../../services/filter-state.service';
import { ProfileDataService } from '../../services/profile-data.service';

import { ClimbingKindIconComponent } from '../ui/climbing-kind-icon';

import { ClimbingKinds } from '../../models';

import { UserProfileProjectsListComponent } from './projects/projects-list';

interface ProjectKindOption {
  readonly kind: ProjectClimbingKind;
  readonly labelKey: string;
}

const PROJECT_KIND_OPTIONS: readonly ProjectKindOption[] = [
  { kind: ClimbingKinds.SPORT, labelKey: 'filters.types.sport' },
  { kind: ClimbingKinds.BOULDER, labelKey: 'filters.types.boulder' },
  { kind: ClimbingKinds.MULTIPITCH, labelKey: 'filters.types.multipitch' },
];

const PROJECT_KIND_LABEL_KEYS: Record<string, string> = {
  [ClimbingKinds.SPORT]: 'filters.types.sport',
  [ClimbingKinds.BOULDER]: 'filters.types.boulder',
  [ClimbingKinds.MULTIPITCH]: 'filters.types.multipitch',
};

@Component({
  selector: 'app-user-profile-projects',
  imports: [
    ClimbingKindIconComponent,
    FormsModule,
    TranslatePipe,
    TuiFilter,
    TuiScrollbar,
    UserProfileProjectsListComponent,
  ],
  template: `
    <div
      class="flex flex-col gap-4 w-full lg:h-full min-w-0 lg:min-h-0 lg:overflow-hidden"
    >
      <!-- Climbing Kind Multi-Select Filter -->
      <div class="shrink-0">
        <tui-filter
          size="m"
          [items]="kindItems"
          [content]="climbingKindContent"
          [ngModel]="selectedKinds()"
          (ngModelChange)="selectedKinds.set($event ?? [])"
        />
        <ng-template #climbingKindContent let-kind>
          <span class="inline-flex items-center gap-1.5">
            <app-climbing-kind-icon [kind]="kind" [showHint]="false" />
            <span>{{ kindLabelKeys[kind] | translate }}</span>
          </span>
        </ng-template>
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

  protected readonly kindItems: readonly ProjectClimbingKind[] =
    PROJECT_KIND_OPTIONS.map((o) => o.kind);
  protected readonly kindLabelKeys = PROJECT_KIND_LABEL_KEYS;
  protected readonly profileData = inject(ProfileDataService);
  private readonly destroyRef = inject(DestroyRef);

  readonly selectedKinds = signal<ProjectClimbingKind[]>([]);

  constructor() {
    effect(() => {
      this.profileData.projectsUserId.set(this.userId());
    });

    this.destroyRef.onDestroy(() => {
      this.profileData.projectsUserId.set(null);
    });
  }

  readonly filteredProjects = computed(() => {
    const selected = this.selectedKinds();
    const projects = this.profileData.userProjects();
    if (!selected.length) return projects;
    return projects.filter((project) =>
      selected.includes(project.climbing_kind as ProjectClimbingKind),
    );
  });
}
