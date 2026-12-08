'use server';

import { redirect } from 'next/navigation';
import { siteOrigin as origin } from '@/lib/origin';
import { createClient } from '@/lib/supabase';

const str = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
const back = (path: string, error: string) => redirect(`${path}?error=${encodeURIComponent(error)}`);

export async function signIn(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: str(form, 'email'), password: String(form.get('password')) });
  if (error) back('/login', 'Wrong email or password, or the email is not confirmed yet.');
  redirect('/activities');
}

// Supabase Auth stores the form data in user metadata; the database trigger handle_new_user
// turns it into a profile (pending, or active when the invitation token is valid for this email).
export async function signUp(form: FormData) {
  const email = str(form, 'email'), password = String(form.get('password') ?? ''), invite = str(form, 'invite_token');
  const path = invite ? `/signup?invite=${encodeURIComponent(invite)}&` : '/signup?';
  if (!str(form, 'full_name') || !email) redirect(`${path}error=${encodeURIComponent('Name and email are required.')}`);
  if (password.length < 8) redirect(`${path}error=${encodeURIComponent('The password must have at least 8 characters.')}`);

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${await origin()}/auth/confirm`,
      data: { full_name: str(form, 'full_name'), phone: str(form, 'phone'), region_id: str(form, 'region_id'), invite_token: invite },
    },
  });
  if (error) redirect(`${path}error=${encodeURIComponent(error.message)}`);
  redirect('/login?message=' + encodeURIComponent('Check your email and follow the link to confirm your account.'));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}

export async function requestPasswordReset(form: FormData) {
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(str(form, 'email'), { redirectTo: `${await origin()}/auth/confirm?next=/account/password` });
  // Same answer whether or not the account exists, so the form cannot be used to discover emails.
  redirect('/forgot-password?message=' + encodeURIComponent('If an account exists for this email, a reset link has been sent.'));
}
