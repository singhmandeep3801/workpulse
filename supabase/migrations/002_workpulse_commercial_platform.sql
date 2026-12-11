-- WorkPulse Commercial Work Operations Platform
-- Additive migration preserving 001_schema.sql tables and existing rows.
-- Enforces multi-tenant isolation, 7-role RBAC, optimistic concurrency, persistent active timers,
-- weekly timesheet approval locking, capacity scenarios, financials, client portal visibility, and audit logging.

create extension if not exists pgcrypto;

-- 1. Organizations & Workspaces
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  settings jsonb not null default '{
    "timezone": "America/New_York",
    "working_days": [1,2,3,4,5],
    "default_weekly_hours": 40,
    "currency": "USD",
    "retention_days": 730,
    "notifications_enabled": true,
    "require_timesheet_notes": false
  }'::jsonb,
  version integer not null default 1,
  created_at timestamptz not null default now()
);

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_workspaces_org on public.workspaces(org_id);

-- Backfill a default organization/workspace if legacy teams exist without one
do $$
declare
  v_org_id uuid;
  v_ws_id uuid;
begin
  if exists (select 1 from public.teams) and not exists (select 1 from public.organizations) then
    insert into public.organizations (name, slug)
    values ('Default Organization', 'default-org')
    returning id into v_org_id;

    insert into public.workspaces (org_id, name, description)
    values (v_org_id, 'Primary Workspace', 'Migrated from legacy WorkPulse')
    returning id into v_ws_id;
  end if;
end $$;

-- 2. Extend legacy teams & profiles additively
alter table public.teams
  add column if not exists org_id uuid references public.organizations(id) on delete cascade,
  add column if not exists workspace_id uuid references public.workspaces(id) on delete set null,
  add column if not exists lead_id uuid references public.profiles(id) on delete set null;

create index if not exists idx_teams_org on public.teams(org_id);

-- Clients table (needed before profiles.client_id FK)
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  code text not null,
  industry text not null default '',
  primary_contact_name text not null default '',
  primary_contact_email text not null default '',
  portal_enabled boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists idx_clients_org on public.clients(org_id);

-- Expand profiles role check & add commercial columns
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add column if not exists org_id uuid references public.organizations(id) on delete cascade,
  add column if not exists workspace_id uuid references public.workspaces(id) on delete set null,
  add column if not exists client_id uuid references public.clients(id) on delete set null,
  add column if not exists job_title text not null default 'Team Member',
  add column if not exists skills text[] not null default '{}',
  add column if not exists weekly_capacity_hours numeric(5,2) not null default 40,
  add column if not exists internal_cost_rate numeric(10,2) not null default 75,
  add column if not exists default_bill_rate numeric(10,2) not null default 150,
  add column if not exists timezone text not null default 'America/New_York',
  add column if not exists active boolean not null default true,
  add column if not exists version integer not null default 1;

-- Map legacy 'manager' role to 'project_manager' safely
update public.profiles set role = 'project_manager' where role = 'manager';

alter table public.profiles
  add constraint profiles_role_check
  check (role in ('org_owner','admin','delivery_lead','project_manager','worker','finance_reviewer','client_guest'));

create index if not exists idx_profiles_org on public.profiles(org_id);
create index if not exists idx_profiles_client on public.profiles(client_id);

-- 3. Invitations (authorized role & team assignment instead of self-selected signup role)
create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  team_id uuid references public.teams(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  email text not null,
  role text not null check (role in ('org_owner','admin','delivery_lead','project_manager','worker','finance_reviewer','client_guest')),
  token text not null unique default encode(gen_random_bytes(24), 'hex'),
  status text not null default 'pending' check (status in ('pending','accepted','expired','revoked')),
  invited_by uuid references public.profiles(id) on delete set null,
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_invitations_org on public.invitations(org_id);
create index if not exists idx_invitations_token on public.invitations(token);

-- 4. Holidays & Time Off
create table if not exists public.holidays (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  holiday_date date not null,
  hours numeric(4,2) not null default 8
);
create index if not exists idx_holidays_org_date on public.holidays(org_id, holiday_date);

create table if not exists public.time_off (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('pto','sick','parental','company_offsite')),
  start_date date not null,
  end_date date not null,
  hours_per_day numeric(4,2) not null default 8,
  status text not null default 'approved' check (status in ('approved','pending')),
  notes text not null default '',
  constraint time_off_valid_dates check (end_date >= start_date)
);
create index if not exists idx_time_off_org_user on public.time_off(org_id, user_id, start_date);

