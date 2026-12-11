-- 006: Integration connections, automation rules, project documents, member notifications.
-- Secrets (OAuth tokens, API keys) never live in client-readable tables: they are stored in
-- integration_secrets, which has no client grants and is used only by Edge Functions (service role).

create table if not exists public.integration_connections (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  provider text not null check (provider in ('microsoft365','google_workspace','xero','quickbooks','slack','webhook','sharepoint','google_drive')),
  status text not null default 'configured' check (status in ('configured','pending_authorization','connected','error','disabled')),
  settings jsonb not null default '{}'::jsonb,
  connected_by uuid references public.profiles(id) on delete set null,
  connected_at timestamptz,
  last_sync_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  version integer not null default 1,
  unique (org_id, provider)
);

create table if not exists public.integration_secrets (
  connection_id uuid primary key references public.integration_connections(id) on delete cascade,
  access_token text,
  refresh_token text,
  expires_at timestamptz,
  external_tenant_id text,
  updated_at timestamptz not null default now()
);
revoke all on public.integration_secrets from anon, authenticated;
alter table public.integration_secrets enable row level security; -- no policies: service role only

create table if not exists public.automation_rules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  trigger text not null,
  conditions jsonb not null default '[]'::jsonb,
  actions jsonb not null default '[]'::jsonb,
  enabled boolean not null default true,
  run_count integer not null default 0,
  last_run_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  version integer not null default 1
);

create table if not exists public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  rule_id uuid references public.automation_rules(id) on delete cascade,
  trigger text not null,
  status text not null check (status in ('success','skipped','failed','queued')),
  detail text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.project_documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  mime_type text not null default 'application/octet-stream',
  size_bytes bigint not null default 0 check (size_bytes >= 0 and size_bytes <= 52428800),
  storage_path text not null,
  uploaded_by uuid references public.profiles(id) on delete set null,
  client_visible boolean not null default false,
  created_at timestamptz not null default now(),
  version integer not null default 1
);

alter table public.integration_connections enable row level security;
alter table public.automation_rules enable row level security;
alter table public.automation_runs enable row level security;
alter table public.project_documents enable row level security;

-- Integrations and automation: owners/admins manage; delivery leads can read.
create policy integrations_read on public.integration_connections for select
  using (org_id = public.my_org() and public.has_role('org_owner','admin','delivery_lead'));
create policy integrations_manage on public.integration_connections for all
  using (org_id = public.my_org() and public.is_org_admin())
  with check (org_id = public.my_org() and public.is_org_admin() and status in ('configured','pending_authorization','disabled'));
-- 'connected' and 'error' are set only by Edge Functions after a real token exchange.

create policy automation_read on public.automation_rules for select
  using (org_id = public.my_org() and public.has_role('org_owner','admin','delivery_lead'));
create policy automation_manage on public.automation_rules for all
  using (org_id = public.my_org() and public.is_org_admin())
  with check (org_id = public.my_org() and public.is_org_admin());

create policy automation_runs_read on public.automation_runs for select
  using (org_id = public.my_org() and public.has_role('org_owner','admin','delivery_lead'));
create policy automation_runs_insert on public.automation_runs for insert
  with check (org_id = public.my_org() and public.is_internal()
              and exists (select 1 from public.automation_rules r where r.id = rule_id and r.org_id = public.my_org()));

-- Documents: internal members of the org; client guests only see client-visible files of their published projects.
create policy documents_internal on public.project_documents for select
  using (org_id = public.my_org() and public.is_internal());
create policy documents_client on public.project_documents for select
  using (org_id = public.my_org() and public.my_role() = 'client_guest' and client_visible
         and exists (select 1 from public.projects p where p.id = project_id and p.client_visible and p.client_id = public.my_client()));
create policy documents_write on public.project_documents for insert
  with check (org_id = public.my_org() and public.is_internal()
              and exists (select 1 from public.projects p where p.id = project_id and p.org_id = public.my_org())
              and storage_path like (org_id::text || '/%'));
create policy documents_update on public.project_documents for update
  using (org_id = public.my_org() and (uploaded_by = auth.uid() or public.is_delivery_manager()))
  with check (org_id = public.my_org());
create policy documents_delete on public.project_documents for delete
  using (org_id = public.my_org() and (uploaded_by = auth.uid() or public.is_delivery_manager()));

-- Storage: private bucket; object paths start with the organization id.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public) values ('project-documents', 'project-documents', false)
      on conflict (id) do nothing;
    execute $p$create policy "org members read documents" on storage.objects for select to authenticated
      using (bucket_id = 'project-documents' and (storage.foldername(name))[1] = public.my_org()::text
             and (public.is_internal() or exists (select 1 from public.project_documents d where d.storage_path = name and d.client_visible
                  and exists (select 1 from public.projects p where p.id = d.project_id and p.client_visible and p.client_id = public.my_client()))))$p$;
    execute $p$create policy "org members upload documents" on storage.objects for insert to authenticated
      with check (bucket_id = 'project-documents' and (storage.foldername(name))[1] = public.my_org()::text and public.is_internal())$p$;
    execute $p$create policy "org managers delete documents" on storage.objects for delete to authenticated
      using (bucket_id = 'project-documents' and (storage.foldername(name))[1] = public.my_org()::text and public.is_internal())$p$;
  end if;
end $$;

-- Notify another member of the same organization (assignments, mentions, automation). Notifications
-- for other users cannot be inserted directly (RLS limits notifications to their recipient).
create or replace function public.notify_member(p_recipient uuid, p_category text, p_title text, p_body text, p_link text default '/inbox')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_internal() then
    raise exception 'Only organization members can send notifications.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_recipient and org_id = public.my_org() and active) then
    raise exception 'Recipient not found.' using errcode = '42501';
  end if;
  if p_category not in ('assignment','blocker','approval','mention','schedule_change','invite') then
    raise exception 'Unknown notification category.';
  end if;
  insert into public.notifications (org_id, recipient_id, category, title, body, link_to)
  values (public.my_org(), p_recipient, p_category, left(p_title, 200), left(p_body, 1000), coalesce(p_link, '/inbox'))
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.notify_member(uuid, text, text, text, text) from public, anon;
grant execute on function public.notify_member(uuid, text, text, text, text) to authenticated;

create trigger trg_audit_integration_connections after insert or update or delete on public.integration_connections
  for each row execute function public.audit_row_change();
create trigger trg_audit_automation_rules after insert or update or delete on public.automation_rules
  for each row execute function public.audit_row_change();
