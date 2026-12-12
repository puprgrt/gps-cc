import { NextRequest, NextResponse } from 'next/server';
import { getCommandCenterActor } from '@/lib/commandCenterServer';
import { canInspectAssets, normalizeAssetCondition } from '@/lib/simasetCore';
import { createAssetInspection, validateAssetInspection } from '@/lib/simasetServer';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  if (!canInspectAssets(actor.role)) {
    return NextResponse.json(
      { success: false, error: 'Role tidak memiliki izin mencatat inspeksi aset.' },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  try {
    const body = (await request.json()) as {
      overall_condition?: string;
      notes?: string;
      recommendation?: string;
      urgency?: string;
      auto_validate?: boolean;
    };
    const cond = normalizeAssetCondition(body.overall_condition || 'GOOD');
    const created = await createAssetInspection(
      {
        asset_id: decodeURIComponent(id),
        overall_condition: cond === 'UNKNOWN' ? 'MODERATE' : cond,
        notes: body.notes,
        recommendation: body.recommendation,
        urgency: body.urgency || 'NORMAL',
        source_channel: 'MANUAL_INSPECTION',
        auto_validate: Boolean(body.auto_validate),
      },
      actor
    );
    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Gagal mencatat inspeksi aset.',
      },
      { status: 400 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const body = (await request.json()) as {
      inspection_id?: string;
      decision?: 'VALIDATED' | 'REJECTED';
    };
    if (!body.inspection_id || !body.decision) {
      return NextResponse.json(
        { success: false, error: 'inspection_id dan decision wajib diisi.' },
        { status: 400 }
      );
    }
    const updated = await validateAssetInspection(
      {
        asset_id: decodeURIComponent(id),
        inspection_id: body.inspection_id,
        decision: body.decision,
      },
      actor
    );
    return NextResponse.json({ success: true, data: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memvalidasi inspeksi.';
    const status = message === 'FORBIDDEN_VALIDATION_ROLE' ? 403 : 400;
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
