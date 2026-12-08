-- Volunteer Management System: database schema (PostgreSQL / Supabase)

create table regions (
  id   smallserial primary key,
  name text not null unique
);

create table categories (
  id          serial primary key,
  name        text not null unique,
  description text
);

create table profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  full_name      text not null,
  email          text not null unique,
  phone          text,
  role           text not null default 'volunteer' check (role in ('volunteer','coordinator','admin')),
  region_id      smallint references regions(id),
  account_status text not null default 'pending' check (account_status in ('pending','active','deactivated')),
  created_at     timestamptz not null default now()
);

create table activities (
  id                    uuid primary key default gen_random_uuid(),
  title                 text not null,
  description           text not null,
  requirements          text,
  region_id             smallint not null references regions(id),
  category_id           int references categories(id),
  coordinator_id        uuid not null references profiles(id),
  starts_at             timestamptz not null,
  duration_minutes      int not null check (duration_minutes > 0),
  location              text not null,
  capacity              int not null check (capacity > 0),
  registration_deadline timestamptz not null,
  status                text not null default 'draft' check (status in ('draft','published','cancelled','completed')),
  created_at            timestamptz not null default now(),
  check (registration_deadline <= starts_at)
);

create table registrations (
  id                   uuid primary key default gen_random_uuid(),
  activity_id          uuid not null references activities(id) on delete cascade,
  volunteer_id         uuid not null references profiles(id) on delete cascade,
  status               text not null check (status in ('registered','waitlisted','cancelled','attended','no_show')),
  registered_at        timestamptz not null default now(),
  cancelled_at         timestamptz,
  attendance_marked_at timestamptz
);
-- one live registration per volunteer per activity; cancelled ones stay as history
create unique index registrations_one_live on registrations(activity_id, volunteer_id)
  where status in ('registered','waitlisted');
create index registrations_activity_status on registrations(activity_id, status, registered_at);

create table notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  activity_id uuid references activities(id) on delete set null,
  type        text not null check (type in ('new_activity','registered','waitlisted','promoted','changed','cancelled','reminder')),
  message     text not null,
  is_read     boolean not null default false,
  created_at  timestamptz not null default now()
);

create table notification_deliveries (
  id              uuid primary key default gen_random_uuid(),
  notification_id uuid not null references notifications(id) on delete cascade,
  channel         text not null check (channel in ('telegram')),
  status          text not null default 'queued' check (status in ('queued','sent','failed')),
  attempts        int not null default 0,
  last_error      text,
  sent_at         timestamptz
);

create table telegram_connections (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null unique references profiles(id) on delete cascade,
  chat_id   bigint unique,
  link_code text unique,
  is_active boolean not null default true,
  linked_at timestamptz
);

create table invitations (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  token       text not null unique,
  invited_by  uuid not null references profiles(id),
  expires_at  timestamptz not null,
  accepted_at timestamptz
);

-- Reference data
insert into regions(name) values ('Minsk city'),('Minsk region'),('Brest region'),('Vitebsk region'),
  ('Gomel region'),('Grodno region'),('Mogilev region');
insert into categories(name) values ('Event support'),('Information campaign'),('Training');

create function is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('coordinator','admin') and account_status = 'active')
$$;

create function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and account_status = 'active')
$$;

