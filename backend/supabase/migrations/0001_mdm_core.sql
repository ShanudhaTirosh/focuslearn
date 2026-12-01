-- 0001_mdm_core.sql
-- FocusLearn School MDM Core Schema (Pilot target: <= 500 devices, scales to 10k+ with partitioning)
-- Conventions: UTC timestamps, RLS enabled & forced on every public table,
-- SECURITY DEFINER functions use explicit `set search_path = ''`.

create extension if not exists pgcrypto;

-- 1. Enums
do $$ begin
  create type public.app_role as enum ('student', 'guardian', 'teacher', 'it_admin', 'super_admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.device_enrollment_status as enum ('pending', 'enrolled', 'suspended', 'revoked', 'wiped');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.command_type as enum (
    'lock', 'unlock', 'reboot', 'wipe', 'locate', 'sync_policy', 'enter_kiosk', 'exit_kiosk'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.command_status as enum ('queued', 'sent', 'acked', 'failed', 'expired');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.exception_status as enum ('pending', 'approved', 'rejected', 'expired', 'revoked');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.event_severity as enum ('info', 'warning', 'critical');
exception when duplicate_object then null; end $$;

-- 2. Profiles & Classes
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'student',
  full_name text not null check (char_length(full_name) between 1 and 120),
  birth_year int check (birth_year is null or (birth_year >= 1920 and birth_year <= 2030)),
  timezone text not null default 'Asia/Colombo',
  created_at timestamptz not null default now()
);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  grade text not null check (char_length(grade) between 1 and 40),
  created_by uuid not null references public.profiles(user_id),
  created_at timestamptz not null default now()
);

create table if not exists public.class_members (
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.profiles(user_id) on delete cascade,
  guardian_id uuid references public.profiles(user_id) on delete set null,
  joined_at timestamptz not null default now(),
  primary key (class_id, student_id)
);

-- 3. Consents (append-only proof of school + guardian acknowledgement)
create table if not exists public.consents (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(user_id) on delete cascade,
  guardian_id uuid references public.profiles(user_id) on delete set null,
  school_rep_id uuid not null references public.profiles(user_id),
  consent_version text not null,
  scope_json jsonb not null,
  accepted_at timestamptz not null default now(),
  ip_address inet,
  revoked_at timestamptz
);

-- 4. Policy Templates & Per-Device Policies
create table if not exists public.policy_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 80),
  description text not null default '',
  version int not null default 1 check (version >= 1),
  config_json jsonb not null,
  created_by uuid not null references public.profiles(user_id),
  updated_at timestamptz not null default now()
);

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(user_id) on delete cascade,
  serial_hash text not null unique,
  device_name text not null default 'Student Phone',
  model text not null default '',
  os_version text not null default '',
  is_device_owner boolean not null default false,
  enrollment_status public.device_enrollment_status not null default 'pending',
  consent_id uuid not null references public.consents(id),
  policy_template_id uuid references public.policy_templates(id) on delete set null,
  active_policy_version int not null default 1,
  last_synced_policy_version int not null default 0,
  fcm_token text, -- Restricted: never selectable by students/guardians via column or separate table; see RLS/views
  last_seen_at timestamptz,
  battery_pct smallint check (battery_pct is null or (battery_pct between 0 and 100)),
  is_charging boolean,
  foreground_app text,
  latitude double precision,
  longitude double precision,
  location_updated_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.device_policy_overrides (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  version int not null check (version >= 1),
  config_json jsonb not null,
  updated_by uuid not null references public.profiles(user_id),
  created_at timestamptz not null default now(),
  unique (device_id, version)
);

