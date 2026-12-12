import { NextRequest, NextResponse } from 'next/server';
import { getCommandCenterActor } from '@/lib/commandCenterServer';
import { verifyWaAssetReport } from '@/lib/simasetWaServer';

export const dynamic = 'force-dynamic';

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
