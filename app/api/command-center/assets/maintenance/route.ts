import { NextRequest, NextResponse } from 'next/server';
import { getCommandCenterActor } from '@/lib/commandCenterServer';
import { canManageMaintenance } from '@/lib/simasetCore';
import {
  createSimasetMaintenance,
  readSimasetOverview,
  updateSimasetMaintenanceStatus,
} from '@/lib/simasetServer';

export const dynamic = 'force-dynamic';

export async function GET() {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const overview = await readSimasetOverview(actor);
  return NextResponse.json({ success: true, data: overview.maintenance });
}

export async function POST(request: NextRequest) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  if (!canManageMaintenance(actor.role)) {
    return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = (await request.json()) as {
      asset_id?: string;
      title?: string;
      description?: string;
      maintenance_type?: string;
      status?: string;
      program_code?: string;
      program_name?: string;
      budget_code?: string;
      budget_rupiah?: number;
      contractor?: string;
      scheduled_at?: string;
    };
    if (!body.asset_id || !body.title?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Aset dan judul pemeliharaan wajib diisi.' },
        { status: 400 }
      );
    }
    const created = await createSimasetMaintenance({
      asset_id: body.asset_id,
      title: body.title,
      description: body.description,
      maintenance_type: body.maintenance_type,
      status: body.status || 'TERJADWAL',
      program_code: body.program_code,
      program_name: body.program_name,
      budget_code: body.budget_code,
      budget_rupiah: body.budget_rupiah,
      contractor: body.contractor,
      scheduled_at: body.scheduled_at,
    });
    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Gagal membuat jadwal pemeliharaan.',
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
  if (!canManageMaintenance(actor.role)) {
    return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = (await request.json()) as { id?: string; status?: string };
    if (!body.id || !body.status) {
      return NextResponse.json(
        { success: false, error: 'ID dan status pemeliharaan wajib diisi.' },
        { status: 400 }
      );
    }
    const updated = await updateSimasetMaintenanceStatus(body.id, body.status);
    if (!updated) {
      return NextResponse.json({ success: false, error: 'Agenda tidak ditemukan.' }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: updated });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Gagal memperbarui status pemeliharaan.',
      },
      { status: 400 }
    );
  }
}
