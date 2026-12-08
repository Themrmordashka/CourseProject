import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Notice } from '@/components/notice';
import { getSession, isStaff } from '@/lib/auth';
import { formatDateTime, formatDuration } from '@/lib/format';
import { cancel, register } from '../actions';

export default async function ActivityPage({ params, searchParams }: PageProps<'/activities/[id]'>) {
  const { id } = await params;
  const { message, error } = await searchParams;
  const { supabase, profile } = await getSession();

  const [{ data: a }, { data: places }, { data: mine }] = await Promise.all([
    supabase.from('activities').select('*, categories(name), regions(name)').eq('id', id).maybeSingle(),
    supabase.from('activity_places').select('taken, waitlisted').eq('activity_id', id).maybeSingle(),
    supabase.from('registrations').select('status').eq('activity_id', id).eq('volunteer_id', profile.id)
      .in('status', ['registered', 'waitlisted']).maybeSingle(),
  ]);
  if (!a) notFound();

  const free = a.capacity - (places?.taken ?? 0);
  const open = a.status === 'published' && new Date(a.registration_deadline) > new Date();
  const canAct = profile.account_status === 'active';

  return (
    <article className="max-w-3xl">
      <p className="mb-2 text-sm"><Link href="/activities" className="link">← All activities</Link></p>
      <h1 className="h1">{a.title}</h1>
      <Notice message={message} error={error} />
      {a.status !== 'published' && <p className="mb-4 rounded-md bg-slate-100 px-3 py-2 text-sm">This activity is {a.status}.</p>}

      <dl className="card mb-6 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
        <dt className="font-medium text-slate-600">Date and time</dt><dd>{formatDateTime(a.starts_at)}</dd>
        <dt className="font-medium text-slate-600">Duration</dt><dd>{formatDuration(a.duration_minutes)}</dd>
        <dt className="font-medium text-slate-600">Location</dt><dd>{a.location}</dd>
        <dt className="font-medium text-slate-600">Region</dt><dd>{a.regions?.name}</dd>
        {a.categories && <><dt className="font-medium text-slate-600">Category</dt><dd>{a.categories.name}</dd></>}
        <dt className="font-medium text-slate-600">Places</dt>
        <dd>{free > 0 ? `${free} of ${a.capacity} free` : `Full (${places?.waitlisted ?? 0} on the waiting list)`}</dd>
        <dt className="font-medium text-slate-600">Register by</dt><dd>{formatDateTime(a.registration_deadline)}</dd>
      </dl>

      <section className="mb-6">
        <h2 className="h2">Description</h2>
        <p className="whitespace-pre-line text-sm">{a.description}</p>
      </section>
      {a.requirements && (
        <section className="mb-6">
          <h2 className="h2">Requirements and instructions</h2>
          <p className="whitespace-pre-line text-sm">{a.requirements}</p>
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        {mine ? (
          <>
            <p className="self-center text-sm font-medium">{mine.status === 'registered' ? 'You are registered.' : 'You are on the waiting list.'}</p>
            <form action={cancel.bind(null, id)}><button className="btn-danger">Cancel registration</button></form>
          </>
        ) : !open ? (
          <p className="text-sm text-slate-600">Registration is closed.</p>
        ) : free > 0 ? (
          <form action={register.bind(null, id, false)}><button className="btn" disabled={!canAct}>Register</button></form>
        ) : (
          <form action={register.bind(null, id, true)}><button className="btn" disabled={!canAct}>Join the waiting list</button></form>
        )}
        {isStaff(profile) && <Link href={`/coordinator/${id}`} className="btn-secondary">Manage activity</Link>}
      </div>
    </article>
  );
}
