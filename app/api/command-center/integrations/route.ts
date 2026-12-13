import { NextRequest, NextResponse } from 'next/server';
import { getCommandCenterActor } from '@/lib/commandCenterServer';
import {
  dispatchNotificationRecord,
  readIntegrationsStore,
  syncExternalConnector,
} from '@/lib/integrationsServer';

export const dynamic = 'force-dynamic';

export async function GET() {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const store = readIntegrationsStore();
    return NextResponse.json(
      {
        success: true,
        data: {
          connectors: store.connectors,
          notifications: store.notifications,
        },
      },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  } catch (err) {
    console.error('[integrations] GET error:', err);
    return NextResponse.json(
      { success: false, error: 'Gagal memuat data integrasi.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || '').trim().toUpperCase();

    if (action === 'SYNC_CONNECTOR') {
      const connectorId = String(body.connector_id || body.key || '').trim();
      if (!connectorId) {
        return NextResponse.json({ success: false, error: 'ID konektor wajib diisi.' }, { status: 400 });
      }
      const updated = await syncExternalConnector(connectorId, actor);
      if (!updated) {
        return NextResponse.json({ success: false, error: 'Konektor tidak ditemukan.' }, { status: 404 });
      }
      return NextResponse.json({ success: true, data: updated });
    }

    if (action === 'DISPATCH_NOTIFICATION') {
      const channel = String(body.channel || 'WHATSAPP').toUpperCase() === 'EMAIL' ? 'EMAIL' : 'WHATSAPP';
      const recipient = String(body.recipient || '').trim();
      const subject = String(body.subject || '').trim();
      const message = String(body.message || '').trim();

      if (!recipient || !subject || !message) {
        return NextResponse.json(
          { success: false, error: 'Tujuan, subjek, dan isi pesan wajib diisi.' },
          { status: 400 }
        );
      }

      const notif = await dispatchNotificationRecord(
        {
          channel,
          recipient,
          subject,
          message,
          ticket_or_ref: body.ticket_or_ref ? String(body.ticket_or_ref).trim() : null,
        },
        actor
      );
      return NextResponse.json({ success: true, data: notif }, { status: 201 });
    }

    return NextResponse.json({ success: false, error: 'Aksi integrasi tidak dikenali.' }, { status: 400 });
  } catch (err) {
    console.error('[integrations] POST error:', err);
    return NextResponse.json(
      { success: false, error: 'Gagal memproses aksi integrasi.' },
      { status: 500 }
    );
  }
}