create table if not exists public.policy_exceptions (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  requested_by uuid not null references public.profiles(user_id),
  approved_by uuid references public.profiles(user_id),
  package_name text not null check (char_length(package_name) between 3 and 160),
  reason text not null check (char_length(reason) between 1 and 300),
  duration_minutes int not null check (duration_minutes between 5 and 480),
  status public.exception_status not null default 'pending',
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- 5. Remote Commands & Telemetry
create table if not exists public.device_commands (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  issued_by uuid not null references public.profiles(user_id),
  command_type public.command_type not null,
  payload_json jsonb not null default '{}'::jsonb,
  status public.command_status not null default 'queued',
  created_at timestamptz not null default now(),
  acked_at timestamptz,
  error_message text
);

create table if not exists public.app_usage_logs (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  package_name text not null,
  app_name text not null default '',
  foreground_ms bigint not null check (foreground_ms >= 0),
  usage_date date not null,
  recorded_at timestamptz not null default now(),
  unique (device_id, package_name, usage_date)
);

create table if not exists public.security_events (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  event_type text not null,
  package_name text,
  details_json jsonb not null default '{}'::jsonb,
  severity public.event_severity not null default 'info',
  created_at timestamptz not null default now()
);

-- School-owned managed notification/email audit log (requires explicit consent & prominent disclosure)
create table if not exists public.managed_notification_logs (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  source_package text not null,
  sender_label text not null default '',
  subject_or_title text not null default '',
  body_preview text not null default '',
  captured_at timestamptz not null default now()
);

-- Append-only Audit Log
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(user_id),
  actor_role public.app_role,
  action text not null,
  target_type text not null,
  target_id text not null,
  before_json jsonb,
  after_json jsonb,
  ip_address inet,
  request_id text,
  created_at timestamptz not null default now()
);

-- 6. Indexes
create index if not exists idx_devices_student on public.devices(student_id);
create index if not exists idx_devices_last_seen on public.devices(last_seen_at desc);
create index if not exists idx_commands_device_status on public.device_commands(device_id, status, created_at desc);
create index if not exists idx_usage_device_date on public.app_usage_logs(device_id, usage_date desc);
create index if not exists idx_security_events_device on public.security_events(device_id, created_at desc);
create index if not exists idx_notif_logs_device on public.managed_notification_logs(device_id, captured_at desc);
create index if not exists idx_audit_logs_created on public.audit_logs(created_at desc);

-- 7. Security Helper Functions (SECURITY DEFINER with explicit search_path)
-- Justification: RLS policies need to inspect the caller's role without recursive RLS evaluation on profiles.
create or replace function public.current_user_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where user_id = auth.uid();
$$;

-- Justification: Checks whether caller holds an administrative MDM role.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where user_id = auth.uid()
      and role in ('teacher', 'it_admin', 'super_admin')
  );
$$;

-- Justification: Checks whether caller is a registered guardian of the given student.
create or replace function public.is_guardian_of(target_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.class_members
    where student_id = target_student_id
      and guardian_id = auth.uid()
  );
$$;

-- 8. Enable and FORCE RLS on every table
alter table public.profiles enable row level security;
alter table public.profiles force row level security;

alter table public.classes enable row level security;
alter table public.classes force row level security;

alter table public.class_members enable row level security;
alter table public.class_members force row level security;

alter table public.consents enable row level security;
alter table public.consents force row level security;

alter table public.policy_templates enable row level security;
alter table public.policy_templates force row level security;

alter table public.devices enable row level security;
alter table public.devices force row level security;

alter table public.device_policy_overrides enable row level security;
alter table public.device_policy_overrides force row level security;

alter table public.policy_exceptions enable row level security;
alter table public.policy_exceptions force row level security;

alter table public.device_commands enable row level security;
alter table public.device_commands force row level security;

alter table public.app_usage_logs enable row level security;
alter table public.app_usage_logs force row level security;

alter table public.security_events enable row level security;
alter table public.security_events force row level security;

alter table public.managed_notification_logs enable row level security;
alter table public.managed_notification_logs force row level security;

alter table public.audit_logs enable row level security;
alter table public.audit_logs force row level security;

-- 9. RLS Policies (Deny by default)
-- Profiles
create policy profiles_select on public.profiles
  for select using (
    user_id = auth.uid() or public.is_admin() or public.is_guardian_of(user_id)
  );
create policy profiles_update_own on public.profiles
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid() and role = (select role from public.profiles where user_id = auth.uid()));

-- Classes & Members
create policy classes_select on public.classes
  for select using (
    public.is_admin() or exists (
      select 1 from public.class_members cm
      where cm.class_id = id and (cm.student_id = auth.uid() or cm.guardian_id = auth.uid())
    )
  );
