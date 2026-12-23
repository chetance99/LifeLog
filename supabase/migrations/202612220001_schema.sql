-- LifeLog schema
-- All personal records carry user_id and are protected by owner-only RLS.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  bio text not null default '' check (char_length(bio) <= 600),
  avatar_path text,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  notification_prefs jsonb not null default
    '{"badgeAwards": true, "goalReminders": true, "weeklyRecap": true}'::jsonb,
  export_include_media boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  color text not null default '#6B7F6E' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  icon text not null default 'sparkles' check (char_length(icon) <= 40),
  metric_key text check (metric_key in (
    'reading_books', 'fitness_achievements', 'career_achievements',
    'travel_achievements', 'learning_achievements'
  )),
  is_system boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_owner_shape check (
    (is_system and user_id is null) or (not is_system and user_id is not null)
  )
);

create unique index categories_system_name_idx
  on public.categories (lower(name)) where user_id is null;
create unique index categories_user_name_idx
  on public.categories (user_id, lower(name)) where user_id is not null;
create index categories_user_idx on public.categories (user_id, sort_order);

create table public.achievement_templates (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 140),
  description text not null default '' check (char_length(description) <= 1000),
  icon text not null default 'sparkles' check (char_length(icon) <= 40),
  is_system boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint templates_owner_shape check (
    (is_system and user_id is null) or (not is_system and user_id is not null)
  )
);

create index achievement_templates_category_idx
  on public.achievement_templates (category_id, sort_order);

create table public.memory_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 50),
  color text not null default '#6B7F6E' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index memory_collections_user_name_idx
  on public.memory_collections (user_id, lower(name));

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  collection_id uuid references public.memory_collections (id) on delete set null,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null check (char_length(mime_type) <= 120),
  size_bytes bigint not null check (size_bytes > 0),
  kind text not null check (kind in ('image', 'document')),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  caption text not null default '' check (char_length(caption) <= 1000),
  taken_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index media_assets_user_created_idx on public.media_assets (user_id, created_at desc);
create index media_assets_collection_idx on public.media_assets (collection_id);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 5000),
  target_date date,
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  progress smallint not null default 0 check (progress between 0 and 100),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index goals_user_status_idx on public.goals (user_id, status, target_date);
create index goals_category_idx on public.goals (category_id);

create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete restrict,
  template_id uuid references public.achievement_templates (id) on delete set null,
  goal_id uuid unique references public.goals (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 5000),
  achieved_on date not null default current_date,
  quantity integer not null default 1 check (quantity between 1 and 100000),
  cover_media_id uuid references public.media_assets (id) on delete set null,
  is_pinned boolean not null default false,
  pinned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index achievements_user_date_idx on public.achievements (user_id, achieved_on desc, created_at desc);
create index achievements_user_category_idx on public.achievements (user_id, category_id);
create index achievements_template_idx on public.achievements (template_id);
create index achievements_cover_idx on public.achievements (cover_media_id);
create index achievements_user_pinned_idx on public.achievements (user_id, is_pinned);

create table public.goal_milestones (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  due_date date,
  is_completed boolean not null default false,
  completed_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index goal_milestones_goal_idx on public.goal_milestones (goal_id, sort_order);
create index goal_milestones_user_idx on public.goal_milestones (user_id);

create table public.goal_progress_history (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  progress smallint not null check (progress between 0 and 100),
  note text not null default '' check (char_length(note) <= 500),
  recorded_at timestamptz not null default now()
);

create index goal_progress_history_goal_idx
  on public.goal_progress_history (goal_id, recorded_at desc);

create table public.badge_definitions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  code text,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 400),
  icon text not null default 'award' check (char_length(icon) <= 40),
  color text not null default '#B7791F' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  metric text not null check (metric in (
    'achievements_total', 'reading_books', 'fitness_achievements',
    'career_achievements', 'travel_achievements', 'learning_achievements',
    'goals_completed', 'journal_entries'
  )),
  threshold integer not null check (threshold between 1 and 1000000),
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint badge_definitions_owner_shape check (
    (is_system and user_id is null and code is not null) or
    (not is_system and user_id is not null and code is null)
  )
);

create unique index badge_definitions_code_idx
  on public.badge_definitions (code) where code is not null;
create index badge_definitions_user_idx on public.badge_definitions (user_id);

