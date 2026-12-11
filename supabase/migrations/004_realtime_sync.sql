-- 004: Realtime change feed for cross-device sync.
-- Supabase Realtime only delivers rows the subscriber can SELECT under RLS, so this exposes nothing new.
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['organizations','workspaces','teams','profiles','clients','invitations','holidays','time_off',
      'portfolios','project_templates','rate_cards','billable_codes','intake_requests','projects','project_phases','milestones',
      'tasks','risks_issues','project_status_updates','capacity_allocations','capacity_scenarios','timesheets','time_entries',
      'active_timers','notifications','saved_views']
    loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
