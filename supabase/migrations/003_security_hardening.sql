-- WorkPulse 003: security hardening
-- Fixes the database findings in docs/AUDIT_REPORT_2026-12-11.md (section H, items C3-C5, H1, H4, H5, M1)
-- and gives every table a policy. Applies on top of 001 + 002 without dropping data.
--
-- Conventions used below:
--   * Direct client requests (PostgREST / supabase-js) run as role "authenticated" or "anon".
--   * SECURITY DEFINER functions run as their owner. Guard triggers only restrict direct client
--     writes, so the RPC functions in this file are the only way to make privileged state changes
--     (timesheet transitions, role changes, invitation acceptance, intake conversion, scenario publish).
--   * Deactivated members lose all access: the helper functions only resolve active profiles.

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. Helper functions (redefined to require an active profile)
-- ============================================================================

create or replace function public.is_client_request() returns boolean
language sql stable as
$$ select current_user in ('authenticated', 'anon') $$;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() and active $$;

create or replace function public.my_org() returns uuid
language sql stable security definer set search_path = public as
$$ select org_id from public.profiles where id = auth.uid() and active $$;

create or replace function public.my_client() returns uuid
language sql stable security definer set search_path = public as
$$ select client_id from public.profiles where id = auth.uid() and active $$;

create or replace function public.my_team() returns uuid
language sql stable security definer set search_path = public as
$$ select team_id from public.profiles where id = auth.uid() and active $$;

create or replace function public.has_role(variadic p_roles text[]) returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select role = any(p_roles) from public.profiles
                    where id = auth.uid() and active and org_id is not null), false) $$;

create or replace function public.is_internal() returns boolean
language sql stable as
$$ select public.has_role('org_owner','admin','delivery_lead','project_manager','worker','finance_reviewer') $$;

create or replace function public.is_org_owner() returns boolean
language sql stable as $$ select public.has_role('org_owner') $$;

create or replace function public.is_org_admin() returns boolean
language sql stable as $$ select public.has_role('org_owner','admin') $$;

create or replace function public.is_delivery_manager() returns boolean
language sql stable as $$ select public.has_role('org_owner','admin','delivery_lead','project_manager') $$;

create or replace function public.can_view_finance() returns boolean
language sql stable as $$ select public.has_role('org_owner','admin','delivery_lead','finance_reviewer') $$;

create or replace function public.can_review_timesheets() returns boolean
language sql stable as $$ select public.has_role('org_owner','admin','delivery_lead','project_manager','finance_reviewer') $$;

create or replace function public.can_reopen_timesheets() returns boolean
language sql stable as $$ select public.has_role('org_owner','admin','delivery_lead','finance_reviewer') $$;

create or replace function public.can_publish_scenario() returns boolean
language sql stable as $$ select public.has_role('org_owner','admin','delivery_lead') $$;

-- ============================================================================
-- 2. Profiles: users may edit only their name, time zone and job title (fixes C3)
-- ============================================================================

revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, timezone, job_title) on public.profiles to authenticated;

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists profiles_select_team on public.profiles;
drop policy if exists profiles_select_org on public.profiles;
create policy profiles_select_org on public.profiles for select
  using (org_id = public.my_org() and public.is_internal());

-- Defence in depth if the column grants are ever widened again.
create or replace function public.guard_profile_write() returns trigger
language plpgsql as $$
begin
  if not public.is_client_request() then
    return coalesce(new, old);
  end if;
  if tg_op <> 'UPDATE' then
    raise exception 'Profiles are created and removed by the server only.' using errcode = '42501';
  end if;
  if (new.id, new.org_id, new.workspace_id, new.team_id, new.client_id, new.role, new.email, new.active,
      new.weekly_capacity_hours, new.internal_cost_rate, new.default_bill_rate)
     is distinct from
     (old.id, old.org_id, old.workspace_id, old.team_id, old.client_id, old.role, old.email, old.active,
      old.weekly_capacity_hours, old.internal_cost_rate, old.default_bill_rate) then
    raise exception 'Only your name, time zone and job title can be changed here.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_profile_write on public.profiles;
create trigger trg_guard_profile_write
  before insert or update or delete on public.profiles
  for each row execute function public.guard_profile_write();

-- 001's signup trigger trusted a client-supplied role. 002 replaced the function body; make sure
-- no partial deployment can fall back to it (fixes C5): roles are never read from user metadata.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_org_id uuid;
  v_ws_id uuid;
  v_org_name text;
begin
  v_org_name := coalesce(nullif(trim(new.raw_user_meta_data->>'org_name'), ''), split_part(new.email, '@', 1) || ' Workspace');

  if new.raw_user_meta_data->>'invite_token' is not null then
    -- Joins an organization later through public.accept_invitation(); no access until then.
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

-- ============================================================================
-- 3. Replace the legacy 001 policies (keyed on the removed 'manager' role)
-- ============================================================================

drop policy if exists teams_select on public.teams;
drop policy if exists teams_select_org on public.teams;
drop policy if exists teams_admin_write on public.teams;
create policy teams_select_org on public.teams for select using (org_id = public.my_org() and public.is_internal());
create policy teams_admin_write on public.teams for all
  using (org_id = public.my_org() and public.is_org_admin())
  with check (org_id = public.my_org() and public.is_org_admin());

-- Work items (legacy "tasks" table). Unassigned work items are allowed.
alter table public.tasks alter column owner_id drop not null;

drop policy if exists tasks_worker_all on public.tasks;
drop policy if exists tasks_manager_select on public.tasks;
drop policy if exists tasks_select on public.tasks;
drop policy if exists tasks_insert on public.tasks;
drop policy if exists tasks_update on public.tasks;
drop policy if exists tasks_delete on public.tasks;

