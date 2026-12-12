import { NextRequest, NextResponse } from 'next/server';
import {
  canManageCommandCenter,
  getCommandCenterActor,
  readCommandCenterOverview,
} from '@/lib/commandCenterServer';
import {
  readSimasetOverview,
  upsertSimasetAsset,
  type UpsertSimasetAssetInput,
} from '@/lib/simasetServer';

export const dynamic = 'force-dynamic';

function canEditSimaset(role: string): boolean {
  return canManageCommandCenter(role) || role === 'bidang' || role === 'upt';
}

export async function GET() {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const [simaset, cc] = await Promise.all([
      readSimasetOverview(actor),
      readCommandCenterOverview(actor),
    ]);

    return NextResponse.json(
      {
        success: true,
        data: {
          dataSource: simaset.dataSource,
          actor: {
            id: actor.id,
            name: actor.name,
            role: actor.role,
            bidang: actor.bidang,
            kecamatan: actor.kecamatan,
            canManage: canEditSimaset(actor.role),
          },
          assets: simaset.assets,
          inspections: simaset.inspections,
          maintenance: simaset.maintenance,
          waReports: simaset.waReports,
          references: simaset.references,
          incidents: cc.incidents,
          cameras: cc.cameras,
        },
      },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  } catch (err) {
    console.error('[api/command-center/assets] GET error:', err);
    return NextResponse.json(
      { success: false, error: 'Gagal memuat data SIMASET.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  if (!canEditSimaset(actor.role)) {
    return NextResponse.json(
      { success: false, error: 'Role tidak memiliki izin mengelola aset SIMASET.' },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as UpsertSimasetAssetInput;
    const saved = await upsertSimasetAsset(body, actor);
    return NextResponse.json({ success: true, data: saved }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menyimpan aset SIMASET.';
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}
