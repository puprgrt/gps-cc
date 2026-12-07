import { NextResponse } from 'next/server';

// SIPEKA currently has no credential verifier or password-hash store.
// Do not issue a session token from a username lookup alone.
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: 'Login SIPEKA mandiri belum dikonfigurasi. Gunakan autentikasi GPS-CC yang terverifikasi atau hubungi administrator.',
    },
    { status: 503 }
  );
}
