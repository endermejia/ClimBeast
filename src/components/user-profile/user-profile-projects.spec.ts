import { Component, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TuiDialogService } from '@taiga-ui/core';
import { provideEventPlugins } from '@taiga-ui/event-plugins';

import { TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ProfileDataService } from '../../services/profile-data.service';

import { FilterDialog } from '../dialogs/filter-dialog';
import { UserProfileProjectsListComponent } from './projects/projects-list';
import { UserProfileProjectsComponent } from './user-profile-projects';

import {
  ClimbingKinds,
  ORDERED_GRADE_VALUES,
  RouteWithExtras,
  VERTICAL_LIFE_GRADES,
} from '../../models';

@Component({
  selector: 'app-user-profile-projects-list',
  template: '',
})
class MockProjectsListComponent {
  projects = input.required<RouteWithExtras[]>();
  loading = input<boolean>(false);
}

describe('UserProfileProjectsComponent', () => {
  let dialogOpenSpy: ReturnType<typeof vi.fn>;
  let projectsUserId: ReturnType<typeof signal<string | null>>;
  let userProjects: ReturnType<typeof signal<RouteWithExtras[]>>;
  let userProjectsLoading: ReturnType<typeof signal<boolean>>;

  const makeProject = (overrides: Partial<RouteWithExtras>): RouteWithExtras =>
    ({
      id: 1,
      crag_id: 10,
      name: 'La Rambla',
      slug: 'la-rambla',
      grade: VERTICAL_LIFE_GRADES.G7a,
      climbing_kind: ClimbingKinds.SPORT,
      height: 30,
      area_name: 'Siurana',
      crag_name: 'El Pati',
      liked: false,
      project: true,
      climbed: false,
      ...overrides,
    }) as RouteWithExtras;

  async function setup(initialProjects: RouteWithExtras[]) {
    dialogOpenSpy = vi.fn();
    projectsUserId = signal<string | null>(null);
    userProjects = signal<RouteWithExtras[]>(initialProjects);
    userProjectsLoading = signal(false);

    await TestBed.configureTestingModule({
      imports: [UserProfileProjectsComponent, TranslateModule.forRoot()],
      providers: [
        provideEventPlugins(),
        {
          provide: ProfileDataService,
          useValue: {
            projectsUserId,
            userProjects,
            userProjectsLoading,
          },
        },
        {
          provide: TuiDialogService,
          useValue: { open: dialogOpenSpy },
        },
      ],
    })
      .overrideComponent(UserProfileProjectsComponent, {
        remove: { imports: [UserProfileProjectsListComponent] },
        add: { imports: [MockProjectsListComponent] },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(UserProfileProjectsComponent);
    fixture.componentRef.setInput('userId', 'user-1');
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it('filters projects by route name, grade, area name, and crag name', async () => {
    const fixture = await setup([
      makeProject({
        id: 1,
        name: 'La Rambla',
        grade: VERTICAL_LIFE_GRADES.G7a,
        area_name: 'Siurana',
        crag_name: 'El Pati',
      }),
      makeProject({
        id: 2,
        name: 'Kharma',
        grade: VERTICAL_LIFE_GRADES.G6b,
        climbing_kind: ClimbingKinds.BOULDER,
        area_name: 'Albarracin',
        crag_name: 'Arrastradero',
      }),
    ]);

    const component = fixture.componentInstance;
    expect(component.filteredProjects().map((p) => p.id)).toEqual([1, 2]);

    component.query.set('rambla');
    expect(component.filteredProjects().map((p) => p.id)).toEqual([1]);

    component.query.set('Albarracin');
    expect(component.filteredProjects().map((p) => p.id)).toEqual([2]);

    component.query.set('El Pati');
    expect(component.filteredProjects().map((p) => p.id)).toEqual([1]);

    component.query.set('6b');
    expect(component.filteredProjects().map((p) => p.id)).toEqual([2]);
  });

  it('opens filter dialog and applies categories and grade range filters', async () => {
    const fixture = await setup([
      makeProject({
        id: 1,
        name: 'Sport 6a',
        grade: VERTICAL_LIFE_GRADES.G6a,
        climbing_kind: ClimbingKinds.SPORT,
      }),
      makeProject({
        id: 2,
        name: 'Boulder 7a',
        grade: VERTICAL_LIFE_GRADES.G7a,
        climbing_kind: ClimbingKinds.BOULDER,
      }),
    ]);

    const component = fixture.componentInstance;
    expect(component.hasActiveFilters()).toBe(false);

    const grade7aIndex = ORDERED_GRADE_VALUES.indexOf('7a');
    dialogOpenSpy.mockReturnValue(
      of({
        categories: [1],
        gradeRange: [grade7aIndex, ORDERED_GRADE_VALUES.length - 1],
      } satisfies FilterDialog),
    );

    const filterBtn = (
      fixture.nativeElement as HTMLElement
    ).querySelector<HTMLButtonElement>('app-filter-button button');
    expect(filterBtn).not.toBeNull();
    filterBtn!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(dialogOpenSpy).toHaveBeenCalledTimes(1);
    const [, options] = dialogOpenSpy.mock.calls[0];
    expect(options.data).toMatchObject({
      showCategories: true,
      showGradeRange: true,
      showShade: false,
      showIndoorOutdoor: false,
    });
    expect(component.hasActiveFilters()).toBe(true);
    expect(component.filteredProjects().map((p) => p.id)).toEqual([2]);
  });
});
