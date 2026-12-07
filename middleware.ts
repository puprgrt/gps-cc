import { NextRequest, NextResponse } from 'next/server';

// Endpoint publik hanya untuk callback integrasi dan pendaftaran pengaduan warga.
// Hak akses baca/ubah pengaduan tetap diverifikasi oleh handler menggunakan auth().
function isPublicApiRequest(req: NextRequest): boolean {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith('/api/auth/')) return true;
  if (pathname === '/api/psic/webhook' || pathname === '/api/psic/chatwoot') return true;
  if (pathname === '/api/psic/omnichannel' && req.method === 'POST' && (req.headers.has('x-webhook-token') || req.headers.get('authorization')?.startsWith('Bearer '))) return true;
  if (pathname === '/api/whatsapp/send' && req.headers.get('authorization')?.startsWith('Bearer ')) return true;
  if (pathname === '/api/supabase/keepalive' && (req.headers.get('authorization')?.startsWith('Bearer ') || req.headers.has('x-cron-secret'))) return true;
  return pathname === '/api/pengaduan' && req.method === 'POST';
}

export default function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (!pathname.startsWith('/api/')) return NextResponse.next();
  if (isPublicApiRequest(req)) return NextResponse.next();

  // Ini hanya pre-filter agar request anonim cepat ditolak.
  // Setiap endpoint sensitif WAJIB menjalankan requireApiRole() di server.
  const sessionToken =
    req.cookies.get('authjs.session-token')?.value ||
    req.cookies.get('__Secure-authjs.session-token')?.value ||
    req.cookies.get('next-auth.session-token')?.value ||
    req.cookies.get('__Secure-next-auth.session-token')?.value;

  if (!sessionToken) {
    return NextResponse.json(
      { success: false, error: 'Autentikasi diperlukan.' },
      { status: 401 }
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/api/:path*'],
};
