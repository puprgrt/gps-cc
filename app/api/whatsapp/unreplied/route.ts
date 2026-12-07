import { NextRequest, NextResponse } from 'next/server';
import { requireApiRole, isConfiguredSecret } from '@/lib/routeAuth';

const BAILEYS_URL = (process.env.BAILEYS_API_URL || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3001')).replace(/\/$/, '');
const BAILEYS_API_KEY = isConfiguredSecret(process.env.BAILEYS_API_KEY?.trim()) ? process.env.BAILEYS_API_KEY!.trim() : '';

export async function GET(req: NextRequest) {
  const access = await requireApiRole(['super_admin', 'admin']);
  if (access.response) return access.response;
  if (!BAILEYS_API_KEY || !BAILEYS_URL) return NextResponse.json({ success: false, error: 'Gateway WhatsApp belum dikonfigurasi.' }, { status: 503 });
  try {
    const searchParams = req.nextUrl.searchParams;
    const limit = Math.min(Math.max(Number(searchParams.get('limit')) || 25, 1), 100);
    const maxAgeHours = Math.min(Math.max(Number(searchParams.get('maxAgeHours')) || 48, 1), 720);

    const res = await fetch(
      `${BAILEYS_URL}/api/unreplied?limit=${limit}&maxAgeHours=${maxAgeHours}`,
      {
        headers: { 'x-baileys-api-key': BAILEYS_API_KEY },
        signal: AbortSignal.timeout(8000),
      }
    );

    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menghubungi server Baileys';
    return NextResponse.json({ success: false, error: message }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const access = await requireApiRole(['super_admin', 'admin', 'operator']);
  if (access.response) return access.response;
  try {
    const rawBody = await req.json().catch(() => ({})) as Record<string, unknown>;
    const payload = {
      limit: Math.min(Math.max(Number(rawBody.limit) || 10, 1), 50),
      maxAgeHours: Math.min(Math.max(Number(rawBody.maxAgeHours) || 48, 1), 720),
      dryRun: Boolean(rawBody.dryRun),
      forceRetryCooldown: Boolean(rawBody.forceRetryCooldown),
    };

    const res = await fetch(`${BAILEYS_URL}/api/unreplied/process`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-baileys-api-key': BAILEYS_API_KEY,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });

    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memproses pesan belum terjawab';
    return NextResponse.json({ success: false, error: message }, { status: 503 });
  }
}