create policy tasks_select on public.tasks for select using (
  org_id = public.my_org() and (
    public.is_internal()
    or (client_published and exists (
      select 1 from public.projects p
      where p.id = project_id and p.client_visible and p.client_id = public.my_client()))
  )
);
create policy tasks_insert on public.tasks for insert with check (
  org_id = public.my_org() and (
    public.is_delivery_manager()
    or (public.has_role('worker') and (owner_id is null or owner_id = auth.uid()) and not client_published)
  )
);
create policy tasks_update on public.tasks for update
  using (
    org_id = public.my_org() and (
      public.is_delivery_manager()
      or (public.has_role('worker') and (owner_id = auth.uid() or (owner_id is null and team_id = public.my_team())))
    )
  )
  with check (
    org_id = public.my_org() and (
      public.is_delivery_manager()
      or (public.has_role('worker') and (owner_id is null or owner_id = auth.uid()))
    )
  );
create policy tasks_delete on public.tasks for delete using (org_id = public.my_org() and public.is_delivery_manager());

create or replace function public.guard_task_write() returns trigger
language plpgsql as $$
begin
  if public.is_client_request() and tg_op = 'UPDATE' and public.has_role('worker')
     and (new.client_published is distinct from old.client_published
          or new.project_id is distinct from old.project_id) then
    raise exception 'Only project managers and delivery leads can publish or move work items.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_task_write on public.tasks;
create trigger trg_guard_task_write before update on public.tasks
  for each row execute function public.guard_task_write();

-- ============================================================================
-- 4. Policies for tables that had RLS enabled but no policy (everything was denied)
-- ============================================================================

drop policy if exists clients_select on public.clients;
drop policy if exists clients_write on public.clients;
create policy clients_select on public.clients for select using (
  org_id = public.my_org() and (public.is_internal() or id = public.my_client()));
create policy clients_write on public.clients for all
  using (org_id = public.my_org() and public.is_delivery_manager())
  with check (org_id = public.my_org() and public.is_delivery_manager());

drop policy if exists holidays_select on public.holidays;
drop policy if exists holidays_write on public.holidays;
create policy holidays_select on public.holidays for select using (org_id = public.my_org());
create policy holidays_write on public.holidays for all
  using (org_id = public.my_org() and public.is_org_admin())
  with check (org_id = public.my_org() and public.is_org_admin());

drop policy if exists time_off_select on public.time_off;
drop policy if exists time_off_write on public.time_off;
create policy time_off_select on public.time_off for select using (
  org_id = public.my_org() and public.is_internal());
create policy time_off_write on public.time_off for all
  using (org_id = public.my_org() and public.is_internal() and (user_id = auth.uid() or public.is_org_admin()))
  with check (org_id = public.my_org() and public.is_internal() and (user_id = auth.uid() or public.is_org_admin()));

drop policy if exists portfolios_select on public.portfolios;
drop policy if exists portfolios_write on public.portfolios;
create policy portfolios_select on public.portfolios for select using (org_id = public.my_org() and public.is_internal());
create policy portfolios_write on public.portfolios for all
  using (org_id = public.my_org() and public.is_delivery_manager())
  with check (org_id = public.my_org() and public.is_delivery_manager());

drop policy if exists templates_select on public.project_templates;
drop policy if exists templates_write on public.project_templates;
create policy templates_select on public.project_templates for select using (org_id = public.my_org() and public.is_internal());
create policy templates_write on public.project_templates for all
  using (org_id = public.my_org() and public.is_delivery_manager())
  with check (org_id = public.my_org() and public.is_delivery_manager());

drop policy if exists intake_select on public.intake_requests;
drop policy if exists intake_insert on public.intake_requests;
drop policy if exists intake_update on public.intake_requests;
create policy intake_select on public.intake_requests for select using (org_id = public.my_org() and public.is_internal());
create policy intake_insert on public.intake_requests for insert with check (
  org_id = public.my_org() and public.is_internal() and not public.has_role('finance_reviewer'));
create policy intake_update on public.intake_requests for update
  using (org_id = public.my_org() and public.is_delivery_manager())
  with check (org_id = public.my_org() and public.is_delivery_manager());

create or replace function public.guard_intake_write() returns trigger
language plpgsql as $$
begin
  if not public.is_client_request() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'new' or new.converted_project_id is not null then
      raise exception 'New requests start in status "new".' using errcode = '42501';
    end if;
    return new;
  end if;
  if old.status = 'converted' then
    raise exception 'This request has already been converted into a project.' using errcode = '42501';
  end if;
  if new.status = 'converted' or new.converted_project_id is not null then
    raise exception 'Use convert_intake_to_project() to convert a request.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_intake_write on public.intake_requests;
create trigger trg_guard_intake_write before insert or update on public.intake_requests
  for each row execute function public.guard_intake_write();

drop policy if exists phases_select on public.project_phases;
drop policy if exists phases_write on public.project_phases;
create policy phases_select on public.project_phases for select using (org_id = public.my_org() and public.is_internal());
create policy phases_write on public.project_phases for all
  using (org_id = public.my_org() and public.is_delivery_manager())
  with check (org_id = public.my_org() and public.is_delivery_manager());

drop policy if exists risks_select on public.risks_issues;
drop policy if exists risks_write on public.risks_issues;
create policy risks_select on public.risks_issues for select using (org_id = public.my_org() and public.is_internal());
create policy risks_write on public.risks_issues for all
  using (org_id = public.my_org() and public.is_delivery_manager())
  with check (org_id = public.my_org() and public.is_delivery_manager());

drop policy if exists billable_codes_select on public.billable_codes;
drop policy if exists billable_codes_write on public.billable_codes;
create policy billable_codes_select on public.billable_codes for select using (org_id = public.my_org() and public.is_internal());
create policy billable_codes_write on public.billable_codes for all
  using (org_id = public.my_org() and public.is_org_admin())
  with check (org_id = public.my_org() and public.is_org_admin());

drop policy if exists saved_views_owner on public.saved_views;
create policy saved_views_owner on public.saved_views for all
  using (org_id = public.my_org() and user_id = auth.uid())
  with check (org_id = public.my_org() and user_id = auth.uid());

-- Tighten 002 policies that had no WITH CHECK or ignored member activity.
drop policy if exists org_update_admin on public.organizations;
create policy org_update_admin on public.organizations for update
  using (id = public.my_org() and public.is_org_admin())
  with check (id = public.my_org() and public.is_org_admin());

-- ============================================================================
-- 5. Time entries and timesheets: transitions only through RPCs (fixes C4, H4)
-- ============================================================================

