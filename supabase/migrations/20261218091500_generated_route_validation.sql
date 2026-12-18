-- Generated-route validation, wall inclination and hold vocabulary.
--
-- Angle convention everywhere: 0 degrees is vertical, positive values are
-- overhanging, negative values are slab.
--
-- This migration is prepared for review. It must be applied before the
-- matching app code is merged, and the generated TypeScript types must be
-- regenerated afterwards (bun run gen:supabase-types).

-- 1. Wall inclination on the topo, plus panels with their own angle.
alter table public.indoor_topos
  add column if not exists wall_angle_degrees numeric
    check (wall_angle_degrees is null or (wall_angle_degrees >= -35 and wall_angle_degrees <= 60));

comment on column public.indoor_topos.wall_angle_degrees is
  'Default wall inclination in degrees: 0 vertical, positive overhang, negative slab.';

create table if not exists public.indoor_topo_wall_panels (
  id uuid primary key default gen_random_uuid(),
  topo_id uuid not null references public.indoor_topos (id) on delete cascade,
  name text,
  x double precision not null check (x >= 0 and x <= 1),
  y double precision not null check (y >= 0 and y <= 1),
  w double precision not null check (w > 0 and w <= 1),
  h double precision not null check (h > 0 and h <= 1),
  angle_degrees numeric not null check (angle_degrees >= -35 and angle_degrees <= 60),
  user_creator_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.indoor_topo_wall_panels is
  'Wall panels with their own inclination. Zone is a normalized rectangle over the topo photo. Angle: 0 vertical, positive overhang, negative slab.';

create index if not exists indoor_topo_wall_panels_topo_id_idx
  on public.indoor_topo_wall_panels (topo_id);

alter table public.indoor_topo_wall_panels enable row level security;

-- RLS mirrors indoor_topo_holds: public read, staff or creator writes.
create policy "auth_can_read_indoor_topo_wall_panels"
  on public.indoor_topo_wall_panels for select
  to public
  using (true);

create policy "staff_or_creator_can_insert_indoor_topo_wall_panels"
  on public.indoor_topo_wall_panels for insert
  to authenticated
  with check (
    exists (
      select 1 from public.indoor_topos t
      where t.id = indoor_topo_wall_panels.topo_id
        and (
          is_user_admin(auth.uid())
          or is_indoor_center_admin(t.center_id)
          or is_indoor_center_routesetter(t.center_id)
          or (t.user_creator_id is not null and t.user_creator_id = auth.uid())
          or get_indoor_center_permission(t.center_id, 'can_edit_topos') = 'all'
        )
    )
  );

create policy "staff_or_creator_can_update_indoor_topo_wall_panels"
  on public.indoor_topo_wall_panels for update
  to authenticated
  using (
    exists (
      select 1 from public.indoor_topos t
      where t.id = indoor_topo_wall_panels.topo_id
        and (
          is_user_admin(auth.uid())
          or is_indoor_center_admin(t.center_id)
          or is_indoor_center_routesetter(t.center_id)
          or (t.user_creator_id is not null and t.user_creator_id = auth.uid())
          or get_indoor_center_permission(t.center_id, 'can_edit_topos') = 'all'
        )
    )
  )
  with check (
    exists (
      select 1 from public.indoor_topos t
      where t.id = indoor_topo_wall_panels.topo_id
        and (
          is_user_admin(auth.uid())
          or is_indoor_center_admin(t.center_id)
          or is_indoor_center_routesetter(t.center_id)
          or (t.user_creator_id is not null and t.user_creator_id = auth.uid())
          or get_indoor_center_permission(t.center_id, 'can_edit_topos') = 'all'
        )
    )
  );

create policy "staff_or_creator_can_delete_indoor_topo_wall_panels"
  on public.indoor_topo_wall_panels for delete
  to authenticated
  using (
    exists (
      select 1 from public.indoor_topos t
      where t.id = indoor_topo_wall_panels.topo_id
        and (
          is_user_admin(auth.uid())
          or is_indoor_center_admin(t.center_id)
          or is_indoor_center_routesetter(t.center_id)
          or (t.user_creator_id is not null and t.user_creator_id = auth.uid())
          or get_indoor_center_permission(t.center_id, 'can_edit_topos') = 'all'
        )
    )
  );

-- 2. Generated-route origin, status, snapshot and generator metadata.
-- Only the final chosen route is stored; discarded regenerations never
-- reach the database. generated_path is the path exactly as generated,
-- before manual edits; the final path lives in indoor_topo_routes.path.
alter table public.indoor_routes
  add column if not exists origin text
    check (origin is null or origin in ('manual', 'generated')),
  add column if not exists generated_status text
    check (generated_status is null or generated_status in ('proposal', 'validated', 'discarded')),
  add column if not exists generated_path jsonb,
  add column if not exists generated_metadata jsonb,
  add column if not exists generated_at timestamptz;

comment on column public.indoor_routes.generated_path is
  'Snapshot of the path exactly as the generator produced it, before manual edits. Points carry hold_id when identified.';
comment on column public.indoor_routes.generated_metadata is
  'Generator version, target grade, foot rule, wall angle used, estimated difficulty, cheat-beta risk and generated-to-final edit summary.';

create index if not exists indoor_routes_generated_status_idx
  on public.indoor_routes (generated_status)
  where generated_status is not null;

-- 3. Optional hold vocabulary: type and pull orientation.
alter table public.indoor_topo_holds
  add column if not exists hold_type text
    check (
      hold_type is null
      or hold_type in ('jug', 'crimp', 'sloper', 'pinch', 'pocket', 'sidepull', 'undercling', 'foot_chip')
    ),
  add column if not exists orientation_degrees numeric
    check (orientation_degrees is null or (orientation_degrees >= -180 and orientation_degrees <= 180));

comment on column public.indoor_topo_holds.orientation_degrees is
  'Pull direction in degrees: 0 pulls straight down, 90 sideways, 180 full undercling. Null when not informed.';

-- 4. Validation feedback: one vote per user per route. A single vote never
-- changes the route grade on its own; votes feed calibration in aggregate.
create table if not exists public.indoor_route_validation_feedback (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references public.indoor_routes (id) on delete cascade,
  topo_id uuid references public.indoor_topos (id) on delete set null,
  user_id uuid not null references auth.users (id) on delete cascade,
  feasibility text not null
    check (feasibility in ('as_is', 'other_beta', 'one_move_fails', 'not_feasible')),
  perceived_grade integer,
  send_style text
    check (send_style is null or send_style in ('os', 'f', 'rp')),
  generator_version text,
  edit_ratio numeric check (edit_ratio is null or (edit_ratio >= 0 and edit_ratio <= 1)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (route_id, user_id)
);

comment on table public.indoor_route_validation_feedback is
  'Validation votes for generated routes: feasibility, perceived grade and send style. One vote per user per route.';

create index if not exists indoor_route_validation_feedback_route_id_idx
  on public.indoor_route_validation_feedback (route_id);
create index if not exists indoor_route_validation_feedback_topo_id_idx
  on public.indoor_route_validation_feedback (topo_id);

alter table public.indoor_route_validation_feedback enable row level security;

-- RLS mirrors indoor_ascents ownership, with public read like indoor_routes
-- so consensus and calibration can be shown.
create policy "Validation feedback is viewable by everyone"
  on public.indoor_route_validation_feedback for select
  to public
  using (true);

create policy "Validation feedback is insertable by its owner"
  on public.indoor_route_validation_feedback for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Validation feedback is editable by its owner"
  on public.indoor_route_validation_feedback for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Validation feedback is deletable by its owner"
  on public.indoor_route_validation_feedback for delete
  to authenticated
  using (user_id = auth.uid());
