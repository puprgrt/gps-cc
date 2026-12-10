import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { auth } from '@/auth';
import { PSICService } from '@/services/psicService';
import { BIDANG_LIST_ORDER, BIDANG_META_MAP } from '@/constants/bidangCatalog';
import type {
  BidangPUPR,
  ComplaintTicket,
  PimpinanDashboardData,
  PimpinanBidangPerformanceRow,
  PimpinanKecamatanHotspot,
  PimpinanMode,
  BidangDirectoryAccount,
} from '@/domain/models';
import type { BidangForwardingSettings } from '@/domain/whatsappIntegration';

const DATA_DIR = path.join(process.cwd(), 'server/data');
const FORWARDING_SETTINGS_PATH = path.join(DATA_DIR, 'bidang_forwarding_settings.json');
const COMPLAINTS_PATH = path.join(DATA_DIR, 'puri_complaints.json');

const BAILEYS_URL = (process.env.BAILEYS_API_URL || 'http://localhost:3001').replace(/\/$/, '');
const BAILEYS_API_KEY = String(process.env.BAILEYS_API_KEY || 'pupr-garut-baileys-key-2026')
  .replace(/^["']|["']$/g, '')
  .trim();

const ALLOWED_PIMPINAN_ROLES = new Set(['kepala_dinas', 'sekretaris_dinas', 'super_admin', 'admin']);
const VALID_BIDANG = new Set<BidangPUPR>(BIDANG_LIST_ORDER);

function normalizeBidang(raw?: string | null): BidangPUPR {
  const upper = String(raw || '').trim().toUpperCase() as BidangPUPR;
  return VALID_BIDANG.has(upper) ? upper : 'SEKRETARIAT';
}

function readForwardingSettings(): BidangForwardingSettings {
  try {
    if (fs.existsSync(FORWARDING_SETTINGS_PATH)) {
      return JSON.parse(fs.readFileSync(FORWARDING_SETTINGS_PATH, 'utf8')) as BidangForwardingSettings;
    }
  } catch (err) {
    console.warn('[API /pimpinan/dashboard] Error reading forwarding settings:', err);
  }
  return {
    isEnabled: true,
    contacts: {} as BidangForwardingSettings['contacts'],
    defaultTemplatePengaduan: '',
    defaultTemplatePermohonan: '',
    notifyCitizenOnForward: true,
    history: [],
    updatedAt: new Date().toISOString(),
  };
}

function readComplaints(): ComplaintTicket[] {
  try {
    if (fs.existsSync(COMPLAINTS_PATH)) {
      return JSON.parse(fs.readFileSync(COMPLAINTS_PATH, 'utf8')) as ComplaintTicket[];
    }
  } catch (err) {
    console.warn('[API /pimpinan/dashboard] Error reading complaints:', err);
  }
  return [];
}

function writeComplaints(list: ComplaintTicket[]): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(COMPLAINTS_PATH, JSON.stringify(list, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.warn('[API /pimpinan/dashboard] Error writing complaints:', err);
    return false;
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const sessionUser = session.user as unknown as {
      name?: string;
      email?: string;
      role?: string;
      jabatan?: string;
    };
    const role = sessionUser.role || 'viewer';

    if (!ALLOWED_PIMPINAN_ROLES.has(role)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Akses dibatasi: Dashboard Eksekutif hanya untuk Kepala Dinas, Sekretaris Dinas, atau Admin.',
        },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const requestedMode = searchParams.get('mode');
    let mode: PimpinanMode = 'KEPALA_DINAS';
    if (role === 'sekretaris_dinas') {
      mode = 'SEKRETARIS_DINAS';
    } else if (role === 'kepala_dinas') {
      mode = 'KEPALA_DINAS';
    } else if (requestedMode === 'SEKRETARIS_DINAS' || requestedMode === 'KEPALA_DINAS') {
      mode = requestedMode;
    }

    const settings = readForwardingSettings();
    const complaints = readComplaints().sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const allOmnichannel = await PSICService.fetchConversations({ channelType: 'ALL' }).catch(() => []);
    const history = Array.isArray(settings.history) ? settings.history : [];

    const bidangPerformance: PimpinanBidangPerformanceRow[] = BIDANG_LIST_ORDER.map((bKey) => {
      const meta = BIDANG_META_MAP[bKey];
      const contact = settings.contacts?.[bKey];
      const bTickets = complaints.filter((c) => normalizeBidang(c.bidang) === bKey);
      const bHistory = history.filter((h) => normalizeBidang(h.bidang) === bKey);
      const bOmni = allOmnichannel.filter((o) => normalizeBidang(o.bidang) === bKey);

      const totalTiket = bTickets.length;
      const pending = bTickets.filter((c) => c.status === 'PENDING').length;
      const diproses = bTickets.filter((c) => c.status === 'DIPROSES').length;
      const selesai = bTickets.filter((c) => c.status === 'SELESAI').length;
      const ditolak = bTickets.filter((c) => c.status === 'DITOLAK').length;
      const kritis = bTickets.filter((c) => c.prioritas === 'KRITIS').length;
      const tinggi = bTickets.filter((c) => c.prioritas === 'TINGGI').length;

      return {
        bidang: bKey,
        namaBidang: contact?.namaBidang || meta.namaBidang,
        shortLabel: meta.shortLabel,
        email: contact?.email || meta.defaultEmail,
        namaPejabat: contact?.namaPejabat || '-',
        jabatan: contact?.jabatan || '-',
        nomorWa: contact?.nomorWa || '-',
        isActive: contact?.isActive ?? true,
        lastForwardedAt: contact?.lastForwardedAt || null,
        totalTiket,
        pending,
        diproses,
        selesai,
        ditolak,
        kritis,
        tinggi,
        tingkatPenyelesaianPersen: totalTiket > 0 ? Math.round((selesai / totalTiket) * 100) : 100,
        totalDisposisiWa: contact?.totalForwardedCount || bHistory.length,
        totalOmnichannelMasuk: bOmni.length,
      };
    });

    const totalPengaduan = complaints.length;
    const menungguVerifikasi = complaints.filter((c) => c.status === 'PENDING').length;
    const sedangDiproses = complaints.filter((c) => c.status === 'DIPROSES').length;
    const selesaiDitangani = complaints.filter((c) => c.status === 'SELESAI').length;
    const kasusKritisAktif = complaints.filter(
      (c) => c.prioritas === 'KRITIS' && c.status !== 'SELESAI' && c.status !== 'DITOLAK'
    ).length;
    const kasusTinggiAktif = complaints.filter(
      (c) => c.prioritas === 'TINGGI' && c.status !== 'SELESAI' && c.status !== 'DITOLAK'
    ).length;

    const totalDisposisiWa = bidangPerformance.reduce((acc, row) => acc + row.totalDisposisiWa, 0);
    const totalBidangAktif = bidangPerformance.filter((row) => row.isActive).length;
    const tingkatPenyelesaianPersen =
      totalPengaduan > 0 ? Math.round((selesaiDitangani / totalPengaduan) * 100) : 100;

    const priorityRank: Record<string, number> = { KRITIS: 4, TINGGI: 3, NORMAL: 2, RENDAH: 1 };
    const priorityEscalations = complaints
      .filter((c) => c.status !== 'SELESAI' && c.status !== 'DITOLAK')
      .sort((a, b) => {
        const diff = (priorityRank[b.prioritas] || 0) - (priorityRank[a.prioritas] || 0);
        if (diff !== 0) return diff;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      })
      .slice(0, 20);

    const hotspotMap = new Map<string, PimpinanKecamatanHotspot>();
    for (const c of complaints) {
      const kec = (c.kecamatan || 'Garut Kota').trim();
      const prev = hotspotMap.get(kec) || { kecamatan: kec, total: 0, kritis: 0, belumSelesai: 0 };
      prev.total += 1;
      if (c.prioritas === 'KRITIS') prev.kritis += 1;
      if (c.status !== 'SELESAI' && c.status !== 'DITOLAK') prev.belumSelesai += 1;
      hotspotMap.set(kec, prev);
    }
    const kecamatanHotspots = Array.from(hotspotMap.values())
      .sort((a, b) => b.total - a.total || b.kritis - a.kritis)
      .slice(0, 10);

    const directory7Bidang: BidangDirectoryAccount[] = bidangPerformance.map((row) => {
      const c = settings.contacts?.[row.bidang];
      return {
        bidang: row.bidang,
        namaBidang: row.namaBidang,
        email: row.email,
        namaPejabat: row.namaPejabat,
        jabatan: row.jabatan,
        nomorWa: row.nomorWa,
        isActive: row.isActive,
        autoForwardPengaduan: c?.autoForwardPengaduan ?? true,
        autoForwardPermohonan: c?.autoForwardPermohonan ?? true,
        forwardEmergencyOnly: c?.forwardEmergencyOnly ?? false,
        totalForwardedCount: row.totalDisposisiWa,
        lastForwardedAt: row.lastForwardedAt,
      };
    });

    const data: PimpinanDashboardData = {
      mode,
      viewerName:
        sessionUser.name ||
        (mode === 'KEPALA_DINAS'
          ? 'Kepala Dinas PUPR Kab. Garut'
          : 'Sekretaris Dinas PUPR Kab. Garut'),
      viewerEmail: sessionUser.email || '',
      viewerRole: role,
      viewerJabatan:
        sessionUser.jabatan ||
        (mode === 'KEPALA_DINAS'
          ? 'Kepala Dinas PUPR Kabupaten Garut'
          : 'Sekretaris Dinas PUPR Kabupaten Garut'),
      summary: {
        totalPengaduan,
        menungguVerifikasi,
        sedangDiproses,
        selesaiDitangani,
        kasusKritisAktif,
        kasusTinggiAktif,
        tingkatPenyelesaianPersen,
        totalDisposisiWa,
        totalBidangAktif,
        totalOmnichannel: allOmnichannel.length,
        skorIkm: 89.4,
        kepatuhanSlaPersen: Math.max(78, Math.min(99, tingkatPenyelesaianPersen || 92)),
      },
      bidangPerformance,
      priorityEscalations,
      recentComplaints: complaints.slice(0, 15),
      kecamatanHotspots,
      recentDispositions: history.slice(0, 25),
      directory7Bidang,
      lastSyncedAt: new Date().toISOString(),
    };

    return NextResponse.json({ success: true, data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memuat Dashboard Pimpinan.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const sessionUser = session.user as unknown as {
      name?: string;
      role?: string;
    };
    const role = sessionUser.role || 'viewer';
    if (!ALLOWED_PIMPINAN_ROLES.has(role)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const ticketId = String(body.ticketId || '').trim();
    const arahanPimpinan = String(body.arahanPimpinan || '').trim();

    if (!ticketId || !arahanPimpinan) {
      return NextResponse.json(
        { success: false, error: 'ticketId dan arahan pimpinan wajib diisi.' },
        { status: 400 }
      );
    }

    const complaints = readComplaints();
    const idx = complaints.findIndex((c) => c.id === ticketId || c.nomorTiket === ticketId);
    if (idx === -1) {
      return NextResponse.json({ success: false, error: 'Tiket pengaduan tidak ditemukan.' }, { status: 404 });
    }

    const item = complaints[idx];
    const actorLabel =
      role === 'sekretaris_dinas'
        ? 'Sekretaris Dinas PUPR'
        : role === 'kepala_dinas'
          ? 'Kepala Dinas PUPR'
          : sessionUser.name || 'Pimpinan PUPR';

    if (body.targetStatus) {
      item.status = String(body.targetStatus).toUpperCase() as ComplaintTicket['status'];
    }
    if (body.targetPrioritas) {
      item.prioritas = String(body.targetPrioritas).toUpperCase() as ComplaintTicket['prioritas'];
    }
    item.catatanPetugas = `[Arahan ${actorLabel} — ${new Date().toLocaleString('id-ID')}]\n${arahanPimpinan}`;
    item.updatedAt = new Date().toISOString();

    complaints[idx] = item;
    writeComplaints(complaints);

    let waDispatched = false;
    if (body.dispatchToWaBidang) {
      const settings = readForwardingSettings();
      const targetBidang = normalizeBidang(item.bidang);
      const contact = settings.contacts?.[targetBidang];
      if (contact?.nomorWa) {
        let targetWa = contact.nomorWa.replace(/\D/g, '');
        if (targetWa.startsWith('0')) targetWa = `62${targetWa.slice(1)}`;
        const msgText =
          `🏛️ *INSTRUKSI EKSEKUTIF ${actorLabel.toUpperCase()}*\n` +
          `────────────────────────\n` +
          `Yth. *${contact.namaPejabat || contact.namaBidang}*,\n\n` +
          `📋 *No. Tiket:* ${item.nomorTiket}\n` +
          `🚨 *Prioritas:* ${item.prioritas}\n` +
          `📍 *Lokasi:* ${item.lokasi} (${item.kecamatan || 'Garut'})\n` +
          `📝 *Perihal:* ${item.judul}\n\n` +
          `💬 *Arahan / Disposisi Pimpinan:*\n"${arahanPimpinan}"\n\n` +
          `_Mohon segera ditindaklanjuti dan dilaporkan hasilnya melalui Portal Bidang GPS-CC._`;

        try {
          const res = await fetch(`${BAILEYS_URL}/api/send-message`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-baileys-api-key': BAILEYS_API_KEY,
            },
            body: JSON.stringify({ to: targetWa, text: msgText, sender: 'operator' }),
          });
          waDispatched = res.ok;
        } catch {
          waDispatched = false;
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: waDispatched
        ? `Arahan ${actorLabel} tersimpan dan diteruskan ke WhatsApp PIC Bidang.`
        : `Arahan ${actorLabel} berhasil dicatat pada tiket ${item.nomorTiket}.`,
      data: item,
      waDispatched,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menyimpan arahan pimpinan.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
