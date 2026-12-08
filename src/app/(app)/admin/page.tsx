import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { Notice } from '@/components/notice';
import { requireAdmin, type Profile } from '@/lib/auth';

// admin_set_profile checks the admin role in the database and refuses changes to one's own account.
async function setProfile(id: string, change: { role?: string; status?: string }) {
  'use server';
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('admin_set_profile', { p_id: id, p_role: change.role ?? null, p_status: change.status ?? null });
  revalidatePath('/admin');
  redirect(error ? '/admin?error=' + encodeURIComponent(error.message) : '/admin?message=Account updated.');
}

async function setRole(id: string, form: FormData) {
  'use server';
  await setProfile(id, { role: String(form.get('role')) });
}

export default async function AdminPage({ searchParams }: PageProps<'/admin'>) {
  const { message, error } = await searchParams;
  const { supabase, profile: me } = await requireAdmin();
  const { data: profiles } = await supabase.from('profiles').select('*, regions(name)')
    .order('created_at', { ascending: false })
    .returns<(Profile & { created_at: string; regions: { name: string } | null })[]>();
  const pending = profiles?.filter((p) => p.account_status === 'pending') ?? [];
  const others = profiles?.filter((p) => p.account_status !== 'pending') ?? [];

  return (
    <div className="space-y-6">
      <h1 className="h1">Administration</h1>
      <Notice message={message} error={error} />

      <section className="card overflow-x-auto">
        <h2 className="h2">Waiting for approval ({pending.length})</h2>
        {!pending.length ? <p className="text-sm text-slate-600">No accounts are waiting.</p> : (
          <table className="table">
            <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Region</th><th scope="col">Actions</th></tr></thead>
            <tbody>{pending.map((p) => (
              <tr key={p.id}>
                <td>{p.full_name}</td><td>{p.email}</td><td>{p.regions?.name ?? '–'}</td>
                <td className="flex gap-2">
                  <form action={setProfile.bind(null, p.id, { status: 'active' })}><button className="btn px-2 py-1 text-xs">Approve</button></form>
                  <form action={setProfile.bind(null, p.id, { status: 'deactivated' })}><button className="btn-danger px-2 py-1 text-xs">Reject</button></form>
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>

      <section className="card overflow-x-auto">
        <h2 className="h2">All accounts</h2>
        <table className="table">
          <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Region</th><th scope="col">Role</th><th scope="col">Account</th></tr></thead>
          <tbody>{others.map((p) => (
            <tr key={p.id}>
              <td>{p.full_name}</td><td>{p.email}</td><td>{p.regions?.name ?? '–'}</td>
              <td>
                {p.id === me.id ? p.role : (
                  <form action={setRole.bind(null, p.id)} className="flex gap-1">
                    <select name="role" defaultValue={p.role} aria-label={`Role of ${p.full_name}`} className="input py-1 text-xs">
                      <option value="volunteer">Volunteer</option>
                      <option value="coordinator">Coordinator</option>
                      <option value="admin">Administrator</option>
                    </select>
                    <button className="btn-secondary px-2 py-1 text-xs">Set</button>
                  </form>
                )}
              </td>
              <td>
                {p.account_status}
                {p.id !== me.id && (
                  <form action={setProfile.bind(null, p.id, { status: p.account_status === 'active' ? 'deactivated' : 'active' })} className="mt-1">
                    <button className="link text-xs">{p.account_status === 'active' ? 'Deactivate' : 'Reactivate'}</button>
                  </form>
                )}
              </td>
            </tr>
          ))}</tbody>
        </table>
      </section>
    </div>
  );
}
