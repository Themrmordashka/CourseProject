import Link from 'next/link';
import { getSession } from '@/lib/auth';
import { formatDateTime, fromLocalInput } from '@/lib/format';

type Row = {
  id: string; title: string; description: string; starts_at: string; location: string; capacity: number;
  categories: { name: string } | null; regions: { name: string } | null;
};

export default async function CatalogPage({ searchParams }: PageProps<'/activities'>) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '');
  const { supabase, profile } = await getSession();

  // Default to the volunteer's own region; "all" shows every region.
  const region = one('region') || String(profile.region_id ?? 'all');
  // Characters with a meaning in PostgREST filter syntax are removed from the search text.
  const q = one('q').replace(/[,()*%\\:."']/g, ' ').trim();
  const category = one('category'), from = one('from');

  let query = supabase
    .from('activities')
    .select('id, title, description, starts_at, location, capacity, categories(name), regions(name)')
    .eq('status', 'published')
    .gte('starts_at', from ? fromLocalInput(`${from}T00:00`) : new Date().toISOString())
    .order('starts_at');
  if (region !== 'all') query = query.eq('region_id', Number(region));
  if (category) query = query.eq('category_id', Number(category));
  if (q) query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);

  const [{ data: activities }, { data: regions }, { data: categories }, { data: mine }] = await Promise.all([
    query.returns<Row[]>(),
    supabase.from('regions').select('id, name').order('id'),
    supabase.from('categories').select('id, name').order('name'),
    supabase.from('registrations').select('activity_id, status').eq('volunteer_id', profile.id).in('status', ['registered', 'waitlisted']),
  ]);
  const ids = activities?.map((a) => a.id) ?? [];
  const { data: places } = ids.length
    ? await supabase.from('activity_places').select('activity_id, taken').in('activity_id', ids)
    : { data: [] };
  const taken = new Map(places?.map((p) => [p.activity_id, p.taken]));
  const myStatus = new Map(mine?.map((r) => [r.activity_id, r.status]));

  return (
    <>
      <h1 className="h1">Volunteer activities</h1>
      <form className="card mb-6 grid gap-3 sm:grid-cols-5" role="search">
        <div className="sm:col-span-2">
          <label htmlFor="q" className="label">Search</label>
          <input id="q" name="q" defaultValue={one('q')} placeholder="Title or description" className="input" />
        </div>
        <div>
          <label htmlFor="region" className="label">Region</label>
          <select id="region" name="region" defaultValue={region} className="input">
            <option value="all">All regions</option>
            {regions?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="category" className="label">Category</label>
          <select id="category" name="category" defaultValue={category} className="input">
            <option value="">All categories</option>
            {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="from" className="label">From date</label>
          <input id="from" name="from" type="date" defaultValue={from} className="input" />
        </div>
        <div className="sm:col-span-5"><button className="btn">Apply filters</button></div>
      </form>

      {!activities?.length && <p className="text-slate-600">No activities match these filters.</p>}
      <ul className="grid gap-4 sm:grid-cols-2">
        {activities?.map((a) => {
          const free = a.capacity - (taken.get(a.id) ?? 0);
          const status = myStatus.get(a.id);
          return (
            <li key={a.id} className="card flex flex-col">
              <h2 className="text-base font-semibold"><Link href={`/activities/${a.id}`} className="link">{a.title}</Link></h2>
              <p className="mt-1 text-sm text-slate-600">{formatDateTime(a.starts_at)} · {a.location}</p>
              <p className="mt-2 line-clamp-2 text-sm">{a.description}</p>
              <p className="mt-auto flex flex-wrap gap-2 pt-3 text-xs">
                {a.categories && <span className="rounded bg-slate-100 px-2 py-0.5">{a.categories.name}</span>}
                {a.regions && <span className="rounded bg-slate-100 px-2 py-0.5">{a.regions.name}</span>}
                <span className={`rounded px-2 py-0.5 ${free > 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
                  {free > 0 ? `${free} of ${a.capacity} places free` : 'Full – waiting list open'}
                </span>
                {status && <span className="rounded bg-sky-100 px-2 py-0.5 text-sky-800">{status === 'registered' ? 'You are registered' : 'You are on the waiting list'}</span>}
              </p>
            </li>
          );
        })}
      </ul>
    </>
  );
}
