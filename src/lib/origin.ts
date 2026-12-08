import { headers } from 'next/headers';

// Base URL of the running site, for links in emails and invitations.
export async function siteOrigin() {
  const h = await headers();
  return h.get('origin') ?? `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`;
}