create policy classes_admin_write on public.classes
  for all using (public.is_admin()) with check (public.is_admin());

create policy class_members_select on public.class_members
  for select using (
    student_id = auth.uid() or guardian_id = auth.uid() or public.is_admin()
  );
create policy class_members_admin_write on public.class_members
  for all using (public.is_admin()) with check (public.is_admin());

-- Consents
create policy consents_select on public.consents
  for select using (
    student_id = auth.uid() or guardian_id = auth.uid() or public.is_admin()
  );
create policy consents_insert_admin on public.consents
  for insert with check (public.is_admin() or guardian_id = auth.uid());

-- Policy Templates
create policy policy_templates_select on public.policy_templates
  for select using (auth.uid() is not null);
create policy policy_templates_admin_write on public.policy_templates
  for all using (public.current_user_role() in ('it_admin', 'super_admin'))
  with check (public.current_user_role() in ('it_admin', 'super_admin'));

-- Devices
create policy devices_select on public.devices
  for select using (
    student_id = auth.uid() or public.is_guardian_of(student_id) or public.is_admin()
  );
create policy devices_admin_write on public.devices
  for all using (public.current_user_role() in ('it_admin', 'super_admin'))
  with check (public.current_user_role() in ('it_admin', 'super_admin'));

-- Policy Overrides
create policy overrides_select on public.device_policy_overrides
  for select using (
    public.is_admin() or exists (
      select 1 from public.devices d where d.id = device_id and (d.student_id = auth.uid() or public.is_guardian_of(d.student_id))
    )
  );
create policy overrides_admin_write on public.device_policy_overrides
  for all using (public.is_admin()) with check (public.is_admin());

-- Policy Exceptions
create policy exceptions_select on public.policy_exceptions
  for select using (
    public.is_admin() or exists (
      select 1 from public.devices d where d.id = device_id and (d.student_id = auth.uid() or public.is_guardian_of(d.student_id))
    )
  );
create policy exceptions_request_student on public.policy_exceptions
  for insert with check (
    requested_by = auth.uid() and status = 'pending' and exists (
      select 1 from public.devices d where d.id = device_id and d.student_id = auth.uid()
    )
  );
create policy exceptions_admin_update on public.policy_exceptions
  for update using (public.is_admin()) with check (public.is_admin());

-- Device Commands
create policy commands_select on public.device_commands
  for select using (
    public.is_admin() or exists (
      select 1 from public.devices d where d.id = device_id and d.student_id = auth.uid()
    )
  );
create policy commands_admin_insert on public.device_commands
  for insert with check (public.current_user_role() in ('it_admin', 'super_admin', 'teacher'));

-- App Usage Logs
create policy usage_select on public.app_usage_logs
  for select using (
    public.is_admin() or exists (
      select 1 from public.devices d where d.id = device_id and (d.student_id = auth.uid() or public.is_guardian_of(d.student_id))
    )
  );
create policy usage_student_insert on public.app_usage_logs
  for insert with check (
    exists (select 1 from public.devices d where d.id = device_id and d.student_id = auth.uid())
  );

-- Security Events
create policy security_events_select on public.security_events
  for select using (
    public.is_admin() or exists (
      select 1 from public.devices d where d.id = device_id and public.is_guardian_of(d.student_id)
    )
  );
create policy security_events_student_insert on public.security_events
  for insert with check (
    exists (select 1 from public.devices d where d.id = device_id and d.student_id = auth.uid())
  );

-- Managed Notification Logs (Admin & Guardian only; never anon)
create policy notif_logs_select on public.managed_notification_logs
  for select using (
    public.current_user_role() in ('it_admin', 'super_admin') or exists (
      select 1 from public.devices d where d.id = device_id and public.is_guardian_of(d.student_id)
    )
  );
create policy notif_logs_student_insert on public.managed_notification_logs
  for insert with check (
    exists (select 1 from public.devices d where d.id = device_id and d.student_id = auth.uid())
  );

-- Audit Logs (Admin read-only; inserts via service_role / security definer only)
create policy audit_logs_select_admin on public.audit_logs
  for select using (public.current_user_role() in ('it_admin', 'super_admin'));
