import Link from 'next/link';
import { Notice } from '@/components/notice';
import { createClient } from '@/lib/supabase';
import { signUp } from '../actions';

export default async function SignupPage({ searchParams }: PageProps<'/signup'>) {
  const { error, invite } = await searchParams;
  const supabase = await createClient();
  const { data: regions } = await supabase.from('regions').select('id, name').order('id');

  return (
    <>
      <h1 className="h1">Create an account</h1>
      <p className="mb-4 text-sm text-slate-600">
        {invite
          ? 'You were invited by a coordinator. Use the email address the invitation was sent to, and your account will be active at once.'
          : 'After you confirm your email, an administrator will approve your account.'}
      </p>
      <Notice error={error} />
      <form action={signUp} className="space-y-4">
        <input type="hidden" name="invite_token" value={invite ? String(invite) : ''} />
        <div>
          <label htmlFor="full_name" className="label">Full name</label>
          <input id="full_name" name="full_name" autoComplete="name" required className="input" />
        </div>
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required className="input" />
        </div>
        <div>
          <label htmlFor="phone" className="label">Phone <span className="font-normal text-slate-500">(optional)</span></label>
          <input id="phone" name="phone" type="tel" autoComplete="tel" className="input" />
        </div>
        <div>
          <label htmlFor="region_id" className="label">Region</label>
          <select id="region_id" name="region_id" required className="input">
            <option value="">Choose your region</option>
            {regions?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="password" className="label">Password <span className="font-normal text-slate-500">(at least 8 characters)</span></label>
          <input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required className="input" />
        </div>
        <button className="btn w-full">Create account</button>
      </form>
      <p className="mt-4 text-sm"><Link href="/login" className="link">I already have an account</Link></p>
    </>
  );
}