-- 5. Portfolios, Templates, Intake, Projects, Phases, Milestones
create table if not exists public.portfolios (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  program_name text not null default '',
  owner_id uuid references public.profiles(id) on delete set null,
  description text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_portfolios_org on public.portfolios(org_id);

create table if not exists public.project_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text not null default '',
  billing_model text not null default 'time_and_materials' check (billing_model in ('time_and_materials','fixed_fee','non_billable')),
  default_phases jsonb not null default '[]'::jsonb,
  default_roles jsonb not null default '[]'::jsonb,
  default_tasks jsonb not null default '[]'::jsonb
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  portfolio_id uuid references public.portfolios(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  team_id uuid references public.teams(id) on delete set null,
  code text not null,
  name text not null,
  description text not null default '',
  status text not null default 'active' check (status in ('planning','active','on_hold','completed','archived')),
  health text not null default 'on_track' check (health in ('on_track','at_risk','off_track','completed','paused')),
  billing_model text not null default 'time_and_materials' check (billing_model in ('time_and_materials','fixed_fee','non_billable')),
  budget_amount numeric(12,2) not null default 0,
  planned_hours numeric(10,2) not null default 0,
  default_bill_rate numeric(10,2) not null default 165,
  start_date date not null,
  end_date date not null,
  baseline_start_date date not null,
  baseline_end_date date not null,
  manager_id uuid references public.profiles(id) on delete set null,
  client_visible boolean not null default false,
  version integer not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists idx_projects_org on public.projects(org_id, status);
create index if not exists idx_projects_client on public.projects(client_id);

create table if not exists public.intake_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  portfolio_id uuid references public.portfolios(id) on delete set null,
  title text not null,
  summary text not null default '',
  requester_name text not null,
  owner_id uuid references public.profiles(id) on delete set null,
  priority text not null default 'medium' check (priority in ('low','medium','high','critical')),
  status text not null default 'new' check (status in ('new','triaging','approved','converted','rejected')),
  estimated_budget numeric(12,2) not null default 0,
  billing_model text not null default 'time_and_materials' check (billing_model in ('time_and_materials','fixed_fee','non_billable')),
  desired_start_date date not null,
  desired_end_date date not null,
  template_id uuid references public.project_templates(id) on delete set null,
  converted_project_id uuid references public.projects(id) on delete set null,
  version integer not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists idx_intake_org on public.intake_requests(org_id, status);

create table if not exists public.project_phases (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  order_index integer not null default 0,
  start_date date not null,
  end_date date not null,
  baseline_end_date date not null
);

create table if not exists public.milestones (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  phase_id uuid references public.project_phases(id) on delete set null,
  title text not null,
  due_date date not null,
  baseline_due_date date not null,
  status text not null default 'upcoming' check (status in ('upcoming','at_risk','completed','missed')),
  depends_on_milestone_id uuid references public.milestones(id) on delete set null,
  client_published boolean not null default false,
  deliverable_summary text not null default ''
);
create index if not exists idx_milestones_project on public.milestones(project_id, due_date);

-- 6. Extend legacy tasks into full Work Items
alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.tasks
  add column if not exists org_id uuid references public.organizations(id) on delete cascade,
  add column if not exists project_id uuid references public.projects(id) on delete cascade,
  add column if not exists phase_id uuid references public.project_phases(id) on delete set null,
  add column if not exists placeholder_role text,
  add column if not exists priority text not null default 'medium' check (priority in ('low','medium','high','critical')),
  add column if not exists estimated_hours numeric(8,2) not null default 0,
  add column if not exists blocker_reason text,
  add column if not exists depends_on_task_id uuid references public.tasks(id) on delete set null,
  add column if not exists subtasks jsonb not null default '[]'::jsonb,
  add column if not exists comments jsonb not null default '[]'::jsonb,
  add column if not exists activity jsonb not null default '[]'::jsonb,
  add column if not exists client_published boolean not null default false,
  add column if not exists version integer not null default 1;

alter table public.tasks
  add constraint tasks_status_check
  check (status in ('todo','in_progress','blocked','in_review','completed'));

create index if not exists idx_tasks_org_project on public.tasks(org_id, project_id, status);
create index if not exists idx_tasks_completed_at on public.tasks(org_id, completed_at);

-- 7. Risks, Issues, and Project Status Updates
create table if not exists public.risks_issues (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  type text not null check (type in ('risk','issue')),
  title text not null,
  description text not null default '',
  severity text not null default 'medium' check (severity in ('low','medium','high','critical')),
  status text not null default 'open' check (status in ('open','mitigating','resolved')),
  owner_id uuid references public.profiles(id) on delete set null,
  mitigation_plan text not null default '',
  due_date date,
  created_at timestamptz not null default now()
);

create table if not exists public.project_status_updates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  health text not null check (health in ('on_track','at_risk','off_track','completed','paused')),
  summary text not null,
  accomplishments text not null default '',
  next_steps text not null default '',
  published_to_client boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_status_updates_project on public.project_status_updates(project_id, published_to_client);

-- 8. Capacity Allocations & Scenarios
create table if not exists public.capacity_allocations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  placeholder_role text,
  week_start date not null,
  hours numeric(5,2) not null check (hours >= 0 and hours <= 80),
  allocation_type text not null default 'hard' check (allocation_type in ('hard','soft')),
  bill_rate_override numeric(10,2),
  cost_rate_override numeric(10,2),
  notes text not null default '',
  version integer not null default 1
);
create index if not exists idx_allocations_org_week on public.capacity_allocations(org_id, week_start);
create index if not exists idx_allocations_user_week on public.capacity_allocations(user_id, week_start);

create table if not exists public.capacity_scenarios (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text not null default '',
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_by uuid references public.profiles(id) on delete set null,
  published_by uuid references public.profiles(id) on delete set null,
  published_at timestamptz,
  assumptions jsonb not null default '{}'::jsonb,
  allocations jsonb not null default '[]'::jsonb,
  project_date_overrides jsonb not null default '{}'::jsonb,
  publish_history jsonb not null default '[]'::jsonb,
  version integer not null default 1,
  created_at timestamptz not null default now()
);

-- 9. Persistent Active Timers, Billable Codes, Timesheets & Time Entries Extensions
create table if not exists public.billable_codes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  label text not null,
  billable boolean not null default true,
  rate_multiplier numeric(5,2) not null default 1.0
);

