import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import { auth } from '@/auth';
import { PSICService } from '@/services/psicService';
import { resolveWhatsAppTarget } from '@/lib/whatsappTargetResolver';
import { readOperatorAlertsForBidang } from '@/lib/bidangChatServer';
import { BIDANG_LIST_ORDER, BIDANG_META_MAP, BIDANG_SERVICE_CATALOG } from '@/constants/bidangCatalog';
import type {
  BidangPUPR,
  BidangWorkspaceData,
  BidangDirectoryAccount,
  BidangSopSnippet,
  ComplaintTicket,
  ComplaintStatus,
  ComplaintAttachment,
} from '@/domain/models';
import type { BidangForwardingSettings, BidangWhatsAppContact } from '@/domain/whatsappIntegration';

const MAX_WEB_ATTACHMENTS = 3;

function sanitizeAttachments(raw: unknown): ComplaintAttachment[] {
  if (!Array.isArray(raw)) return [];
  const clean: ComplaintAttachment[] = [];
  for (const item of raw.slice(0, MAX_WEB_ATTACHMENTS)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawUrl = typeof obj.url === 'string' ? obj.url.trim() : '';
    const rawBase64 = typeof obj.base64 === 'string' ? obj.base64.trim() : '';
    const source = rawBase64 || rawUrl;
    if (!source) continue;
    const isSafeDataImage = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.test(source);
    const isSafeHttp = /^https?:\/\//i.test(source);
    if (!isSafeDataImage && !isSafeHttp) continue;

    clean.push({
      type: obj.type === 'document' ? 'document' : 'image',
      url: rawUrl || source,
      base64: rawBase64 || undefined,
      fileName: typeof obj.fileName === 'string' ? obj.fileName.slice(0, 120) : `Bukti_Penanganan_${clean.length + 1}.jpg`,
      mimetype: typeof obj.mimetype === 'string' ? obj.mimetype.slice(0, 60) : 'image/jpeg',
      uploadedAt: typeof obj.uploadedAt === 'string' ? obj.uploadedAt : new Date().toISOString(),
    });
  }
  return clean;
}

const DATA_DIR = path.join(process.cwd(), 'server/data');
const FORWARDING_SETTINGS_PATH = path.join(DATA_DIR, 'bidang_forwarding_settings.json');
const COMPLAINTS_PATH = path.join(DATA_DIR, 'puri_complaints.json');

const BAILEYS_URL = (process.env.BAILEYS_API_URL || 'http://localhost:3001').replace(/\/$/, '');
const BAILEYS_API_KEY = String(process.env.BAILEYS_API_KEY || 'pupr-garut-baileys-key-2026').replace(/^["']|["']$/g, '').trim();

const VALID_BIDANG = new Set<BidangPUPR>(BIDANG_LIST_ORDER);

function normalizeBidang(raw?: string | null): BidangPUPR | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase() as BidangPUPR;
  return VALID_BIDANG.has(upper) ? upper : null;
}

function readForwardingSettings(): BidangForwardingSettings {
  try {
    if (fs.existsSync(FORWARDING_SETTINGS_PATH)) {
      return JSON.parse(fs.readFileSync(FORWARDING_SETTINGS_PATH, 'utf8')) as BidangForwardingSettings;
    }
  } catch (err) {
    console.warn('[API /bidang/workspace] Gagal membaca bidang_forwarding_settings.json:', err);
  }
  const fallbackContacts = {} as Record<BidangPUPR, BidangWhatsAppContact>;
  for (const b of BIDANG_LIST_ORDER) {
    const meta = BIDANG_META_MAP[b];
    fallbackContacts[b] = {
      bidang: b,
      namaBidang: meta.namaBidang,
      nomorWa: '',
      namaPejabat: 'Admin Bidang',
      jabatan: 'Petugas Bidang PUPR Garut',
      email: meta.defaultEmail,
      isActive: true,
      autoForwardPengaduan: true,
      autoForwardPermohonan: true,
      forwardEmergencyOnly: false,
      totalForwardedCount: 0,
    };
  }
  return {
    isEnabled: true,
    contacts: fallbackContacts,
    defaultTemplatePengaduan: '',
    defaultTemplatePermohonan: '',
    notifyCitizenOnForward: true,
    history: [],
    updatedAt: new Date().toISOString(),
  };
}

function writeForwardingSettings(settings: BidangForwardingSettings): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FORWARDING_SETTINGS_PATH, JSON.stringify(settings, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.warn('[API /bidang/workspace] Gagal menulis bidang_forwarding_settings.json:', err);
    return false;
  }
}

