import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Notice } from '@/components/notice';
import { requireStaff } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { ActivityForm } from '../activity-form';
import { addParticipant, markAttendance, removeParticipant, setStatus } from '../actions';

type Reg = {
  id: string; volunteer_id: string; status: string; registered_at: string;
  profiles: { full_name: string; email: string; phone: string | null };
};

const LABEL: Record<string, string> = { registered: 'Registered', attended: 'Attended', no_show: 'Did not attend' };

export default async function ManageActivityPage({ params, searchParams }: PageProps<'/coordinator/[id]'>) {
  const { id } = await params;
  const { message, error } = await searchParams;
  const { supabase } = await requireStaff();

  const [{ data: a }, { data: regs }] = await Promise.all([
    supabase.from('activities').select('*').eq('id', id).maybeSingle(),
    supabase.from('registrations').select('id, volunteer_id, status, registered_at, profiles(full_name, email, phone)')
      .eq('activity_id', id).order('registered_at').returns<Reg[]>(),
  ]);
  if (!a) notFound();

  const participants = regs?.filter((r) => ['registered', 'attended', 'no_show'].includes(r.status)) ?? [];
  const waiting = regs?.filter((r) => r.status === 'waitlisted') ?? [];
  const cancelled = regs?.filter((r) => r.status === 'cancelled') ?? [];
  const started = new Date(a.starts_at) <= new Date();

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-sm"><Link href="/coordinator" className="link">← Coordinator dashboard</Link></p>
        <h1 className="text-2xl font-semibold">{a.title}</h1>
        <p className="text-sm text-slate-600">{formatDateTime(a.starts_at)} · status: <strong>{a.status}</strong></p>
      </div>
      <Notice message={message} error={error} />

      <section className="flex flex-wrap gap-3" aria-label="Status">
        {a.status === 'draft' && <form action={setStatus.bind(null, id, 'published')}><button className="btn">Publish</button></form>}
        {a.status === 'published' && <form action={setStatus.bind(null, id, 'draft')}><button className="btn-secondary">Unpublish</button></form>}
        {a.status === 'published' && started && <form action={setStatus.bind(null, id, 'completed')}><button className="btn-secondary">Mark as completed</button></form>}
        {(a.status === 'draft' || a.status === 'published') && <form action={setStatus.bind(null, id, 'cancelled')}><button className="btn-danger">Cancel activity</button></form>}
        {a.status === 'published' && <Link href={`/activities/${id}`} className="btn-secondary">View as volunteer</Link>}
      </section>

      <section className="card overflow-x-auto">
        <h2 className="h2">Participants ({participants.filter((r) => r.status !== 'no_show').length} / {a.capacity})</h2>
        {!participants.length ? <p className="text-sm text-slate-600">No participants yet.</p> : (
          <table className="table">
            <thead><tr><th scope="col">Name</th><th scope="col">Contact</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
            <tbody>
              {participants.map((r) => (
                <tr key={r.id}>
                  <td>{r.profiles.full_name}</td>
                  <td>{r.profiles.email}{r.profiles.phone && <><br />{r.profiles.phone}</>}</td>
                  <td>{LABEL[r.status]}</td>
                  <td className="flex flex-wrap gap-2">
                    {started && <>
                      <form action={markAttendance.bind(null, id, r.id, true)}><button className="btn-secondary px-2 py-1 text-xs" disabled={r.status === 'attended'}>Attended</button></form>
                      <form action={markAttendance.bind(null, id, r.id, false)}><button className="btn-secondary px-2 py-1 text-xs" disabled={r.status === 'no_show'}>Did not attend</button></form>
                    </>}
                    {r.status === 'registered' && <form action={removeParticipant.bind(null, id, r.volunteer_id)}><button className="btn-danger px-2 py-1 text-xs">Remove</button></form>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {a.status === 'published' && (
          <form action={addParticipant.bind(null, id)} className="mt-4 flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="add-email" className="label">Add a volunteer manually</label>
              <input id="add-email" name="email" type="email" required placeholder="volunteer@example.org" className="input" />
            </div>
            <button className="btn-secondary">Add</button>
          </form>
        )}
      </section>

      {waiting.length > 0 && (
        <section className="card">
          <h2 className="h2">Waiting list</h2>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            {waiting.map((r) => (
              <li key={r.id}>
                {r.profiles.full_name} ({r.profiles.email}), since {formatDateTime(r.registered_at)}
                <form action={removeParticipant.bind(null, id, r.volunteer_id)} className="ml-2 inline"><button className="link text-red-700">remove</button></form>
              </li>
            ))}
          </ol>
        </section>
      )}

      {cancelled.length > 0 && (
        <section className="card">
          <h2 className="h2">Cancelled registrations</h2>
          <ul className="text-sm text-slate-600">{cancelled.map((r) => <li key={r.id}>{r.profiles.full_name}</li>)}</ul>
        </section>
      )}

      <section>
        <h2 className="h2">Edit details</h2>
        <ActivityForm activity={a} />
      </section>
    </div>
  );
}
