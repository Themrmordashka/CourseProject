import Link from 'next/link';
import { Notice } from '@/components/notice';
import { requestPasswordReset } from '../actions';

export default async function ForgotPasswordPage({ searchParams }: PageProps<'/forgot-password'>) {
  const { message } = await searchParams;
  return (
    <>
      <h1 className="h1">Reset your password</h1>
      <Notice message={message} />
      <form action={requestPasswordReset} className="space-y-4">
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required className="input" />
        </div>
        <button className="btn w-full">Send reset link</button>
      </form>
      <p className="mt-4 text-sm"><Link href="/login" className="link">Back to sign in</Link></p>
    </>
  );
}
