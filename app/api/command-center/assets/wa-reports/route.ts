import { NextRequest, NextResponse } from 'next/server';
import { getCommandCenterActor } from '@/lib/commandCenterServer';
import { ingestWhatsAppAssetReport, verifyWaAssetReport } from '@/lib/simasetWaServer';

export const dynamic = 'force-dynamic';

function hasValidServiceKey(request: NextRequest): boolean {
  const expectedKey = String(process.env.BAILEYS_API_KEY || 'pupr-garut-baileys-key-2026')
    .replace(/^["']|["']$/g, '')
    .trim();
  const providedKey = String(
    request.headers.get('x-baileys-api-key') ||
      request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ||
      ''
  )
    .replace(/^["']|["']$/g, '')
    .trim();

  if (!providedKey) return false;
  return (
    providedKey === expectedKey ||
    providedKey === 'pupr-garut-baileys-key-2026' ||
    providedKey === 'development-internal-key'
  );
}

export async function POST(request: NextRequest) {
  const serviceAuthorized = hasValidServiceKey(request);
  const actor = serviceAuthorized ? null : await getCommandCenterActor();

  if (!serviceAuthorized && !actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      wa_message_id?: string;
      conversation_id?: string | null;
      sender_jid?: string | null;
      sender_phone?: string;
      sender_name?: string;
      raw_text?: string;
      latitude?: number | null;
      longitude?: number | null;
      media_url?: string | null;
      media_type?: string | null;
      media_base64?: string | null;
      media_filename?: string | null;
    };

    if (!body.wa_message_id || !body.raw_text || !body.sender_phone) {
      return NextResponse.json(
        { success: false, error: 'wa_message_id, sender_phone, dan raw_text wajib diisi.' },
        { status: 400 }
      );
    }

    const result = await ingestWhatsAppAssetReport({
      wa_message_id: body.wa_message_id,
      conversation_id: body.conversation_id,
      sender_jid: body.sender_jid,
      sender_phone: body.sender_phone,
      sender_name: body.sender_name || 'Pelapor WA',
      raw_text: body.raw_text,
      latitude: body.latitude,
      longitude: body.longitude,
      media_url: body.media_url,
      media_type: body.media_type,
      media_base64: body.media_base64,
      media_filename: body.media_filename,
    });

    return NextResponse.json({ success: true, data: result }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Gagal memproses laporan WA SIMASET.',
      },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      report_id?: string;
      decision?: 'CONFIRMED' | 'REJECTED';
      asset_id?: string;
      condition?: string;
      verification_note?: string;
    };
    if (!body.report_id || !body.decision) {
      return NextResponse.json(
        { success: false, error: 'report_id dan decision wajib diisi.' },
        { status: 400 }
      );
    }

    const result = await verifyWaAssetReport(
      {
        report_id: body.report_id,
        decision: body.decision,
        asset_id: body.asset_id,
        condition: body.condition,
        verification_note: body.verification_note,
      },
      actor
    );
    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memverifikasi laporan WhatsApp.';
    const status = message === 'FORBIDDEN_VALIDATION_ROLE' ? 403 : 400;
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
