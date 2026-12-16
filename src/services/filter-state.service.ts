import {
  effect,
  inject,
  Injectable,
  signal,
  WritableSignal,
} from '@angular/core';

import { AscentType, ClimbingKinds, ORDERED_GRADE_VALUES } from '../models';

import { STORAGE_KEYS } from '../constants';

import { LocalStorage } from './local-storage';

export type ProjectClimbingKind =
  | typeof ClimbingKinds.SPORT
  | typeof ClimbingKinds.BOULDER
  | typeof ClimbingKinds.MULTIPITCH;

const VALID_PROJECT_CLIMBING_KINDS: readonly ProjectClimbingKind[] = [
  ClimbingKinds.SPORT,
  ClimbingKinds.BOULDER,
  ClimbingKinds.MULTIPITCH,
];

@Injectable({ providedIn: 'root' })
export class FilterStateService {
  private readonly localStorage = inject(LocalStorage);

  // ---- Area List Filters ----
  private readonly areaListGradeRangeKey = STORAGE_KEYS.areaListGradeRange;
  private readonly areaListCategoriesKey = STORAGE_KEYS.areaListCategories;
  private readonly areaListShadeKey = STORAGE_KEYS.areaListShade;
  private readonly areaListShowIndoorKey = STORAGE_KEYS.areaListShowIndoor;
  private readonly areaListShowOutdoorKey = STORAGE_KEYS.areaListShowOutdoor;
  private readonly areaListToposOnlyKey = STORAGE_KEYS.areaListToposOnly;
  private readonly areaListShowClimbedKey = STORAGE_KEYS.areaListShowClimbed;

  areaListGradeRange: WritableSignal<[number, number]> = signal([
    0,
    ORDERED_GRADE_VALUES.length - 1,
  ]);
  areaListCategories: WritableSignal<number[]> = signal([]);
  areaListShade: WritableSignal<
    ('shade_morning' | 'shade_afternoon' | 'shade_all_day' | 'sun_all_day')[]
  > = signal([]);
  areaListShowIndoor: WritableSignal<boolean> = signal(false);
  areaListShowOutdoor: WritableSignal<boolean> = signal(false);
  areaListToposOnly: WritableSignal<boolean> = signal(false);
  areaListShowClimbed: WritableSignal<boolean> = signal(true);

  // ---- Home Feed List Filters ----
  private readonly feedGradeRangeKey = STORAGE_KEYS.feedGradeRange;
  private readonly feedCategoriesKey = STORAGE_KEYS.feedCategories;
  private readonly feedAscentTypesKey = STORAGE_KEYS.feedAscentTypes;
  private readonly feedShowIndoorKey = STORAGE_KEYS.feedShowIndoor;
  private readonly feedShowIndoorLegacyKey = STORAGE_KEYS.feedShowIndoorLegacy;
  private readonly feedShowOutdoorKey = STORAGE_KEYS.feedShowOutdoor;
  private readonly feedShowIndoorAscentsKey =
    STORAGE_KEYS.feedShowIndoorAscents;

  feedGradeRange: WritableSignal<[number, number]> = signal([
    0,
    ORDERED_GRADE_VALUES.length - 1,
  ]);
  feedCategories: WritableSignal<number[]> = signal([]);
  feedAscentTypes: WritableSignal<AscentType[]> = signal([]);
  feedShowIndoor: WritableSignal<boolean> = signal(false);
  feedShowOutdoor: WritableSignal<boolean> = signal(false);
  feedShowIndoorAscents: WritableSignal<boolean> = signal(false);

  // ---- User Profile Ascents (Feed) Filters ----
  private readonly profileAscentsGradeRangeKey =
    STORAGE_KEYS.profileAscentsGradeRange;
  private readonly profileAscentsCategoriesKey =
    STORAGE_KEYS.profileAscentsCategories;
  private readonly profileAscentsTypesKey = STORAGE_KEYS.profileAscentsTypes;
  private readonly profileAscentsShowIndoorKey =
    STORAGE_KEYS.profileAscentsShowIndoor;
  private readonly profileAscentsShowOutdoorKey =
    STORAGE_KEYS.profileAscentsShowOutdoor;

