import { NextRequest, NextResponse } from 'next/server';
import {
  getCommandCenterActor,
  logFieldOfficerActivity,
  readCommandCenterOverview,
  readOperationsStoreData,
  recordServiceOutage,
  resolveServiceOutage,
} from '@/lib/commandCenterServer';
import { normalizeBidangCode } from '@/lib/commandCenterAnalytics';
import {
  computeOutageMttrAndAvailability,
  computeUnitOperationalReadiness,
  detectServiceDisconnectionAlerts,
  type FieldOfficerActivityRecord,
} from '@/lib/operationsMonitoring';
import { getBaileysConfig } from '@/lib/uptWorkspaceServer';

export const dynamic = 'force-dynamic';

export async function GET() {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const [opsData, overview] = await Promise.all([
      readOperationsStoreData(),
      readCommandCenterOverview(actor),
    ]);

    let baileysOnline = false;
    try {
      const { url } = getBaileysConfig();
      const healthRes = await fetch(`${url}/health`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(1500),
      });
      baileysOnline = healthRes.ok;
    } catch {
      baileysOnline = false;
    }

    const offlineCameraCount = opsData.cameras.filter(
      (c) => String(c.status || '').toUpperCase() !== 'ONLINE'
    ).length;

    const alerts = detectServiceDisconnectionAlerts({
      webOnline: true,
      baileysOnline,
      offlineCameraCount,
      activeOutages: opsData.outages,
    });

    const mttrSummary = computeOutageMttrAndAvailability(opsData.outages);
    const readiness = computeUnitOperationalReadiness({
      incidents: overview.incidents,
      officerActivities: opsData.officerActivities,
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          outages: opsData.outages,
          officerActivities: opsData.officerActivities,
          cameras: opsData.cameras,
          mttrSummary,
          alerts,
          readiness,
          baileysOnline,
        },
      },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  } catch (err) {
    console.error('[operations] GET error:', err);
    return NextResponse.json(
      { success: false, error: 'Gagal memuat data pemantauan operasional.' },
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

    if (action === 'RECORD_OUTAGE') {
      const serviceName = String(body.service_name || '').trim();
      const summary = String(body.summary || '').trim();
      if (!serviceName || !summary) {
        return NextResponse.json(
          { success: false, error: 'Nama layanan dan ringkasan gangguan wajib diisi.' },
          { status: 400 }
        );
      }
      const record = await recordServiceOutage(
        {
          service_key: String(body.service_key || serviceName.toUpperCase().replace(/\s+/g, '_')),
          service_name: serviceName,
          severity: String(body.severity || 'WARNING').toUpperCase() === 'CRITICAL' ? 'CRITICAL' : 'WARNING',
          summary,
        },
        actor
      );
      return NextResponse.json({ success: true, data: record }, { status: 201 });
    }

    if (action === 'RESOLVE_OUTAGE') {
      const outageId = String(body.outage_id || '').trim();
      if (!outageId) {
        return NextResponse.json({ success: false, error: 'ID gangguan wajib diisi.' }, { status: 400 });
      }
      const resolved = await resolveServiceOutage(
        {
          outageId,
          root_cause: body.root_cause ? String(body.root_cause).trim() : undefined,
        },
        actor
      );
      if (!resolved) {
        return NextResponse.json({ success: false, error: 'Gangguan tidak ditemukan.' }, { status: 404 });
      }
      return NextResponse.json({ success: true, data: resolved });
    }

    if (action === 'LOG_OFFICER_ACTIVITY') {
      const officerName = String(body.officer_name || '').trim();
      const district = String(body.district || '').trim();
      if (!officerName || !district) {
        return NextResponse.json(
          { success: false, error: 'Nama petugas dan kecamatan wajib diisi.' },
          { status: 400 }
        );
      }
      const record = await logFieldOfficerActivity(
        {
          officer_name: officerName,
          unit_label: String(body.unit_label || `Tim Lapangan ${district}`).trim(),
          bidang: normalizeBidangCode(body.bidang ? String(body.bidang) : actor.bidang || 'BINA_MARGA'),
          upt_code: body.upt_code ? String(body.upt_code).trim() : null,
          district,
          activity_type: (String(body.activity_type || 'PENANGANAN_TIKET') as FieldOfficerActivityRecord['activity_type']),
          status: (String(body.status || 'BERTUGAS') as FieldOfficerActivityRecord['status']),
          ticket_or_asset_ref: body.ticket_or_asset_ref ? String(body.ticket_or_asset_ref).trim() : null,
          latitude: body.latitude !== undefined && body.latitude !== '' ? Number(body.latitude) : null,
          longitude: body.longitude !== undefined && body.longitude !== '' ? Number(body.longitude) : null,
          notes: body.notes ? String(body.notes).trim() : null,
        },
        actor
      );
      return NextResponse.json({ success: true, data: record }, { status: 201 });
    }

    return NextResponse.json({ success: false, error: 'Aksi operasional tidak dikenali.' }, { status: 400 });
  } catch (err) {
    console.error('[operations] POST error:', err);
    return NextResponse.json(
      { success: false, error: 'Gagal menyimpan pembaruan operasional.' },
      { status: 500 }
    );
  }
}