drop policy if exists te_worker_all on public.time_entries;
drop policy if exists te_manager_select on public.time_entries;
drop policy if exists te_select on public.time_entries;
drop policy if exists te_insert on public.time_entries;
drop policy if exists te_update on public.time_entries;
drop policy if exists te_delete on public.time_entries;

create policy te_select on public.time_entries for select using (
  org_id = public.my_org() and (user_id = auth.uid() or public.can_review_timesheets()));
create policy te_insert on public.time_entries for insert with check (
  org_id = public.my_org() and user_id = auth.uid() and public.is_internal());
create policy te_update on public.time_entries for update
  using (org_id = public.my_org() and user_id = auth.uid())
  with check (org_id = public.my_org() and user_id = auth.uid());
create policy te_delete on public.time_entries for delete using (org_id = public.my_org() and user_id = auth.uid());

create or replace function public.guard_time_entry_write() returns trigger
language plpgsql as $$
declare
  v_week_status text;
begin
  -- Applies to everyone, including the RPCs: approved data is never edited in place.
  if tg_op = 'UPDATE' and old.approval_status = 'approved' and new.approval_status = 'approved'
     and (new.duration_seconds, new.start_time, new.end_time, new.notes, new.project_id, new.task_id,
          new.billable, new.billable_code_id, new.user_id, new.entry_date, new.org_id)
         is distinct from
         (old.duration_seconds, old.start_time, old.end_time, old.notes, old.project_id, old.task_id,
          old.billable, old.billable_code_id, old.user_id, old.entry_date, old.org_id) then
    raise exception 'Approved time entries are locked. A reviewer must reopen the timesheet before changes can be made.'
      using errcode = '42501';
  end if;

  if not public.is_client_request() then
    return coalesce(new, old);
  end if;

  if tg_op in ('UPDATE', 'DELETE') and old.approval_status in ('submitted', 'approved') then
    raise exception 'This time entry is % and locked until its timesheet is returned or reopened.', old.approval_status
      using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  if tg_op = 'INSERT' and new.approval_status <> 'draft' then
    raise exception 'New time entries start as drafts.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (new.approval_status is distinct from old.approval_status
                           or new.timesheet_id is distinct from old.timesheet_id
                           or new.user_id is distinct from old.user_id
                           or new.org_id is distinct from old.org_id) then
    raise exception 'Approval status and ownership change only through timesheet review.' using errcode = '42501';
  end if;

  select t.status into v_week_status
  from public.timesheets t
  where t.org_id = new.org_id and t.user_id = new.user_id
    and t.week_start = date_trunc('week', new.entry_date)::date;
  if v_week_status in ('submitted', 'approved') then
    raise exception 'The timesheet for this week is %; it cannot take new or moved entries.', v_week_status
      using errcode = '42501';
  end if;

  return new;
end $$;

drop trigger if exists trg_guard_approved_time_entry on public.time_entries;
drop trigger if exists trg_guard_time_entry_write on public.time_entries;
create trigger trg_guard_time_entry_write
  before insert or update or delete on public.time_entries
  for each row execute function public.guard_time_entry_write();

drop policy if exists timesheets_write on public.timesheets;
drop policy if exists timesheets_select on public.timesheets;
drop policy if exists timesheets_insert_own on public.timesheets;
create policy timesheets_select on public.timesheets for select using (
  org_id = public.my_org() and (user_id = auth.uid() or public.can_review_timesheets()));
create policy timesheets_insert_own on public.timesheets for insert with check (
  org_id = public.my_org() and user_id = auth.uid() and public.is_internal()
  and status = 'draft' and submitted_at is null and reviewed_by is null and reviewed_at is null);
revoke update, delete on public.timesheets from anon, authenticated;

create or replace function public.submit_timesheet(p_week_start date) returns public.timesheets
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid := public.my_org();
  v_week date := date_trunc('week', p_week_start)::date;
  v_ts public.timesheets;
  v_count int;
  v_hours numeric;
  v_name text;
begin
  if v_uid is null or v_org is null or not public.is_internal() or public.has_role('finance_reviewer') then
    raise exception 'You do not have permission to submit timesheets.' using errcode = '42501';
  end if;

  insert into public.timesheets (org_id, user_id, week_start)
  values (v_org, v_uid, v_week)
  on conflict (org_id, user_id, week_start) do nothing;

  select * into v_ts from public.timesheets
  where org_id = v_org and user_id = v_uid and week_start = v_week
  for update;

  if v_ts.status not in ('draft', 'returned', 'reopened') then
    raise exception 'Invalid timesheet transition from "%" to "submitted".', v_ts.status using errcode = 'P0001';
  end if;

  select count(*), coalesce(sum(duration_seconds), 0) / 3600.0 into v_count, v_hours
  from public.time_entries
  where org_id = v_org and user_id = v_uid and date_trunc('week', entry_date)::date = v_week;
  if v_count = 0 then
    raise exception 'Add at least one time entry before submitting this week''s timesheet.' using errcode = 'P0001';
  end if;

  update public.time_entries
  set timesheet_id = v_ts.id, approval_status = 'submitted', version = version + 1
  where org_id = v_org and user_id = v_uid and date_trunc('week', entry_date)::date = v_week;

  update public.timesheets
  set status = 'submitted', submitted_at = now(), reviewed_by = null, reviewed_at = null, version = version + 1
  where id = v_ts.id
  returning * into v_ts;

  select full_name into v_name from public.profiles where id = v_uid;
  insert into public.notifications (org_id, recipient_id, category, title, body, link_to)
  select v_org, p.id, 'approval', 'Timesheet submitted: ' || coalesce(v_name, ''),
         round(v_hours, 1) || 'h submitted for week of ' || v_week, '/timesheets'
  from public.profiles p
  where p.org_id = v_org and p.active and p.id <> v_uid
    and p.role in ('project_manager', 'delivery_lead', 'finance_reviewer');

  return v_ts;
end $$;

create or replace function public.review_timesheet(p_timesheet uuid, p_action text, p_comment text default '')
returns public.timesheets
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_ts public.timesheets;
  v_next text;
  v_entry_status text;
  v_name text;
