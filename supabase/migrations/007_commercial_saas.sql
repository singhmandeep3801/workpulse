-- 007: Subscriptions, plan entitlements enforced in the database, client error monitoring, data retention.
-- Plan limits mirror src/lib/domain/plans.ts. Subscriptions are written only by the billing webhook
-- (service role); clients can read their own organization's row.

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null unique references public.organizations(id) on delete cascade,
  plan text not null default 'growth' check (plan in ('starter','growth','scale','enterprise')),
  status text not null default 'trialing' check (status in ('trialing','active','past_due','canceled')),
  billing_interval text not null default 'month' check (billing_interval in ('month','year')),
  seats integer not null default 10 check (seats > 0),
  trial_ends_at date,
  current_period_end date,
  provider text not null default 'none' check (provider in ('none','stripe')),
  provider_customer_id text,
  provider_mode text check (provider_mode in ('test','live')),
  created_at timestamptz not null default now(),
  version integer not null default 1
);
alter table public.subscriptions enable row level security;
revoke insert, update, delete on public.subscriptions from anon, authenticated;
create policy subscriptions_read on public.subscriptions for select using (org_id = public.my_org() and public.is_internal());

create table if not exists public.client_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  level text not null check (level in ('error','warning','info')),
  source text not null,
  message text not null check (length(message) <= 500),
  context jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.client_events enable row level security;
create policy client_events_insert on public.client_events for insert
  with check (org_id = public.my_org() and user_id = auth.uid());
create policy client_events_read on public.client_events for select using (org_id = public.my_org() and public.is_org_admin());

-- New organizations start a 14-day Growth trial.
create or replace function public.start_trial_subscription() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.subscriptions (org_id, plan, status, seats, trial_ends_at)
  values (new.id, 'growth', 'trialing', 10, (now() + interval '14 days')::date)
  on conflict (org_id) do nothing;
  return new;
end $$;
drop trigger if exists trg_start_trial on public.organizations;
create trigger trg_start_trial after insert on public.organizations for each row execute function public.start_trial_subscription();

-- Effective plan: lapsed or expired subscriptions fall back to Starter; no row means Growth (pre-billing orgs).
create or replace function public.org_plan(p_org uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when s.status = 'canceled' then 'starter'
      when s.status = 'trialing' and s.trial_ends_at is not null and s.trial_ends_at < current_date then 'starter'
      else s.plan end
    from public.subscriptions s where s.org_id = p_org), 'growth')
$$;

create or replace function public.plan_allows(p_org uuid, p_feature text) returns boolean
language sql stable security definer set search_path = public as $$
  select case public.org_plan(p_org)
    when 'starter' then p_feature in ('documents')
    when 'growth' then p_feature in ('documents','scenarios','client_portal','integrations','automation','advanced_reports')
    else true end
$$;

create or replace function public.plan_limit(p_org uuid, p_kind text) returns integer
language sql stable security definer set search_path = public as $$
  select case p_kind
    when 'seats' then case public.org_plan(p_org)
      when 'starter' then 5
      when 'growth' then least(coalesce((select seats from public.subscriptions where org_id = p_org and plan = 'growth'), 25), 25)
      when 'scale' then least(coalesce((select seats from public.subscriptions where org_id = p_org and plan = 'scale'), 150), 150)
      else coalesce((select seats from public.subscriptions where org_id = p_org), 100000) end
    when 'active_projects' then case public.org_plan(p_org) when 'starter' then 10 else null end
    when 'automation_rules' then case public.org_plan(p_org) when 'starter' then 0 when 'growth' then 10 when 'scale' then 100 else 1000 end
  end
$$;

create or replace function public.enforce_entitlements() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_org uuid := new.org_id;
  v_limit integer;
  v_used integer;
