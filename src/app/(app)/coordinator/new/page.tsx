import Link from 'next/link';
import { Notice } from '@/components/notice';
import { requireStaff } from '@/lib/auth';
import { ActivityForm } from '../activity-form';

export default async function NewActivityPage({ searchParams }: PageProps<'/coordinator/new'>) {
  const { error } = await searchParams;
  await requireStaff();
  return (
    <div className="max-w-3xl">
      <p className="mb-2 text-sm"><Link href="/coordinator" className="link">← Coordinator dashboard</Link></p>
      <h1 className="h1">New activity</h1>
      <Notice error={error} />
      <ActivityForm />
    </div>
  );
}