create table public.user_badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  badge_id uuid not null references public.badge_definitions (id) on delete cascade,
  trigger_value integer not null check (trigger_value >= 1),
  awarded_at timestamptz not null default now(),
  unique (user_id, badge_id)
);

create index user_badges_user_idx on public.user_badges (user_id, awarded_at desc);

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 180),
  content_json jsonb not null default
    '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  content_text text not null default '' check (char_length(content_text) <= 200000),
  entry_date date not null default current_date,
  cover_media_id uuid references public.media_assets (id) on delete set null,
  is_pinned boolean not null default false,
  pinned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index journal_entries_user_date_idx
  on public.journal_entries (user_id, entry_date desc, created_at desc);
create index journal_entries_cover_idx on public.journal_entries (cover_media_id);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  name_normalized text generated always as (lower(btrim(name))) stored,
  created_at timestamptz not null default now(),
  unique (user_id, name_normalized)
);

create index tags_user_idx on public.tags (user_id);

create table public.journal_entry_tags (
  journal_entry_id uuid not null references public.journal_entries (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (journal_entry_id, tag_id)
);

create index journal_entry_tags_tag_idx on public.journal_entry_tags (tag_id);

create table public.journal_entry_achievements (
  journal_entry_id uuid not null references public.journal_entries (id) on delete cascade,
  achievement_id uuid not null references public.achievements (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (journal_entry_id, achievement_id)
);

create index journal_entry_achievements_achievement_idx
  on public.journal_entry_achievements (achievement_id);

create table public.timeline_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 5000),
  event_date date not null default current_date,
  event_kind text not null default 'life_event' check (event_kind in ('life_event', 'milestone')),
  cover_media_id uuid references public.media_assets (id) on delete set null,
  is_pinned boolean not null default false,
  pinned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index timeline_events_user_date_idx
  on public.timeline_events (user_id, event_date desc, created_at desc);

create table public.achievement_media (
  achievement_id uuid not null references public.achievements (id) on delete cascade,
  media_id uuid not null references public.media_assets (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (achievement_id, media_id)
);

create index achievement_media_media_idx on public.achievement_media (media_id);

create table public.journal_entry_media (
  journal_entry_id uuid not null references public.journal_entries (id) on delete cascade,
  media_id uuid not null references public.media_assets (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (journal_entry_id, media_id)
);

create index journal_entry_media_media_idx on public.journal_entry_media (media_id);

create table public.timeline_event_media (
  timeline_event_id uuid not null references public.timeline_events (id) on delete cascade,
  media_id uuid not null references public.media_assets (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (timeline_event_id, media_id)
);

create index timeline_event_media_media_idx on public.timeline_event_media (media_id);

-- Combined, read-only timeline. security_invoker makes the view obey the
-- caller's RLS policies on every underlying table.
create view public.timeline_items
with (security_invoker = true) as
select
  a.user_id,
  'achievement'::text as item_type,
  a.id as item_id,
  a.achieved_on as event_date,
  a.title,
  left(a.description, 260) as summary,
  a.description as body_text,
  a.cover_media_id,
  a.is_pinned,
  a.pinned_at,
  a.created_at,
  a.category_id,
  c.name as category_name,
  c.color as category_color,
  c.icon as category_icon,
  '{}'::text[] as tags,
  null::text as event_kind
from public.achievements a
join public.categories c on c.id = a.category_id
union all
select
  j.user_id,
  'journal'::text,
  j.id,
  j.entry_date,
  j.title,
  left(j.content_text, 260),
  j.content_text,
  j.cover_media_id,
  j.is_pinned,
  j.pinned_at,
  j.created_at,
  null::uuid,
  null::text,
  null::text,
  null::text,
  coalesce(
    (
      select array_agg(t.name order by t.name)
      from public.journal_entry_tags jet
      join public.tags t on t.id = jet.tag_id
      where jet.journal_entry_id = j.id
    ),
    '{}'::text[]
  ),
  null::text
from public.journal_entries j
union all
select
  e.user_id,
  'life_event'::text,
  e.id,
  e.event_date,
  e.title,
  left(e.description, 260),
  e.description,
  e.cover_media_id,
  e.is_pinned,
  e.pinned_at,
  e.created_at,
  null::uuid,
  null::text,
  null::text,
  null::text,
  '{}'::text[],
  e.event_kind::text
from public.timeline_events e;
