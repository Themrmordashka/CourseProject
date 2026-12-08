import Link from 'next/link';
import { Notice } from '@/components/notice';
import { signIn } from '../actions';

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { message, error } = await searchParams;
  return (
    <>
      <h1 className="h1">Sign in</h1>
      <Notice message={message} error={error} />
      <form action={signIn} className="space-y-4">
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required className="input" />
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
        </div>
        <button className="btn w-full">Sign in</button>
      </form>
      <p className="mt-4 flex justify-between text-sm">
        <Link href="/signup" className="link">Create an account</Link>
        <Link href="/forgot-password" className="link">Forgot password?</Link>
      </p>
    </>
  );
}