begin
  if p_action not in ('approve', 'return', 'reopen') then
    raise exception 'Unknown review action "%".', p_action using errcode = '22023';
  end if;
  if p_action = 'reopen' and not public.can_reopen_timesheets() then
    raise exception 'Only Delivery Leads, Finance Reviewers, or Admins can reopen approved timesheets.' using errcode = '42501';
  end if;
  if p_action <> 'reopen' and not public.can_review_timesheets() then
    raise exception 'You do not have permission to review timesheets.' using errcode = '42501';
  end if;

  select * into v_ts from public.timesheets
  where id = p_timesheet and org_id = public.my_org()
  for update;
  if not found then
    raise exception 'Timesheet not found.' using errcode = 'P0002';
  end if;
  if v_ts.user_id = v_uid then
    raise exception 'You cannot review your own timesheet. Another reviewer must approve, return or reopen it.' using errcode = '42501';
  end if;

  v_next := case p_action when 'approve' then 'approved' when 'return' then 'returned' else 'reopened' end;
  if not (
       (v_ts.status = 'submitted' and v_next in ('approved', 'returned'))
    or (v_ts.status = 'approved' and v_next = 'reopened')
    or (v_ts.status = 'reopened' and v_next = 'approved')
  ) then
    raise exception 'Invalid timesheet transition from "%" to "%".', v_ts.status, v_next using errcode = 'P0001';
  end if;
  if p_action in ('return', 'reopen') and coalesce(trim(p_comment), '') = '' then
    raise exception 'A review comment is required when % a timesheet.',
      case p_action when 'return' then 'returning' else 'reopening' end using errcode = '22023';
  end if;

  v_entry_status := case v_next when 'approved' then 'approved' when 'returned' then 'returned' else 'draft' end;
  update public.time_entries
  set timesheet_id = v_ts.id, approval_status = v_entry_status, version = version + 1
  where org_id = v_ts.org_id and user_id = v_ts.user_id
    and (timesheet_id = v_ts.id or date_trunc('week', entry_date)::date = v_ts.week_start);

  update public.timesheets
  set status = v_next, reviewed_by = v_uid, reviewed_at = now(),
      review_comment = coalesce(nullif(trim(p_comment), ''), 'Approved'), version = version + 1
  where id = v_ts.id
  returning * into v_ts;

  select full_name into v_name from public.profiles where id = v_uid;
  insert into public.notifications (org_id, recipient_id, category, title, body, link_to)
  values (v_ts.org_id, v_ts.user_id, 'approval',
          'Timesheet ' || v_next || ': week of ' || v_ts.week_start,
          coalesce(v_name, 'Reviewer') || ': ' || v_ts.review_comment, '/timesheets');

  return v_ts;
end $$;

-- Client guests never read raw time entries; they get approved billable totals for their projects.
create or replace function public.client_portal_hours()
returns table (project_id uuid, approved_billable_hours numeric)
language sql stable security definer set search_path = public as $$
  select e.project_id, round(sum(e.duration_seconds) / 3600.0, 2)
  from public.time_entries e
  join public.projects p on p.id = e.project_id
  where public.has_role('client_guest')
    and p.org_id = public.my_org() and p.client_visible and p.client_id = public.my_client()
    and e.approval_status = 'approved' and e.billable
  group by e.project_id
$$;

-- ============================================================================
-- 6. Membership administration and invitations (fixes H1, defines accept_invitation)
-- ============================================================================

alter table public.invitations drop constraint if exists invitations_client_guest_has_client;
alter table public.invitations
  add constraint invitations_client_guest_has_client
  check (role <> 'client_guest' or client_id is not null) not valid;

create or replace function public.guard_invitation_write() returns trigger
language plpgsql as $$
begin
  if not public.is_client_request() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.role in ('org_owner', 'admin') and not public.is_org_owner() then
      raise exception 'Only an organization owner can invite Owners or Admins.' using errcode = '42501';
    end if;
    -- Tokens and lifecycle fields are always set by the server.
    new.token := encode(gen_random_bytes(24), 'hex');
    new.status := 'pending';
    new.accepted_at := null;
    new.invited_by := auth.uid();
    if new.expires_at is null or new.expires_at > now() + interval '30 days' then
      new.expires_at := now() + interval '7 days';
    end if;
    return new;
  end if;
  -- Updates from clients may only revoke a pending invitation.
  if new.status <> 'revoked' or old.status <> 'pending'
     or (new.id, new.org_id, new.workspace_id, new.team_id, new.client_id, new.email, new.role, new.token,
         new.invited_by, new.expires_at, new.accepted_at)
        is distinct from
        (old.id, old.org_id, old.workspace_id, old.team_id, old.client_id, old.email, old.role, old.token,
         old.invited_by, old.expires_at, old.accepted_at) then
    raise exception 'Invitations can only be revoked once sent.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_invitation_write on public.invitations;
create trigger trg_guard_invitation_write before insert or update on public.invitations
  for each row execute function public.guard_invitation_write();

drop policy if exists invitations_admin on public.invitations;
create policy invitations_admin on public.invitations for all
  using (org_id = public.my_org() and public.is_org_admin())
  with check (org_id = public.my_org() and public.is_org_admin());

create or replace function public.accept_invitation(p_token text) returns public.profiles
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_inv public.invitations;
  v_profile public.profiles;
  v_guest boolean;
begin
  if v_uid is null then
    raise exception 'Sign in before accepting an invitation.' using errcode = '42501';
  end if;
  select email into v_email from auth.users where id = v_uid;

  select * into v_inv from public.invitations where token = p_token for update;
  if not found then
    raise exception 'Invitation link is invalid or could not be found.' using errcode = 'P0002';
  end if;
  if v_inv.status <> 'pending' or v_inv.expires_at < now() then
    raise exception 'This invitation is no longer valid (%).',
      case when v_inv.status = 'pending' then 'expired' else v_inv.status end using errcode = '42501';
  end if;
  if lower(v_inv.email) <> lower(coalesce(v_email, '')) then
    raise exception 'This invitation was issued to a different email address.' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if not found then
    raise exception 'No profile exists for this account.' using errcode = 'P0002';
  end if;
  if v_profile.org_id is not null then
    raise exception 'This account already belongs to an organization.' using errcode = '42501';
  end if;

  v_guest := v_inv.role = 'client_guest';
  update public.profiles set
    org_id = v_inv.org_id,
    workspace_id = v_inv.workspace_id,
    team_id = v_inv.team_id,
    client_id = v_inv.client_id,
    role = v_inv.role,
    weekly_capacity_hours = case when v_guest then 0 else 40 end,
    internal_cost_rate = case when v_guest then 0 else internal_cost_rate end,
    default_bill_rate = case when v_guest then 0 else default_bill_rate end,
    version = version + 1
  where id = v_uid
  returning * into v_profile;

  update public.invitations set status = 'accepted', accepted_at = now() where id = v_inv.id;
  return v_profile;
