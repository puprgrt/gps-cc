import { NextRequest, NextResponse } from 'next/server';
import {
  findCanonicalIncident,
  getCommandCenterActor,
  getIncidentThread,
  sendCanonicalIncidentMessage,
} from '@/lib/commandCenterServer';
import { normalizeBidangCode } from '@/lib/commandCenterAnalytics';

export const dynamic = 'force-dynamic';

function hasIncidentScope(
  actor: { role: string; bidang: string; kecamatan: string },
  ticket: { department: string; district?: string | null }
): boolean {
  if (actor.role === 'bidang') {
    return normalizeBidangCode(ticket.department) === normalizeBidangCode(actor.bidang);
  }
  if (actor.role === 'upt' && actor.kecamatan) {
    return String(ticket.district || '')
      .toLowerCase()
      .includes(actor.kecamatan.toLowerCase());
  }
  return true;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const thread = await getIncidentThread(id);
    if (!thread) {
      return NextResponse.json({ success: false, error: 'Tiket tidak ditemukan' }, { status: 404 });
    }
    if (!hasIncidentScope(actor, thread.ticket)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    return NextResponse.json(
      { success: true, data: thread },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    console.error('[command-center/messages GET]', error);
    return NextResponse.json(
      { success: false, error: 'Gagal memuat percakapan' },
      { status: 503 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = (await request.json()) as { message?: string; audience?: string };
    const message = String(body.message || '').trim();
    const audience = body.audience === 'REPORTER' ? 'REPORTER' : 'INTERNAL';

    if (!message || message.length > 5000) {
      return NextResponse.json(
        { success: false, error: 'Pesan wajib diisi (maksimal 5.000 karakter)' },
        { status: 400 }
      );
    }

    const ticket = await findCanonicalIncident(id);
    if (!ticket) {
      return NextResponse.json({ success: false, error: 'Tiket tidak ditemukan' }, { status: 404 });
    }
    if (!hasIncidentScope(actor, ticket)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const saved = await sendCanonicalIncidentMessage({
      incidentId: ticket.id,
      actor,
      message,
      audience,
    });
    return NextResponse.json({ success: true, data: saved }, { status: 201 });
  } catch (error) {
    console.error('[command-center/messages POST]', error);
    return NextResponse.json({ success: false, error: 'Pesan gagal dikirim' }, { status: 503 });
  }
}
