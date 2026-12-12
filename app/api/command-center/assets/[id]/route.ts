import { NextRequest, NextResponse } from 'next/server';
import { canManageCommandCenter, getCommandCenterActor } from '@/lib/commandCenterServer';
import {
  getSimasetAssetDetail,
  softDeleteSimasetAsset,
  upsertSimasetAsset,
  type UpsertSimasetAssetInput,
} from '@/lib/simasetServer';

export const dynamic = 'force-dynamic';

function canEditSimaset(role: string): boolean {
  return canManageCommandCenter(role) || role === 'bidang' || role === 'upt';
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const detail = await getSimasetAssetDetail(decodeURIComponent(id));
  if (!detail) {
    return NextResponse.json({ success: false, error: 'Aset tidak ditemukan.' }, { status: 404 });
  }

  return NextResponse.json({ success: true, data: detail });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  if (!canEditSimaset(actor.role)) {
    return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  try {
    const body = (await request.json()) as UpsertSimasetAssetInput;
    const saved = await upsertSimasetAsset({ ...body, id: decodeURIComponent(id) }, actor);
    return NextResponse.json({ success: true, data: saved });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Gagal memperbarui aset.' },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  if (!canManageCommandCenter(actor.role)) {
    return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  const ok = await softDeleteSimasetAsset(decodeURIComponent(id));
  if (!ok) {
    return NextResponse.json({ success: false, error: 'Aset tidak ditemukan.' }, { status: 404 });
  }
  return NextResponse.json({ success: true });
}
