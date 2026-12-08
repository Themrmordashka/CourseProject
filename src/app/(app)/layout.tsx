import Link from 'next/link';
import { getSession, isAdmin, isStaff } from '@/lib/auth';
import { signOut } from '@/app/(auth)/actions';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, profile } = await getSession();
  const { count: unread } = await supabase
    .from('notifications').select('id', { count: 'exact', head: true })
    .eq('user_id', profile.id).eq('is_read', false);

  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <nav aria-label="Main" className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm">
          <Link href="/activities" className="mr-auto font-semibold text-sky-800">VMS</Link>
          <Link href="/activities" className="link">Activities</Link>
          <Link href="/dashboard" className="link">
            My dashboard{unread ? <span className="ml-1 rounded-full bg-sky-700 px-1.5 text-xs text-white">{unread}<span className="sr-only"> unread</span></span> : null}
          </Link>
          {isStaff(profile) && <Link href="/coordinator" className="link">Coordinator</Link>}
          {isAdmin(profile) && <Link href="/admin" className="link">Admin</Link>}
          <Link href="/account" className="link">Account</Link>
          <form action={signOut}><button className="link">Sign out</button></form>
        </nav>
      </header>
      {profile.account_status !== 'active' && (
        <p role="status" className="bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
          {profile.account_status === 'pending'
            ? 'Your account is waiting for approval by an administrator. You can browse activities but not register yet.'
            : 'Your account has been deactivated. Contact the coordinator if this is a mistake.'}
        </p>
      )}
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </>
  );
}
