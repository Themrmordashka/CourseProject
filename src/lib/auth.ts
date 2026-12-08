import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase';

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: 'volunteer' | 'coordinator' | 'admin';
  region_id: number | null;
  account_status: 'pending' | 'active' | 'deactivated';
};

// The logged-in user's client and profile; cached so a layout and page share one lookup per request.
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single<Profile>();
  if (!profile) redirect('/login');
  return { supabase, user, profile };
});

export const isStaff = (p: Profile) => p.account_status === 'active' && (p.role === 'coordinator' || p.role === 'admin');
export const isAdmin = (p: Profile) => p.account_status === 'active' && p.role === 'admin';

// UI gates only; the database enforces the same rules with RLS and function checks.
export async function requireStaff() {
  const s = await getSession();
  if (!isStaff(s.profile)) redirect('/activities');
  return s;
}

export async function requireAdmin() {
  const s = await getSession();
  if (!isAdmin(s.profile)) redirect('/activities');
  return s;
}
