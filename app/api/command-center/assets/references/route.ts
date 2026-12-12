import { NextRequest, NextResponse } from 'next/server';
import type { AssetGeometryType, AssetGroup } from '@/domain/simaset';
import { canManageCommandCenter, getCommandCenterActor } from '@/lib/commandCenterServer';
import { normalizeAssetGroup } from '@/lib/simasetCore';
import { createSimasetReference, readSimasetOverview } from '@/lib/simasetServer';

export const dynamic = 'force-dynamic';

export async function GET() {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const overview = await readSimasetOverview(actor);
  return NextResponse.json({ success: true, data: overview.references });
}

export async function POST(request: NextRequest) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  if (!canManageCommandCenter(actor.role)) {
    return NextResponse.json(
      { success: false, error: 'Hanya pimpinan/admin/operator yang dapat menambah referensi.' },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      asset_group?: AssetGroup | string;
      subgroup?: string;
      asset_type_code?: string;
      asset_type_label?: string;
      default_bidang?: string;
      allowed_geometries?: AssetGeometryType[];
    };
    const group = normalizeAssetGroup(String(body.asset_group || 'SDA'));
    const created = await createSimasetReference({
      asset_group: group,
      subgroup: String(body.subgroup || 'Klasifikasi Tambahan'),
      asset_type_code: String(body.asset_type_code || ''),
      asset_type_label: String(body.asset_type_label || ''),
      default_bidang: String(body.default_bidang || group),
      allowed_geometries: Array.isArray(body.allowed_geometries)
        ? body.allowed_geometries
        : ['Point'],
    });
    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Gagal menambah referensi aset.',
      },
      { status: 400 }
    );
  }
}
