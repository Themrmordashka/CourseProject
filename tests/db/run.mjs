// Database tests on an in-memory PostgreSQL (PGlite), no Supabase needed. Run: npm run test:db
// 1. seed_and_tests.sql: scenario tests, run as superuser.
// 2. Row Level Security checks: run as the Supabase API roles (superuser bypasses RLS, so step 1 cannot test it),
//    each in its own transaction that is rolled back.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync, readdirSync } from 'node:fs';

const here = new URL('.', import.meta.url);
const read = (p) => readFileSync(new URL(p, here), 'utf8');
const migrations = readdirSync(new URL('../../supabase/migrations/', here)).sort().map((f) => `../../supabase/migrations/${f}`);

const db = new PGlite({ extensions: { pgcrypto } });
for (const f of ['supabase_stub.sql', ...migrations, 'seed_and_tests.sql']) {
  try {
    await db.exec(read(f));
  } catch (e) {
    console.log(`FAIL  ${f}: ${e.message}`);
    process.exit(1);
  }
}
console.log('PASS  seed_and_tests.sql (T1-T12)');

const COORD = '00000000-0000-0000-0000-0000000000c1', V1 = '00000000-0000-0000-0000-000000000001',
      V2 = '00000000-0000-0000-0000-000000000002', V3 = '00000000-0000-0000-0000-000000000003',
      V5 = '00000000-0000-0000-0000-000000000005', // pending, from T8
      OPEN = 'aaaaaaaa-0000-0000-0000-000000000003', // published, region 3, capacity 5, no registrations
      DRAFT = 'aaaaaaaa-0000-0000-0000-000000000002';

// Extra fixtures, inserted as superuser (as the server with the service key would).
await db.exec(`
  insert into activities(id, title, description, region_id, coordinator_id, starts_at, duration_minutes, location, capacity, registration_deadline)
    values ('${DRAFT}','Draft','d',1,'${COORD}', now() + interval '5 days', 60,'x',3, now() + interval '4 days');
  insert into invitations(email, token, invited_by, expires_at) values ('new@example.org','secret-token','${COORD}', now() + interval '7 days');
  insert into telegram_connections(user_id, chat_id, link_code) values ('${V2}', 123456789, 'link-v2');
  insert into notification_deliveries(notification_id, channel) select id, 'telegram' from notifications limit 1;
  insert into auth.users(id, email) values ('00000000-0000-0000-0000-0000000000a1','admin@example.org');
  update profiles set role = 'admin', account_status = 'active' where id = '00000000-0000-0000-0000-0000000000a1';
`);
const ADMIN = '00000000-0000-0000-0000-0000000000a1';

