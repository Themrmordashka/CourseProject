import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';

const STATUS_STYLE: Record<string, string> = {
  draft: 'bg-slate-100', published: 'bg-emerald-50 text-emerald-800', cancelled: 'bg-red-50 text-red-800', completed: 'bg-sky-50 text-sky-800',
};

export default async function CoordinatorPage({ searchParams }: PageProps<'/coordinator'>) {
  const { show } = await searchParams;
  const past = show === 'past';
  const { supabase } = await requireStaff();
  const now = new Date().toISOString();

  let query = supabase.from('activities').select('id, title, starts_at, status, capacity, regions(name)');
  query = past ? query.lt('starts_at', now).order('starts_at', { ascending: false }) : query.gte('starts_at', now).order('starts_at');
  const { data: activities } = await query.returns<{ id: string; title: string; starts_at: string; status: string; capacity: number; regions: { name: string } }[]>();
  const ids = activities?.map((a) => a.id) ?? [];
  const { data: places } = ids.length ? await supabase.from('activity_places').select('*').in('activity_id', ids) : { data: [] };
  const byId = new Map(places?.map((p) => [p.activity_id, p]));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">Coordinator dashboard</h1>
        <Link href="/coordinator/reports" className="btn-secondary">Reports</Link>
        <Link href="/coordinator/invitations" className="btn-secondary">Invite volunteers</Link>
        <Link href="/coordinator/new" className="btn">New activity</Link>
      </div>
      <nav aria-label="Activity period" className="mb-4 flex gap-4 text-sm">
        <Link href="/coordinator" className={past ? 'link' : 'font-semibold'} aria-current={past ? undefined : 'page'}>Upcoming</Link>
        <Link href="/coordinator?show=past" className={past ? 'font-semibold' : 'link'} aria-current={past ? 'page' : undefined}>Past</Link>
      </nav>
      <div className="card overflow-x-auto">
        {!activities?.length ? <p className="text-sm text-slate-600">No activities.</p> : (
          <table className="table">
            <thead><tr><th scope="col">Activity</th><th scope="col">Date</th><th scope="col">Region</th><th scope="col">Status</th><th scope="col">Registered</th><th scope="col">Waiting</th></tr></thead>
            <tbody>
              {activities.map((a) => (
                <tr key={a.id}>
                  <td><Link href={`/coordinator/${a.id}`} className="link">{a.title}</Link></td>
                  <td>{formatDateTime(a.starts_at)}</td>
                  <td>{a.regions?.name}</td>
                  <td><span className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLE[a.status]}`}>{a.status}</span></td>
                  <td>{byId.get(a.id)?.taken ?? 0} / {a.capacity}</td>
                  <td>{byId.get(a.id)?.waitlisted ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
