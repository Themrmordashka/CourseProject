import type { SupabaseClient } from '@supabase/supabase-js';

export type RegistrationResult = 'registered' | 'waitlisted' | 'full' | 'closed' | 'already_registered';

// Control class from the class model (coursework section 2.5). Capacity, waiting list and in-app
// notifications are handled atomically by the database functions; this class only calls them.
export class RegistrationService {
  constructor(private readonly db: SupabaseClient) {}

  // volunteerId: coordinators adding a volunteer manually; omitted, the logged-in user registers.
  async register(activityId: string, joinWaitlist = false, volunteerId?: string): Promise<RegistrationResult> {
    const { data, error } = await this.db.rpc('register_for_activity', {
      p_activity_id: activityId,
      p_join_waitlist: joinWaitlist,
      p_volunteer_id: volunteerId ?? null,
    });
    if (error) throw error;
    return data;
  }

  // Cancels and promotes the first volunteer on the waiting list.
  async cancel(activityId: string, volunteerId?: string): Promise<void> {
    const { error } = await this.db.rpc('cancel_registration', {
      p_activity_id: activityId,
      p_volunteer_id: volunteerId ?? null,
    });
    if (error) throw error;
  }

  async markAttendance(registrationId: string, attended: boolean): Promise<void> {
    const { error } = await this.db
      .from('registrations')
      .update({ status: attended ? 'attended' : 'no_show', attendance_marked_at: new Date().toISOString() })
      .eq('id', registrationId)
      .in('status', ['registered', 'attended', 'no_show']);
    if (error) throw error;
  }
}
