import { NextRequest, NextResponse } from 'next/server';
import {
  createCanonicalIncident,
  getCanonicalComplaintsAsLegacy,
  getCommandCenterActor,
} from '@/lib/commandCenterServer';
import type { ComplaintTicket, ComplaintStats } from '@/domain/complaint';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const params = new URL(req.url).searchParams;
    const status = params.get('status');
    const bidang = params.get('bidang');
    const prioritas = params.get('prioritas');
    const search = (params.get('search') || '').trim().toLowerCase();
    const requestedLimit = Number(params.get('limit') || 1000);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), 1000)
      : 1000;

    const all = await getCanonicalComplaintsAsLegacy(actor);
    const stats: ComplaintStats = {
      total: all.length,
      kritis: all.filter((x) => x.prioritas === 'KRITIS').length,
      tinggi: all.filter((x) => x.prioritas === 'TINGGI').length,
      normal: all.filter((x) => x.prioritas === 'NORMAL' || x.prioritas === 'RENDAH').length,
      pending: all.filter((x) => x.status === 'PENDING').length,
      diproses: all.filter((x) => x.status === 'DIPROSES').length,
      selesai: all.filter((x) => x.status === 'SELESAI').length,
      byBidang: {},
    };
    for (const item of all) {
      const key = item.bidang || 'SEKRETARIAT';
      stats.byBidang[key] = (stats.byBidang[key] || 0) + 1;
    }

    let filtered = all;
    if (status && status !== 'SEMUA') {
      filtered = filtered.filter((x) => x.status.toLowerCase() === status.toLowerCase());
    }
    if (bidang && bidang !== 'SEMUA') {
      filtered = filtered.filter((x) => x.bidang.toUpperCase() === bidang.toUpperCase());
    }
    if (prioritas && prioritas !== 'SEMUA') {
      filtered = filtered.filter((x) => x.prioritas.toUpperCase() === prioritas.toUpperCase());
    }
    if (search) {
      filtered = filtered.filter((x) =>
        [x.nomorTiket, x.pelapor, x.lokasi, x.judul, x.nomorKontak, x.kecamatan].some((v) =>
          String(v || '').toLowerCase().includes(search)
        )
      );
    }

    return NextResponse.json(
      { success: true, total: filtered.length, stats, data: filtered.slice(0, limit) },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  } catch (error) {
    console.error('[API Pengaduan] GET error:', error);
    return NextResponse.json(
      { success: false, error: 'Gagal mengambil data pengaduan.' },
      { status: 503 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getCommandCenterActor().catch(() => null);
    const body = (await req.json()) as Partial<ComplaintTicket> & {
      latitude?: number | null;
      longitude?: number | null;
    };
    if (!body.pelapor || !body.judul || !body.lokasi) {
      return NextResponse.json(
        { success: false, error: 'Data pelapor, judul, dan lokasi wajib diisi.' },
        { status: 400 }
      );
    }

    const result = await createCanonicalIncident(body, actor);
    return NextResponse.json(
      { success: true, message: 'Tiket pengaduan berhasil didaftarkan.', data: result },
      { status: 201 }
    );
  } catch (error) {
    console.error('[API Pengaduan] POST error:', error);
    return NextResponse.json(
      { success: false, error: 'Tiket gagal disimpan.' },
      { status: 503 }
    );
  }
}
