-- Test data and checks for the VMS database. Every check raises an exception on failure.
-- Regions and categories come from the migration. Users are created the way Supabase Auth does it:
-- an insert into auth.users, which fires the sign-up trigger that creates the profile.
insert into auth.users(id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1','coord@example.org','{"full_name":"Volunteer Coordinator"}'),
  ('00000000-0000-0000-0000-000000000001','v1@example.org','{"full_name":"Volunteer One","region_id":"1"}'),
  ('00000000-0000-0000-0000-000000000002','v2@example.org','{"full_name":"Volunteer Two","region_id":"1"}'),
  ('00000000-0000-0000-0000-000000000003','v3@example.org','{"full_name":"Volunteer Three","region_id":"3"}');
update profiles set role = 'coordinator', region_id = 1 where id = '00000000-0000-0000-0000-0000000000c1';
update profiles set account_status = 'active';

insert into activities(id, title, description, region_id, category_id, coordinator_id, starts_at,
                       duration_minutes, location, capacity, registration_deadline, status) values
  ('aaaaaaaa-0000-0000-0000-000000000001','New Year gift preparation','Preparing holiday gifts',1,1,
   '00000000-0000-0000-0000-0000000000c1', now() + interval '3 days', 60,'UNICEF Office', 2, now() + interval '2 days','published');

-- T1: two volunteers fill the two places
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$ begin assert register_for_activity('aaaaaaaa-0000-0000-0000-000000000001') = 'registered', 'T1a'; end $$;
-- T2: the same volunteer cannot register twice
do $$ begin assert register_for_activity('aaaaaaaa-0000-0000-0000-000000000001') = 'already_registered', 'T2'; end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ begin assert register_for_activity('aaaaaaaa-0000-0000-0000-000000000001') = 'registered', 'T1b'; end $$;
-- T3: a third volunteer is refused, then joins the waiting list
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
do $$ begin assert register_for_activity('aaaaaaaa-0000-0000-0000-000000000001') = 'full', 'T3a'; end $$;
do $$ begin assert register_for_activity('aaaaaaaa-0000-0000-0000-000000000001', true) = 'waitlisted', 'T3b'; end $$;
-- T4: a cancellation promotes the first waitlisted volunteer
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select cancel_registration('aaaaaaaa-0000-0000-0000-000000000001');
do $$ begin
  assert (select status from registrations where volunteer_id = '00000000-0000-0000-0000-000000000003') = 'registered', 'T4';
  assert (select count(*) from registrations where activity_id = 'aaaaaaaa-0000-0000-0000-000000000001' and status = 'registered') = 2, 'T4 capacity';
  assert exists (select 1 from notifications where user_id = '00000000-0000-0000-0000-000000000003' and type = 'promoted'), 'T4 notify';
end $$;
-- T5: a volunteer who cancelled can register again (history row kept)
do $$ begin
  assert register_for_activity('aaaaaaaa-0000-0000-0000-000000000001', true) = 'waitlisted', 'T5';
  assert (select count(*) from registrations where volunteer_id = '00000000-0000-0000-0000-000000000001') = 2, 'T5 history';
end $$;
-- T6: registration after the deadline is closed
update activities set registration_deadline = now() - interval '1 minute' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ begin assert register_for_activity('aaaaaaaa-0000-0000-0000-000000000001') = 'closed', 'T6'; end $$;
-- T7: constraints reject invalid data
do $$ begin
  begin
    insert into activities(title, description, region_id, coordinator_id, starts_at, duration_minutes, location, capacity, registration_deadline)
    values ('x','x',1,'00000000-0000-0000-0000-0000000000c1', now(), 60, 'x', 0, now());
    raise exception 'T7 capacity 0 accepted';
  exception when check_violation then null;
  end;
end $$;
-- T8: self-registration creates a pending profile from the sign-up form data
insert into auth.users(id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000005','v5@example.org','{"full_name":"Volunteer Five","region_id":"2","phone":"+375291234567"}');
do $$ begin
  assert (select account_status = 'pending' and full_name = 'Volunteer Five' and region_id = 2 and role = 'volunteer'
            from profiles where id = '00000000-0000-0000-0000-000000000005'), 'T8';
end $$;
-- T9: an invited volunteer is active at once; the token works only once and only for its email
insert into invitations(email, token, invited_by, expires_at)
  values ('V6@example.org','tok-6','00000000-0000-0000-0000-0000000000c1', now() + interval '7 days');
insert into auth.users(id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000006','v6@example.org','{"full_name":"Volunteer Six","invite_token":"tok-6"}'),
  ('00000000-0000-0000-0000-000000000007','v7@example.org','{"full_name":"Volunteer Seven","invite_token":"tok-6"}');
do $$ begin
  assert (select account_status from profiles where id = '00000000-0000-0000-0000-000000000006') = 'active', 'T9 invited';
  assert (select accepted_at is not null from invitations where token = 'tok-6'), 'T9 accepted';
  assert (select account_status from profiles where id = '00000000-0000-0000-0000-000000000007') = 'pending', 'T9 reuse';
end $$;
-- T10: a coordinator removes a participant (the waiting list moves up) and adds one after the deadline
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select cancel_registration('aaaaaaaa-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002');
do $$ begin
  assert (select status from registrations where volunteer_id = '00000000-0000-0000-0000-000000000001'
            and activity_id = 'aaaaaaaa-0000-0000-0000-000000000001' and status <> 'cancelled') = 'registered', 'T10 promoted';
  assert register_for_activity('aaaaaaaa-0000-0000-0000-000000000001', true, '00000000-0000-0000-0000-000000000002') = 'waitlisted', 'T10 add';
end $$;
-- T11: publishing notifies the active volunteers of the activity's region only
insert into activities(id, title, description, region_id, coordinator_id, starts_at, duration_minutes, location, capacity, registration_deadline)
  values ('aaaaaaaa-0000-0000-0000-000000000003','Brest workshop','d',3,'00000000-0000-0000-0000-0000000000c1',
          now() + interval '5 days', 60, 'Brest', 5, now() + interval '4 days');
update activities set status = 'published' where id = 'aaaaaaaa-0000-0000-0000-000000000003';
do $$ begin
  assert (select array_agg(user_id) from notifications where activity_id = 'aaaaaaaa-0000-0000-0000-000000000003')
         = array['00000000-0000-0000-0000-000000000003'::uuid], 'T11';
end $$;
-- T12: cancelling an activity notifies everyone holding a live registration
update activities set status = 'cancelled' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
do $$ begin
  assert (select count(*) from notifications where activity_id = 'aaaaaaaa-0000-0000-0000-000000000001' and type = 'cancelled') = 3, 'T12';
end $$;
select 'ALL TESTS PASSED' as result;
