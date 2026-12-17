# AGENTS.md

## Project

ClimBeast — Angular 21 climbing guide SPA with SSR, zoneless change detection, and Supabase backend. Deployed on Vercel.

## Commands

```bash
bun install          # install deps (uses bun, NOT npm)
bun start            # dev server (SSR off, HMR off by default)
bun run build        # production build (SSR + prerender)
bun run serve:ssr:climbeast  # serve SSR build locally
bun run lint         # eslint (ng lint)
bun run lint:fix     # auto-fix lint issues
bun run test         # karma/jasmine unit tests
bun run format       # prettier on src/
```

Pre-commit hook runs `lint-staged` (prettier only) via Husky. No CI workflows exist.

## Type Generation

Supabase types are generated from the remote project:

```bash
bun run gen:supabase-types
```

This writes to `src/models/supabase-generated.ts`. Never hand-edit that file. Use the typed DTOs from `src/models/supabase-interfaces.ts` instead.

## Key Conventions

- **No `any`** — use proper interfaces, DTOs, or `unknown` with type guards.
- **No redundant boolean comparisons (`=== true`, `=== false`, `!== true`, `!== false`)** — never compare boolean or optional boolean values explicitly against `true` or `false`; use direct truthiness/negation (`if (flag)`, `!flag`, `!!value`). Only use strict `=== true` / `=== false` when narrowing `unknown` or unions with non-boolean types (e.g., `boolean | Observable<boolean>`, `boolean | object`, or distinguishing explicit `false` from `undefined`).
- **No `subscribe()` in the app** — code must be reactive. Use Angular signals (`signal()`, `computed()`, `resource()`), `toSignal()`, `effect()`, async pipes, or `firstValueFrom()` for single promise conversions. Never use manual `.subscribe()` subscriptions.
- **Zoneless change detection (No `NgZone`)** — The app runs without `zone.js` at runtime (`provideZonelessChangeDetection()`). Do NOT inject `NgZone` or use `ngZone.runOutsideAngular()` / `ngZone.run()`. Asynchronous browser APIs (`requestAnimationFrame`, `setTimeout`, DOM event listeners) are native/unpatched and do not trigger change detection. Do NOT call functions/methods in Angular templates (`@if (fn())`, `{{ fn() }}`). Use `computed()` signals or pure pipes instead. This is a hard performance rule.
- **Component style** — OnPush change detection is default (no need to explicitly specify `changeDetection: ChangeDetectionStrategy.OnPush`), inline styles, no tests by default (schematic config in `angular.json`). Component prefix: `app` (kebab-case elements, camelCase attributes).
- **Buttons — Taiga `appearance` only, no Tailwind styling classes** — All action buttons must use `tuiButton` / `tuiIconButton` styled solely via Taiga `appearance` (and `tuiAppearanceMode="checked"` for solid status colors) and `size`, with NO Tailwind visual overrides (`rounded-full!`, `rounded-xl!`, `bg-*`, `text-*`, `border-*`, `shadow-*`, `opacity-*`, `hover:*`, `p-*`/`px-*`/`py-*`, `h-*`, `transition-*`, or `[style.background]`/`[style.color]`). Enforced by `bun run check:buttons`. Only minimal parent-layout classes (`w-full`, `flex-1`, `grow`, `pointer-events-auto`, responsive visibility, margins, `.lw-button-wrap`) are permitted.
- **Loading states — Skeletons, never `TuiLoader` spinners** — Do NOT use `<tui-loader>` to represent data loading (breaks layout, flashes misaligned, hides content structure). Render the real component directly with an internal `[tuiSkeleton]` matching its final dimensions, use `app-detail-page-skeleton` for detail page first loads, use card/row skeletons for `@defer` placeholders and pagination, and gate skeletons with `showSkeleton` from `createCachedResource` (not `resource.isLoading()`). Only use `TuiLoader` for in-flight user actions (form save/upload `[overlay]="true"`, download progress, progress dialog) or redirect pages.
- **Supabase RLS** — all new tables must have RLS enabled. Policy naming: `auth_can_read`, `own_can_insert`, `own_can_delete`, `admin_can_modify`, etc. Restrict to `authenticated` role when possible.
- **Area Accounts & Financial Transparency** — Todas las cuentas, balances y recaudaciones de las áreas (bote de equipamiento, compras de croquis, donaciones y función `get_area_balance`) son públicos por diseño de la plataforma para garantizar la transparencia comunitaria.
- **User Profile Header Public by Design** — Los datos de cabecera de `user_profiles` son legibles para usuarios autenticados como tarjeta de presentación aunque `private = true`. La marca `private` restringe en base de datos (`is_profile_public`) las ascensiones (`route_ascents`, `indoor_ascents`), estadísticas (`get_user_statistics`), proyectos (`route_projects`), pirámide (`user_pyramid_slots`) y la creación de nuevas salas de chat (`create_chat_room`).
- **Formatting** — 2-space indent, single quotes in TS, Prettier on commit.
- **i18n** — `@ngx-translate/core`. Check translations with `bun run check:i18n`. Sync with `bun run sync-translations`.

## Structure

- `src/pages/` — route-level components (area, indoor, admin, user, auth, dashboard, marketing, merchandising)
- `src/services/` — all business logic services (Supabase calls, maps, search, etc.)
- `src/models/` — TypeScript interfaces and enums; `supabase-generated.ts` is auto-generated
- `src/components/` — shared/reusable components
- `src/guard/` — route guards (auth, admin, no-auth, root-redirect)
- `src/supabase-context/` — Supabase client initialization
- `supabase/functions/` — Edge functions (Stripe, push notifications)
- `supabase/migrations/` — database migrations

## Gotchas

- Tailwind CSS 4 (not 3) — configured via `@tailwindcss/vite` plugin, not the old PostCSS approach.
- `canvas` is an external dependency for SSR builds (configured in `angular.json`).
- `.npmrc` sets `legacy-peer-deps=true` — peer dep conflicts are expected and suppressed.
- Vercel output directory is `dist/climbeast/browser` (not `dist/climbeast`).
- Leaflet uses an alpha version (`2.0.0-alpha.1`) — check for API differences from stable.