create table if not exists public.timesheets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  week_start date not null,
  status text not null default 'draft' check (status in ('draft','submitted','returned','approved','reopened')),
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_comment text,
  version integer not null default 1,
  unique (org_id, user_id, week_start)
);
create index if not exists idx_timesheets_org_status on public.timesheets(org_id, status, week_start);

create table if not exists public.active_timers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null unique references public.profiles(id) on delete cascade, -- guarantees at most 1 active timer per user
  project_id uuid not null references public.projects(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  billable_code_id uuid references public.billable_codes(id) on delete set null,
  notes text not null default '',
  status text not null default 'running' check (status in ('running','paused')),
  started_at timestamptz not null default now(),
  last_resumed_at timestamptz,
  accumulated_seconds integer not null default 0 check (accumulated_seconds >= 0),
  updated_at timestamptz not null default now()
);

alter table public.time_entries
  add column if not exists org_id uuid references public.organizations(id) on delete cascade,
  add column if not exists project_id uuid references public.projects(id) on delete set null,
  add column if not exists timesheet_id uuid references public.timesheets(id) on delete set null,
  add column if not exists billable_code_id uuid references public.billable_codes(id) on delete set null,
  add column if not exists billable boolean not null default true,
  add column if not exists entry_date date,
  add column if not exists source text not null default 'timer' check (source in ('timer','manual')),
  add column if not exists approval_status text not null default 'draft' check (approval_status in ('draft','submitted','returned','approved')),
  add column if not exists idempotency_key text,
  add column if not exists revisions jsonb not null default '[]'::jsonb,
  add column if not exists version integer not null default 1;

create unique index if not exists idx_time_entries_idempotency on public.time_entries(org_id, idempotency_key) where idempotency_key is not null;
create index if not exists idx_time_entries_org_project on public.time_entries(org_id, project_id, approval_status);

-- Protect approved time entries from silent mutation at the database layer
create or replace function public.guard_approved_time_entry() returns trigger
language plpgsql as $$
begin
  if old.approval_status = 'approved' and new.approval_status = 'approved' then
    raise exception 'Approved time entries are locked. A reviewer must reopen the timesheet before changes can be made.';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_approved_time_entry on public.time_entries;
