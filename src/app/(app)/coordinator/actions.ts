'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireStaff } from '@/lib/auth';
import { fromLocalInput } from '@/lib/format';
import { RegistrationService } from '@/lib/registration-service';

// Every action re-checks the role; the database (RLS, function checks) enforces it again.

const fail = (path: string, error: string): never => redirect(`${path}?error=${encodeURIComponent(error)}`);
const done = (path: string, message: string): never => {
  revalidatePath(path);
  return redirect(`${path}?message=${encodeURIComponent(message)}`);
};

export async function saveActivity(id: string | null, form: FormData) {
  const { supabase, profile } = await requireStaff();
  const back = id ? `/coordinator/${id}` : '/coordinator/new';
  const s = (k: string) => String(form.get(k) ?? '').trim();
  const n = (k: string) => Number(form.get(k));

  if (!s('title') || !s('description') || !s('location') || !s('starts_at') || !s('registration_deadline')) fail(back, 'Please fill in all required fields.');
  if (!(n('capacity') > 0) || !(n('duration_minutes') > 0)) fail(back, 'Places and duration must be greater than zero.');
  const starts_at = fromLocalInput(s('starts_at')), registration_deadline = fromLocalInput(s('registration_deadline'));
  if (registration_deadline > starts_at) fail(back, 'The registration deadline must be before the start.');

  const fields = {
    title: s('title'), description: s('description'), requirements: s('requirements') || null, location: s('location'),
    region_id: n('region_id'), category_id: n('category_id') || null, starts_at, registration_deadline,
    duration_minutes: n('duration_minutes'), capacity: n('capacity'),
  };
  if (id) {
    const { error } = await supabase.from('activities').update(fields).eq('id', id);
    if (error) fail(back, error.message);
    done(back, 'Activity saved.');
  }
  const { data, error } = await supabase.from('activities').insert({ ...fields, coordinator_id: profile.id }).select('id').single();
  if (error || !data) return fail(back, error?.message ?? 'Could not create the activity.');
  done(`/coordinator/${data.id}`, 'Draft created. Publish it when it is ready.');
}

const STATUS_MESSAGES: Record<string, string> = {
  published: 'Activity published. Volunteers of the region have been notified.',
  draft: 'Activity unpublished.',
  cancelled: 'Activity cancelled. Registered volunteers have been notified.',
  completed: 'Activity marked as completed.',
};

export async function setStatus(id: string, status: 'draft' | 'published' | 'cancelled' | 'completed') {
  const { supabase } = await requireStaff();
  const { error } = await supabase.from('activities').update({ status }).eq('id', id);
  if (error) fail(`/coordinator/${id}`, error.message);
  done(`/coordinator/${id}`, STATUS_MESSAGES[status]);
}

export async function markAttendance(activityId: string, registrationId: string, attended: boolean) {
  const { supabase } = await requireStaff();
  await new RegistrationService(supabase).markAttendance(registrationId, attended);
  done(`/coordinator/${activityId}`, 'Attendance saved.');
}

export async function removeParticipant(activityId: string, volunteerId: string) {
  const { supabase } = await requireStaff();
  await new RegistrationService(supabase).cancel(activityId, volunteerId);
  done(`/coordinator/${activityId}`, 'Participant removed. The first volunteer on the waiting list, if any, took the place.');
}

export async function addParticipant(activityId: string, form: FormData) {
  const { supabase } = await requireStaff();
  const back = `/coordinator/${activityId}`;
  const email = String(form.get('email') ?? '').trim().toLowerCase(); // Supabase Auth stores emails in lower case
  const { data: volunteer } = await supabase.from('profiles').select('id').eq('email', email).maybeSingle();
  if (!volunteer) fail(back, `No account found for ${email}.`);
  let result: string;
  try {
    result = await new RegistrationService(supabase).register(activityId, true, volunteer!.id);
  } catch {
    return fail(back, 'This volunteer\'s account is not active.');
  }
  const messages: Record<string, string> = {
    registered: `${email} was added.`, waitlisted: `The activity is full, so ${email} was put on the waiting list.`,
    already_registered: `${email} is already registered.`, closed: 'Only published activities accept participants.',
  };
  if (result === 'registered' || result === 'waitlisted') done(back, messages[result]);
  fail(back, messages[result] ?? result);
}

export async function createInvitation(form: FormData) {
  const { supabase, profile } = await requireStaff();
  const email = String(form.get('email') ?? '').trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) fail('/coordinator/invitations', 'Enter a valid email address.');
  const { error } = await supabase.from('invitations').insert({
    email,
    token: randomBytes(24).toString('base64url'),
    invited_by: profile.id,
    expires_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
  });
  if (error) fail('/coordinator/invitations', error.message);
  done('/coordinator/invitations', `Invitation created for ${email}. Copy the link below and send it to the volunteer.`);
}
