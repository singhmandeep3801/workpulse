-- Demo logins (password for all: password123)
insert into public.teams (id, name) values ('00000000-0000-0000-0000-0000000000a1', 'Demo Team');

insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
select '00000000-0000-0000-0000-000000000000', v.id::uuid, 'authenticated','authenticated', v.email,
  crypt('password123', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('full_name', v.name, 'role', v.role), now(), now(), '','','',''
from (values
  ('00000000-0000-0000-0000-0000000000b1','manager@demo.test','Maya Manager','manager'),
  ('00000000-0000-0000-0000-0000000000b2','worker1@demo.test','Wes Worker','worker'),
  ('00000000-0000-0000-0000-0000000000b3','worker2@demo.test','Wendy Worker','worker')
) as v(id,email,name,role);

insert into auth.identities (id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
select gen_random_uuid(), u.id, u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', now(), now(), now()
from auth.users u where u.email in ('manager@demo.test','worker1@demo.test','worker2@demo.test');

update public.profiles set team_id = '00000000-0000-0000-0000-0000000000a1'
where id in ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000b3');

insert into public.tasks (id,title,description,owner_id,team_id,status,due_date,completed_at) values
('00000000-0000-0000-0000-0000000000c1','Write project report','Draft section 1','00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a1','completed',current_date,now() - interval '1 day'),
('00000000-0000-0000-0000-0000000000c2','Review pull requests',null,'00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a1','in_progress',current_date+2,null),
('00000000-0000-0000-0000-0000000000c3','Plan sprint',null,'00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a1','todo',current_date+5,null),
('00000000-0000-0000-0000-0000000000c4','Design survey','User survey draft','00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000a1','completed',current_date,now()),
('00000000-0000-0000-0000-0000000000c5','Update docs',null,'00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000a1','todo',current_date+3,null);

insert into public.time_entries (user_id,task_id,start_time,end_time,duration_seconds,notes) values
('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000c1', now()-interval '2 days 3 hours', now()-interval '2 days 1 hour', 7200,'Drafting'),
('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000c2', now()-interval '1 day 2 hours', now()-interval '1 day 30 minutes', 5400,null),
('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000c3', now()-interval '5 hours', now()-interval '4 hours', 3600,'Planning'),
('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000c4', now()-interval '3 hours', now()-interval '1 hour', 7200,null),
('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000c5', now()-interval '1 day 4 hours', now()-interval '1 day 3 hours', 3600,'Docs');
