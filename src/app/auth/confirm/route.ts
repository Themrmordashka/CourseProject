import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase';

// Target of the links in Supabase's confirmation and password-reset emails: turns the link into a session.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const raw = params.get('next') ?? '';
  const next = /^\/(?![/\\])/.test(raw) ? raw : '/activities'; // local paths only: "//host" would leave the site
  const supabase = await createClient();

  const code = params.get('code'), tokenHash = params.get('token_hash'), type = params.get('type') as EmailOtpType | null;
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
      : { error: new Error('missing code') };

  if (error) return NextResponse.redirect(new URL('/login?error=' + encodeURIComponent('The link is invalid or has expired.'), request.url));
  return NextResponse.redirect(new URL(next, request.url));
}