  profileAscentsGradeRange: WritableSignal<[number, number]> = signal([
    0,
    ORDERED_GRADE_VALUES.length - 1,
  ]);
  profileAscentsCategories: WritableSignal<number[]> = signal([]);
  profileAscentsTypes: WritableSignal<AscentType[]> = signal([]);
  profileAscentsShowIndoor: WritableSignal<boolean> = signal(false);
  profileAscentsShowOutdoor: WritableSignal<boolean> = signal(true);

  // ---- Indoor Centers List Filters ----
  private readonly indoorListGradeRangeKey = STORAGE_KEYS.indoorListGradeRange;
  private readonly indoorListToposOnlyKey = STORAGE_KEYS.indoorListToposOnly;

  indoorListGradeRange: WritableSignal<[number, number]> = signal([
    0,
    ORDERED_GRADE_VALUES.length - 1,
  ]);
  indoorListToposOnly: WritableSignal<boolean> = signal(false);

  // ---- Indoor Routes Filters ----
  private readonly indoorRoutesGradeRangeKey =
    STORAGE_KEYS.indoorRoutesGradeRange;
  private readonly indoorRoutesCategoriesKey =
    STORAGE_KEYS.indoorRoutesCategories;
  private readonly indoorRoutesToposOnlyKey =
    STORAGE_KEYS.indoorRoutesToposOnly;
  private readonly indoorRoutesShowClimbedKey =
    STORAGE_KEYS.indoorRoutesShowClimbed;

  indoorRoutesGradeRange: WritableSignal<[number, number]> = signal([
    0,
    ORDERED_GRADE_VALUES.length - 1,
  ]);
  indoorRoutesCategories: WritableSignal<number[]> = signal([]);
  indoorRoutesToposOnly: WritableSignal<boolean> = signal(false);
  indoorRoutesShowClimbed: WritableSignal<boolean> = signal(true);

  // ---- Indoor Topo Filters ----
  private readonly indoorTopoGradeRangeKey = STORAGE_KEYS.indoorTopoGradeRange;
  private readonly indoorTopoMovesRangeKey = STORAGE_KEYS.indoorTopoMovesRange;
  private readonly indoorTopoShowClimbedKey =
    STORAGE_KEYS.indoorTopoShowClimbed;

  indoorTopoGradeRange: WritableSignal<[number, number]> = signal([
    0,
    ORDERED_GRADE_VALUES.length - 2,
  ]);
  indoorTopoMovesRange: WritableSignal<[number, number]> = signal([0, 100]);
  indoorTopoShowClimbed: WritableSignal<boolean> = signal(true);

  // ---- Outdoor Topo Filters ----
  private readonly outdoorTopoGradeRangeKey =
    STORAGE_KEYS.outdoorTopoGradeRange;
  private readonly outdoorTopoHeightRangeKey =
    STORAGE_KEYS.outdoorTopoHeightRange;
  private readonly outdoorTopoShowClimbedKey =
    STORAGE_KEYS.outdoorTopoShowClimbed;

  outdoorTopoGradeRange: WritableSignal<[number, number]> = signal([
    0,
    ORDERED_GRADE_VALUES.length - 2,
  ]);
  outdoorTopoHeightRange: WritableSignal<[number, number]> = signal([0, 1000]);
  outdoorTopoShowClimbed: WritableSignal<boolean> = signal(true);

  // ---- Projects Dialog Filters ----
  private readonly projectsClimbingKindKey = STORAGE_KEYS.projectsClimbingKind;
  projectsClimbingKind: WritableSignal<ProjectClimbingKind> = signal(
    ClimbingKinds.SPORT,
  );

  readonly isOwnProfile = signal<boolean>(true);

