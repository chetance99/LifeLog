-- LifeLog functions, triggers, badge engine and transactional RPCs.

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'categories', 'achievement_templates', 'memory_collections',
    'media_assets', 'goals', 'goal_milestones', 'achievements',
    'badge_definitions', 'journal_entries', 'timeline_events'
  ]
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()',
      t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profile provisioning
-- ---------------------------------------------------------------------------

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  v_name := btrim(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  if v_name = '' then
    v_name := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Friend');
  end if;

  insert into public.profiles (id, display_name)
  values (new.id, left(v_name, 80))
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

insert into public.profiles (id, display_name)
select
  u.id,
  left(
    coalesce(
      nullif(btrim(coalesce(u.raw_user_meta_data ->> 'display_name', '')), ''),
      nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
      'Friend'
    ),
    80
  )
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Cross-record ownership validation
-- ---------------------------------------------------------------------------

create or replace function private.validate_achievement_refs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.categories c
    where c.id = new.category_id and (c.user_id is null or c.user_id = new.user_id)
  ) then
    raise exception 'The selected category is not available.' using errcode = '42501';
  end if;

  if new.template_id is not null and not exists (
    select 1 from public.achievement_templates t
    where t.id = new.template_id and (t.user_id is null or t.user_id = new.user_id)
  ) then
    raise exception 'The selected template is not available.' using errcode = '42501';
  end if;

  if new.cover_media_id is not null and not exists (
    select 1 from public.media_assets m
    where m.id = new.cover_media_id and m.user_id = new.user_id
  ) then
    raise exception 'The selected cover image is not available.' using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger validate_achievement_refs
  before insert or update on public.achievements
  for each row execute function private.validate_achievement_refs();

create or replace function private.validate_goal_refs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.category_id is not null and not exists (
    select 1 from public.categories c
    where c.id = new.category_id and (c.user_id is null or c.user_id = new.user_id)
  ) then
    raise exception 'The selected category is not available.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger validate_goal_refs
  before insert or update on public.goals
  for each row execute function private.validate_goal_refs();

create or replace function private.validate_journal_refs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.cover_media_id is not null and not exists (
    select 1 from public.media_assets m
    where m.id = new.cover_media_id and m.user_id = new.user_id
  ) then
    raise exception 'The selected cover image is not available.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger validate_journal_refs
  before insert or update on public.journal_entries
  for each row execute function private.validate_journal_refs();

create or replace function private.validate_timeline_refs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.cover_media_id is not null and not exists (
    select 1 from public.media_assets m
    where m.id = new.cover_media_id and m.user_id = new.user_id
  ) then
    raise exception 'The selected cover image is not available.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger validate_timeline_refs
  before insert or update on public.timeline_events
  for each row execute function private.validate_timeline_refs();

-- ---------------------------------------------------------------------------
-- Badge engine
-- ---------------------------------------------------------------------------

create or replace function private.compute_metric(p_user uuid, p_metric text)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select case p_metric
    when 'achievements_total' then
      (select count(*) from public.achievements a where a.user_id = p_user)
    when 'goals_completed' then
      (select count(*) from public.goals g where g.user_id = p_user and g.status = 'completed')
    when 'journal_entries' then
      (select count(*) from public.journal_entries j where j.user_id = p_user)
    else
      coalesce((
        select sum(a.quantity)
        from public.achievements a
        join public.categories c on c.id = a.category_id
        where a.user_id = p_user and c.metric_key = p_metric
      ), 0)
  end::bigint;
$$;

