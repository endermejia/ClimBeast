-- Generated-route validation, generic wall inclination and automatic
-- generator calibration.
--
-- Angle convention everywhere: 0 degrees is vertical, positive values are
-- overhanging, negative values are slab. One generic angle per topo: no
-- panel zones, and no hold type/orientation vocabulary by design.
--
-- This migration is prepared for review. It must be applied before the
-- matching app code is merged, and the generated TypeScript types must be
-- regenerated afterwards (bun run gen:supabase-types).

-- 1. Generic wall inclination on the topo.
alter table public.indoor_topos
  add column if not exists wall_angle_degrees numeric
    check (wall_angle_degrees is null or (wall_angle_degrees >= -35 and wall_angle_degrees <= 60));

comment on column public.indoor_topos.wall_angle_degrees is
  'Generic wall inclination in degrees: 0 vertical, positive overhang, negative slab.';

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
  'Generator version, target grade, foot rule, wall angle used, estimated difficulty, cheat-beta risk, calibration scale and generated-to-final edit summary.';

create index if not exists indoor_routes_generated_status_idx
  on public.indoor_routes (generated_status)
  where generated_status is not null;

create index if not exists indoor_routes_generated_topo_idx
  on public.indoor_routes (topo_id)
  where origin = 'generated';

-- 3. Validation feedback: one vote per user per route, open to any tester.
-- A single vote never changes the route grade on its own; votes and ascents
-- feed the automatic calibration in aggregate.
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
  'Validation votes for generated routes: feasibility, perceived grade and send style. One vote per user per route, any tester may vote.';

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

-- Move generated_status from the votes themselves, so any tester can
-- validate without needing write access to the route row.
create or replace function public.sync_generated_route_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_route_id uuid := coalesce(new.route_id, old.route_id);
begin
  update public.indoor_routes r
  set generated_status = case
    when exists (
      select 1 from public.indoor_route_validation_feedback f
      where f.route_id = v_route_id and f.feasibility <> 'not_feasible'
    ) then 'validated'
    when exists (
      select 1 from public.indoor_route_validation_feedback f
      where f.route_id = v_route_id
    ) then 'discarded'
    else 'proposal'
  end
  where r.id = v_route_id and r.origin = 'generated';
  return coalesce(new, old);
end;
$$;

revoke all on function public.sync_generated_route_status() from public;

drop trigger if exists indoor_route_validation_feedback_sync_status
  on public.indoor_route_validation_feedback;
create trigger indoor_route_validation_feedback_sync_status
  after insert or update or delete
  on public.indoor_route_validation_feedback
  for each row execute function public.sync_generated_route_status();

-- 4. Automatic calibration: one adjustment per topo and generator version,
-- computed only by the refresh RPC from stored votes and ascents. Nobody
-- can write this table directly, so nobody can move the adjustment beyond
-- their own vote or ascent.
create table if not exists public.indoor_generator_calibration (
  topo_id uuid not null references public.indoor_topos (id) on delete cascade,
  generator_version text not null,
  scale_adjustment numeric not null default 1
    check (scale_adjustment >= 0.82 and scale_adjustment <= 1.15),
  samples integer not null default 0,
  grade_bias numeric,
  infeasible_share numeric,
  updated_at timestamptz not null default now(),
  primary key (topo_id, generator_version)
);

comment on table public.indoor_generator_calibration is
  'Automatic generator difficulty scale per topo and generator version, refreshed from validation votes and ascents. Written only by refresh_indoor_generator_calibration.';

alter table public.indoor_generator_calibration enable row level security;

create policy "Generator calibration is viewable by everyone"
  on public.indoor_generator_calibration for select
  to public
  using (true);

