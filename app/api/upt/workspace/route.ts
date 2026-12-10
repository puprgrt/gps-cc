import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import {
  UPT_KECAMATAN_LIST,
  UPT_META_MAP,
  findUptByKecamatanOrLocation,
} from '@/constants/uptCatalog';
import { resolveWhatsAppTarget } from '@/lib/whatsappTargetResolver';
import {
  getBaileysConfig,
  loadUptSettings,
  saveUptSettings,
  readAllComplaints,
  writeAllComplaints,
  ticketMatchesUpt,
  sanitizeUptAttachments,
  resolveUserUptId,
  buildUptWorkspaceData,
  type UptSessionUserShape,
} from '@/lib/uptWorkspaceServer';
import type { ComplaintStatus } from '@/domain/models';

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
        { success: false, error: 'Akses ditolak. Akun Anda tidak memiliki kewenangan Portal UPT.' },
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

    return NextResponse.json({ success: true, data: workspace });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memuat Portal Dashboard UPT.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const user = session.user as UptSessionUserShape;
    const role = user.role || 'viewer';
    if (role === 'viewer' || role === 'bidang') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || '');
    const canSwitchUpt = role === 'super_admin' || role === 'admin' || role === 'operator';
    const userUptId = resolveUserUptId(user);

    if (action === 'UPDATE_TICKET') {
      const ticketId = String(body.ticketId || '');
      const nextStatus = String(body.status || '').toUpperCase() as ComplaintStatus;
      if (!ticketId || !nextStatus) {
        return NextResponse.json(
          { success: false, error: 'ticketId dan status wajib diisi.' },
          { status: 400 }
        );
      }

      const complaints = readAllComplaints();
      const idx = complaints.findIndex((c) => c.id === ticketId || c.nomorTiket === ticketId);
      if (idx === -1) {
        return NextResponse.json({ success: false, error: 'Tiket tidak ditemukan.' }, { status: 404 });
      }

      const item = complaints[idx];
      if (!canSwitchUpt && !ticketMatchesUpt(item, userUptId)) {
        return NextResponse.json(
          {
            success: false,
            error: 'Anda hanya dapat memperbarui pengaduan di kecamatan UPT Anda sendiri.',
          },
          { status: 403 }
        );
      }

      item.status = nextStatus;
      if (typeof body.catatanPetugas === 'string') {
        item.catatanPetugas = body.catatanPetugas;
      }

      const incomingAttachments = sanitizeUptAttachments(body.buktiLampiran);
      const actorName =
        (typeof body.namaPetugas === 'string' && body.namaPetugas.trim()) ||
        user.name ||
        UPT_META_MAP[userUptId]?.namaUpt ||
        'PIC UPT Kecamatan';

      if (incomingAttachments.length > 0) {
        item.buktiLampiran = [...(item.buktiLampiran || []), ...incomingAttachments];
      }

      if (nextStatus === 'SELESAI' || body.jawabanPetugas || incomingAttachments.length > 0) {
        const mergedAttachments = [
          ...(item.tindakLanjut?.buktiLampiran || []),
          ...incomingAttachments,
        ];
        item.assignedOperator = actorName;
        item.tindakLanjut = {
          jawabanPetugas:
            (typeof body.jawabanPetugas === 'string' && body.jawabanPetugas.trim()) ||
            (typeof body.catatanPetugas === 'string' && body.catatanPetugas.trim()) ||
            item.tindakLanjut?.jawabanPetugas ||
            'Pengaduan wilayah kecamatan telah ditindaklanjuti oleh Tim UPT PUPR.',
          namaPetugas: actorName,
          waktuSelesai: new Date().toISOString(),
          buktiLampiran: mergedAttachments,
          channel: 'COMMAND_CENTER',
        };
      }
      item.updatedAt = new Date().toISOString();
      complaints[idx] = item;
      writeAllComplaints(complaints);

      if (body.notifyCitizen && (item.nomorKontak || item.conversationId)) {
        const resolvedWa = resolveWhatsAppTarget(item.conversationId || item.nomorKontak);
        const targetPhone = resolvedWa.resolvedPhone || resolvedWa.targetJid;
        const { url: baileysUrl, apiKey } = getBaileysConfig();

        const statusLabelMap: Record<string, string> = {
          PENDING: '⏳ MENUNGGU VERIFIKASI',
          DIPROSES: '🔄 SEDANG DIPROSES UPT & BIDANG',
          SELESAI: '✅ SELESAI DITINDAKLANJUTI',
          DITOLAK: '❌ DITOLAK / PERLU KLARIFIKASI',
        };
        const notifText =
          `🏛️ *PURI — Pembaruan Tindak Lanjut UPT Kecamatan*\n` +
          `────────────────────────\n` +
          `Yth. Bapak/Ibu *${item.pelapor}*,\n\n` +
          `Tiket laporan *${item.nomorTiket}* (${item.lokasi}) kini berstatus:\n` +
          `*${statusLabelMap[item.status] || item.status}*\n` +
          `${item.tindakLanjut?.jawabanPetugas ? `\n📝 *Jawaban Petugas:* ${item.tindakLanjut.jawabanPetugas}\n` : ''}` +
          `\nDitangani oleh: *${UPT_META_MAP[userUptId]?.namaUpt || 'UPT PUPR Garut'}* (${actorName}) 🙏`;

        const firstImage = incomingAttachments.find(
          (att) => att.type === 'image' && (att.base64 || att.url)
        );
        const endpoint = firstImage ? '/api/send-media' : '/api/send-message';
        const payload = firstImage
          ? {
              to: targetPhone,
              mediaType: 'image',
              mediaData: firstImage.base64 || firstImage.url,
              caption: notifText,
              fileName: firstImage.fileName,
              sender: 'operator',
            }
          : { to: targetPhone, text: notifText, sender: 'operator' };

        fetch(`${baileysUrl}${endpoint}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-baileys-api-key': apiKey,
          },
          body: JSON.stringify(payload),
        }).catch(() => {});
      }

      return NextResponse.json({
        success: true,
        message: `Tiket ${item.nomorTiket} berhasil diperbarui ke status ${item.status}.`,
        data: item,
      });
    }

    if (action === 'UPDATE_UPT_SETTINGS') {
      const requestedId = String(body.uptId || userUptId);
      const targetId = canSwitchUpt ? requestedId : userUptId;
      if (!canSwitchUpt && requestedId !== userUptId) {
        return NextResponse.json(
          { success: false, error: 'Anda hanya dapat mengubah profil UPT milik Anda sendiri.' },
          { status: 403 }
        );
      }

      const settings = await loadUptSettings();
      const existing = settings.contacts[targetId];
      if (!existing) {
        return NextResponse.json({ success: false, error: 'UPT tidak ditemukan.' }, { status: 404 });
      }

      settings.contacts[targetId] = {
        ...existing,
        ...(typeof body.isActive === 'boolean' ? { isActive: body.isActive } : {}),
        ...(typeof body.namaPejabat === 'string' ? { namaPejabat: body.namaPejabat.trim() } : {}),
        ...(typeof body.jabatan === 'string' ? { jabatan: body.jabatan.trim() } : {}),
        ...(typeof body.nomorWa === 'string' ? { nomorWa: body.nomorWa.trim() } : {}),
      };

      const saved = await saveUptSettings(settings, user.name || user.email || 'PIC UPT');
      return NextResponse.json({
        success: true,
        message: `Profil ${existing.namaUpt} berhasil diperbarui.`,
        data: saved.contacts[targetId],
      });
    }

    return NextResponse.json({ success: false, error: 'Aksi tidak dikenali.' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memperbarui data UPT.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