// [name, role, user, sql, expect]: 'ok' = must succeed (asserts inside must hold), 'denied' = must raise.
const checks = [
  ['volunteer sees own registrations only',    'authenticated', V1, `do $$ begin assert not exists (select 1 from registrations where volunteer_id <> auth.uid()); assert exists (select 1 from registrations); end $$`, 'ok'],
  ['volunteer cannot see draft activities',    'authenticated', V1, `do $$ begin assert not exists (select 1 from activities where id = '${DRAFT}'); end $$`, 'ok'],
  ['volunteer cannot see other profiles',      'authenticated', V1, `do $$ begin assert (select count(*) from profiles) = 1; end $$`, 'ok'],
  ['volunteer can edit own phone',             'authenticated', V1, `do $$ declare n int; begin update profiles set phone = '+375' where id = auth.uid(); get diagnostics n = row_count; assert n = 1; end $$`, 'ok'],
  ['volunteer cannot make self admin',         'authenticated', V1, `update profiles set role = 'admin' where id = auth.uid()`, 'denied'],
  ['volunteer cannot activate self',           'authenticated', V5, `update profiles set account_status = 'active' where id = auth.uid()`, 'denied'],
  ['volunteer cannot insert registrations',    'authenticated', V1, `insert into registrations(activity_id, volunteer_id, status) values ('${OPEN}', auth.uid(), 'registered')`, 'denied'],
  ['volunteer cannot edit registrations',      'authenticated', V1, `do $$ declare n int; begin update registrations set status = 'attended'; get diagnostics n = row_count; assert n = 0; end $$`, 'ok'],
  ['volunteer cannot register someone else',   'authenticated', V1, `select register_for_activity('${OPEN}', false, '${V2}')`, 'denied'],
  ['volunteer cannot cancel someone else',     'authenticated', V1, `select cancel_registration('${OPEN}', '${V3}')`, 'denied'],
  ['pending volunteer cannot register',        'authenticated', V5, `select register_for_activity('${OPEN}')`, 'denied'],
  ['anonymous cannot register',                'anon',          null, `select register_for_activity('${OPEN}')`, 'denied'],
  ['volunteer sees own notifications only',    'authenticated', V1, `do $$ begin assert not exists (select 1 from notifications where user_id <> auth.uid()); end $$`, 'ok'],
  ['volunteer can mark notification read',     'authenticated', V1, `do $$ declare n int; begin update notifications set is_read = true; get diagnostics n = row_count; assert n > 0; end $$`, 'ok'],
  ['volunteer cannot rewrite notification',    'authenticated', V1, `update notifications set message = 'forged'`, 'denied'],
  ['volunteer cannot read invitations',        'authenticated', V1, `do $$ begin assert not exists (select 1 from invitations); end $$`, 'ok'],
  ['anonymous cannot read invitations',        'anon',          null, `select 1 from invitations`, 'denied'],
  ['volunteer cannot create invitations',      'authenticated', V1, `insert into invitations(email, token, invited_by, expires_at) values ('x@x','t2','${COORD}', now())`, 'denied'],
  ['volunteer cannot read others\' Telegram',  'authenticated', V1, `do $$ begin assert not exists (select 1 from telegram_connections); end $$`, 'ok'],
  ['anonymous cannot read Telegram links',     'anon',          null, `select 1 from telegram_connections`, 'denied'],
  ['volunteer cannot hijack a Telegram link',  'authenticated', V1, `do $$ declare n int; begin update telegram_connections set user_id = auth.uid(); get diagnostics n = row_count; assert n = 0; end $$`, 'ok'],
  ['volunteer cannot read delivery log',       'authenticated', V1, `do $$ begin assert not exists (select 1 from notification_deliveries); end $$`, 'ok'],
  ['volunteer can read regions/categories',    'authenticated', V1, `do $$ begin assert (select count(*) from regions) = 7 and (select count(*) from categories) = 3; end $$`, 'ok'],
  ['volunteer cannot change categories',       'authenticated', V1, `insert into categories(name) values ('spam')`, 'denied'],
  ['anonymous can read regions (sign-up)',    'anon',          null, `do $$ begin assert (select count(*) from regions) = 7; end $$`, 'ok'],
  ['anonymous cannot read profiles',           'anon',          null, `select 1 from profiles`, 'denied'],
  ['anonymous cannot delete regions',         'anon',          null, `delete from regions where id = 7`, 'denied'],
  ['volunteer sees free places (FR-03)',       'authenticated', V1, `do $$ begin assert (select capacity - taken from activity_places where activity_id = '${OPEN}') = 5; assert not exists (select 1 from activity_places where activity_id = '${DRAFT}'); end $$`, 'ok'],
  ['coordinator sees draft places',            'authenticated', COORD, `do $$ begin assert exists (select 1 from activity_places where activity_id = '${DRAFT}'); end $$`, 'ok'],
  ['coordinator sees all registrations',       'authenticated', COORD, `do $$ begin assert (select count(*) from registrations) = 5; end $$`, 'ok'],
  ['coordinator marks attendance',             'authenticated', COORD, `do $$ declare n int; begin update registrations set status = 'attended', attendance_marked_at = now() where volunteer_id = '${V3}'; get diagnostics n = row_count; assert n = 1; end $$`, 'ok'],
  ['coordinator creates a category',           'authenticated', COORD, `insert into categories(name) values ('Fundraising')`, 'ok'],
  ['coordinator manages invitations',          'authenticated', COORD, `insert into invitations(email, token, invited_by, expires_at) values ('x@x','t3', auth.uid(), now())`, 'ok'],
  ['coordinator cannot approve accounts',      'authenticated', COORD, `select admin_set_profile('${V5}', null, 'active')`, 'denied'],
  ['admin approves an account',                'authenticated', ADMIN, `do $$ begin perform admin_set_profile('${V5}', null, 'active'); assert (select account_status from profiles where id = '${V5}') = 'active'; end $$`, 'ok'],
  ['admin cannot change own account',          'authenticated', ADMIN, `select admin_set_profile(auth.uid(), 'volunteer', null)`, 'denied'],
];

let failed = 0;
for (const [name, role, user, sql, expect] of checks) {
  let err = null;
  await db.exec('begin');
  try {
    await db.exec(`set local role ${role}; select set_config('request.jwt.claim.sub', '${user ?? ''}', true); ${sql}`);
  } catch (e) { err = e.message; }
  await db.exec('rollback');
  const pass = expect === 'ok' ? !err : !!err;
  if (!pass) failed++;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${pass ? '' : expect === 'ok' ? `  (${err})` : '  (was allowed)'}`);
}
console.log(failed ? `\n${failed} of ${checks.length} RLS checks FAILED` : `\nALL ${checks.length} RLS CHECKS PASSED`);
process.exit(failed ? 1 : 0);
