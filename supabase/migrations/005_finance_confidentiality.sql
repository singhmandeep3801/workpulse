-- 005: Financial confidentiality.
-- Cost and bill rates on people and allocations are readable only by finance-capable roles
-- (owner, admin, delivery lead, finance reviewer). Everyone else can still read every other column.
-- Finance roles fetch rates through finance_rates(); writes keep their existing grants and checks.

revoke select on public.profiles from anon, authenticated;
grant select (id, full_name, email, role, team_id, created_at, org_id, workspace_id, client_id, job_title, skills,
              weekly_capacity_hours, timezone, active, version) on public.profiles to authenticated;

revoke select on public.capacity_allocations from anon, authenticated;
grant select (id, org_id, project_id, user_id, placeholder_role, week_start, hours, allocation_type, notes, version)
  on public.capacity_allocations to authenticated;

create or replace function public.finance_rates() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view_finance() then
    raise exception 'Financial rates are restricted to finance roles.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'internal_cost_rate', internal_cost_rate,
                                                             'default_bill_rate', default_bill_rate))
                         from public.profiles where org_id = public.my_org()), '[]'::jsonb),
    'allocations', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'cost_rate_override', cost_rate_override,
                                                                 'bill_rate_override', bill_rate_override))
                             from public.capacity_allocations where org_id = public.my_org()), '[]'::jsonb)
  );
end $$;

revoke execute on function public.finance_rates() from public, anon;
grant execute on function public.finance_rates() to authenticated;