end $$;

create or replace function public.admin_update_member(
  p_member uuid,
  p_role text default null,
  p_active boolean default null,
  p_team_id uuid default null,
  p_clear_team boolean default false,
  p_job_title text default null,
  p_weekly_capacity_hours numeric default null,
  p_internal_cost_rate numeric default null,
  p_default_bill_rate numeric default null
) returns public.profiles
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid := public.my_org();
  v_actor_owner boolean := public.is_org_owner();
  v_target public.profiles;
  v_role_changing boolean;
begin
  if not public.is_org_admin() then
    raise exception 'Only organization owners and admins can manage members.' using errcode = '42501';
  end if;
  select * into v_target from public.profiles where id = p_member and org_id = v_org for update;
  if not found then
    raise exception 'Member not found.' using errcode = 'P0002';
  end if;

  v_role_changing := p_role is not null and p_role <> v_target.role;
  if v_target.id = v_uid and (v_role_changing or p_active is false) then
    raise exception 'You cannot change your own role or deactivate yourself.' using errcode = '42501';
  end if;
  if p_role is not null and p_role not in ('org_owner','admin','delivery_lead','project_manager','worker','finance_reviewer','client_guest') then
    raise exception 'Unknown role "%".', p_role using errcode = '22023';
  end if;
  if not v_actor_owner then
    if v_target.role = 'org_owner' then
      raise exception 'Only an organization owner can modify another owner.' using errcode = '42501';
    end if;
    if v_role_changing and (p_role in ('org_owner', 'admin') or v_target.role in ('org_owner', 'admin')) then
      raise exception 'Only an organization owner can grant or remove Owner or Admin roles.' using errcode = '42501';
    end if;
  end if;
  if v_role_changing and (p_role = 'client_guest' or v_target.role = 'client_guest') then
    raise exception 'Client guest access is tied to a specific client. Revoke this member and send a new invitation instead.'
      using errcode = '42501';
  end if;
  if v_target.role = 'org_owner' and ((v_role_changing and p_role <> 'org_owner') or p_active is false)
     and not exists (select 1 from public.profiles
                     where org_id = v_org and role = 'org_owner' and active and id <> v_target.id) then
    raise exception 'An organization must keep at least one active owner.' using errcode = '42501';
  end if;
  if p_team_id is not null and not exists (select 1 from public.teams where id = p_team_id and org_id = v_org) then
    raise exception 'Team not found in this organization.' using errcode = 'P0002';
  end if;
  if coalesce(p_weekly_capacity_hours, 0) < 0 or coalesce(p_weekly_capacity_hours, 0) > 80
     or coalesce(p_internal_cost_rate, 0) < 0 or coalesce(p_default_bill_rate, 0) < 0 then
    raise exception 'Capacity must be 0-80 hours and rates cannot be negative.' using errcode = '22023';
  end if;

  update public.profiles set
    role = coalesce(p_role, role),
    active = coalesce(p_active, active),
    team_id = case when p_clear_team then null else coalesce(p_team_id, team_id) end,
    job_title = coalesce(nullif(trim(p_job_title), ''), job_title),
    weekly_capacity_hours = coalesce(p_weekly_capacity_hours, weekly_capacity_hours),
    internal_cost_rate = coalesce(p_internal_cost_rate, internal_cost_rate),
    default_bill_rate = coalesce(p_default_bill_rate, default_bill_rate),
    version = version + 1
  where id = v_target.id
  returning * into v_target;
  return v_target;
end $$;

-- ============================================================================
-- 7. Intake conversion (approved requests only, once)
-- ============================================================================

create or replace function public.convert_intake_to_project(
  p_intake uuid,
  p_team_id uuid default null,
  p_code text default null,
  p_client_visible boolean default false,
  p_assign_member uuid default null,
  p_weekly_hours numeric default null
) returns public.projects
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid := public.my_org();
  v_req public.intake_requests;
  v_tpl public.project_templates;
  v_project public.projects;
  v_team uuid;
  v_client_code text;
  v_start_monday date;
  v_week int := 0;
  v_prev_ms uuid := null;
  v_phase_ids uuid[] := '{}';
  v_phase_ends date[] := '{}';
  v_phase_id uuid;
  v_ms_id uuid;
  v_end date;
  ph jsonb;
  t jsonb;
  r jsonb;
  i int;
  w int;
