-- WorkPulse Commercial Platform Representative Seed (for Supabase SQL Editor / local Supabase)
-- Run AFTER 001_schema.sql and 002_workpulse_commercial_platform.sql
-- Provisions two isolated organizations (Northstar Digital and Meridian Advisory) to verify multi-tenant RLS.

insert into public.organizations (id, name, slug) values
  ('10000000-0000-0000-0000-000000000001', 'Northstar Digital', 'northstar-digital'),
  ('20000000-0000-0000-0000-000000000002', 'Meridian Advisory', 'meridian-advisory')
on conflict (id) do nothing;

insert into public.workspaces (id, org_id, name, description) values
  ('11000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Northstar Delivery Ops', 'Client delivery, consulting, and engineering'),
  ('21000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'Meridian Core', 'Isolated second organization for tenant verification')
on conflict (id) do nothing;

insert into public.clients (id, org_id, name, code, industry, primary_contact_name, primary_contact_email, portal_enabled) values
  ('12000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Helion Energy', 'HLN', 'Clean Energy', 'Claire Vance', 'claire@helion.example', true),
  ('12000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Veridian Health', 'VRD', 'Healthcare', 'Dr. Marcus Lin', 'mlin@veridian.example', true),
  ('22000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'Kestrel Logistics', 'KST', 'Logistics', 'Omar Tariq', 'omar@kestrel.example', false)
on conflict (id) do nothing;

insert into public.portfolios (id, org_id, workspace_id, name, program_name, description) values
  ('13000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', 'Grid & Cloud Transformation', 'Q4-Q1 Enterprise Modernization', 'High-priority platform modernization engagements'),
  ('23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '21000000-0000-0000-0000-000000000002', 'Meridian Confidential Portfolio', 'Private Advisory', 'Must never be visible to Northstar Digital')
on conflict (id) do nothing;

insert into public.billable_codes (id, org_id, code, label, billable, rate_multiplier) values
  ('14000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'BILL-STD', 'Standard Client Delivery', true, 1.0),
  ('14000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'BILL-ARCH', 'Architecture Advisory', true, 1.2),
  ('14000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'INT-OPS', 'Internal Operations (Non-Billable)', false, 0.0)
on conflict (id) do nothing;
