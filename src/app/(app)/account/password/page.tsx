import { redirect } from 'next/navigation';
import { Notice } from '@/components/notice';
import { getSession } from '@/lib/auth';

// Also the landing page of the password-reset email link (see /auth/confirm).
async function changePassword(form: FormData) {
  'use server';
  const password = String(form.get('password') ?? '');
  if (password.length < 8) redirect('/account/password?error=' + encodeURIComponent('The password must have at least 8 characters.'));
  if (password !== form.get('confirm')) redirect('/account/password?error=' + encodeURIComponent('The passwords do not match.'));
  const { supabase } = await getSession();
  const { error } = await supabase.auth.updateUser({ password });
  redirect(error ? '/account/password?error=' + encodeURIComponent(error.message) : '/account?message=' + encodeURIComponent('Password changed.'));
}

export default async function PasswordPage({ searchParams }: PageProps<'/account/password'>) {
  const { error } = await searchParams;
  return (
    <div className="max-w-lg">
      <h1 className="h1">Set a new password</h1>
      <Notice error={error} />
      <form action={changePassword} className="card space-y-4">
        <div>
          <label htmlFor="password" className="label">New password</label>
          <input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required className="input" />
        </div>
        <div>
          <label htmlFor="confirm" className="label">Repeat the new password</label>
          <input id="confirm" name="confirm" type="password" minLength={8} autoComplete="new-password" required className="input" />
        </div>
        <button className="btn">Save password</button>
      </form>
    </div>
  );
}
