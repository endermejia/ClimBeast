-- Grade-only feedback for generated routes.
--
-- The validation step no longer asks whether the route is climbable or
-- whether it felt harder or softer: the only feedback is the grade it felt
-- like, and that grade alone is the harder/softer signal. The route is
-- created with the grade indicated in the first feedback, while the
-- generated target grade stays in generated_metadata.target_grade so
-- calibration compares indicated grade against target grade, never against
-- the route grade (which now equals the first indicated grade).
--
-- The result buttons mirror the ascent form: onsight, flash, redpoint and
-- attempt. There is no plain "no"; not sending is an attempt. Feedback also
-- keeps coming from ascents people log later on generated routes.
--
-- This migration is prepared for review. It must be applied before the
-- matching app code is merged, and the generated TypeScript types must be
-- regenerated afterwards (bun run gen:supabase-types).

-- 1. Feasibility is legacy-only now; attempt joins the send styles.
alter table public.indoor_route_validation_feedback
  alter column feasibility drop not null;

alter table public.indoor_route_validation_feedback
  drop constraint if exists indoor_route_validation_feedback_send_style_check;
alter table public.indoor_route_validation_feedback
  add constraint indoor_route_validation_feedback_send_style_check
  check (send_style is null or send_style in ('os', 'f', 'rp', 'attempt'));

comment on table public.indoor_route_validation_feedback is
  'Grade-only validation feedback for generated routes: perceived grade and result (os/f/rp/attempt). One vote per user per route, any tester may vote. feasibility is legacy-only.';
comment on column public.indoor_route_validation_feedback.feasibility is
  'Legacy votes only. New feedback asks only for the perceived grade.';

