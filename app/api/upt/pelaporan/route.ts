import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { UPT_META_MAP, findUptByKecamatanOrLocation } from '@/constants/uptCatalog';
import { buildFollowUpTemplate } from '@/constants/followUpFormat';
import {
  getBaileysConfig,
  resolveUserUptId,
  buildUptWorkspaceData,
  loadUptFieldReports,
  summarizeFieldReports,
  readAllComplaints,
  ticketMatchesUpt,
  sanitizeUptAttachments,
  type UptSessionUserShape,
} from '@/lib/uptWorkspaceServer';
import type { UptFieldReport, UptPelaporanWorkspaceData } from '@/domain/models';

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: 'Autentikasi diperlukan.' }, { status: 401 });
    }

    const user = session.user as UptSessionUserShape;
    const role = user.role || 'viewer';
    if (role === 'viewer' || role === 'bidang') {
      return NextResponse.json(
        { success: false, error: 'Akses ditolak. Akun Anda tidak memiliki kewenangan Pelaporan UPT.' },
        { status: 403 }
      );
    }

    const canSwitchUpt =
      role === 'super_admin' ||
      role === 'admin' ||
      role === 'operator' ||
      role === 'kepala_dinas' ||
      role === 'sekretaris_dinas';

    const userUptId = resolveUserUptId(user);
    const { searchParams } = new URL(req.url);
    const requestedParam = searchParams.get('uptId') || searchParams.get('kecamatan');
    const requestedMeta = requestedParam
      ? UPT_META_MAP[requestedParam] || findUptByKecamatanOrLocation(requestedParam, requestedParam)
      : null;

    if (role === 'upt' && requestedMeta && requestedMeta.uptId !== userUptId) {
      return NextResponse.json(
        {
          success: false,
          error: `Akses dibatasi: akun Anda terdaftar untuk ${UPT_META_MAP[userUptId]?.namaUpt || 'UPT Kecamatan Anda'}.`,
        },
        { status: 403 }
      );
    }

    const targetUptId = canSwitchUpt ? requestedMeta?.uptId || userUptId : userUptId;
    const workspace = await buildUptWorkspaceData({
      targetUptId,
      user,
      role,
      canSwitchUpt,
    });

    const reports = await loadUptFieldReports(workspace.uptId);
    const reportKpi = summarizeFieldReports(reports);
    const sampleTicket = workspace.complaints[0];

    const data: UptPelaporanWorkspaceData = {
      workspace,
      reports,
      reportKpi,
      formatTemplateUpt: buildFollowUpTemplate({
        ticketNumber: sampleTicket?.nomorTiket || 'TKT-YYYYMMDD-001',
        unitPelapor: workspace.namaUpt,
        petugas: workspace.contact.namaPejabat || `PIC ${workspace.namaUpt}`,
        status: 'PENGERJAAN',
        progres: 50,
        lokasi: sampleTicket?.lokasi || `Kec. ${workspace.kecamatan}`,
      }),
      formatTemplateBidang: buildFollowUpTemplate({
        ticketNumber: sampleTicket?.nomorTiket || 'TKT-YYYYMMDD-001',
        unitPelapor: 'Bidang Bina Marga',
        petugas: 'Koordinator TRC Bidang',
        status: 'SELESAI',
        progres: 100,
        lokasi: sampleTicket?.lokasi || 'Lokasi Pengerjaan',
      }),
    };

    return NextResponse.json({ success: true, data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memuat data pelaporan UPT.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const user = session.user as UptSessionUserShape;
    const role = user.role || 'viewer';
    if (role === 'viewer' || role === 'bidang' || role === 'kepala_dinas' || role === 'sekretaris_dinas') {
      return NextResponse.json(
        { success: false, error: 'Anda tidak memiliki izin mengirim pelaporan operasional UPT.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || 'SUBMIT_REPORT');
    const canSwitchUpt = role === 'super_admin' || role === 'admin' || role === 'operator';
    const userUptId = resolveUserUptId(user);
    const { url: baileysUrl, apiKey } = getBaileysConfig();

    if (action === 'SEND_FORMAT_GUIDE') {
      const mode = String(body.mode || 'SINGLE_UPT');
      if (mode === 'ALL_UPT_AND_BIDANG' && !canSwitchUpt) {
        return NextResponse.json(
          { success: false, error: 'Broadcast format baku ke semua unit hanya tersedia untuk Admin / Operator.' },
          { status: 403 }
        );
      }

      const targetUptId = canSwitchUpt ? String(body.uptId || userUptId) : userUptId;
      const payload = {
        mode,
        uptId: targetUptId,
        bidang: typeof body.bidang === 'string' ? body.bidang : '',
      };

      try {
        const res = await fetch(`${baileysUrl}/api/follow-up-format/broadcast`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-baileys-api-key': apiKey,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(20000),
        });
        if (res.status !== 404) {
          const parsed = (await res.json().catch(() => null)) as {
            success?: boolean;
            message?: string;
            error?: string;
          } | null;
          if (parsed && typeof parsed === 'object' && 'success' in parsed) {
            return NextResponse.json(parsed, { status: parsed.success ? 200 : 400 });
          }
        }
      } catch {
        // Fallback ke service lokal
      }

      const fieldFollowUpService = require('@/server/services/fieldFollowUpService') as {
        sendFormatGuide: (p: Record<string, unknown>) => Promise<{
          success: boolean;
          message?: string;
          error?: string;
        }>;
      };
      const localRes = await fieldFollowUpService.sendFormatGuide(payload);
      return NextResponse.json(localRes, { status: localRes.success ? 200 : 400 });
    }

    if (action === 'SUBMIT_REPORT') {
      const ticketId = String(body.ticketId || '').trim();
      const uraianTindakan = String(body.uraianTindakan || '').trim();
      if (!ticketId || !uraianTindakan) {
        return NextResponse.json(
          { success: false, error: 'Nomor tiket dan uraian tindakan lapangan wajib diisi.' },
          { status: 400 }
        );
      }

      const requestedUptId = typeof body.uptId === 'string' && body.uptId.trim() ? body.uptId.trim() : userUptId;
      if (!canSwitchUpt && requestedUptId !== userUptId) {
        return NextResponse.json(
          { success: false, error: 'Anda hanya dapat melaporkan tindak lanjut untuk UPT kecamatan Anda.' },
          { status: 403 }
        );
      }

      const complaints = readAllComplaints();
      const matchedTicket = complaints.find((c) => c.id === ticketId || c.nomorTiket === ticketId);
      if (!matchedTicket) {
        return NextResponse.json({ success: false, error: 'Tiket pengaduan tidak ditemukan.' }, { status: 404 });
      }
      if (!canSwitchUpt && !ticketMatchesUpt(matchedTicket, userUptId)) {
        return NextResponse.json(
          { success: false, error: 'Tiket ini bukan berada di wilayah kecamatan UPT Anda.' },
          { status: 403 }
        );
      }

      const targetMeta = UPT_META_MAP[requestedUptId] || UPT_META_MAP[userUptId];
      const attachments = sanitizeUptAttachments(body.buktiLampiran);
      const staffName =
        (typeof body.namaPetugas === 'string' && body.namaPetugas.trim()) ||
        user.name ||
        targetMeta?.namaUpt ||
        'PIC UPT Kecamatan';

      const processPayload = {
        ticketId: matchedTicket.id,
        ticketNumber: matchedTicket.nomorTiket,
        uptId: targetMeta?.uptId || userUptId,
        kecamatan: targetMeta?.kecamatan || matchedTicket.kecamatan,
        namaUpt: targetMeta?.namaUpt || `UPT PUPR Kec. ${matchedTicket.kecamatan || 'Garut'}`,
        reporterRole: 'UPT',
        reporterName: staffName,
        unitPelapor: targetMeta?.namaUpt || 'UPT PUPR Kecamatan',
        tahap: String(body.tahap || 'PENGERJAAN').toUpperCase(),
        progresPersen: typeof body.progresPersen === 'number' ? body.progresPersen : Number(body.progresPersen || 50),
        lokasi: (typeof body.lokasi === 'string' && body.lokasi.trim()) || matchedTicket.lokasi,
        uraianTindakan,
        kendala: typeof body.kendala === 'string' ? body.kendala.trim() : '',
        attachments,
        sourceChannel: 'WEB_PORTAL_UPT',
        parsedBy: 'WEB_FORM',
        forwardToBidang: body.forwardToBidang !== false,
        forwardToPelapor: body.forwardToPelapor !== false,
      };

      try {
        const res = await fetch(`${baileysUrl}/api/upt-field-reports`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-baileys-api-key': apiKey,
          },
          body: JSON.stringify(processPayload),
          signal: AbortSignal.timeout(20000),
        });
        if (res.status !== 404) {
          const parsed = (await res.json().catch(() => null)) as {
            success?: boolean;
            report?: UptFieldReport;
            error?: string;
          } | null;
          if (parsed && typeof parsed === 'object' && 'success' in parsed) {
            return NextResponse.json(
              {
                ...parsed,
                message: parsed.success
                  ? `Laporan tindak lanjut tiket ${matchedTicket.nomorTiket} berhasil dicatat GPS-CC.`
                  : parsed.error,
              },
              { status: parsed.success ? 200 : 400 }
            );
          }
        }
      } catch {
        // Fallback ke eksekusi lokal + HTTP send-message
      }

      const fieldFollowUpService = require('@/server/services/fieldFollowUpService') as {
        processFieldFollowUp: (p: Record<string, unknown>) => Promise<{
          success: boolean;
          report?: UptFieldReport;
          error?: string;
        }>;
      };
      const localResult = await fieldFollowUpService.processFieldFollowUp(processPayload);
      return NextResponse.json(
        {
          ...localResult,
          message: localResult.success
            ? `Laporan tindak lanjut tiket ${matchedTicket.nomorTiket} berhasil dicatat GPS-CC.`
            : localResult.error,
        },
        { status: localResult.success ? 200 : 400 }
      );
    }

    return NextResponse.json({ success: false, error: 'Aksi tidak dikenali.' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memproses pelaporan UPT.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
