# Coding Conventions

## Import Ordering (enforced by `scripts/check-imports.mjs`)

Imports must be grouped in this exact order, separated by blank lines:

1. **Angular framework** — `@angular/*`
2. **Taiga UI** — `@taiga-ui/*`
3. **Third-party** — `@ngx-translate`, `@supabase`, `rxjs`, `@ng-web-apis`, etc.
4. **Local services** — `../../services/*`
5. **Local components** — `../../components/*`
6. **Local models** — `../../models`
7. **Local pipes, utils, constants** — `../../pipes`, `../../utils`, `../../constants`

Within each group: alphabetically by import path.

## Barrel Files

- `models/`, `utils/`, `pipes/`, `constants/`: use barrel imports (`from '../../models'`)
- `components/`, `services/`: use **direct file imports** (no barrel files)

## Pre-commit Requirements

Before committing/pushing, ensure ALL of the following pass:

1. `bun run typecheck` (`ngc --noEmit -p tsconfig.app.json`) — Full Angular TypeScript + template compilation (enforced by `.husky/pre-push`; never rely on `tsc --noEmit` alone because it skips Angular templates)
2. `npm run build` — Compiles without errors (when Node is available)
3. `npm run lint` — ESLint passes
4. `npm run check:imports` — Import ordering correct
5. `bun run check:buttons` — Taiga button appearance rules pass
6. `npm test` — Tests pass
7. `npm run format` — Prettier formatting

## Component & Reactivity Conventions

- Selector prefix: `app-` (kebab-case)
- Standalone components
- OnPush change detection is default (no need to specify `changeDetection: ChangeDetectionStrategy.OnPush`)
- **100% Zoneless (No `NgZone`)** — The application runs with zoneless change detection (`provideZonelessChangeDetection()`) and `zone.js` is not loaded in browser polyfills. **Do NOT inject `NgZone` or use `ngZone.runOutsideAngular()` / `ngZone.run()`**. Native asynchronous browser APIs (`requestAnimationFrame`, `setTimeout`, DOM event listeners) are unpatched and do not trigger change detection. Reactivity and view updates must be driven exclusively via Angular Signals.
- **No `subscribe()` in the app** — code must be reactive. Use Angular signals (`signal()`, `computed()`, `resource()`), `toSignal()`, `effect()`, async pipes, or `firstValueFrom()` for single promise conversions. Never use manual `.subscribe()` subscriptions.
- **No redundant boolean comparisons (`=== true`, `=== false`, `!== true`, `!== false`)** — do not compare boolean or nullable boolean values explicitly against `true` or `false` (`if (flag === true)`, `value !== false`, etc.). Use direct truthiness/negation (`if (flag)`, `!flag`, `!!value`) instead. Only use strict `=== true` / `=== false` when narrowing `unknown` or a union with non-boolean truthy/falsy types (e.g. `boolean | Observable<boolean>`, `boolean | object`, or `boolean | undefined` where `false` must be distinguished from `undefined`).
- `inject()` for dependency injection

## Buttons — Taiga `appearance` Only, No Tailwind Style Overrides (enforced by `scripts/check-buttons.mjs`)

All action buttons across the app must use Taiga UI (`tuiButton` or `tuiIconButton`) and be styled exclusively through Taiga's `appearance` (plus `tuiAppearanceMode="checked"` for solid status colors such as `positive`, `warning`, `negative`, `info`, `neutral`) and `size` (`xs` | `s` | `m` | `l`).

Rules:

- **Do NOT add Tailwind visual/style classes to `tuiButton` or `tuiIconButton`.** Never override Taiga's native button appearance with `rounded-*` (`rounded-full!`, `rounded-xl!`), `bg-*`, `text-*`, `border-*`, `ring-*`, `shadow-*`, `opacity-*`, `hover:*`, `active:*`, `focus:*`, `group-hover:*`, `p-*`/`px-*`/`py-*`, `h-*`, `font-*`, `transition-*`, `no-underline`, or inline `[style.background]` / `[style.color]` / `[style.border]` bindings.
- **Pick the right Taiga `appearance` instead:** e.g. `primary`, `secondary`, `flat`, `flat-grayscale`, `flat-destructive`, `secondary-destructive`, `primary-destructive`, `outline`, `outline-grayscale`, `accent`, `neutral`, `positive`, `warning`, `negative`, `info`, `action`, `action-grayscale`, `action-destructive`, `textfield`, `floating`. For solid status buttons, pair `positive` / `warning` / `negative` / `info` / `neutral` with `tuiAppearanceMode="checked"`.
- **Only minimal container-layout classes** are allowed on buttons when required by the parent container (`w-full`, `sm:w-auto`, `flex-1`, `grow`, `self-*`, `justify-start`, `pointer-events-*`, responsive visibility `md:hidden!` / `xl:hidden!`, positioning `relative`/`absolute`, margin `mt-*`/`ml-*`, or `.lw-button-wrap`).
- **Do NOT hand-roll Tailwind action buttons** (`<button class="px-3 py-1.5 rounded-xl bg-... border ...">`); use `tuiButton`, `tuiIconButton`, or `tui-segmented` instead.

## Loading States — Skeletons, Never Spinners

`TuiLoader` / `<tui-loader>` (a.k.a. "tui-spinner") must **not** be used to represent data loading. It is a bad practice in this app: it breaks the layout of the page, it flashes small and misaligned on every navigation, and it hides the real structure of the content.

Rules:

- **Render the real component directly.** Never wrap a component in `@if (!loading)` + spinner. The component owns its loading state and exposes an input for its skeleton (e.g. `tuiSkeleton` in `ChartRoutesByGradeComponent`, `ChartAscentsByGradeComponent`). Pass the loading signal to that input instead of replacing the component.
- **Every data component must have an internal skeleton** matching its final dimensions. If a component has no data yet, it renders that skeleton itself. When adding a new component that fetches data, add its skeleton at the same time.
- **`@defer` placeholders must be the skeleton of the deferred component**, not a centered spinner (e.g. `app-ascent-card-skeleton`, `app-area-card-skeleton`, `app-topo-card-skeleton`).
- **First page loads use page-shaped skeletons** (header, meta row, tabs, cards/rows), never a big centered `tui-loader`. Reuse `app-detail-page-skeleton` for detail pages.
- **Pagination / "load more"** appends skeleton cards or rows where the incoming items will land (`app-ascents-feed` already does this). Do not show a spinner at the end of a list.
- **Avoid small inline spinners** in toolbars, hints, tabs, dialogs and cards: they shift the layout ("descuadran") and flash. Use fixed-size `[tuiSkeleton]` blocks that occupy exactly the same box as the final content.
- **Use `showSkeleton`** from `createCachedResource` (first load only, no resource/cache value) to gate skeletons — not `resource.isLoading()`, which also fires on background revalidation.
- The only legitimate `TuiLoader` uses are **in-flight user actions**, not data loading: save/upload overlays in forms (`[overlay]="true"`), download progress (e.g. `topos-offline-bar`), and dedicated progress dialogs (`loader-dialog`). Redirect pages (`area-redirect`, `chat-redirect`) may keep it because it represents navigation, not content.

## Supabase & Domain Conventions

- **Cuentas y Balances de Áreas Públicos por Diseño** — Todas las cuentas, balances y recaudaciones de las áreas (bote de equipamiento, compras de croquis, donaciones y función `get_area_balance`) son públicos por diseño de la plataforma para garantizar la transparencia comunitaria.
- **Cabecera de `user_profiles` Pública por Diseño** — Los datos de presentación del perfil (`user_profiles`) son visibles para usuarios autenticados como tarjeta de presentación incluso cuando `private = true`. La privacidad del perfil restringe en capa de datos (`is_profile_public`) el historial de ascensiones (`route_ascents`, `indoor_ascents`), estadísticas (`get_user_statistics`), proyectos (`route_projects`), pirámide (`user_pyramid_slots`) y el inicio de nuevas conversaciones de chat (`create_chat_room`).
