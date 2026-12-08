import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Notice } from '@/components/notice';
import { getSession } from '@/lib/auth';

async function saveProfile(form: FormData) {
  'use server';
  const { supabase, profile } = await getSession();
  const full_name = String(form.get('full_name') ?? '').trim();
  if (!full_name) redirect('/account?error=' + encodeURIComponent('Name is required.'));
  // Column privileges allow only these three fields; role and status cannot be changed here.
  const { error } = await supabase.from('profiles').update({
    full_name,
    phone: String(form.get('phone') ?? '').trim() || null,
    region_id: Number(form.get('region_id')) || null,
  }).eq('id', profile.id);
  redirect(error ? '/account?error=' + encodeURIComponent(error.message) : '/account?message=Saved.');
}

export default async function AccountPage({ searchParams }: PageProps<'/account'>) {
  const { message, error } = await searchParams;
  const { supabase, profile } = await getSession();
  const { data: regions } = await supabase.from('regions').select('id, name').order('id');

  return (
    <div className="max-w-lg">
      <h1 className="h1">Account settings</h1>
      <Notice message={message} error={error} />
      <form action={saveProfile} className="card space-y-4">
        <div>
          <label htmlFor="full_name" className="label">Full name</label>
          <input id="full_name" name="full_name" defaultValue={profile.full_name} required className="input" />
        </div>
        <div>
          <span className="label">Email</span>
          <p className="text-sm">{profile.email}</p>
        </div>
        <div>
          <label htmlFor="phone" className="label">Phone</label>
          <input id="phone" name="phone" type="tel" defaultValue={profile.phone ?? ''} className="input" />
        </div>
        <div>
          <label htmlFor="region_id" className="label">Region</label>
          <select id="region_id" name="region_id" defaultValue={profile.region_id ?? ''} className="input">
            <option value="">Not set</option>
            {regions?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
        <p className="text-sm text-slate-600">Role: {profile.role} · Account: {profile.account_status}</p>
        <button className="btn">Save</button>
      </form>
      <p className="mt-4 text-sm"><Link href="/account/password" className="link">Change password</Link></p>
    </div>
  );
}