begin
  if not public.is_delivery_manager() then
    raise exception 'You do not have permission to convert intake requests.' using errcode = '42501';
  end if;
  select * into v_req from public.intake_requests where id = p_intake and org_id = v_org for update;
  if not found then
    raise exception 'Intake request not found.' using errcode = 'P0002';
  end if;
  if v_req.converted_project_id is not null or v_req.status = 'converted' then
    raise exception 'This intake request was already converted into a project.' using errcode = 'P0001';
  end if;
  if v_req.status <> 'approved' then
    raise exception 'Only approved requests can be converted (this one is "%").', v_req.status using errcode = 'P0001';
  end if;
  if p_team_id is not null and not exists (select 1 from public.teams where id = p_team_id and org_id = v_org) then
    raise exception 'Team not found in this organization.' using errcode = 'P0002';
  end if;
  if p_assign_member is not null and not exists (
       select 1 from public.profiles where id = p_assign_member and org_id = v_org and active and role <> 'client_guest') then
    raise exception 'Assignee not found in this organization.' using errcode = 'P0002';
  end if;

  v_team := coalesce(p_team_id, (select id from public.teams where org_id = v_org order by created_at limit 1));
  select code into v_client_code from public.clients where id = v_req.client_id and org_id = v_org;
  if v_req.template_id is not null then
    select * into v_tpl from public.project_templates where id = v_req.template_id and org_id = v_org;
  end if;
  v_start_monday := date_trunc('week', v_req.desired_start_date)::date;

  insert into public.projects (
    org_id, workspace_id, portfolio_id, client_id, team_id, code, name, description, status, health,
    billing_model, budget_amount, planned_hours, default_bill_rate, start_date, end_date,
    baseline_start_date, baseline_end_date, manager_id, client_visible)
  values (
    v_org, v_req.workspace_id, v_req.portfolio_id, v_req.client_id, v_team,
    coalesce(nullif(trim(p_code), ''), coalesce(v_client_code, 'PRJ') || '-' || (100 + floor(random() * 899))::int),
    v_req.title, v_req.summary, 'active', 'on_track', v_req.billing_model, v_req.estimated_budget,
    greatest(80, round(v_req.estimated_budget / 185)), 185,
    v_req.desired_start_date, v_req.desired_end_date, v_req.desired_start_date, v_req.desired_end_date,
    coalesce(v_req.owner_id, v_uid), coalesce(p_client_visible, false))
  returning * into v_project;

  if v_tpl.id is not null then
    i := 0;
    for ph in select * from jsonb_array_elements(v_tpl.default_phases) loop
      i := i + 1;
      v_end := v_start_monday + ((v_week + (ph->>'duration_weeks')::int) * 7 - 3);
      insert into public.project_phases (org_id, project_id, name, order_index, start_date, end_date, baseline_end_date)
      values (v_org, v_project.id, ph->>'name', i, v_start_monday + v_week * 7, v_end, v_end)
      returning id into v_phase_id;
      insert into public.milestones (org_id, project_id, phase_id, title, due_date, baseline_due_date, depends_on_milestone_id, deliverable_summary)
      values (v_org, v_project.id, v_phase_id, ph->>'milestone_title', v_end, v_end, v_prev_ms, 'Deliverable for ' || (ph->>'name'))
      returning id into v_ms_id;
      v_prev_ms := v_ms_id;
      v_phase_ids := v_phase_ids || v_phase_id;
      v_phase_ends := v_phase_ends || v_end;
      v_week := v_week + (ph->>'duration_weeks')::int;
    end loop;

    for t in select * from jsonb_array_elements(v_tpl.default_tasks) loop
      i := coalesce((t->>'phase_index')::int, 0) + 1;
      if i > coalesce(array_length(v_phase_ids, 1), 0) then i := 1; end if;
      insert into public.tasks (org_id, project_id, phase_id, team_id, title, description, owner_id, placeholder_role,
                                status, priority, estimated_hours, due_date, activity)
      values (v_org, v_project.id, v_phase_ids[i], v_team, t->>'title',
              'Generated from template "' || v_tpl.name || '"', p_assign_member,
              case when p_assign_member is null then coalesce(v_tpl.default_roles->0->>'role_label', 'Engineer') end,
              'todo', coalesce(t->>'priority', 'medium'), coalesce((t->>'estimated_hours')::numeric, 0),
              coalesce(v_phase_ends[i], v_req.desired_end_date),
              jsonb_build_array(jsonb_build_object('actor_id', v_uid, 'action', 'Created from intake conversion', 'created_at', now())));
    end loop;

    i := 0;
    for r in select * from jsonb_array_elements(v_tpl.default_roles) loop
      i := i + 1;
      for w in 0 .. least(coalesce((r->>'weeks')::int, 0), 4) - 1 loop
        insert into public.capacity_allocations (org_id, project_id, user_id, placeholder_role, week_start, hours,
                                                 allocation_type, bill_rate_override, cost_rate_override, notes)
        values (v_org, v_project.id,
                case when i = 1 then p_assign_member end,
                case when i = 1 and p_assign_member is not null then null else r->>'role_label' end,
                v_start_monday + w * 7,
                case when i = 1 and p_weekly_hours is not null then p_weekly_hours else (r->>'hours_per_week')::numeric end,
                'soft', (r->>'bill_rate')::numeric, (r->>'cost_rate')::numeric, 'Initial demand from ' || v_tpl.name);
      end loop;
    end loop;
  elsif p_assign_member is not null then
    insert into public.capacity_allocations (org_id, project_id, user_id, week_start, hours, allocation_type, notes)
    values (v_org, v_project.id, p_assign_member, v_start_monday, coalesce(p_weekly_hours, 20), 'hard', 'Initial conversion booking');
  end if;

  update public.intake_requests
  set status = 'converted', converted_project_id = v_project.id, version = version + 1
  where id = v_req.id;

  return v_project;
end $$;

-- ============================================================================
-- 8. Capacity scenarios: publish applies only the draft's changes (fixes H5)
-- ============================================================================

alter table public.capacity_scenarios add column if not exists base_allocations jsonb;

create or replace function public.guard_scenario_write() returns trigger
language plpgsql as $$
begin
  if not public.is_client_request() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'draft' or new.published_at is not null or new.published_by is not null
       or new.publish_history <> '[]'::jsonb then
      raise exception 'Scenarios start as drafts.' using errcode = '42501';
    end if;
    return new;
  end if;
  if old.status <> 'draft' then
    raise exception 'Only draft scenarios can be edited.' using errcode = '42501';
  end if;
  if new.status not in ('draft', 'archived')
     or (new.published_at, new.published_by, new.publish_history, new.base_allocations, new.created_by)
        is distinct from (old.published_at, old.published_by, old.publish_history, old.base_allocations, old.created_by) then
    raise exception 'Use publish_scenario() to publish a scenario.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_scenario_write on public.capacity_scenarios;
create trigger trg_guard_scenario_write before insert or update on public.capacity_scenarios
  for each row execute function public.guard_scenario_write();

drop policy if exists scenarios_write on public.capacity_scenarios;
create policy scenarios_write on public.capacity_scenarios for all
  using (org_id = public.my_org() and public.is_delivery_manager())
  with check (org_id = public.my_org() and public.is_delivery_manager());

