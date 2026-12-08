import { getSession } from '@/lib/auth';
import { toLocalInput } from '@/lib/format';
import { saveActivity } from './actions';

type Activity = {
  id: string; title: string; description: string; requirements: string | null; location: string;
  region_id: number; category_id: number | null; starts_at: string; registration_deadline: string;
  duration_minutes: number; capacity: number;
};

export async function ActivityForm({ activity }: { activity?: Activity }) {
  const { supabase, profile } = await getSession();
  const [{ data: regions }, { data: categories }] = await Promise.all([
    supabase.from('regions').select('id, name').order('id'),
    supabase.from('categories').select('id, name').order('name'),
  ]);
  const a = activity;

  return (
    <form action={saveActivity.bind(null, a?.id ?? null)} className="card grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor="title" className="label">Title *</label>
        <input id="title" name="title" defaultValue={a?.title} required className="input" />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="description" className="label">Description *</label>
        <textarea id="description" name="description" defaultValue={a?.description} required rows={4} className="input" />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="requirements" className="label">Requirements, materials, links and instructions</label>
        <textarea id="requirements" name="requirements" defaultValue={a?.requirements ?? ''} rows={3} className="input" />
      </div>
      <div>
        <label htmlFor="starts_at" className="label">Start (Minsk time) *</label>
        <input id="starts_at" name="starts_at" type="datetime-local" defaultValue={a ? toLocalInput(a.starts_at) : ''} required className="input" />
      </div>
      <div>
        <label htmlFor="duration_minutes" className="label">Duration, minutes *</label>
        <input id="duration_minutes" name="duration_minutes" type="number" min={1} defaultValue={a?.duration_minutes ?? 60} required className="input" />
      </div>
      <div>
        <label htmlFor="registration_deadline" className="label">Registration deadline *</label>
        <input id="registration_deadline" name="registration_deadline" type="datetime-local" defaultValue={a ? toLocalInput(a.registration_deadline) : ''} required className="input" />
      </div>
      <div>
        <label htmlFor="capacity" className="label">Volunteers needed *</label>
        <input id="capacity" name="capacity" type="number" min={1} defaultValue={a?.capacity ?? 3} required className="input" />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="location" className="label">Location *</label>
        <input id="location" name="location" defaultValue={a?.location} required className="input" />
      </div>
      <div>
        <label htmlFor="region_id" className="label">Region *</label>
        <select id="region_id" name="region_id" defaultValue={a?.region_id ?? profile.region_id ?? ''} required className="input">
          <option value="">Choose a region</option>
          {regions?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="category_id" className="label">Category</label>
        <select id="category_id" name="category_id" defaultValue={a?.category_id ?? ''} className="input">
          <option value="">No category</option>
          {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div className="sm:col-span-2"><button className="btn">{a ? 'Save changes' : 'Create draft'}</button></div>
    </form>
  );
}
