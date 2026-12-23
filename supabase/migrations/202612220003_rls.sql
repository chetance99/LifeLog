-- LifeLog Row Level Security
-- Every policy compares ownership with auth.uid(). System definitions are
-- readable by authenticated users but cannot be changed by them.

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.achievement_templates enable row level security;
alter table public.memory_collections enable row level security;
alter table public.media_assets enable row level security;
alter table public.goals enable row level security;
alter table public.achievements enable row level security;
alter table public.goal_milestones enable row level security;
alter table public.goal_progress_history enable row level security;
alter table public.badge_definitions enable row level security;
alter table public.user_badges enable row level security;
alter table public.journal_entries enable row level security;
alter table public.tags enable row level security;
alter table public.journal_entry_tags enable row level security;
alter table public.journal_entry_achievements enable row level security;
alter table public.timeline_events enable row level security;
alter table public.achievement_media enable row level security;
alter table public.journal_entry_media enable row level security;
alter table public.timeline_event_media enable row level security;

-- Profiles ------------------------------------------------------------------
create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Categories ----------------------------------------------------------------
create policy "categories_select_available" on public.categories
  for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy "categories_insert_own" on public.categories
  for insert to authenticated
  with check (user_id = (select auth.uid()) and not is_system);
create policy "categories_update_own" on public.categories
  for update to authenticated
  using (user_id = (select auth.uid()) and not is_system)
  with check (user_id = (select auth.uid()) and not is_system);
create policy "categories_delete_own" on public.categories
  for delete to authenticated
  using (user_id = (select auth.uid()) and not is_system);

-- Achievement templates -----------------------------------------------------
create policy "templates_select_available" on public.achievement_templates
  for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy "templates_insert_own" on public.achievement_templates
  for insert to authenticated
  with check (user_id = (select auth.uid()) and not is_system);
create policy "templates_update_own" on public.achievement_templates
  for update to authenticated
  using (user_id = (select auth.uid()) and not is_system)
  with check (user_id = (select auth.uid()) and not is_system);
create policy "templates_delete_own" on public.achievement_templates
  for delete to authenticated
  using (user_id = (select auth.uid()) and not is_system);

-- Memory collections --------------------------------------------------------
create policy "collections_all_own" on public.memory_collections
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Media assets --------------------------------------------------------------
create policy "media_select_own" on public.media_assets
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy "media_insert_own" on public.media_assets
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      collection_id is null
      or exists (
        select 1 from public.memory_collections c
        where c.id = collection_id and c.user_id = (select auth.uid())
      )
    )
  );
create policy "media_update_own" on public.media_assets
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (
      collection_id is null
      or exists (
        select 1 from public.memory_collections c
        where c.id = collection_id and c.user_id = (select auth.uid())
      )
    )
  );
create policy "media_delete_own" on public.media_assets
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Goals ---------------------------------------------------------------------
create policy "goals_all_own" on public.goals
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "milestones_all_own" on public.goal_milestones
  for all to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.goals g
      where g.id = goal_id and g.user_id = (select auth.uid())
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.goals g
      where g.id = goal_id and g.user_id = (select auth.uid())
    )
  );

create policy "goal_history_select_own" on public.goal_progress_history
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Achievements --------------------------------------------------------------
create policy "achievements_all_own" on public.achievements
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Badges --------------------------------------------------------------------
create policy "badge_definitions_select_available" on public.badge_definitions
  for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy "badge_definitions_insert_own" on public.badge_definitions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and not is_system and code is null);
create policy "badge_definitions_update_own" on public.badge_definitions
  for update to authenticated
  using (user_id = (select auth.uid()) and not is_system)
  with check (user_id = (select auth.uid()) and not is_system and code is null);
create policy "badge_definitions_delete_own" on public.badge_definitions
  for delete to authenticated
  using (user_id = (select auth.uid()) and not is_system);

create policy "user_badges_select_own" on public.user_badges
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Journal -------------------------------------------------------------------
create policy "journal_all_own" on public.journal_entries
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "tags_all_own" on public.tags
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "entry_tags_all_own" on public.journal_entry_tags
  for all to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.journal_entries j
      where j.id = journal_entry_id and j.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.tags t
      where t.id = tag_id and t.user_id = (select auth.uid())
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.journal_entries j
      where j.id = journal_entry_id and j.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.tags t
      where t.id = tag_id and t.user_id = (select auth.uid())
    )
  );

create policy "entry_achievements_all_own" on public.journal_entry_achievements
  for all to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.journal_entries j
      where j.id = journal_entry_id and j.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.achievements a
      where a.id = achievement_id and a.user_id = (select auth.uid())
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.journal_entries j
      where j.id = journal_entry_id and j.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.achievements a
      where a.id = achievement_id and a.user_id = (select auth.uid())
    )
  );

-- Timeline events -----------------------------------------------------------
create policy "timeline_events_all_own" on public.timeline_events
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Media links ---------------------------------------------------------------
create policy "achievement_media_all_own" on public.achievement_media
  for all to authenticated
  using (
    user_id = (select auth.uid())
    and exists (select 1 from public.achievements a where a.id = achievement_id and a.user_id = (select auth.uid()))
    and exists (select 1 from public.media_assets m where m.id = media_id and m.user_id = (select auth.uid()))
  )
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.achievements a where a.id = achievement_id and a.user_id = (select auth.uid()))
    and exists (select 1 from public.media_assets m where m.id = media_id and m.user_id = (select auth.uid()))
  );

create policy "journal_entry_media_all_own" on public.journal_entry_media
  for all to authenticated
  using (
    user_id = (select auth.uid())
    and exists (select 1 from public.journal_entries j where j.id = journal_entry_id and j.user_id = (select auth.uid()))
    and exists (select 1 from public.media_assets m where m.id = media_id and m.user_id = (select auth.uid()))
  )
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.journal_entries j where j.id = journal_entry_id and j.user_id = (select auth.uid()))
    and exists (select 1 from public.media_assets m where m.id = media_id and m.user_id = (select auth.uid()))
  );

create policy "timeline_event_media_all_own" on public.timeline_event_media
  for all to authenticated
  using (
    user_id = (select auth.uid())
    and exists (select 1 from public.timeline_events e where e.id = timeline_event_id and e.user_id = (select auth.uid()))
    and exists (select 1 from public.media_assets m where m.id = media_id and m.user_id = (select auth.uid()))
  )
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.timeline_events e where e.id = timeline_event_id and e.user_id = (select auth.uid()))
    and exists (select 1 from public.media_assets m where m.id = media_id and m.user_id = (select auth.uid()))
  );

-- Privileges ----------------------------------------------------------------
-- RLS is the row gate; these grants are the operation gate. anon receives no
-- access to application tables. user_badges and goal_progress_history expose
-- only SELECT policies, so clients cannot forge awards or history.
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.timeline_items to authenticated;
revoke all on public.timeline_items from anon;
