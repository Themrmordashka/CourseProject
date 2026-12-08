import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';

type Reg = {
  status: string; volunteer_id: string;
  activities: { id: string; title: string; starts_at: string; status: string; regions: { name: string } };
  profiles: { full_name: string };
};

// shortcut: aggregates in the server from all registrations; move to SQL views if the data grows past a few thousand rows.
export default async function ReportsPage() {
  const { supabase } = await requireStaff();
  const { data } = await supabase.from('registrations')
    .select('status, volunteer_id, activities(id, title, starts_at, status, regions(name)), profiles(full_name)')
    .returns<Reg[]>();
  const regs = (data ?? []).filter((r) => r.activities.status !== 'cancelled');

  const count = (rows: Reg[], s: string) => rows.filter((r) => r.status === s).length;
  const attended = count(regs, 'attended'), noShow = count(regs, 'no_show');
  const marked = attended + noShow;

  const group = <K,>(key: (r: Reg) => K) => {
    const m = new Map<K, Reg[]>();
    regs.forEach((r) => m.set(key(r), [...(m.get(key(r)) ?? []), r]));
    return m;
  };
  const byRegion = [...group((r) => r.activities.regions.name)].sort((a, b) => b[1].length - a[1].length);
  const byActivity = [...group((r) => r.activities.id)]
    .filter(([, rows]) => new Date(rows[0].activities.starts_at) < new Date())
    .sort((a, b) => b[1][0].activities.starts_at.localeCompare(a[1][0].activities.starts_at));
  const topVolunteers = [...group((r) => r.volunteer_id)]
    .map(([, rows]) => ({ name: rows[0].profiles.full_name, attended: count(rows, 'attended'), total: rows.length }))
    .filter((v) => v.attended > 0)
    .sort((a, b) => b.attended - a.attended)
    .slice(0, 10);

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-sm"><Link href="/coordinator" className="link">← Coordinator dashboard</Link></p>
        <h1 className="h1">Reports</h1>
      </div>
      <dl className="grid gap-4 sm:grid-cols-4">
        {[
          ['Registrations', regs.length],
          ['Volunteers involved', new Set(regs.map((r) => r.volunteer_id)).size],
          ['Attendances', attended],
          ['Attendance rate', marked ? `${Math.round((attended / marked) * 100)}%` : '–'],
        ].map(([label, value]) => (
          <div key={label} className="card">
            <dt className="text-sm text-slate-600">{label}</dt>
            <dd className="text-2xl font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="card overflow-x-auto">
        <h2 className="h2">Participation by region</h2>
        <table className="table">
          <thead><tr><th scope="col">Region</th><th scope="col">Registrations</th><th scope="col">Attended</th><th scope="col">Did not attend</th></tr></thead>
          <tbody>{byRegion.map(([name, rows]) => (
            <tr key={name}><td>{name}</td><td>{rows.length}</td><td>{count(rows, 'attended')}</td><td>{count(rows, 'no_show')}</td></tr>
          ))}</tbody>
        </table>
      </section>

      <section className="card overflow-x-auto">
        <h2 className="h2">Past activities</h2>
        {!byActivity.length ? <p className="text-sm text-slate-600">No past activities yet.</p> : (
          <table className="table">
            <thead><tr><th scope="col">Activity</th><th scope="col">Date</th><th scope="col">Attended</th><th scope="col">Did not attend</th><th scope="col">Not marked</th></tr></thead>
            <tbody>{byActivity.map(([id, rows]) => (
              <tr key={id}>
                <td><Link href={`/coordinator/${id}`} className="link">{rows[0].activities.title}</Link></td>
                <td>{formatDateTime(rows[0].activities.starts_at)}</td>
                <td>{count(rows, 'attended')}</td><td>{count(rows, 'no_show')}</td><td>{count(rows, 'registered')}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>

      <section className="card overflow-x-auto">
        <h2 className="h2">Most engaged volunteers</h2>
        {!topVolunteers.length ? <p className="text-sm text-slate-600">No attendance recorded yet.</p> : (
          <table className="table">
            <thead><tr><th scope="col">Volunteer</th><th scope="col">Activities attended</th><th scope="col">Registrations</th></tr></thead>
            <tbody>{topVolunteers.map((v) => <tr key={v.name}><td>{v.name}</td><td>{v.attended}</td><td>{v.total}</td></tr>)}</tbody>
          </table>
        )}
      </section>
    </div>
  );
}