create or replace function private.evaluate_badges(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null then
    return;
  end if;

  insert into public.user_badges (user_id, badge_id, trigger_value)
  select
    p_user,
    bd.id,
    least(private.compute_metric(p_user, bd.metric), 2147483647)::integer
  from public.badge_definitions bd
  where (bd.user_id is null or bd.user_id = p_user)
    and private.compute_metric(p_user, bd.metric) >= bd.threshold
  on conflict (user_id, badge_id) do nothing;
end;
$$;

create or replace function private.on_badge_metric_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if tg_op = 'DELETE' then
    v_user := old.user_id;
  else
    v_user := new.user_id;
  end if;

  if v_user is not null then
    perform private.evaluate_badges(v_user);
  end if;

  return null;
end;
$$;

create trigger achievements_evaluate_badges
  after insert or update or delete on public.achievements
  for each row execute function private.on_badge_metric_change();

create trigger goals_evaluate_badges
  after insert or update or delete on public.goals
  for each row execute function private.on_badge_metric_change();

create trigger journal_entries_evaluate_badges
  after insert or update or delete on public.journal_entries
  for each row execute function private.on_badge_metric_change();

create trigger badge_definitions_evaluate_badges
  after insert or update on public.badge_definitions
  for each row execute function private.on_badge_metric_change();

create trigger categories_evaluate_badges
  after update of metric_key on public.categories
  for each row execute function private.on_badge_metric_change();

-- ---------------------------------------------------------------------------
-- Goal progress history
-- ---------------------------------------------------------------------------

create or replace function private.on_goal_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.goal_progress_history (goal_id, user_id, progress, note)
  values (new.id, new.user_id, new.progress, 'Goal created');
  return null;
end;
$$;

create trigger goal_created_history
  after insert on public.goals
  for each row execute function private.on_goal_created();

create or replace function private.on_goal_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text;
begin
  if new.progress is distinct from old.progress or new.status is distinct from old.status then
    v_note := nullif(btrim(coalesce(current_setting('app.goal_note', true), '')), '');

    if v_note is null then
      if new.status = 'completed' and old.status <> 'completed' then
        v_note := 'Goal completed';
      elsif new.status = 'archived' and old.status <> 'archived' then
        v_note := 'Goal archived';
      elsif old.status = 'archived' and new.status <> 'archived' then
        v_note := 'Goal restored';
      elsif new.status = 'active' and old.status = 'completed' then
        v_note := 'Goal reopened';
      else
        v_note := 'Progress updated';
      end if;
    end if;

    insert into public.goal_progress_history (goal_id, user_id, progress, note)
    values (new.id, new.user_id, new.progress, left(v_note, 500));

    perform set_config('app.goal_note', '', true);
  end if;

  return null;
end;
$$;

create trigger goal_changed_history
  after update of progress, status on public.goals
  for each row execute function private.on_goal_changed();

create or replace function private.sync_goal_progress_from_milestones(p_goal_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
  v_done integer;
  v_progress integer;
begin
  select count(*), count(*) filter (where is_completed)
  into v_total, v_done
  from public.goal_milestones
  where goal_id = p_goal_id;

  if v_total > 0 then
    v_progress := round(100.0 * v_done / v_total)::integer;
    perform set_config(
      'app.goal_note',
      format('Milestones updated (%s of %s complete)', v_done, v_total),
      true
    );
    update public.goals
    set progress = v_progress
    where id = p_goal_id
      and status = 'active'
      and progress is distinct from v_progress;
  end if;
end;
$$;

create or replace function private.on_milestone_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.sync_goal_progress_from_milestones(old.goal_id);
  else
    perform private.sync_goal_progress_from_milestones(new.goal_id);
    if tg_op = 'UPDATE' and new.goal_id is distinct from old.goal_id then
      perform private.sync_goal_progress_from_milestones(old.goal_id);
    end if;
  end if;
  return null;
end;
$$;

create trigger goal_milestones_sync_progress
  after insert or update or delete on public.goal_milestones
  for each row execute function private.on_milestone_change();

-- ---------------------------------------------------------------------------
-- Public RPCs
-- ---------------------------------------------------------------------------

create or replace function public.get_badge_catalog()
returns table (
  id uuid,
  user_id uuid,
  code text,
  name text,
  description text,
  icon text,
  color text,
  metric text,
  threshold integer,
  is_system boolean,
  earned_at timestamptz,
  current_value bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    bd.id,
    bd.user_id,
    bd.code,
    bd.name,
    bd.description,
    bd.icon,
    bd.color,
    bd.metric,
    bd.threshold,
    bd.is_system,
    ub.awarded_at,
    private.compute_metric(auth.uid(), bd.metric) as current_value
  from public.badge_definitions bd
  left join public.user_badges ub
    on ub.badge_id = bd.id and ub.user_id = auth.uid()
  where auth.uid() is not null
    and (bd.user_id is null or bd.user_id = auth.uid())
  order by
    (bd.user_id is not null),
    (ub.awarded_at is not null) desc,
    bd.threshold asc,
    bd.name asc;
$$;

create or replace function public.set_goal_progress(
  p_goal_id uuid,
  p_progress smallint,
  p_note text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
begin
  select status into v_status
  from public.goals
  where id = p_goal_id and user_id = auth.uid()
  for update;

  if not found then
    raise exception 'Goal not found.' using errcode = 'P0002';
  end if;
  if v_status <> 'active' then
    raise exception 'Only active goals can be updated.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.goal_milestones m where m.goal_id = p_goal_id) then
    raise exception 'This goal tracks progress through its milestones.' using errcode = 'P0001';
  end if;

  perform set_config(
    'app.goal_note',
    coalesce(nullif(left(btrim(coalesce(p_note, '')), 500), ''), 'Progress updated'),
    true
  );

  update public.goals
  set progress = greatest(0, least(100, p_progress))::smallint
  where id = p_goal_id and user_id = auth.uid();
end;
$$;

create or replace function public.set_milestone_completed(
  p_milestone_id uuid,
  p_completed boolean
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_title text;
begin
  select m.title into v_title
  from public.goal_milestones m
  join public.goals g on g.id = m.goal_id
  where m.id = p_milestone_id
    and m.user_id = auth.uid()
    and g.user_id = auth.uid()
    and g.status = 'active'
  for update of m;

  if not found then
    raise exception 'Milestone not found or its goal is not active.' using errcode = 'P0002';
  end if;

  perform set_config(
    'app.goal_note',
    case when p_completed then 'Completed milestone: ' else 'Reopened milestone: ' end || v_title,
    true
  );

  update public.goal_milestones
  set is_completed = p_completed,
      completed_at = case when p_completed then now() else null end
  where id = p_milestone_id and user_id = auth.uid();
end;
$$;

create or replace function public.complete_goal(p_goal_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
begin
  select status into v_status
  from public.goals
  where id = p_goal_id and user_id = auth.uid()
  for update;

  if not found then
    raise exception 'Goal not found.' using errcode = 'P0002';
  end if;
  if v_status <> 'active' then
    raise exception 'Only active goals can be completed.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.goal_milestones m
    where m.goal_id = p_goal_id and not m.is_completed
  ) then
    raise exception 'Complete every milestone before completing this goal.' using errcode = 'P0001';
  end if;

  perform set_config('app.goal_note', 'Goal completed', true);

  update public.goals
  set status = 'completed', completed_at = now(), progress = 100
  where id = p_goal_id and user_id = auth.uid();
end;
$$;

create or replace function public.reopen_goal(p_goal_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
  v_progress smallint;
  v_total integer;
  v_done integer;
begin
  select status into v_status
  from public.goals
  where id = p_goal_id and user_id = auth.uid()
  for update;

  if not found then
    raise exception 'Goal not found.' using errcode = 'P0002';
  end if;
  if v_status <> 'completed' then
    raise exception 'Only completed goals can be reopened.' using errcode = 'P0001';
  end if;

  select count(*), count(*) filter (where is_completed)
  into v_total, v_done
  from public.goal_milestones
  where goal_id = p_goal_id;

  if v_total > 0 then
    v_progress := round(100.0 * v_done / v_total)::smallint;
  else
    v_progress := 0;
  end if;

  perform set_config('app.goal_note', 'Goal reopened', true);

  update public.goals
  set status = 'active', completed_at = null, progress = v_progress
  where id = p_goal_id and user_id = auth.uid();
end;
$$;

create or replace function public.set_goal_archived(
  p_goal_id uuid,
  p_archived boolean
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
  v_completed_at timestamptz;
begin
  select status, completed_at into v_status, v_completed_at
  from public.goals
  where id = p_goal_id and user_id = auth.uid()
  for update;

  if not found then
    raise exception 'Goal not found.' using errcode = 'P0002';
  end if;

  if p_archived then
    if v_status = 'archived' then
      return;
    end if;
    perform set_config('app.goal_note', 'Goal archived', true);
    update public.goals set status = 'archived' where id = p_goal_id and user_id = auth.uid();
  else
    if v_status <> 'archived' then
      return;
    end if;
    perform set_config('app.goal_note', 'Goal restored', true);
    update public.goals
    set status = case when v_completed_at is not null then 'completed' else 'active' end
    where id = p_goal_id and user_id = auth.uid();
  end if;
end;
$$;

create or replace function public.convert_goal_to_achievement(
  p_goal_id uuid,
  p_category_id uuid,
  p_achieved_on date default current_date,
  p_title text default null,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_goal public.goals%rowtype;
  v_title text;
  v_description text;
  v_date date;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select * into v_goal
  from public.goals
  where id = p_goal_id and user_id = v_user
  for update;

  if not found then
    raise exception 'Goal not found.' using errcode = 'P0002';
  end if;
  if v_goal.status <> 'completed' then
    raise exception 'Complete the goal before turning it into an achievement.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.achievements a where a.goal_id = p_goal_id) then
    raise exception 'This goal has already been converted into an achievement.' using errcode = '23505';
  end if;
  if not exists (
    select 1 from public.categories c
    where c.id = p_category_id and (c.user_id is null or c.user_id = v_user)
  ) then
    raise exception 'The selected category is not available.' using errcode = '42501';
  end if;

  v_title := btrim(coalesce(nullif(p_title, ''), v_goal.title));
  v_description := coalesce(p_description, v_goal.description);
  v_date := coalesce(p_achieved_on, current_date);

  if char_length(v_title) < 1 or char_length(v_title) > 160 then
    raise exception 'Title must be between 1 and 160 characters.' using errcode = '22001';
  end if;
  if char_length(v_description) > 5000 then
    raise exception 'Description must be 5000 characters or fewer.' using errcode = '22001';
  end if;
  if v_date > current_date then
    raise exception 'An achievement date cannot be in the future.' using errcode = '22007';
  end if;

  insert into public.achievements (
    user_id, category_id, goal_id, title, description, achieved_on
  )
  values (v_user, p_category_id, p_goal_id, v_title, v_description, v_date)
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  -- achievements.category_id is ON DELETE RESTRICT. Remove the user's
  -- achievements that sit in their custom categories, then the custom
  -- categories themselves, before auth.users cascades in an arbitrary order.
  delete from public.achievements
  where user_id = v_user
    and category_id in (select id from public.categories where user_id = v_user);
  delete from public.categories where user_id = v_user;

  delete from auth.users where id = v_user;
  if not found then
    raise exception 'Account not found.' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------

revoke all on function public.get_badge_catalog() from public, anon;
revoke all on function public.set_goal_progress(uuid, smallint, text) from public, anon;
revoke all on function public.set_milestone_completed(uuid, boolean) from public, anon;
revoke all on function public.complete_goal(uuid) from public, anon;
revoke all on function public.reopen_goal(uuid) from public, anon;
revoke all on function public.set_goal_archived(uuid, boolean) from public, anon;
revoke all on function public.convert_goal_to_achievement(uuid, uuid, date, text, text) from public, anon;
revoke all on function public.delete_own_account() from public, anon;

grant execute on function public.get_badge_catalog() to authenticated;
grant execute on function public.set_goal_progress(uuid, smallint, text) to authenticated;
grant execute on function public.set_milestone_completed(uuid, boolean) to authenticated;
grant execute on function public.complete_goal(uuid) to authenticated;
grant execute on function public.reopen_goal(uuid) to authenticated;
grant execute on function public.set_goal_archived(uuid, boolean) to authenticated;
grant execute on function public.convert_goal_to_achievement(uuid, uuid, date, text, text) to authenticated;
grant execute on function public.delete_own_account() to authenticated;

revoke all on all functions in schema private from public, anon, authenticated;
