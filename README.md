# Volunteer Management System (VMS)

Web application for organising volunteer activities at the UNICEF Country Office in Belarus.
Next.js 16 (App Router, Server Actions) + Tailwind CSS + Supabase (PostgreSQL, Auth, Row Level Security).

## What it does

| Role | Pages |
|------|-------|
| Volunteer | Activity catalogue with search and filters (`/activities`), registration, waiting list and cancellation (`/activities/[id]`), dashboard with upcoming activities, history and notifications (`/dashboard`), profile (`/account`) |
| Coordinator | Activities list (`/coordinator`), create / edit / publish / cancel / complete activities, participant list, attendance, manual add and remove (`/coordinator/[id]`), invitation links (`/coordinator/invitations`), reports (`/coordinator/reports`) |
| Administrator | Approve, reject, deactivate accounts and change roles (`/admin`) |

Business rules live in the database (`supabase/migrations/`), not in the app:
- `register_for_activity` / `cancel_registration`: capacity and waiting list, atomic under concurrent requests (row lock).
- `handle_new_user`: creates the profile at sign-up; `pending` unless the user signed up with a valid invitation link.
- `notify_activity_change`: in-app notifications when an activity is published, changed or cancelled.
- Row Level Security on every table; volunteers can change only their contact details.

## Setup

1. Create a project at [supabase.com](https://supabase.com).
2. Run `supabase/migrations/20261208000000_init.sql` in the Supabase SQL editor (or `supabase db push` with the Supabase CLI).
3. In **Authentication → URL Configuration**, set the Site URL (e.g. `http://localhost:3000`) and add `http://localhost:3000/auth/confirm` to the redirect URLs.
4. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key (**Project Settings → API**).
5. `npm install`, then `npm run dev` and open http://localhost:3000.
6. Create the first administrator: sign up in the app, confirm the email, then in the SQL editor run
   ```sql
   update profiles set role = 'admin', account_status = 'active' where email = 'you@example.org';
   ```

## Tests

```
npm run test:db
```
Runs the migration on an in-memory PostgreSQL (PGlite) with a stand-in for Supabase's `auth` schema (`tests/db/supabase_stub.sql`), then:
- `tests/db/seed_and_tests.sql`: scenario tests T1–T12 (capacity, waiting list, deadline, sign-up, invitations, notifications);
- Row Level Security checks in `tests/db/run.mjs`, run as the `authenticated` and `anon` roles the Supabase API uses.

## Not implemented yet

- Telegram bot (tables `telegram_connections` and `notification_deliveries` are ready).
- Scheduled reminders before activities (needs a Supabase Edge Function on a schedule).
- Invitation emails: coordinators copy the invitation link and send it themselves.
