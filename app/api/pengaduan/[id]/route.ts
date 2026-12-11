import { NextRequest, NextResponse } from 'next/server';
import {
  canonicalIncidentToLegacy,
  findCanonicalIncident,
  getCommandCenterActor,
  updateCanonicalIncident,
} from '@/lib/commandCenterServer';
import { normalizeBidangCode } from '@/lib/commandCenterAnalytics';

export const dynamic = 'force-dynamic';

const ALLOWED_STATUSES = [
  'PENDING',
  'VERIFIKASI',
  'DIDISPOSISIKAN',
  'DIPROSES',
  'SELESAI',
  'DITOLAK',
];

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const record = await findCanonicalIncident(id);
    if (!record) {
      return NextResponse.json(
        { success: false, error: 'Tiket pengaduan tidak ditemukan.' },
        { status: 404 }
      );
    }
    if (
      actor.role === 'bidang' &&
      normalizeBidangCode(record.department) !== normalizeBidangCode(actor.bidang)
    ) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    if (
      actor.role === 'upt' &&
      actor.kecamatan &&
      !String(record.district || '').toLowerCase().includes(actor.kecamatan.toLowerCase())
    ) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json(
      { success: true, data: canonicalIncidentToLegacy(record) },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    console.error('[API Pengaduan] GET detail error:', error);
    return NextResponse.json(
      { success: false, error: 'Gagal mengambil detail tiket.' },
      { status: 503 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = (await req.json()) as Record<string, unknown>;
    const existing = await findCanonicalIncident(id);
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Tiket pengaduan tidak ditemukan.' },
        { status: 404 }
      );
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

    const requestedStatus = body.status ? String(body.status).toUpperCase() : existing.status;
    if (!ALLOWED_STATUSES.includes(requestedStatus)) {
      return NextResponse.json(
        { success: false, error: 'Status tiket tidak valid.' },
        { status: 400 }
      );
    }

    const result = await updateCanonicalIncident({
      idOrTicket: existing.id,
      actor,
      status: requestedStatus,
      priority: body.prioritas ? String(body.prioritas) : undefined,
      department: body.bidang ? String(body.bidang) : undefined,
      catatanPetugas:
        body.catatanPetugas !== undefined ? String(body.catatanPetugas) : undefined,
      assignedOperator:
        body.assignedOperator !== undefined ? String(body.assignedOperator) : undefined,
      tindakLanjut: body.tindakLanjut,
      buktiLampiran: Array.isArray(body.buktiLampiran) ? body.buktiLampiran : undefined,
      notifyCitizen: Boolean(body.notifyCitizen),
    });

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'Gagal memperbarui tiket.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Status tiket berhasil diperbarui.',
      data: result.ticket,
    });
  } catch (error) {
    console.error('[API Pengaduan] PATCH error:', error);
    return NextResponse.json(
      { success: false, error: 'Gagal memperbarui tiket.' },
      { status: 503 }
    );
  }
}
