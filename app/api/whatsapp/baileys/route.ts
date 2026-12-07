import { NextRequest, NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/routeAuth';

function getTargetUrl(): string {
  let targetUrl = process.env.BAILEYS_API_URL || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3001');
  
  // Jika Vercel tidak sengaja diarahkan ke dirinya sendiri (circular), paksa ke Railway
  if (targetUrl.includes('vercel.app')) {
    targetUrl = 'https://gps-cc-whatsapp-bot-production.up.railway.app';
  }

  return targetUrl.replace(/\/$/, '');
}

export async function GET(req: NextRequest) {
  const access = await requireApiRole(['super_admin', 'admin']);
  if (access.response) return access.response;
  try {
    const targetUrl = getTargetUrl();
    if (!targetUrl || !process.env.BAILEYS_API_KEY) return NextResponse.json({ error: 'Gateway WhatsApp belum dikonfigurasi.' }, { status: 503 });

    const res = await fetch(`${targetUrl}/api/status`, { 
      cache: 'no-store',
      headers: {
        'x-baileys-api-key': process.env.BAILEYS_API_KEY
      }
    });
    if (res.ok) {
      const data = await res.json();
      return NextResponse.json({ source: 'standalone_server', ...data });
    } else {
      return NextResponse.json({ source: 'standalone_error', error: await res.text(), debugTargetUrl: targetUrl }, { status: res.status });
    }
  } catch (e: any) {
    return NextResponse.json(
      { 
        source: 'standalone_error', 
        error: `Server Standalone Baileys sedang restart/tidak terhubung: ${e?.message}. Target URL was: ${getTargetUrl()}`,
        status: 'disconnected'
      },
      { status: 200 }
    );
  }
}

export async function POST(req: NextRequest) {
  const access = await requireApiRole(['super_admin', 'admin']);
  if (access.response) return access.response;
  try {
    const body = await req.json();
    const { action, mode, phoneNumber } = body;

    const targetUrl = getTargetUrl();
    if (!targetUrl || !process.env.BAILEYS_API_KEY) return NextResponse.json({ error: 'Gateway WhatsApp belum dikonfigurasi.' }, { status: 503 });

    let targetEndpoint = '/api/connect';
    if (action === 'disconnect') targetEndpoint = '/api/disconnect';
    if (action === 'reconnect') targetEndpoint = '/api/reconnect';

    const res = await fetch(`${targetUrl}${targetEndpoint}`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'x-baileys-api-key': process.env.BAILEYS_API_KEY || 'pupr-garut-baileys-key-2026'
      },
      body: JSON.stringify({ mode, phoneNumber }),
    });
    
    if (res.ok) {
      const remoteRes = await res.json();
      return NextResponse.json({ source: 'standalone_server', ...remoteRes });
    } else {
      return NextResponse.json({ error: await res.text() }, { status: res.status });
    }

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