function readComplaints(): ComplaintTicket[] {
  try {
    if (fs.existsSync(COMPLAINTS_PATH)) {
      return JSON.parse(fs.readFileSync(COMPLAINTS_PATH, 'utf8')) as ComplaintTicket[];
    }
  } catch (err) {
    console.warn('[API /bidang/workspace] Gagal membaca puri_complaints.json:', err);
  }
  return [];
}

function writeComplaints(list: ComplaintTicket[]): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(COMPLAINTS_PATH, JSON.stringify(list, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.warn('[API /bidang/workspace] Gagal menulis puri_complaints.json:', err);
    return false;
  }
}

function getSopForBidang(bidang: BidangPUPR): BidangSopSnippet[] {
  try {
    const ragService = require('@/server/services/ragService');
    const kb: Array<{ id?: string; bidang: string; title: string; content: string; keywords?: string[] }> =
      Array.isArray(ragService?.knowledgeBase) ? ragService.knowledgeBase : [];
    return kb
      .filter((item) => item.bidang === bidang)
      .slice(0, 6)
      .map((item, idx) => ({
        id: item.id || `${bidang}-sop-${idx + 1}`,
        title: item.title,
        content: item.content,
        keywords: Array.isArray(item.keywords) ? item.keywords : [],
      }));
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const sessionUser = session.user as unknown as {
      email?: string;
      role?: string;
      bidang?: string;
    };
    const role = sessionUser.role || 'viewer';
    const userBidang = normalizeBidang(sessionUser.bidang) || 'SEKRETARIAT';

    if (role === 'viewer' || role === 'upt') {
      return NextResponse.json(
        { success: false, error: 'Akses ditolak. Akun Anda tidak memiliki kewenangan Portal Bidang.' },
        { status: 403 }
      );
    }

    const canSwitchBidang = role === 'super_admin' || role === 'admin' || role === 'operator';
    const { searchParams } = new URL(req.url);
    const requestedBidang = normalizeBidang(searchParams.get('bidang'));

    if (role === 'bidang' && requestedBidang && requestedBidang !== userBidang) {
      return NextResponse.json(
        {
          success: false,
          error: `Akses dibatasi: akun Anda terdaftar untuk ${BIDANG_META_MAP[userBidang].namaBidang}.`,
        },
        { status: 403 }
      );
    }

    const targetBidang: BidangPUPR = canSwitchBidang
      ? requestedBidang || userBidang
      : userBidang;

    const settings = readForwardingSettings();
    const meta = BIDANG_META_MAP[targetBidang];
    const contact: BidangWhatsAppContact = settings.contacts?.[targetBidang] || {
      bidang: targetBidang,
      namaBidang: meta.namaBidang,
      nomorWa: '',
      namaPejabat: 'Admin Bidang',
      jabatan: 'Petugas Bidang',
      email: meta.defaultEmail,
      isActive: true,
      autoForwardPengaduan: true,
      autoForwardPermohonan: true,
      forwardEmergencyOnly: false,
      totalForwardedCount: 0,
    };

    const allComplaints = readComplaints();
    const bidangComplaints = allComplaints
      .filter((c) => normalizeBidang(c.bidang) === targetBidang)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const forwardHistory = (settings.history || [])
      .filter((h) => normalizeBidang(h.bidang) === targetBidang)
      .slice(0, 50);

    const omnichannelConversations = await PSICService.fetchConversations({
      bidang: targetBidang,
    }).catch(() => []);

    const totalTiket = bidangComplaints.length;
    const pending = bidangComplaints.filter((c) => c.status === 'PENDING').length;
    const diproses = bidangComplaints.filter((c) => c.status === 'DIPROSES').length;
    const selesai = bidangComplaints.filter((c) => c.status === 'SELESAI').length;
    const ditolak = bidangComplaints.filter((c) => c.status === 'DITOLAK').length;
    const kritis = bidangComplaints.filter((c) => c.prioritas === 'KRITIS').length;
    const tinggi = bidangComplaints.filter((c) => c.prioritas === 'TINGGI').length;
    const tingkatPenyelesaianPersen = totalTiket > 0 ? Math.round((selesai / totalTiket) * 100) : 100;

    const directory7Bidang: BidangDirectoryAccount[] = BIDANG_LIST_ORDER.map((bKey) => {
      const c = settings.contacts?.[bKey];
      const bMeta = BIDANG_META_MAP[bKey];
      return {
        bidang: bKey,
        namaBidang: c?.namaBidang || bMeta.namaBidang,
        email: c?.email || bMeta.defaultEmail,
        namaPejabat: c?.namaPejabat || '-',
        jabatan: c?.jabatan || '-',
        nomorWa: c?.nomorWa || '-',
        isActive: c?.isActive ?? true,
        autoForwardPengaduan: c?.autoForwardPengaduan ?? true,
        autoForwardPermohonan: c?.autoForwardPermohonan ?? true,
        forwardEmergencyOnly: c?.forwardEmergencyOnly ?? false,
        totalForwardedCount: c?.totalForwardedCount || 0,
        lastForwardedAt: c?.lastForwardedAt || null,
      };
    });

    const workspace: BidangWorkspaceData = {
      bidang: targetBidang,
      namaBidang: contact.namaBidang || meta.namaBidang,
      deskripsiBidang: meta.deskripsi,
      akunEmail: contact.email || sessionUser.email || meta.defaultEmail,
      viewerRole: role,
      canSwitchBidang,
      contact,
      forwardingGlobalEnabled: settings.isEnabled ?? true,
      kpi: {
        totalTiket,
        pending,
        diproses,
        selesai,
        ditolak,
        kritis,
        tinggi,
        tingkatPenyelesaianPersen,
        totalDisposisiWa: contact.totalForwardedCount || forwardHistory.length,
        totalOmnichannelMasuk: omnichannelConversations.length,
      },
      complaints: bidangComplaints,
      forwardHistory,
      omnichannelConversations,
      operatorAlerts: readOperatorAlertsForBidang(targetBidang),
      layananCatalog: BIDANG_SERVICE_CATALOG[targetBidang] || [],
      sopReferences: getSopForBidang(targetBidang),
      directory7Bidang,
      lastSyncedAt: new Date().toISOString(),
    };

    return NextResponse.json({ success: true, data: workspace });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memuat workspace bidang.';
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
      email?: string;
      role?: string;
      bidang?: string;
    };
    const role = sessionUser.role || 'viewer';
    const userBidang = normalizeBidang(sessionUser.bidang) || 'SEKRETARIAT';

    if (role === 'viewer' || role === 'upt') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const action = String(body?.action || '');
    const canSwitchBidang = role === 'super_admin' || role === 'admin' || role === 'operator';

    if (action === 'UPDATE_TICKET') {
      const ticketId = String(body.ticketId || '');
      const nextStatus = String(body.status || '').toUpperCase() as ComplaintStatus;
      if (!ticketId || !nextStatus) {
        return NextResponse.json(
          { success: false, error: 'ticketId dan status wajib diisi.' },
          { status: 400 }
        );
      }

      const complaints = readComplaints();
      const idx = complaints.findIndex((c) => c.id === ticketId || c.nomorTiket === ticketId);
      if (idx === -1) {
        return NextResponse.json({ success: false, error: 'Tiket tidak ditemukan.' }, { status: 404 });
      }

      const item = complaints[idx];
      const ticketBidang = normalizeBidang(item.bidang) || 'SEKRETARIAT';
      if (!canSwitchBidang && ticketBidang !== userBidang) {
        return NextResponse.json(
          { success: false, error: 'Anda hanya dapat memperbarui tiket milik bidang Anda sendiri.' },
          { status: 403 }
        );
      }

      item.status = nextStatus;
      if (typeof body.catatanPetugas === 'string') {
        item.catatanPetugas = body.catatanPetugas;
      }

      const incomingAttachments = sanitizeAttachments(body.buktiLampiran);
      const actorName =
        (typeof body.namaPetugas === 'string' && body.namaPetugas.trim()) ||
        sessionUser.name ||
        `Admin ${BIDANG_META_MAP[ticketBidang].shortLabel}`;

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
            'Pengaduan telah ditindaklanjuti oleh unit teknis bidang.',
          namaPetugas: actorName,
          waktuSelesai: new Date().toISOString(),
          buktiLampiran: mergedAttachments,
          channel: 'COMMAND_CENTER',
        };
      }
      item.updatedAt = new Date().toISOString();
      complaints[idx] = item;
      writeComplaints(complaints);

      if (body.notifyCitizen && (item.nomorKontak || item.conversationId)) {
        const resolvedWa = resolveWhatsAppTarget(item.conversationId || item.nomorKontak);
        const targetPhone = resolvedWa.resolvedPhone || resolvedWa.targetJid;

        const statusLabelMap: Record<string, string> = {
          PENDING: '⏳ MENUNGGU VERIFIKASI',
          DIPROSES: '🔄 SEDANG DIPROSES BIDANG',
          SELESAI: '✅ SELESAI DITINDAKLANJUTI',
          DITOLAK: '❌ DITOLAK / PERLU KLARIFIKASI',
        };
        const notifText =
          `🏛️ *PURI — Pembaruan Tindak Lanjut Bidang*\n` +
          `────────────────────────\n` +
          `Yth. Bapak/Ibu *${item.pelapor}*,\n\n` +
          `Tiket laporan *${item.nomorTiket}* (${item.lokasi}) kini berstatus:\n` +
          `*${statusLabelMap[item.status] || item.status}*\n` +
          `${item.tindakLanjut?.jawabanPetugas ? `\n📝 *Jawaban Bidang:* ${item.tindakLanjut.jawabanPetugas}\n` : item.catatanPetugas ? `\n📝 *Catatan:* ${item.catatanPetugas}\n` : ''}` +
          `\nDitangani oleh: *${BIDANG_META_MAP[ticketBidang].namaBidang}* (${actorName}) 🙏`;

        const firstImage = incomingAttachments.find((att) => att.type === 'image' && (att.base64 || att.url));
        if (firstImage) {
          fetch(`${BAILEYS_URL}/api/send-media`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-baileys-api-key': BAILEYS_API_KEY,
            },
            body: JSON.stringify({
              to: targetPhone,
              mediaType: 'image',
              mediaData: firstImage.base64 || firstImage.url,
              caption: notifText,
              fileName: firstImage.fileName,
              sender: 'operator',
            }),
          }).catch(() => {});
        } else {
          fetch(`${BAILEYS_URL}/api/send-message`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-baileys-api-key': BAILEYS_API_KEY,
            },
            body: JSON.stringify({ to: targetPhone, text: notifText, sender: 'operator' }),
          }).catch(() => {});
        }
      }

      return NextResponse.json({
        success: true,
        message: 'Status tiket bidang berhasil diperbarui.',
        data: item,
      });
    }

    if (action === 'UPDATE_SETTINGS') {
      const targetBidang = normalizeBidang(body.bidang) || userBidang;
      if (!canSwitchBidang && targetBidang !== userBidang) {
        return NextResponse.json(
          { success: false, error: 'Anda hanya dapat memperbarui profil unit bidang Anda sendiri.' },
          { status: 403 }
        );
      }

      const settings = readForwardingSettings();
      const existing = settings.contacts?.[targetBidang];
      if (!existing) {
        return NextResponse.json({ success: false, error: 'Kontak bidang tidak ditemukan.' }, { status: 404 });
      }

      const updatedContact: BidangWhatsAppContact = {
        ...existing,
        isActive: typeof body.isActive === 'boolean' ? body.isActive : existing.isActive,
        namaPejabat: typeof body.namaPejabat === 'string' && body.namaPejabat.trim() ? body.namaPejabat.trim() : existing.namaPejabat,
        jabatan: typeof body.jabatan === 'string' && body.jabatan.trim() ? body.jabatan.trim() : existing.jabatan,
        nomorWa: typeof body.nomorWa === 'string' && body.nomorWa.replace(/\D/g, '') ? body.nomorWa.replace(/\D/g, '') : existing.nomorWa,
        autoForwardPengaduan:
          typeof body.autoForwardPengaduan === 'boolean'
            ? body.autoForwardPengaduan
            : existing.autoForwardPengaduan,
        autoForwardPermohonan:
          typeof body.autoForwardPermohonan === 'boolean'
            ? body.autoForwardPermohonan
            : existing.autoForwardPermohonan,
        forwardEmergencyOnly:
          typeof body.forwardEmergencyOnly === 'boolean'
            ? body.forwardEmergencyOnly
            : existing.forwardEmergencyOnly,
      };

      settings.contacts[targetBidang] = updatedContact;
      settings.updatedAt = new Date().toISOString();
      settings.updatedBy = sessionUser.name || sessionUser.email || 'Admin Bidang';

      writeForwardingSettings(settings);

      // Sync non-blockingly to Supabase & Baileys server
      const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
      const supabaseKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
      if (supabaseUrl && supabaseKey) {
        const sbAdmin = createClient(supabaseUrl, supabaseKey);
        void Promise.resolve(
          sbAdmin.from('wa_bidang_forwarding_settings').upsert(
            { id: 'global', settings_data: settings, updated_at: settings.updatedAt },
            { onConflict: 'id' }
          )
        ).catch(() => {});
      }

      fetch(`${BAILEYS_URL}/api/bidang-contacts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-baileys-api-key': BAILEYS_API_KEY,
        },
        body: JSON.stringify({ settings, updatedBy: settings.updatedBy }),
      }).catch(() => {});

      return NextResponse.json({
        success: true,
        message: 'Pengaturan unit & kontak WhatsApp bidang berhasil diperbarui.',
        data: updatedContact,
      });
    }

    return NextResponse.json({ success: false, error: 'Aksi tidak dikenali.' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memperbarui data bidang.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