begin
  if tg_table_name = 'capacity_scenarios' and tg_op = 'INSERT' and not public.plan_allows(v_org, 'scenarios') then
    raise exception 'Scenario planning is not included in your plan.' using errcode = '42501';
  elsif tg_table_name = 'project_documents' and tg_op = 'INSERT' and not public.plan_allows(v_org, 'documents') then
    raise exception 'Project documents are not included in your plan.' using errcode = '42501';
  elsif tg_table_name = 'integration_connections' and tg_op = 'INSERT' then
    if not public.plan_allows(v_org, case when new.provider in ('xero','quickbooks') then 'accounting_sync' else 'integrations' end) then
      raise exception 'This integration is not included in your plan.' using errcode = '42501';
    end if;
  elsif tg_table_name = 'automation_rules' and tg_op = 'INSERT' then
    select count(*) into v_used from public.automation_rules where org_id = v_org;
    if not public.plan_allows(v_org, 'automation') or v_used >= public.plan_limit(v_org, 'automation_rules') then
      raise exception 'Automation rule limit reached for your plan.' using errcode = '42501';
    end if;
  elsif tg_table_name = 'projects' then
    if new.client_visible and (tg_op = 'INSERT' or not old.client_visible) and not public.plan_allows(v_org, 'client_portal') then
      raise exception 'The client portal is not included in your plan.' using errcode = '42501';
    end if;
    if new.status in ('active','planning') and (tg_op = 'INSERT' or old.status not in ('active','planning')) then
      v_limit := public.plan_limit(v_org, 'active_projects');
      select count(*) into v_used from public.projects where org_id = v_org and status in ('active','planning') and id <> new.id;
      if v_limit is not null and v_used >= v_limit then
        raise exception 'Active project limit (%) reached for your plan.', v_limit using errcode = '42501';
      end if;
    end if;
  elsif tg_table_name = 'invitations' and tg_op = 'INSERT' then
    if new.role = 'client_guest' then
      if not public.plan_allows(v_org, 'client_portal') then
        raise exception 'The client portal is not included in your plan.' using errcode = '42501';
      end if;
    else
      select (select count(*) from public.profiles where org_id = v_org and active and role <> 'client_guest')
           + (select count(*) from public.invitations where org_id = v_org and status = 'pending' and role <> 'client_guest')
        into v_used;
      v_limit := public.plan_limit(v_org, 'seats');
      if v_used >= v_limit then
        raise exception 'All % seats are in use. Add seats or upgrade your plan.', v_limit using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['capacity_scenarios','project_documents','integration_connections','automation_rules','projects','invitations'] loop
    execute format('drop trigger if exists trg_entitlements on public.%I', t);
    execute format('create trigger trg_entitlements before insert or update on public.%I for each row execute function public.enforce_entitlements()', t);
  end loop;
end $$;

-- Data retention (owners): removes old notifications and client events. Approved time and audit history are kept.
create or replace function public.apply_retention(p_days integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_n integer; v_e integer;
begin
  if not public.is_org_owner() then raise exception 'Only an organization owner can apply data retention.' using errcode = '42501'; end if;
  if p_days < 30 then raise exception 'Retention must be at least 30 days.'; end if;
  delete from public.notifications where org_id = public.my_org() and created_at < now() - make_interval(days => p_days);
  get diagnostics v_n = row_count;
  delete from public.client_events where org_id = public.my_org() and created_at < now() - make_interval(days => p_days);
  get diagnostics v_e = row_count;
  insert into public.audit_logs (org_id, actor_id, actor_name, action, entity_type, entity_id, details)
  select public.my_org(), auth.uid(), coalesce(full_name, 'owner'), 'governance.retention', 'organization', public.my_org()::text,
         format('Applied %s-day retention: %s notifications, %s events removed', p_days, v_n, v_e)
  from public.profiles where id = auth.uid();
  return jsonb_build_object('removedNotifications', v_n, 'removedEvents', v_e);
end $$;

revoke execute on function public.apply_retention(integer) from public, anon;
grant execute on function public.apply_retention(integer) to authenticated;
revoke execute on function public.org_plan(uuid), public.plan_allows(uuid, text), public.plan_limit(uuid, text) from public, anon;
grant execute on function public.org_plan(uuid), public.plan_allows(uuid, text), public.plan_limit(uuid, text) to authenticated;
