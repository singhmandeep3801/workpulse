create extension if not exists pgcrypto;

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null,
  role text not null default 'worker' check (role in ('worker','manager')),
  team_id uuid references public.teams(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 200),
  description text,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  team_id uuid references public.teams(id) on delete set null,
  status text not null default 'todo' check (status in ('todo','in_progress','completed')),
  due_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  start_time timestamptz not null,
  end_time timestamptz,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  notes text,
  created_at timestamptz not null default now(),
  constraint end_after_start check (end_time is null or end_time > start_time)
);
create index on public.tasks(owner_id);
create index on public.tasks(team_id);
create index on public.time_entries(user_id, start_time);

-- Helper functions (security definer avoids RLS recursion)
create or replace function public.my_role() returns text language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() $$;
create or replace function public.my_team() returns uuid language sql stable security definer set search_path = public as
$$ select team_id from public.profiles where id = auth.uid() $$;
create or replace function public.team_of(uid uuid) returns uuid language sql stable security definer set search_path = public as
$$ select team_id from public.profiles where id = uid $$;

alter table public.teams enable row level security;
alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.time_entries enable row level security;

create policy teams_select on public.teams for select using (id = public.my_team());

create policy profiles_select_own on public.profiles for select using (id = auth.uid());
create policy profiles_select_team on public.profiles for select
  using (public.my_role() = 'manager' and team_id is not null and team_id = public.my_team());
create policy profiles_update_own on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = public.my_role() and team_id is not distinct from public.my_team());

create policy tasks_worker_all on public.tasks for all
  using (owner_id = auth.uid() and public.my_role() = 'worker')
  with check (owner_id = auth.uid() and public.my_role() = 'worker' and team_id is not distinct from public.my_team());
create policy tasks_manager_select on public.tasks for select
  using (public.my_role() = 'manager' and team_id = public.my_team());

create policy te_worker_all on public.time_entries for all
  using (user_id = auth.uid() and public.my_role() = 'worker')
  with check (user_id = auth.uid() and public.my_role() = 'worker');
create policy te_manager_select on public.time_entries for select
  using (public.my_role() = 'manager' and public.team_of(user_id) = public.my_team());

-- Signup trigger. auth.uid() is NULL inside auth triggers, so NEW.id (same value) is used.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id, new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    case when new.raw_user_meta_data->>'role' = 'manager' then 'manager' else 'worker' end
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