-- Aggregates validation votes plus ascents of generated routes on this topo
-- and applies the adjustment automatically: nothing below 5 samples, then
-- clamped steps of at most 0.03 from the previous value. Heavily edited
-- routes weigh less, plain ascents weigh less than explicit votes, and an
-- ascent already reported through a validation vote is not double counted.
create or replace function public.refresh_indoor_generator_calibration(p_topo_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_version text;
  v_samples integer;
  v_grade_bias numeric;
  v_infeasible_share numeric;
  v_previous numeric;
  v_raw numeric;
  v_next numeric;
begin
  with samples as (
    select
      coalesce(f.generator_version, 'unknown') as generator_version,
      case
        when f.perceived_grade is not null
          then f.perceived_grade - r.grade
        when f.send_style = 'os' then -0.6
        when f.send_style = 'f' then -0.3
        else null
      end as bias,
      (f.feasibility in ('not_feasible', 'one_move_fails')) as infeasible,
      greatest(0.1, 1 - least(1, coalesce(f.edit_ratio, 0)) * 0.85) as weight
    from public.indoor_route_validation_feedback f
    join public.indoor_routes r on r.id = f.route_id
    where r.origin = 'generated'
      and coalesce(f.topo_id, r.topo_id) = p_topo_id
    union all
    select
      coalesce(r.generated_metadata ->> 'generator_version', 'unknown'),
      case
        when a.grade is not null then a.grade - r.grade
        when a.type = 'os' then -0.6
        when a.type = 'f' then -0.3
        when a.type = 'attempt' then 0.8
        when a.type = 'rp' and coalesce(a.attempts, 0) >= 5 then 0.5
        when a.type = 'rp' and coalesce(a.attempts, 0) >= 3 then 0.25
        when a.type = 'rp' then 0
        else null
      end,
      false,
      greatest(
        0.1,
        1 - least(
          1,
          coalesce((r.generated_metadata -> 'edit_summary' ->> 'edit_ratio')::numeric, 0)
        ) * 0.85
      ) * 0.7
    from public.indoor_ascents a
    join public.indoor_routes r on r.id = a.route_id
    where r.origin = 'generated'
      and r.topo_id = p_topo_id
      and not exists (
        select 1 from public.indoor_route_validation_feedback f
        where f.route_id = a.route_id
          and f.user_id = a.user_id
          and f.send_style is not null
      )
  ),
  grouped as (
    select
      generator_version,
      count(*) as samples,
      sum(bias * weight) / nullif(sum(weight) filter (where bias is not null), 0) as grade_bias,
      sum(weight) filter (where infeasible) / nullif(sum(weight), 0) as infeasible_share
    from samples
    group by generator_version
    order by count(*) desc
    limit 1
  )
  select generator_version, samples, grade_bias, infeasible_share
    into v_version, v_samples, v_grade_bias, v_infeasible_share
  from grouped;

  if v_version is null then
    return null;
  end if;

  select scale_adjustment into v_previous
  from public.indoor_generator_calibration
  where topo_id = p_topo_id and generator_version = v_version;
  v_previous := coalesce(v_previous, 1);

  if v_samples < 5 then
    v_next := v_previous;
  else
    v_raw := least(1.15, greatest(0.82,
      1 - coalesce(v_grade_bias, 0) * 0.07
        - greatest(0, coalesce(v_infeasible_share, 0) - 0.25) * 0.12));
    v_next := v_previous + least(0.03, greatest(-0.03, v_raw - v_previous));
  end if;

  insert into public.indoor_generator_calibration (
    topo_id, generator_version, scale_adjustment, samples,
    grade_bias, infeasible_share, updated_at
  ) values (
    p_topo_id, v_version, round(v_next, 3), v_samples,
    round(v_grade_bias, 3), round(coalesce(v_infeasible_share, 0), 3), now()
  )
  on conflict (topo_id, generator_version) do update set
    scale_adjustment = excluded.scale_adjustment,
    samples = excluded.samples,
    grade_bias = excluded.grade_bias,
    infeasible_share = excluded.infeasible_share,
    updated_at = excluded.updated_at;

  return round(v_next, 3);
end;
$$;

revoke all on function public.refresh_indoor_generator_calibration(uuid) from public;
grant execute on function public.refresh_indoor_generator_calibration(uuid) to authenticated;