create trigger trg_guard_approved_time_entry
  before update on public.time_entries
  for each row execute function public.guard_approved_time_entry();

-- 10. Rate Cards, Notifications, Saved Views, Audit Logs
create table if not exists public.rate_cards (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  role_label text not null,
  internal_cost_rate numeric(10,2) not null default 80,
  bill_rate numeric(10,2) not null default 165
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('assignment','blocker','approval','mention','schedule_change','invite')),
  title text not null,
  body text not null,
  link_to text not null default '/',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_notifications_recipient on public.notifications(recipient_id, read, created_at desc);

create table if not exists public.saved_views (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  scope text not null check (scope in ('portfolio','projects','capacity','reports')),
  name text not null,
  filters jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  details text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_audit_logs_org on public.audit_logs(org_id, created_at desc);

-- 11. Security Definer Helper Functions for Multi-Tenant RLS
create or replace function public.my_org() returns uuid
language sql stable security definer set search_path = public as
$$ select org_id from public.profiles where id = auth.uid() $$;

create or replace function public.my_client() returns uuid
language sql stable security definer set search_path = public as
$$ select client_id from public.profiles where id = auth.uid() $$;

create or replace function public.is_org_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select role in ('org_owner','admin') from public.profiles where id = auth.uid()), false) $$;

create or replace function public.is_delivery_manager() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select role in ('org_owner','admin','delivery_lead','project_manager') from public.profiles where id = auth.uid()), false) $$;

create or replace function public.can_view_finance() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select role in ('org_owner','admin','delivery_lead','finance_reviewer') from public.profiles where id = auth.uid()), false) $$;

-- 12. Update signup trigger: NEVER trust client-submitted role to join an existing org.
-- New direct signups provision their own isolated Organization as org_owner, OR accept an explicit invitation via accept_invitation().
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_org_id uuid;
  v_ws_id uuid;
  v_org_name text;