-- Registers a volunteer atomically: the activity row lock serialises concurrent requests,
-- so confirmed registrations can never exceed capacity.
-- p_volunteer_id: staff only, adds another volunteer manually (allowed after the deadline).
create function register_for_activity(p_activity_id uuid, p_join_waitlist boolean default false, p_volunteer_id uuid default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_user  uuid := coalesce(p_volunteer_id, auth.uid());
  v_act   activities%rowtype;
  v_taken int;
  v_status text;
begin
  if p_volunteer_id is not null and not is_staff() then
    raise exception 'not allowed';
  end if;
  if v_user is null or not exists (select 1 from profiles where id = v_user and account_status = 'active') then
    raise exception 'not allowed';
  end if;

  select * into v_act from activities where id = p_activity_id for update;
  if not found or v_act.status <> 'published' or (v_act.registration_deadline < now() and p_volunteer_id is null) then
    return 'closed';
  end if;

  if exists (select 1 from registrations where activity_id = p_activity_id and volunteer_id = v_user
             and status in ('registered','waitlisted')) then
    return 'already_registered';
  end if;

  select count(*) into v_taken from registrations where activity_id = p_activity_id and status = 'registered';
  if v_taken < v_act.capacity then
    v_status := 'registered';
  elsif p_join_waitlist then
    v_status := 'waitlisted';
  else
    return 'full';
  end if;

  insert into registrations(activity_id, volunteer_id, status) values (p_activity_id, v_user, v_status);
  insert into notifications(user_id, activity_id, type, message)
    values (v_user, p_activity_id, v_status, v_act.title);
  return v_status;
end $$;

-- Cancels a registration and promotes the first waitlisted volunteer.
-- p_volunteer_id: staff only, removes another volunteer.
create function cancel_registration(p_activity_id uuid, p_volunteer_id uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := coalesce(p_volunteer_id, auth.uid());
  v_old  text;
  v_next registrations%rowtype;
begin
  if p_volunteer_id is not null and not is_staff() then
    raise exception 'not allowed';
  end if;
  perform 1 from activities where id = p_activity_id for update;

  select status into v_old from registrations
   where activity_id = p_activity_id and volunteer_id = v_user and status in ('registered','waitlisted');
  if v_old is null then return; end if;

  update registrations set status = 'cancelled', cancelled_at = now()
   where activity_id = p_activity_id and volunteer_id = v_user and status = v_old;

  if v_old = 'registered' then
    select * into v_next from registrations
     where activity_id = p_activity_id and status = 'waitlisted'
     order by registered_at limit 1;
    if found then
      update registrations set status = 'registered' where id = v_next.id;
      insert into notifications(user_id, activity_id, type, message)
        values (v_next.volunteer_id, p_activity_id, 'promoted', 'A place became free');
    end if;
  end if;
end $$;

-- Administrators approve, deactivate and change the role of accounts (FR-01).
create function admin_set_profile(p_id uuid, p_role text default null, p_status text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  if p_id = auth.uid() then raise exception 'administrators cannot change their own account'; end if;
  update profiles set role = coalesce(p_role, role), account_status = coalesce(p_status, account_status)
   where id = p_id;
end $$;

-- Every new Supabase Auth user gets a profile. Self-registered users wait for approval;
-- users who sign up with a valid invitation token for their email are active at once.
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}');
  v_inv  uuid;
begin
  select id into v_inv from invitations
   where token = v_meta->>'invite_token' and lower(email) = lower(new.email)
     and accepted_at is null and expires_at > now();
  insert into profiles(id, full_name, email, phone, region_id, account_status)
  values (new.id, coalesce(nullif(v_meta->>'full_name', ''), new.email), new.email,
          nullif(v_meta->>'phone', ''), nullif(v_meta->>'region_id', '')::smallint,
          case when v_inv is null then 'pending' else 'active' end);
  update invitations set accepted_at = now() where id = v_inv;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- In-app notifications for activity changes (FR-05): new activity to active volunteers of the region,
-- cancellation and changes of time or place to everyone holding a live registration.
create function notify_activity_change() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    insert into notifications(user_id, activity_id, type, message)
      select id, new.id, 'new_activity', new.title from profiles
       where role = 'volunteer' and account_status = 'active' and region_id = new.region_id;
  elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status <> 'cancelled' then
    insert into notifications(user_id, activity_id, type, message)
      select volunteer_id, new.id, 'cancelled', new.title || ' was cancelled' from registrations
       where activity_id = new.id and status in ('registered','waitlisted');
  elsif tg_op = 'UPDATE' and new.status = 'published'
        and (new.starts_at, new.duration_minutes, new.location) is distinct from (old.starts_at, old.duration_minutes, old.location) then
    insert into notifications(user_id, activity_id, type, message)
      select volunteer_id, new.id, 'changed', new.title || ': time or place changed' from registrations
       where activity_id = new.id and status in ('registered','waitlisted');
  end if;
  return new;
end $$;
create trigger activities_notify after insert or update on activities
  for each row execute function notify_activity_change();

-- Free places for the catalogue (FR-03). Volunteers cannot read other people's registrations,
-- so this view runs with its owner's rights and exposes only counts, and only for activities the caller may see.
create view activity_places as
  select a.id as activity_id, a.capacity,
         (count(*) filter (where r.status = 'registered'))::int as taken,
         (count(*) filter (where r.status = 'waitlisted'))::int as waitlisted
    from activities a left join registrations r on r.activity_id = a.id
   where a.status in ('published','completed') or is_staff()
   group by a.id;

-- Row Level Security: every table is exposed through the Supabase API, so every table needs it.
-- Volunteers see published activities and their own records; coordinators and admins manage everything.
-- Writes to registrations go only through the functions above.
-- notification_deliveries and telegram_connections are written only by the server (service role key).
alter table regions                 enable row level security;
alter table categories              enable row level security;
alter table profiles                enable row level security;
alter table activities              enable row level security;
alter table registrations           enable row level security;
alter table notifications           enable row level security;
alter table notification_deliveries enable row level security;
alter table telegram_connections    enable row level security;
alter table invitations             enable row level security;

create policy profiles_self     on profiles      for select using (id = auth.uid() or is_staff());
create policy profiles_update   on profiles      for update using (id = auth.uid()) with check (id = auth.uid());
create policy activities_read   on activities    for select using (status in ('published','completed') or is_staff());
create policy activities_staff  on activities    for all    using (is_staff()) with check (is_staff());
create policy registrations_read  on registrations for select using (volunteer_id = auth.uid() or is_staff());
create policy registrations_staff on registrations for update using (is_staff());
create policy notifications_own  on notifications for select using (user_id = auth.uid());
create policy notifications_mark on notifications for update using (user_id = auth.uid());
create policy regions_read      on regions    for select using (true);
create policy regions_staff     on regions    for all    using (is_staff()) with check (is_staff());
create policy categories_read   on categories for select using (true);
create policy categories_staff  on categories for all    using (is_staff()) with check (is_staff());
create policy deliveries_staff  on notification_deliveries for select using (is_staff());
create policy telegram_own      on telegram_connections    for select using (user_id = auth.uid());
create policy invitations_staff on invitations             for all    using (is_staff()) with check (is_staff());

-- Table privileges, stated explicitly rather than relying on Supabase defaults.
-- The app requires login, so anonymous visitors get only the reference lists the sign-up form needs.
revoke all on all tables in schema public from anon;
grant select on regions, categories to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
-- users may edit only their contact fields, never role or account_status
revoke update on profiles from authenticated;
grant update (full_name, phone, region_id) on profiles to authenticated;
-- users may only mark notifications as read, never change their text
revoke update on notifications from authenticated;
grant update (is_read) on notifications to authenticated;
revoke all on activity_places from authenticated;
grant select on activity_places to authenticated;