drop policy if exists allocations_write on public.capacity_allocations;
create policy allocations_write on public.capacity_allocations for all
  using (org_id = public.my_org() and public.is_delivery_manager())
  with check (org_id = public.my_org() and public.is_delivery_manager());

-- Conflict detection relies on version numbers, so every change to a live allocation bumps it,
-- whether or not the client remembered to.
create or replace function public.bump_allocation_version() returns trigger
language plpgsql as $$
begin
  if new.version <= old.version then
    new.version := old.version + 1;
  end if;
  return new;
end $$;

drop trigger if exists trg_bump_allocation_version on public.capacity_allocations;
create trigger trg_bump_allocation_version before update on public.capacity_allocations
  for each row execute function public.bump_allocation_version();

create or replace function public.wp_try_uuid(p text) returns uuid
language plpgsql immutable as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;

create or replace function public.publish_scenario(p_scenario uuid, p_note text default null)
returns public.capacity_scenarios
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_scn public.capacity_scenarios;
  v_base jsonb;
  v_conflicts text[] := '{}';
  v_prev_hours numeric;
  v_next_hours numeric;
  v_name text;
  d jsonb;
  b jsonb;
  v_live public.capacity_allocations;
  v_id uuid;
begin
  if not public.can_publish_scenario() then
    raise exception 'Only Delivery Leads, Admins, or Org Owners can publish capacity scenarios.' using errcode = '42501';
  end if;
  select * into v_scn from public.capacity_scenarios
  where id = p_scenario and org_id = public.my_org()
  for update;
  if not found then
    raise exception 'Scenario not found.' using errcode = 'P0002';
  end if;
  if v_scn.status <> 'draft' then
    raise exception 'This scenario has already been published or archived.' using errcode = 'P0001';
  end if;

  -- Serialize with other publishes and planners editing this organization's live plan.
  perform 1 from public.capacity_allocations where org_id = v_scn.org_id for update;

  -- Scenarios without a base snapshot (created before 003) use the matching live rows,
  -- so they can add or change allocations but never delete live ones.
  if v_scn.base_allocations is not null then
    v_base := v_scn.base_allocations;
  else
    select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) into v_base
    from public.capacity_allocations a
    where a.org_id = v_scn.org_id
      and a.id::text in (select x->>'id' from jsonb_array_elements(v_scn.allocations) x);
  end if;

  -- Validate every draft row belongs to this organization.
  for d in select * from jsonb_array_elements(v_scn.allocations) loop
    if not exists (select 1 from public.projects where id = public.wp_try_uuid(d->>'project_id') and org_id = v_scn.org_id) then
      raise exception 'Draft allocation % references a project outside this organization.', d->>'id' using errcode = '42501';
    end if;
    if d->>'user_id' is not null and not exists (
         select 1 from public.profiles where id = public.wp_try_uuid(d->>'user_id') and org_id = v_scn.org_id) then
      raise exception 'Draft allocation % references a member outside this organization.', d->>'id' using errcode = '42501';
    end if;
  end loop;

  -- Detect conflicts before changing anything.
  for d in select * from jsonb_array_elements(v_scn.allocations) loop
    select x into b from jsonb_array_elements(v_base) x where x->>'id' = d->>'id';
    v_id := public.wp_try_uuid(d->>'id');
    if b is null then
      if v_id is not null and exists (select 1 from public.capacity_allocations where id = v_id) then
        v_conflicts := v_conflicts || (d->>'id');
      end if;
    elsif (d->>'project_id', d->>'user_id', d->>'placeholder_role', (d->>'week_start')::date, (d->>'hours')::numeric,
           d->>'allocation_type', coalesce(d->>'notes', ''))
          is distinct from
          (b->>'project_id', b->>'user_id', b->>'placeholder_role', (b->>'week_start')::date, (b->>'hours')::numeric,
           b->>'allocation_type', coalesce(b->>'notes', '')) then
      select * into v_live from public.capacity_allocations where id = v_id and org_id = v_scn.org_id;
      if not found or v_live.version <> (b->>'version')::int then
        v_conflicts := v_conflicts || (d->>'id');
      end if;
    end if;
    b := null;
  end loop;
  for b in select x from jsonb_array_elements(v_base) x
           where not exists (select 1 from jsonb_array_elements(v_scn.allocations) y where y->>'id' = x->>'id') loop
    select * into v_live from public.capacity_allocations where id = public.wp_try_uuid(b->>'id') and org_id = v_scn.org_id;
    if found and v_live.version <> (b->>'version')::int then
      v_conflicts := v_conflicts || (b->>'id');
    end if;
  end loop;
  if array_length(v_conflicts, 1) > 0 then
    raise exception 'The live plan changed after this draft was created, so it cannot be published safely (%). Create a fresh draft from the current plan.',
      array_to_string(v_conflicts, ', ') using errcode = '40001';
  end if;

  select coalesce(sum(hours), 0) into v_prev_hours from public.capacity_allocations where org_id = v_scn.org_id;

  -- Removals
  delete from public.capacity_allocations a
  where a.org_id = v_scn.org_id
    and a.id::text in (select x->>'id' from jsonb_array_elements(v_base) x)
    and a.id::text not in (select y->>'id' from jsonb_array_elements(v_scn.allocations) y);

  -- Modifications and additions
  for d in select * from jsonb_array_elements(v_scn.allocations) loop
    select x into b from jsonb_array_elements(v_base) x where x->>'id' = d->>'id';
    if b is null then
      insert into public.capacity_allocations (id, org_id, project_id, user_id, placeholder_role, week_start, hours,
                                               allocation_type, bill_rate_override, cost_rate_override, notes, version)
      values (coalesce(public.wp_try_uuid(d->>'id'), gen_random_uuid()), v_scn.org_id, (d->>'project_id')::uuid,
              public.wp_try_uuid(d->>'user_id'), d->>'placeholder_role', (d->>'week_start')::date, (d->>'hours')::numeric,
              coalesce(d->>'allocation_type', 'soft'), (d->>'bill_rate_override')::numeric, (d->>'cost_rate_override')::numeric,
              coalesce(d->>'notes', ''), 1);
    else
      update public.capacity_allocations set
        project_id = (d->>'project_id')::uuid,
        user_id = public.wp_try_uuid(d->>'user_id'),
        placeholder_role = d->>'placeholder_role',
        week_start = (d->>'week_start')::date,
        hours = (d->>'hours')::numeric,
        allocation_type = d->>'allocation_type',
        notes = coalesce(d->>'notes', ''),
        version = version + 1
      where id = (d->>'id')::uuid and org_id = v_scn.org_id
        and (project_id::text, user_id::text, placeholder_role, week_start, hours, allocation_type, notes)
            is distinct from
            (d->>'project_id', d->>'user_id', d->>'placeholder_role', (d->>'week_start')::date, (d->>'hours')::numeric,
             d->>'allocation_type', coalesce(d->>'notes', ''));
    end if;
    b := null;
  end loop;

  update public.projects p
  set end_date = (o.value->>'end_date')::date, version = p.version + 1
  from jsonb_each(v_scn.project_date_overrides) o
  where p.id = public.wp_try_uuid(o.key) and p.org_id = v_scn.org_id;

  select coalesce(sum(hours), 0) into v_next_hours from public.capacity_allocations where org_id = v_scn.org_id;
  select full_name into v_name from public.profiles where id = v_uid;

  update public.capacity_scenarios set
    status = 'published',
    published_at = now(),
    published_by = v_uid,
    version = version + 1,
    publish_history = jsonb_build_array(jsonb_build_object(
      'published_at', now(),
      'published_by_name', coalesce(v_name, ''),
      'summary', coalesce(nullif(trim(p_note), ''), 'Published "' || v_scn.name || '" to live capacity schedule.'),
      'hours_delta', v_next_hours - v_prev_hours)) || publish_history
  where id = v_scn.id
  returning * into v_scn;

  return v_scn;