  constructor() {
    this.hydrate();

    // Area list persistence
    effect(() => {
      this.localStorage.setItem(
        this.areaListGradeRangeKey,
        JSON.stringify(this.areaListGradeRange()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.areaListCategoriesKey,
        JSON.stringify(this.areaListCategories()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.areaListShadeKey,
        JSON.stringify(this.areaListShade()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.areaListShowIndoorKey,
        String(this.areaListShowIndoor()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.areaListShowOutdoorKey,
        String(this.areaListShowOutdoor()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.areaListToposOnlyKey,
        String(this.areaListToposOnly()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.areaListShowClimbedKey,
        String(this.areaListShowClimbed()),
      );
    });

    // Home feed persistence
    effect(() => {
      this.localStorage.setItem(
        this.feedGradeRangeKey,
        JSON.stringify(this.feedGradeRange()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.feedCategoriesKey,
        JSON.stringify(this.feedCategories()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.feedAscentTypesKey,
        JSON.stringify(this.feedAscentTypes()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.feedShowIndoorKey,
        String(this.feedShowIndoor()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.feedShowOutdoorKey,
        String(this.feedShowOutdoor()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.feedShowIndoorAscentsKey,
        String(this.feedShowIndoorAscents()),
      );
    });

    // Profile ascents persistence (only persisted for own profile)
    effect(() => {
      const gradeRange = this.profileAscentsGradeRange();
      if (!this.isOwnProfile()) return;
      this.localStorage.setItem(
        this.profileAscentsGradeRangeKey,
        JSON.stringify(gradeRange),
      );
    });
    effect(() => {
      const categories = this.profileAscentsCategories();
      if (!this.isOwnProfile()) return;
      this.localStorage.setItem(
        this.profileAscentsCategoriesKey,
        JSON.stringify(categories),
      );
    });
    effect(() => {
      const ascentTypes = this.profileAscentsTypes();
      if (!this.isOwnProfile()) return;
      this.localStorage.setItem(
        this.profileAscentsTypesKey,
        JSON.stringify(ascentTypes),
      );
    });
    effect(() => {
      const showIndoor = this.profileAscentsShowIndoor();
      if (!this.isOwnProfile()) return;
      this.localStorage.setItem(
        this.profileAscentsShowIndoorKey,
        String(showIndoor),
      );
    });
    effect(() => {
      const showOutdoor = this.profileAscentsShowOutdoor();
      if (!this.isOwnProfile()) return;
      this.localStorage.setItem(
        this.profileAscentsShowOutdoorKey,
        String(showOutdoor),
      );
    });

    // Indoor centers list persistence
    effect(() => {
      this.localStorage.setItem(
        this.indoorListGradeRangeKey,
        JSON.stringify(this.indoorListGradeRange()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.indoorListToposOnlyKey,
        String(this.indoorListToposOnly()),
      );
    });

    // Indoor routes persistence
    effect(() => {
      this.localStorage.setItem(
        this.indoorRoutesGradeRangeKey,
        JSON.stringify(this.indoorRoutesGradeRange()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.indoorRoutesCategoriesKey,
        JSON.stringify(this.indoorRoutesCategories()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.indoorRoutesToposOnlyKey,
        String(this.indoorRoutesToposOnly()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.indoorRoutesShowClimbedKey,
        String(this.indoorRoutesShowClimbed()),
      );
    });

    // Indoor topo persistence
    effect(() => {
      this.localStorage.setItem(
        this.indoorTopoGradeRangeKey,
        JSON.stringify(this.indoorTopoGradeRange()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.indoorTopoMovesRangeKey,
        JSON.stringify(this.indoorTopoMovesRange()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.indoorTopoShowClimbedKey,
        String(this.indoorTopoShowClimbed()),
      );
    });

    // Outdoor topo persistence
    effect(() => {
      this.localStorage.setItem(
        this.outdoorTopoGradeRangeKey,
        JSON.stringify(this.outdoorTopoGradeRange()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.outdoorTopoHeightRangeKey,
        JSON.stringify(this.outdoorTopoHeightRange()),
      );
    });
    effect(() => {
      this.localStorage.setItem(
        this.outdoorTopoShowClimbedKey,
        String(this.outdoorTopoShowClimbed()),
      );
    });

    // Projects dialog persistence
    effect(() => {
      this.localStorage.setItem(
        this.projectsClimbingKindKey,
        this.projectsClimbingKind(),
      );
    });
  }

  private hydrate(): void {
    try {
      // Area list
      const rawGradeRange = this.localStorage.getItem(
        this.areaListGradeRangeKey,
      );
      if (rawGradeRange) {
        const parsed = JSON.parse(rawGradeRange);
        if (Array.isArray(parsed) && parsed.length === 2) {
          this.areaListGradeRange.set(parsed as [number, number]);
        }
      }

      const rawCategories = this.localStorage.getItem(
        this.areaListCategoriesKey,
      );
      if (rawCategories) {
        this.areaListCategories.set(JSON.parse(rawCategories));
      }

      const rawShade = this.localStorage.getItem(this.areaListShadeKey);
      if (rawShade) {
        this.areaListShade.set(JSON.parse(rawShade));
      }

      const rawShowIndoor = this.localStorage.getItem(
        this.areaListShowIndoorKey,
      );
      if (rawShowIndoor !== null) {
        this.areaListShowIndoor.set(rawShowIndoor === 'true');
      }

      const rawShowOutdoor = this.localStorage.getItem(
        this.areaListShowOutdoorKey,
      );
      if (rawShowOutdoor !== null) {
        this.areaListShowOutdoor.set(rawShowOutdoor === 'true');
      }

      const rawToposOnly = this.localStorage.getItem(this.areaListToposOnlyKey);
      if (rawToposOnly !== null) {
        this.areaListToposOnly.set(rawToposOnly === 'true');
      }

      const rawAreaListShowClimbed = this.localStorage.getItem(
        this.areaListShowClimbedKey,
      );
      if (rawAreaListShowClimbed !== null) {
        this.areaListShowClimbed.set(rawAreaListShowClimbed === 'true');
      }

      // Home feed
      const rawFeedGradeRange = this.localStorage.getItem(
        this.feedGradeRangeKey,
      );
      if (rawFeedGradeRange) {
        const parsed = JSON.parse(rawFeedGradeRange);
        if (Array.isArray(parsed) && parsed.length === 2) {
          this.feedGradeRange.set(parsed as [number, number]);
        }
      }

      const rawFeedCategories = this.localStorage.getItem(
        this.feedCategoriesKey,
      );
      if (rawFeedCategories) {
        this.feedCategories.set(JSON.parse(rawFeedCategories));
      }

      const rawFeedAscentTypes = this.localStorage.getItem(
        this.feedAscentTypesKey,
      );
      if (rawFeedAscentTypes) {
        this.feedAscentTypes.set(JSON.parse(rawFeedAscentTypes));
      }

      const rawFeedIndoor =
        this.localStorage.getItem(this.feedShowIndoorKey) ??
        this.localStorage.getItem(this.feedShowIndoorLegacyKey);
      if (rawFeedIndoor !== null) {
        this.feedShowIndoor.set(rawFeedIndoor === 'true');
      }

      const rawFeedOutdoor = this.localStorage.getItem(this.feedShowOutdoorKey);
      if (rawFeedOutdoor !== null) {
        this.feedShowOutdoor.set(rawFeedOutdoor === 'true');
      }

      const rawFeedIndoorAscents = this.localStorage.getItem(
        this.feedShowIndoorAscentsKey,
      );
      if (rawFeedIndoorAscents !== null) {
        this.feedShowIndoorAscents.set(rawFeedIndoorAscents === 'true');
      }

      // Indoor centers list
      const rawIndoorListGradeRange = this.localStorage.getItem(
        this.indoorListGradeRangeKey,
      );
      if (rawIndoorListGradeRange) {
        const parsed = JSON.parse(rawIndoorListGradeRange);
        if (Array.isArray(parsed) && parsed.length === 2) {
          this.indoorListGradeRange.set(parsed as [number, number]);
        }
      }

      const rawIndoorListToposOnly = this.localStorage.getItem(
        this.indoorListToposOnlyKey,
      );
      if (rawIndoorListToposOnly !== null) {
        this.indoorListToposOnly.set(rawIndoorListToposOnly === 'true');
      }

      // Indoor routes
      const rawIndoorGradeRange = this.localStorage.getItem(
        this.indoorRoutesGradeRangeKey,
      );
      if (rawIndoorGradeRange) {
        const parsed = JSON.parse(rawIndoorGradeRange);
        if (Array.isArray(parsed) && parsed.length === 2) {
          this.indoorRoutesGradeRange.set(parsed as [number, number]);
        }
      }

      const rawIndoorCategories = this.localStorage.getItem(
        this.indoorRoutesCategoriesKey,
      );
      if (rawIndoorCategories) {
        this.indoorRoutesCategories.set(JSON.parse(rawIndoorCategories));
      }

      const rawIndoorToposOnly = this.localStorage.getItem(
        this.indoorRoutesToposOnlyKey,
      );
      if (rawIndoorToposOnly !== null) {
        this.indoorRoutesToposOnly.set(rawIndoorToposOnly === 'true');
      }

      const rawIndoorRoutesShowClimbed = this.localStorage.getItem(
        this.indoorRoutesShowClimbedKey,
      );
      if (rawIndoorRoutesShowClimbed !== null) {
        this.indoorRoutesShowClimbed.set(rawIndoorRoutesShowClimbed === 'true');
      }

      // Indoor topo
      const rawIndoorTopoGradeRange = this.localStorage.getItem(
        this.indoorTopoGradeRangeKey,
      );
      if (rawIndoorTopoGradeRange) {
        const parsed = JSON.parse(rawIndoorTopoGradeRange);
        if (Array.isArray(parsed) && parsed.length === 2) {
          this.indoorTopoGradeRange.set(parsed as [number, number]);
        }
      }

      const rawIndoorTopoMovesRange = this.localStorage.getItem(
        this.indoorTopoMovesRangeKey,
      );
      if (rawIndoorTopoMovesRange) {
        const parsed = JSON.parse(rawIndoorTopoMovesRange);
        if (Array.isArray(parsed) && parsed.length === 2) {
          this.indoorTopoMovesRange.set(parsed as [number, number]);
        }
      }

      const rawIndoorTopoShowClimbed = this.localStorage.getItem(
        this.indoorTopoShowClimbedKey,
      );
      if (rawIndoorTopoShowClimbed !== null) {
        this.indoorTopoShowClimbed.set(rawIndoorTopoShowClimbed === 'true');
      }

      // Outdoor topo
      const rawOutdoorTopoGradeRange = this.localStorage.getItem(
        this.outdoorTopoGradeRangeKey,
      );
      if (rawOutdoorTopoGradeRange) {
        const parsed = JSON.parse(rawOutdoorTopoGradeRange);
        if (Array.isArray(parsed) && parsed.length === 2) {
          this.outdoorTopoGradeRange.set(parsed as [number, number]);
        }
      }

      const rawOutdoorTopoHeightRange = this.localStorage.getItem(
        this.outdoorTopoHeightRangeKey,
      );
      if (rawOutdoorTopoHeightRange) {
        const parsed = JSON.parse(rawOutdoorTopoHeightRange);
        if (Array.isArray(parsed) && parsed.length === 2) {
          this.outdoorTopoHeightRange.set(parsed as [number, number]);
        }
      }

      const rawOutdoorTopoShowClimbed = this.localStorage.getItem(
        this.outdoorTopoShowClimbedKey,
      );
      if (rawOutdoorTopoShowClimbed !== null) {
        this.outdoorTopoShowClimbed.set(rawOutdoorTopoShowClimbed === 'true');
      }

      const rawProjectsClimbingKind = this.localStorage.getItem(
        this.projectsClimbingKindKey,
      );
      if (
        rawProjectsClimbingKind &&
        VALID_PROJECT_CLIMBING_KINDS.includes(
          rawProjectsClimbingKind as ProjectClimbingKind,
        )
      ) {
        this.projectsClimbingKind.set(
          rawProjectsClimbingKind as ProjectClimbingKind,
        );
      }

      // Profile ascents
      this.hydrateProfileFilters();
    } catch {
      // Silent fail on hydration
    }
  }

  setProfileContext(isOwnProfile: boolean): void {
    if (this.isOwnProfile() && !isOwnProfile) {
      this.saveOwnProfileFilters();
    }
    this.isOwnProfile.set(isOwnProfile);
    if (isOwnProfile) {
      this.hydrateProfileFilters();
    } else {
      this.resetProfileFilters();
    }
  }

  saveOwnProfileFilters(): void {
    try {
      this.localStorage.setItem(
        this.profileAscentsGradeRangeKey,
        JSON.stringify(this.profileAscentsGradeRange()),
      );
      this.localStorage.setItem(
        this.profileAscentsCategoriesKey,
        JSON.stringify(this.profileAscentsCategories()),
      );
      this.localStorage.setItem(
        this.profileAscentsTypesKey,
        JSON.stringify(this.profileAscentsTypes()),
      );
      this.localStorage.setItem(
        this.profileAscentsShowIndoorKey,
        String(this.profileAscentsShowIndoor()),
      );
      this.localStorage.setItem(
        this.profileAscentsShowOutdoorKey,
        String(this.profileAscentsShowOutdoor()),
      );
    } catch {
      // Silent fail on storage error
    }
  }

  hydrateProfileFilters(): void {
    try {
      const rawProfileGradeRange = this.localStorage.getItem(
        this.profileAscentsGradeRangeKey,
      );
      if (rawProfileGradeRange) {
        const parsed = JSON.parse(rawProfileGradeRange);
        if (Array.isArray(parsed) && parsed.length === 2) {
          this.profileAscentsGradeRange.set(parsed as [number, number]);
        } else {
          this.profileAscentsGradeRange.set([
            0,
            ORDERED_GRADE_VALUES.length - 1,
          ]);
        }
      } else {
        this.profileAscentsGradeRange.set([0, ORDERED_GRADE_VALUES.length - 1]);
      }

      const rawProfileCategories = this.localStorage.getItem(
        this.profileAscentsCategoriesKey,
      );
      if (rawProfileCategories) {
        this.profileAscentsCategories.set(JSON.parse(rawProfileCategories));
      } else {
        this.profileAscentsCategories.set([]);
      }

      const rawProfileAscentTypes = this.localStorage.getItem(
        this.profileAscentsTypesKey,
      );
      if (rawProfileAscentTypes) {
        this.profileAscentsTypes.set(JSON.parse(rawProfileAscentTypes));
      } else {
        this.profileAscentsTypes.set([]);
      }

      const rawProfileIndoor = this.localStorage.getItem(
        this.profileAscentsShowIndoorKey,
      );
      if (rawProfileIndoor !== null) {
        this.profileAscentsShowIndoor.set(rawProfileIndoor === 'true');
      } else {
        this.profileAscentsShowIndoor.set(false);
      }

      const rawProfileOutdoor = this.localStorage.getItem(
        this.profileAscentsShowOutdoorKey,
      );
      if (rawProfileOutdoor !== null) {
        this.profileAscentsShowOutdoor.set(rawProfileOutdoor === 'true');
      } else {
        this.profileAscentsShowOutdoor.set(true);
      }

      if (
        !this.profileAscentsShowIndoor() &&
        !this.profileAscentsShowOutdoor()
      ) {
        this.profileAscentsShowOutdoor.set(true);
      }
    } catch {
      this.resetProfileFilters();
    }
  }

  resetProfileFilters(): void {
    this.profileAscentsGradeRange.set([0, ORDERED_GRADE_VALUES.length - 1]);
    this.profileAscentsCategories.set([]);
    this.profileAscentsTypes.set([]);
    this.profileAscentsShowIndoor.set(false);
    this.profileAscentsShowOutdoor.set(true);
  }

  resetIndoorTopoGradeRange(): void {
    this.indoorTopoGradeRange.set([0, ORDERED_GRADE_VALUES.length - 2]);
  }

  resetIndoorTopoMovesRange(): void {
    this.indoorTopoMovesRange.set([0, 100]);
  }

  resetIndoorTopoShowClimbed(): void {
    this.indoorTopoShowClimbed.set(true);
  }

  resetIndoorTopoFilters(): void {
    this.resetIndoorTopoGradeRange();
    this.resetIndoorTopoMovesRange();
    this.resetIndoorTopoShowClimbed();
  }

  resetOutdoorTopoGradeRange(): void {
    this.outdoorTopoGradeRange.set([0, ORDERED_GRADE_VALUES.length - 2]);
  }

  resetOutdoorTopoHeightRange(): void {
    this.outdoorTopoHeightRange.set([0, 1000]);
  }

  resetOutdoorTopoShowClimbed(): void {
    this.outdoorTopoShowClimbed.set(true);
  }

  resetOutdoorTopoFilters(): void {
    this.resetOutdoorTopoGradeRange();
    this.resetOutdoorTopoHeightRange();
    this.resetOutdoorTopoShowClimbed();
  }
}
