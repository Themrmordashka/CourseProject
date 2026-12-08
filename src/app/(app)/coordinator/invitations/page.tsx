import Link from 'next/link';
import { Notice } from '@/components/notice';
import { requireStaff } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { siteOrigin } from '@/lib/origin';
import { createInvitation } from '../actions';

// shortcut: the coordinator copies the link and sends it (e.g. in Telegram); no invitation email is sent.
export default async function InvitationsPage({ searchParams }: PageProps<'/coordinator/invitations'>) {
  const { message, error } = await searchParams;
  const { supabase } = await requireStaff();
  const [{ data: invitations }, origin] = await Promise.all([
    supabase.from('invitations').select('id, email, token, expires_at, accepted_at').order('expires_at', { ascending: false }).limit(50),
    siteOrigin(),
  ]);
  const now = new Date();

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <p className="mb-2 text-sm"><Link href="/coordinator" className="link">← Coordinator dashboard</Link></p>
        <h1 className="h1">Invite volunteers</h1>
        <p className="text-sm text-slate-600">An invited volunteer who signs up with the link and the same email address gets an active account at once, without waiting for approval. Links are valid for 14 days and work once.</p>
      </div>
      <Notice message={message} error={error} />
      <form action={createInvitation} className="card flex flex-wrap items-end gap-2">
        <div className="grow">
          <label htmlFor="email" className="label">Volunteer&apos;s email</label>
          <input id="email" name="email" type="email" required className="input" />
        </div>
        <button className="btn">Create invitation</button>
      </form>
      <section className="card overflow-x-auto">
        <h2 className="h2">Invitations</h2>
        {!invitations?.length ? <p className="text-sm text-slate-600">No invitations yet.</p> : (
          <table className="table">
            <thead><tr><th scope="col">Email</th><th scope="col">Status</th><th scope="col">Link</th></tr></thead>
            <tbody>
              {invitations.map((i) => {
                const expired = new Date(i.expires_at) < now;
                return (
                  <tr key={i.id}>
                    <td>{i.email}</td>
                    <td>{i.accepted_at ? 'Accepted' : expired ? 'Expired' : `Valid until ${formatDateTime(i.expires_at)}`}</td>
                    <td>{!i.accepted_at && !expired && (
                      <input readOnly aria-label={`Invitation link for ${i.email}`} value={`${origin}/signup?invite=${i.token}`} className="input font-mono text-xs" />
                    )}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