end $$;

-- ============================================================================
-- 9. Append-only audit log written by triggers (fixes M1)
-- ============================================================================

-- Audit rows must outlive the people and records they describe.
alter table public.audit_logs drop constraint if exists audit_logs_actor_id_fkey;

create or replace function public.audit_row_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_org uuid;
  v_actor uuid := auth.uid();
  v_name text;
  v_details text;
  v_key text;
begin
  v_org := case when tg_table_name = 'organizations' then (v_row->>'id')::uuid else (v_row->>'org_id')::uuid end;
  if v_org is null then
    return null;
  end if;

  if tg_op = 'UPDATE' then
    select string_agg(n.key, ', ' order by n.key) into v_details
    from jsonb_each(v_new) n
    where n.value is distinct from v_old->n.key and n.key not in ('version', 'updated_at');
    if v_details is null then
      return null; -- nothing meaningful changed
    end if;
    foreach v_key in array array['status', 'role', 'active', 'approval_status', 'org_id', 'client_id'] loop
      if v_new ? v_key and v_new->v_key is distinct from v_old->v_key then
        v_details := v_details || '; ' || v_key || ': ' || coalesce(v_old->>v_key, 'null') || ' -> ' || coalesce(v_new->>v_key, 'null');
      end if;
    end loop;
  else
    v_details := lower(tg_op);
  end if;

  select full_name into v_name from public.profiles where id = v_actor;
  insert into public.audit_logs (org_id, actor_id, actor_name, action, entity_type, entity_id, details)
  values (v_org, v_actor, coalesce(v_name, case when v_actor is null then 'system' else 'unknown' end),
          tg_table_name || '.' || lower(tg_op), tg_table_name, coalesce(v_row->>'id', ''), left(v_details, 1000));
  return null;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array['organizations', 'profiles', 'invitations', 'timesheets', 'time_entries', 'rate_cards',
                           'projects', 'capacity_scenarios', 'capacity_allocations', 'intake_requests', 'billable_codes'] loop
    execute format('drop trigger if exists trg_audit_%1$s on public.%1$I', t);
    execute format('create trigger trg_audit_%1$s after insert or update or delete on public.%1$I
                    for each row execute function public.audit_row_change()', t);
  end loop;
end $$;

revoke insert, update, delete, truncate on public.audit_logs from anon, authenticated;

create or replace function public.guard_audit_log() returns trigger
language plpgsql as $$
begin
  if coalesce(current_setting('workpulse.audit_maintenance', true), '') <> 'on' then
    raise exception 'audit_logs is append-only.' using errcode = '42501';
  end if;
  return coalesce(old, new);
end $$;

drop trigger if exists trg_audit_logs_append_only on public.audit_logs;
create trigger trg_audit_logs_append_only before update or delete on public.audit_logs
  for each row execute function public.guard_audit_log();
drop trigger if exists trg_audit_logs_no_truncate on public.audit_logs;
create trigger trg_audit_logs_no_truncate before truncate on public.audit_logs
  for each statement execute function public.guard_audit_log();

-- ============================================================================
-- 10. Function privileges: RPCs are for signed-in users only
-- ============================================================================

revoke execute on function public.submit_timesheet(date) from public, anon;
revoke execute on function public.review_timesheet(uuid, text, text) from public, anon;
revoke execute on function public.client_portal_hours() from public, anon;
revoke execute on function public.accept_invitation(text) from public, anon;
revoke execute on function public.admin_update_member(uuid, text, boolean, uuid, boolean, text, numeric, numeric, numeric) from public, anon;
revoke execute on function public.convert_intake_to_project(uuid, uuid, text, boolean, uuid, numeric) from public, anon;
revoke execute on function public.publish_scenario(uuid, text) from public, anon;
revoke execute on function public.audit_row_change() from public, anon, authenticated;

grant execute on function public.submit_timesheet(date) to authenticated;
grant execute on function public.review_timesheet(uuid, text, text) to authenticated;
grant execute on function public.client_portal_hours() to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.admin_update_member(uuid, text, boolean, uuid, boolean, text, numeric, numeric, numeric) to authenticated;
grant execute on function public.convert_intake_to_project(uuid, uuid, text, boolean, uuid, numeric) to authenticated;
grant execute on function public.publish_scenario(uuid, text) to authenticated;
