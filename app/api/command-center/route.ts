import { NextRequest, NextResponse } from 'next/server';
import {
  approveIncidentCompletion,
  canManageCommandCenter,
  createHierarchicalDisposition,
  createCanonicalIncident,
  findCanonicalIncident,
  getCommandCenterActor,
  readCommandCenterOverview,
  recordCanonicalHeartbeat,
  runSlaAutoEscalation,
  submitIncidentCompletionProof,
  updateCanonicalIncident,
  upsertCanonicalAsset,
  upsertCanonicalCamera,
} from '@/lib/commandCenterServer';
import { normalizeBidangCode } from '@/lib/commandCenterAnalytics';
import { analyzeRepeatComplaints, type DispositionTier } from '@/lib/commandCenterWorkflow';

export const dynamic = 'force-dynamic';

export async function GET() {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const overview = await readCommandCenterOverview(actor);
    const repeatClusters = analyzeRepeatComplaints(overview.incidents, 2);
    return NextResponse.json(
      {
        success: true,
        data: {
          ...overview,
          repeatClusters,
          actor: {
            id: actor.id,
            name: actor.name,
            role: actor.role,
            bidang: actor.bidang,
            kecamatan: actor.kecamatan,
            canManage: canManageCommandCenter(actor.role),
          },
        },
      },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  } catch (error) {
    console.error('[command-center] GET error:', error);
    return NextResponse.json(
      { success: false, error: 'Gagal mengambil data Command Center.' },
      { status: 503 }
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
    const action = String(body.action || 'DISPOSITION').trim().toUpperCase();

    if (action === 'CREATE_INCIDENT') {
      const pelapor = String(body.pelapor || '').trim();
      const judul = String(body.judul || '').trim();
      const lokasi = String(body.lokasi || '').trim();
      if (!pelapor || !judul || !lokasi) {
        return NextResponse.json(
          { success: false, error: 'Pelapor, judul laporan, dan lokasi wajib diisi.' },
          { status: 400 }
        );
      }
      const lat = body.latitude !== undefined && body.latitude !== '' ? Number(body.latitude) : null;
      const lng = body.longitude !== undefined && body.longitude !== '' ? Number(body.longitude) : null;
      const ticket = await createCanonicalIncident(
        {
          pelapor,
          nomorKontak: String(body.nomorKontak || '').trim(),
          judul,
          deskripsi: String(body.deskripsi || judul).trim(),
          lokasi,
          kecamatan: body.kecamatan ? String(body.kecamatan).trim() : '',
          bidang: normalizeBidangCode(body.bidang ? String(body.bidang) : 'SEKRETARIAT'),
          kategori: String(body.kategori || 'Pengaduan Layanan').trim(),
          prioritas: (String(body.prioritas || 'NORMAL').toUpperCase() as
            | 'RENDAH'
            | 'NORMAL'
            | 'TINGGI'
            | 'KRITIS'),
          source: 'MANUAL',
          latitude: lat !== null && Number.isFinite(lat) ? lat : null,
          longitude: lng !== null && Number.isFinite(lng) ? lng : null,
        },
        actor
      );
      return NextResponse.json({ success: true, data: ticket }, { status: 201 });
    }

    if (action === 'UPDATE_STATUS') {
      const idOrTicket = String(body.incident_id || body.ticket_id || '').trim();
      if (!idOrTicket) {
        return NextResponse.json(
          { success: false, error: 'ID atau nomor tiket wajib disertakan.' },
          { status: 400 }
        );
      }

      const existing = await findCanonicalIncident(idOrTicket);
      if (!existing) {
        return NextResponse.json({ success: false, error: 'Tiket tidak ditemukan.' }, { status: 404 });
      }
      if (
        actor.role === 'bidang' &&
        normalizeBidangCode(existing.department) !== normalizeBidangCode(actor.bidang)
      ) {
        return NextResponse.json(
          { success: false, error: 'Anda hanya dapat memperbarui tiket bidang Anda.' },
          { status: 403 }
        );
      }
      if (
        actor.role === 'upt' &&
        actor.kecamatan &&
        !String(existing.district || '').toLowerCase().includes(actor.kecamatan.toLowerCase())
      ) {
        return NextResponse.json(
          { success: false, error: 'Anda hanya dapat memperbarui tiket wilayah Anda.' },
          { status: 403 }
        );
      }

      const updated = await updateCanonicalIncident({
        idOrTicket: existing.id,
        actor,
        status: body.status ? String(body.status) : undefined,
        priority: body.priority ? String(body.priority) : undefined,
        department: body.department ? String(body.department) : undefined,
        catatanPetugas: body.note !== undefined ? String(body.note) : undefined,
        notifyCitizen: Boolean(body.notifyCitizen),
      });

      if (!updated) {
        return NextResponse.json({ success: false, error: 'Gagal memperbarui tiket.' }, { status: 500 });
      }
      return NextResponse.json({ success: true, data: updated.record });
    }

    if (action === 'UPSERT_ASSET') {
      if (!canManageCommandCenter(actor.role) && actor.role !== 'bidang' && actor.role !== 'upt') {
        return NextResponse.json(
          { success: false, error: 'Role tidak memiliki izin mengelola aset GIS.' },
          { status: 403 }
        );
      }
      const name = String(body.name || '').trim();
      const assetType = String(body.asset_type || '').trim();
      const latitude = Number(body.latitude);
      const longitude = Number(body.longitude);
      if (!name || !assetType || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        return NextResponse.json(
          { success: false, error: 'Nama aset, jenis aset, latitude, dan longitude wajib valid.' },
          { status: 400 }
        );
      }
      if (latitude < -11 || latitude > 6 || longitude < 95 || longitude > 142) {
        return NextResponse.json(
          { success: false, error: 'Koordinat berada di luar batas geografis Indonesia.' },
          { status: 400 }
        );
      }

      const asset = await upsertCanonicalAsset(
        {
          id: body.id ? String(body.id) : undefined,
          asset_code: body.asset_code ? String(body.asset_code) : undefined,
          name,
          asset_type: assetType,
          description: body.description ? String(body.description) : null,
          address: body.address ? String(body.address) : null,
          district: body.district ? String(body.district) : null,
          latitude,
          longitude,
          condition: body.condition ? String(body.condition) : 'GOOD',
          source: 'COMMAND_CENTER_UI',
        },
        actor
      );
      return NextResponse.json({ success: true, data: asset }, { status: 201 });
    }

    if (action === 'UPSERT_CAMERA') {
      if (!canManageCommandCenter(actor.role)) {
        return NextResponse.json(
          { success: false, error: 'Hanya admin/pimpinan/operator yang dapat mendaftarkan kamera CCTV.' },
          { status: 403 }
        );
      }
      const name = String(body.name || '').trim();
      if (!name) {
        return NextResponse.json({ success: false, error: 'Nama kamera wajib diisi.' }, { status: 400 });
      }
      const lat = body.latitude !== undefined && body.latitude !== '' ? Number(body.latitude) : null;
      const lng = body.longitude !== undefined && body.longitude !== '' ? Number(body.longitude) : null;
      const camera = await upsertCanonicalCamera(
        {
          id: body.id ? String(body.id) : undefined,
          external_id: body.external_id ? String(body.external_id) : undefined,
          name,
          provider: body.provider ? String(body.provider) : 'DISHUB',
          stream_type: body.stream_type ? String(body.stream_type) : undefined,
          playback_url: body.playback_url ? String(body.playback_url).trim() : null,
          address: body.address ? String(body.address) : null,
          district: body.district ? String(body.district) : null,
          latitude: lat !== null && Number.isFinite(lat) ? lat : null,
          longitude: lng !== null && Number.isFinite(lng) ? lng : null,
          status: body.status ? String(body.status) : undefined,
        },
        actor
      );
      return NextResponse.json({ success: true, data: camera }, { status: 201 });
    }

    if (action === 'RECORD_HEARTBEAT') {
      if (!canManageCommandCenter(actor.role)) {
        return NextResponse.json(
          { success: false, error: 'Role tidak memiliki izin merekam snapshot server.' },
          { status: 403 }
        );
      }
      const hb = await recordCanonicalHeartbeat(actor, {
        service_name: body.service_name ? String(body.service_name) : 'gps-cc-web',
        status: body.status ? String(body.status) : 'ONLINE',
        latency_ms: body.latency_ms !== undefined ? Number(body.latency_ms) : undefined,
        cpu_percent: body.cpu_percent !== undefined ? Number(body.cpu_percent) : undefined,
        memory_percent: body.memory_percent !== undefined ? Number(body.memory_percent) : undefined,
        disk_percent: body.disk_percent !== undefined ? Number(body.disk_percent) : undefined,
      });
      return NextResponse.json({ success: true, data: hb }, { status: 201 });
    }

    if (action === 'RUN_SLA_ESCALATION') {
      const escalation = await runSlaAutoEscalation(actor);
      return NextResponse.json({ success: true, data: escalation });
    }

    if (action === 'SUBMIT_COMPLETION_PROOF') {
      const incidentId = String(body.incident_id || '').trim();
      const photoUrl = String(body.photo_url || '').trim();
      const latitude = Number(body.latitude);
      const longitude = Number(body.longitude);
      if (!incidentId) {
        return NextResponse.json({ success: false, error: 'ID tiket wajib diisi.' }, { status: 400 });
      }
      const result = await submitIncidentCompletionProof({
        incidentId,
        actor,
        photo_url: photoUrl,
        latitude,
        longitude,
        location_label: body.location_label ? String(body.location_label) : null,
        notes: body.notes ? String(body.notes) : null,
      });
      return NextResponse.json({ success: true, data: result });
    }

    if (action === 'APPROVE_COMPLETION') {
      const incidentId = String(body.incident_id || '').trim();
      const decision = String(body.decision || 'DISETUJUI').toUpperCase() === 'REVISI' ? 'REVISI' : 'DISETUJUI';
      if (!incidentId) {
        return NextResponse.json({ success: false, error: 'ID tiket wajib diisi.' }, { status: 400 });
      }
      const result = await approveIncidentCompletion({
        incidentId,
        actor,
        decision,
        notes: body.notes ? String(body.notes) : null,
        notifyCitizen: Boolean(body.notifyCitizen),
      });
      return NextResponse.json({ success: true, data: result });
    }

    // Default: DISPOSITION (Hierarchical)
    if (!canManageCommandCenter(actor.role) && actor.role !== 'bidang') {
      return NextResponse.json(
        { success: false, error: 'Role tidak memiliki izin membuat disposisi.' },
        { status: 403 }
      );
    }

    const incidentId = String(body.incident_id || '').trim();
    const instruction = String(body.instruction || '').trim();
    const department = String(body.department || '').trim().toUpperCase();
    if (!incidentId || !instruction || !department) {
      return NextResponse.json(
        { success: false, error: 'Tiket, bidang, dan arahan wajib diisi.' },
        { status: 400 }
      );
    }
    if (instruction.length > 5000) {
      return NextResponse.json(
        { success: false, error: 'Arahan maksimal 5.000 karakter.' },
        { status: 400 }
      );
    }

    const assignment = await createHierarchicalDisposition({
      incidentId,
      actor,
      tier: body.tier ? (String(body.tier).toUpperCase() as DispositionTier) : undefined,
      department,
      upt_code: body.upt_code ? String(body.upt_code) : null,
      assigned_team: body.assigned_team ? String(body.assigned_team) : null,
      assigned_officer: body.assigned_officer ? String(body.assigned_officer) : null,
      instruction,
      due_at: body.due_at ? String(body.due_at) : null,
    });
    return NextResponse.json({ success: true, data: assignment }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === 'NOT_FOUND') {
      return NextResponse.json({ success: false, error: 'Tiket tidak ditemukan.' }, { status: 404 });
    }
    if (error instanceof Error && error.message === 'FORBIDDEN_APPROVAL_ROLE') {
      return NextResponse.json(
        { success: false, error: 'Hanya Pimpinan atau Pejabat Bidang berwenang yang dapat menyetujui penyelesaian.' },
        { status: 403 }
      );
    }
    if (error instanceof Error && (error.message.includes('foto') || error.message.includes('GPS') || error.message.includes('Indonesia'))) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }
    console.error('[command-center] POST error:', error);
    return NextResponse.json(
      { success: false, error: 'Operasi Command Center gagal disimpan.' },
      { status: 503 }
    );
  }
}