-- 2. First feedback creates the route with the indicated grade and moves
-- generated_status, so any tester can validate without write access to the
-- route row. Later votes feed calibration but do not rewrite the grade the
-- route was created with. Legacy not_feasible-only votes still discard.
create or replace function public.sync_generated_route_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_route_id uuid := coalesce(new.route_id, old.route_id);
begin
  if tg_op in ('INSERT', 'UPDATE') and new.perceived_grade is not null then
    update public.indoor_routes r
    set grade = new.perceived_grade
    where r.id = v_route_id
      and r.origin = 'generated'
      and coalesce(r.generated_status, 'proposal') = 'proposal';
  end if;

  update public.indoor_routes r
  set generated_status = case
    when exists (
      select 1 from public.indoor_route_validation_feedback f
      where f.route_id = v_route_id
        and (f.feasibility is null or f.feasibility <> 'not_feasible')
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

-- 3. Stratified calibration storage: one row per topo, generator version,
-- route kind and grade band, with rollups stored as 'all'. Existing rows
-- become the all/all rollup of their version.
alter table public.indoor_generator_calibration
  add column if not exists route_kind text not null default 'all'
    check (route_kind in ('boulder', 'traverse', 'all')),
  add column if not exists grade_band text not null default 'all'
    check (grade_band in ('easy', 'mid', 'hard', 'all')),
  add column if not exists effective_samples numeric not null default 0,
  add column if not exists distinct_routes integer not null default 0,
  add column if not exists distinct_users integer not null default 0;

alter table public.indoor_generator_calibration
  drop constraint if exists indoor_generator_calibration_pkey;
alter table public.indoor_generator_calibration
  add primary key (topo_id, generator_version, route_kind, grade_band);

comment on table public.indoor_generator_calibration is
  'Automatic generator difficulty scale per topo, generator version, route kind and grade band, refreshed from grade-only feedback and later ascents. Written only by refresh_indoor_generator_calibration.';

-- 4. Calibration compares against the generated target grade from the
-- metadata, for validation feedback and for ascents logged later alike.
-- An ascent already reported through validation feedback (including an
-- attempt) is not double counted; every later ascent on a generated route
-- is a sample, weighted below an explicit vote. Repeated rows from the
-- same route and user share weight, and one route's total weight grows
-- only with the square root of its rows, so effective samples reflect
-- distinct routes and users rather than row count. Each stratum is shrunk
-- towards neutral by effective samples and moves in clamped steps, with
-- no admin review. Formulas mirror route-feedback-calibration.utils.ts.
create or replace function public.refresh_indoor_generator_calibration(p_topo_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group record;
  v_previous numeric;
  v_raw numeric;
  v_shrunk numeric;
  v_next numeric;
  v_return numeric;
begin
  for v_group in
    with samples as (
      select
        coalesce(f.generator_version, 'unknown') as generator_version,
        f.route_id,
        f.user_id,
        case when coalesce((r.generated_path ->> 'isTraverse')::boolean, false)
          then 'traverse' else 'boulder' end as route_kind,
        case
          when coalesce((r.generated_metadata ->> 'target_grade')::numeric, r.grade) <= 15 then 'easy'
          when coalesce((r.generated_metadata ->> 'target_grade')::numeric, r.grade) <= 21 then 'mid'
          else 'hard'
        end as grade_band,
        case
          when f.perceived_grade is not null
            then f.perceived_grade - coalesce(
              (r.generated_metadata ->> 'target_grade')::numeric, r.grade)
          when f.send_style = 'os' then -0.6
          when f.send_style = 'f' then -0.3
          when f.send_style = 'attempt' then 0.8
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
        a.route_id,
        a.user_id,
        case when coalesce((r.generated_path ->> 'isTraverse')::boolean, false)
          then 'traverse' else 'boulder' end,
        case
          when coalesce((r.generated_metadata ->> 'target_grade')::numeric, r.grade) <= 15 then 'easy'
          when coalesce((r.generated_metadata ->> 'target_grade')::numeric, r.grade) <= 21 then 'mid'
          else 'hard'
        end,
        case
          when a.grade is not null then a.grade - coalesce(
            (r.generated_metadata ->> 'target_grade')::numeric, r.grade)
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
    weighted as (
      select
        *,
        weight
          / count(*) over (partition by route_id, user_id)
          / sqrt(count(*) over (partition by route_id)) as effective_weight
      from samples
    )
    select
      generator_version,
      coalesce(route_kind, 'all') as route_kind,
      coalesce(grade_band, 'all') as grade_band,
      count(*) as samples,
      sum(effective_weight) as effective_samples,
      count(distinct route_id) as distinct_routes,
      count(distinct user_id) as distinct_users,
      sum(bias * effective_weight)
        / nullif(sum(effective_weight) filter (where bias is not null), 0)
        as grade_bias,
      sum(effective_weight) filter (where infeasible)
        / nullif(sum(effective_weight), 0) as infeasible_share
    from weighted
    group by grouping sets (
      (generator_version, route_kind, grade_band),
      (generator_version, route_kind),
      (generator_version, grade_band),
      (generator_version)
    )
  loop
    select scale_adjustment into v_previous
    from public.indoor_generator_calibration
    where topo_id = p_topo_id
      and generator_version = v_group.generator_version
      and route_kind = v_group.route_kind
      and grade_band = v_group.grade_band;
    v_previous := coalesce(v_previous, 1);

    if v_group.effective_samples < 5 or v_group.distinct_routes < 3 then
      v_next := v_previous;
    else
      v_raw := least(1.15, greatest(0.82,
        1 - coalesce(v_group.grade_bias, 0) * 0.07
          - greatest(0, coalesce(v_group.infeasible_share, 0) - 0.25) * 0.12));
      v_shrunk := 1 + (v_raw - 1)
        * (v_group.effective_samples / (v_group.effective_samples + 5));
      v_next := v_previous
        + least(0.03, greatest(-0.03, v_shrunk - v_previous));
    end if;

    insert into public.indoor_generator_calibration (
      topo_id, generator_version, route_kind, grade_band, scale_adjustment,
      samples, effective_samples, distinct_routes, distinct_users,
      grade_bias, infeasible_share, updated_at
    ) values (
      p_topo_id, v_group.generator_version, v_group.route_kind,
      v_group.grade_band, round(v_next, 3), v_group.samples,
      round(v_group.effective_samples, 3), v_group.distinct_routes,
      v_group.distinct_users, round(v_group.grade_bias, 3),
      round(coalesce(v_group.infeasible_share, 0), 3), now()
    )
    on conflict (topo_id, generator_version, route_kind, grade_band)
    do update set
      scale_adjustment = excluded.scale_adjustment,
      samples = excluded.samples,
      effective_samples = excluded.effective_samples,
      distinct_routes = excluded.distinct_routes,
      distinct_users = excluded.distinct_users,
      grade_bias = excluded.grade_bias,
      infeasible_share = excluded.infeasible_share,
      updated_at = excluded.updated_at;

    if v_group.route_kind = 'all' and v_group.grade_band = 'all'
       and v_group.generator_version <> 'unknown' then
      v_return := round(v_next, 3);
    end if;
  end loop;

  return v_return;
end;
$$;

revoke all on function public.refresh_indoor_generator_calibration(uuid) from public;
grant execute on function public.refresh_indoor_generator_calibration(uuid) to authenticated;
