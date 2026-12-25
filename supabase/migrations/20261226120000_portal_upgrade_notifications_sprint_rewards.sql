begin;

-- Unified student notifications (storybook releases, daily syllabus facts, missed-exam alerts).
create table public.student_notifications (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  owner_id uuid not null,
  kind text not null check (kind in ('storybook_published', 'daily_syllabus_fact', 'missed_exam_alert')),
  title text not null,
  body text not null default '',
  link_href text,
  metadata jsonb not null default '{}'::jsonb,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index student_notifications_dedupe_idx on public.student_notifications (student_id, dedupe_key) where dedupe_key is not null;
create index student_notifications_inbox_idx on public.student_notifications (student_id, created_at desc);

-- Teacher syllabus manager.
create table public.syllabi (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  class_level smallint not null check (class_level between 1 and 12),
  section text,
  subject text not null,
  title text not null,
  status text not null default 'active' check (status in ('active', 'archived')),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index syllabi_owner_idx on public.syllabi (owner_id, class_level, position);

create table public.syllabus_chapters (
  id uuid primary key default gen_random_uuid(),
  syllabus_id uuid not null references public.syllabi(id) on delete cascade,
  title text not null,
  topics text[] not null default '{}',
  learning_notes text not null default '',
  target_date date,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index syllabus_chapters_syllabus_idx on public.syllabus_chapters (syllabus_id, position);

-- AI-only daily 10-MCQ sprint.
create table public.daily_sprint_sets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  class_level smallint not null check (class_level between 1 and 12),
  sprint_date date not null,
  version integer not null default 1,
  subject text not null,
  topic text not null,
  next_subject text not null,
  next_topic text not null,
  next_date date not null,
  questions jsonb not null,
  source text not null default 'ai' check (source in ('ai', 'curated')),
  model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, class_level, sprint_date, version)
);
create index daily_sprint_sets_lookup_idx on public.daily_sprint_sets (owner_id, class_level, sprint_date desc, version desc);

create table public.daily_sprint_attempts (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references public.daily_sprint_sets(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  owner_id uuid not null,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted')),
  answers jsonb not null default '{}'::jsonb,
  score integer,
  correct_count integer,
  total_count integer not null default 10,
  integrity_events jsonb not null default '[]'::jsonb,
  integrity_count integer not null default 0,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  unique (set_id, student_id)
);
create index daily_sprint_attempts_student_idx on public.daily_sprint_attempts (student_id, submitted_at desc);

-- Teacher-triggered missed-exam alerts.
create table public.missed_exam_alerts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  note text not null default '',
  notification_id uuid references public.student_notifications(id) on delete set null,
  delivery_status text not null default 'delivered' check (delivery_status in ('delivered', 'failed')),
  sent_at timestamptz not null default now()
);
create index missed_exam_alerts_assessment_idx on public.missed_exam_alerts (assessment_id, sent_at desc);

-- Cached daily syllabus fact (one per teacher workspace, class and India date).
create table public.syllabus_facts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  class_level smallint not null check (class_level between 1 and 12),
  fact_date date not null,
  subject text not null,
  fact text not null,
  source text not null default 'ai' check (source in ('ai', 'curated')),
  created_at timestamptz not null default now(),
  unique (owner_id, class_level, fact_date)
);

-- Integrity event log surfaced to teachers.
create table public.exam_integrity_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  assessment_id uuid references public.assessments(id) on delete cascade,
  sprint_attempt_id uuid references public.daily_sprint_attempts(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  kind text not null,
  severity text not null default 'warning' check (severity in ('info', 'warning', 'critical')),
  detail text,
  occurred_at timestamptz not null default now()
);
create index exam_integrity_events_owner_idx on public.exam_integrity_events (owner_id, occurred_at desc);
create index exam_integrity_events_assessment_idx on public.exam_integrity_events (assessment_id, occurred_at desc);
create index exam_integrity_events_sprint_idx on public.exam_integrity_events (sprint_attempt_id, occurred_at desc);

-- Check-in rewards, streaks and badges.
create table public.student_progress (
  student_id uuid primary key references public.students(id) on delete cascade,
  owner_id uuid not null,
  xp integer not null default 0,
  stars integer not null default 0,
  current_streak integer not null default 0,
  longest_streak integer not null default 0,
  last_checkin_date date,
  equipped_frame text not null default 'frame-slate',
  equipped_banner text not null default 'banner-none',
  equipped_theme text not null default 'theme-slate',
  updated_at timestamptz not null default now()
);

create table public.student_checkins (
  student_id uuid not null references public.students(id) on delete cascade,
  checkin_date date not null,
  xp_awarded integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (student_id, checkin_date)
);

create table public.student_badges (
  student_id uuid not null references public.students(id) on delete cascade,
  badge_id text not null,
  earned_at timestamptz not null default now(),
  primary key (student_id, badge_id)
);

alter table public.student_notifications enable row level security;
alter table public.syllabi enable row level security;
alter table public.syllabus_chapters enable row level security;
alter table public.daily_sprint_sets enable row level security;
alter table public.daily_sprint_attempts enable row level security;
alter table public.missed_exam_alerts enable row level security;
alter table public.syllabus_facts enable row level security;
alter table public.exam_integrity_events enable row level security;
alter table public.student_progress enable row level security;
alter table public.student_checkins enable row level security;
alter table public.student_badges enable row level security;

revoke all on public.student_notifications, public.syllabi, public.syllabus_chapters, public.daily_sprint_sets, public.daily_sprint_attempts, public.missed_exam_alerts, public.syllabus_facts, public.exam_integrity_events, public.student_progress, public.student_checkins, public.student_badges from public, anon, authenticated;
grant select, insert, update, delete on public.student_notifications, public.syllabi, public.syllabus_chapters, public.daily_sprint_sets, public.daily_sprint_attempts, public.missed_exam_alerts, public.syllabus_facts, public.exam_integrity_events, public.student_progress, public.student_checkins, public.student_badges to service_role;

commit;
