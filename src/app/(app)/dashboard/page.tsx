import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';

type Reg = {
  id: string; status: string; registered_at: string;
  activities: { id: string; title: string; starts_at: string; location: string; status: string };
};

const STATUS_LABEL: Record<string, string> = {
  registered: 'Registered', waitlisted: 'Waiting list', cancelled: 'Cancelled', attended: 'Attended', no_show: 'Did not attend',
};

async function markAllRead() {
  'use server';
  const { supabase, profile } = await getSession();
  await supabase.from('notifications').update({ is_read: true }).eq('user_id', profile.id).eq('is_read', false);
  revalidatePath('/', 'layout');
}

export default async function DashboardPage() {
  const { supabase, profile } = await getSession();
  const [{ data: regs }, { data: notifications }] = await Promise.all([
    supabase.from('registrations').select('id, status, registered_at, activities(id, title, starts_at, location, status)')
      .eq('volunteer_id', profile.id).order('registered_at', { ascending: false }).returns<Reg[]>(),
    supabase.from('notifications').select('id, type, message, is_read, created_at, activity_id')
      .eq('user_id', profile.id).order('created_at', { ascending: false }).limit(30),
  ]);

  const now = new Date();
  const live = (r: Reg) => r.status === 'registered' || r.status === 'waitlisted';
  const upcoming = (regs ?? []).filter((r) => live(r) && new Date(r.activities.starts_at) >= now && r.activities.status !== 'cancelled')
    .sort((a, b) => a.activities.starts_at.localeCompare(b.activities.starts_at));
  const history = (regs ?? []).filter((r) => !upcoming.includes(r));
  const attended = history.filter((r) => r.status === 'attended').length;

  return (
    <>
      <h1 className="h1">Hello, {profile.full_name}</h1>
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <section className="card">
            <h2 className="h2">Upcoming activities</h2>
            {!upcoming.length && <p className="text-sm text-slate-600">You have no upcoming activities. <Link href="/activities" className="link">Browse activities</Link></p>}
            <ul className="divide-y divide-slate-100">
              {upcoming.map((r) => (
                <li key={r.id} className="py-2 text-sm">
                  <Link href={`/activities/${r.activities.id}`} className="link font-medium">{r.activities.title}</Link>
                  <span className="block text-slate-600">{formatDateTime(r.activities.starts_at)} · {r.activities.location} · {STATUS_LABEL[r.status]}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="card">
            <h2 className="h2">Participation history</h2>
            <p className="mb-2 text-sm text-slate-600">Activities attended: {attended}</p>
            {!history.length ? <p className="text-sm text-slate-600">No past activities yet.</p> : (
              <table className="table">
                <thead><tr><th scope="col">Activity</th><th scope="col">Date</th><th scope="col">Status</th></tr></thead>
                <tbody>
                  {history.map((r) => (
                    <tr key={r.id}>
                      <td><Link href={`/activities/${r.activities.id}`} className="link">{r.activities.title}</Link></td>
                      <td>{formatDateTime(r.activities.starts_at)}</td>
                      <td>{r.activities.status === 'cancelled' && live(r) ? 'Activity cancelled' : STATUS_LABEL[r.status]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
        <section className="card self-start">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Notifications</h2>
            {notifications?.some((n) => !n.is_read) && <form action={markAllRead}><button className="link text-sm">Mark all as read</button></form>}
          </div>
          {!notifications?.length && <p className="text-sm text-slate-600">No notifications.</p>}
          <ul className="space-y-2">
            {notifications?.map((n) => (
              <li key={n.id} className={`rounded-md px-3 py-2 text-sm ${n.is_read ? 'bg-slate-50' : 'bg-sky-50 font-medium'}`}>
                <NotificationText type={n.type} message={n.message} />
                {n.activity_id && <> · <Link href={`/activities/${n.activity_id}`} className="link">Open</Link></>}
                <span className="block text-xs font-normal text-slate-500">{formatDateTime(n.created_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

function NotificationText({ type, message }: { type: string; message: string }) {
  const prefix: Record<string, string> = {
    new_activity: 'New activity: ', registered: 'You registered for ', waitlisted: 'You joined the waiting list for ',
    promoted: '', changed: '', cancelled: '', reminder: 'Reminder: ',
  };
  return <>{(prefix[type] ?? '') + message}</>;
}
