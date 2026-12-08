'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { RegistrationService, type RegistrationResult } from '@/lib/registration-service';

const MESSAGES: Record<RegistrationResult, string> = {
  registered: 'You are registered.',
  waitlisted: 'You are on the waiting list. We will notify you if a place becomes free.',
  full: 'All places are taken. You can join the waiting list.',
  closed: 'Registration for this activity is closed.',
  already_registered: 'You are already registered for this activity.',
};

export async function register(activityId: string, joinWaitlist: boolean) {
  const { supabase } = await getSession();
  let result: RegistrationResult;
  try {
    result = await new RegistrationService(supabase).register(activityId, joinWaitlist);
  } catch {
    redirect(`/activities/${activityId}?error=${encodeURIComponent('Only active accounts can register.')}`);
  }
  revalidatePath(`/activities/${activityId}`);
  const ok = result === 'registered' || result === 'waitlisted';
  redirect(`/activities/${activityId}?${ok ? 'message' : 'error'}=${encodeURIComponent(MESSAGES[result])}`);
}

export async function cancel(activityId: string) {
  const { supabase } = await getSession();
  await new RegistrationService(supabase).cancel(activityId);
  revalidatePath(`/activities/${activityId}`);
  redirect(`/activities/${activityId}?message=${encodeURIComponent('Your registration was cancelled.')}`);
}