begin
  v_org_name := coalesce(nullif(trim(new.raw_user_meta_data->>'org_name'), ''), split_part(new.email, '@', 1) || ' Workspace');

  if new.raw_user_meta_data->>'invite_token' is not null then
    -- Profile will be bound by public.accept_invitation()
    insert into public.profiles (id, email, full_name, role)
    values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''), 'worker')
    on conflict (id) do nothing;
    return new;
  end if;

  insert into public.organizations (name, slug)
  values (v_org_name, lower(regexp_replace(v_org_name, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(new.id::text, 1, 6))
  returning id into v_org_id;

  insert into public.workspaces (org_id, name, description)
  values (v_org_id, 'Main Workspace', 'Primary delivery workspace')
  returning id into v_ws_id;

  insert into public.profiles (id, org_id, workspace_id, email, full_name, role, job_title)
  values (new.id, v_org_id, v_ws_id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''), 'org_owner', 'Organization Owner')
  on conflict (id) do nothing;

  return new;
end $$;

-- 13. Enable RLS & Tenant-Isolated Policies across all new tables
alter table public.organizations enable row level security;
alter table public.workspaces enable row level security;
alter table public.clients enable row level security;
alter table public.invitations enable row level security;
alter table public.holidays enable row level security;
alter table public.time_off enable row level security;
alter table public.portfolios enable row level security;
alter table public.project_templates enable row level security;
alter table public.intake_requests enable row level security;
alter table public.projects enable row level security;
alter table public.project_phases enable row level security;
alter table public.milestones enable row level security;
alter table public.risks_issues enable row level security;
alter table public.project_status_updates enable row level security;
alter table public.capacity_allocations enable row level security;
alter table public.capacity_scenarios enable row level security;
alter table public.billable_codes enable row level security;
alter table public.timesheets enable row level security;
alter table public.active_timers enable row level security;
alter table public.rate_cards enable row level security;
alter table public.notifications enable row level security;
alter table public.saved_views enable row level security;
alter table public.audit_logs enable row level security;

-- Organizations
drop policy if exists org_select on public.organizations;
create policy org_select on public.organizations for select using (id = public.my_org());
drop policy if exists org_update_admin on public.organizations;
create policy org_update_admin on public.organizations for update using (id = public.my_org() and public.is_org_admin());

-- Workspaces, Teams, Portfolios, Holidays, Billable Codes (internal org members; client_guest restricted)
drop policy if exists ws_select on public.workspaces;
create policy ws_select on public.workspaces for select using (org_id = public.my_org() and public.my_role() <> 'client_guest');
drop policy if exists ws_admin_write on public.workspaces;
create policy ws_admin_write on public.workspaces for all using (org_id = public.my_org() and public.is_org_admin());

-- Projects: internal members see org projects; client_guest sees ONLY client_visible projects belonging to their client_id
drop policy if exists projects_select on public.projects;
create policy projects_select on public.projects for select using (
  org_id = public.my_org() and (
    public.my_role() <> 'client_guest'
    or (client_visible = true and client_id = public.my_client())
  )
);
drop policy if exists projects_write on public.projects;
create policy projects_write on public.projects for all using (org_id = public.my_org() and public.is_delivery_manager());

-- Milestones: client_guest sees ONLY client_published milestones of their client's visible projects
drop policy if exists milestones_select on public.milestones;
create policy milestones_select on public.milestones for select using (
  org_id = public.my_org() and (
    public.my_role() <> 'client_guest'
    or (client_published = true and exists (
      select 1 from public.projects p where p.id = project_id and p.client_visible = true and p.client_id = public.my_client()
    ))
  )
);
drop policy if exists milestones_write on public.milestones;
create policy milestones_write on public.milestones for all using (org_id = public.my_org() and public.is_delivery_manager());

-- Status updates: client_guest sees ONLY published_to_client updates
drop policy if exists status_updates_select on public.project_status_updates;
create policy status_updates_select on public.project_status_updates for select using (
  org_id = public.my_org() and (
    public.my_role() <> 'client_guest'
    or (published_to_client = true and exists (
      select 1 from public.projects p where p.id = project_id and p.client_visible = true and p.client_id = public.my_client()
    ))
  )
);
drop policy if exists status_updates_write on public.project_status_updates;
create policy status_updates_write on public.project_status_updates for all using (org_id = public.my_org() and public.is_delivery_manager());

-- Rate cards: finance-scoped ONLY
drop policy if exists rate_cards_finance on public.rate_cards;
create policy rate_cards_finance on public.rate_cards for all using (org_id = public.my_org() and public.can_view_finance());

-- Active timers: strictly private to owner inside org
drop policy if exists active_timers_owner on public.active_timers;
create policy active_timers_owner on public.active_timers for all using (org_id = public.my_org() and user_id = auth.uid());

-- Timesheets: owner can read/submit; managers & finance reviewers can read/review within org
drop policy if exists timesheets_select on public.timesheets;
create policy timesheets_select on public.timesheets for select using (
  org_id = public.my_org() and (user_id = auth.uid() or public.is_delivery_manager() or public.can_view_finance())
);
drop policy if exists timesheets_write on public.timesheets;
create policy timesheets_write on public.timesheets for all using (
  org_id = public.my_org() and (user_id = auth.uid() or public.is_delivery_manager() or public.can_view_finance())
);

-- Invitations & Audit logs: admin-scoped
drop policy if exists invitations_admin on public.invitations;
create policy invitations_admin on public.invitations for all using (org_id = public.my_org() and public.is_org_admin());

drop policy if exists audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select using (org_id = public.my_org() and (public.is_org_admin() or public.can_view_finance()));

-- Notifications: recipient only
drop policy if exists notifications_owner on public.notifications;
create policy notifications_owner on public.notifications for all using (org_id = public.my_org() and recipient_id = auth.uid());

-- Capacity allocations & scenarios: internal non-client users
drop policy if exists allocations_select on public.capacity_allocations;
create policy allocations_select on public.capacity_allocations for select using (org_id = public.my_org() and public.my_role() <> 'client_guest');
drop policy if exists allocations_write on public.capacity_allocations;
create policy allocations_write on public.capacity_allocations for all using (org_id = public.my_org() and public.is_delivery_manager());

drop policy if exists scenarios_select on public.capacity_scenarios;
create policy scenarios_select on public.capacity_scenarios for select using (org_id = public.my_org() and (public.is_delivery_manager() or public.can_view_finance()));
drop policy if exists scenarios_write on public.capacity_scenarios;
create policy scenarios_write on public.capacity_scenarios for all using (org_id = public.my_org() and public.is_delivery_manager());

-- Enable Realtime replication on key operational tables so managers/workers see live cross-session updates
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.projects, public.tasks, public.time_entries, public.timesheets, public.capacity_allocations, public.notifications;
  end if;
exception when others then
  -- Ignore if already added in a re-run
  null;
end $$;
