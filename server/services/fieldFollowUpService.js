/**
 * ============================================================================
 * FIELD FOLLOW-UP SERVICE (AUTO WORKFLOW TINDAK LANJUT LAPANGAN UPT & BIDANG)
 * Dinas Pekerjaan Umum dan Penataan Ruang (PUPR) Kabupaten Garut
 * ============================================================================
 *
 * Alur Utama:
 *   UPT mengirim pesan (WA / Portal) -> GPS mencatat -> Forward ke PIC Bidang & Pelapor
 *   Tim Bidang mengirim Format Baku  -> GPS mencatat -> Forward ke Pelapor & Info UPT
 */

const fs = require('fs');
const path = require('path');
const complaintService = require('./complaintService');
const uptForwardingService = require('./uptForwardingService');
const bidangForwardingService = require('./bidangForwardingService');
const operatorRelayService = require('./operatorRelayService');
const followUpFormatService = require('./followUpFormatService');
const supabaseService = require('./supabaseService');

const DATA_DIR = path.join(__dirname, '../data');
const FIELD_REPORTS_FILE = path.join(DATA_DIR, 'upt_field_reports.json');
const MAX_FIELD_REPORTS = 400;

function normalizeWaDigits(raw) {
  let clean = String(raw || '').replace(/\D/g, '');
  if (clean.startsWith('0')) clean = `62${clean.slice(1)}`;
  else if (clean.startsWith('8')) clean = `62${clean}`;
  return clean;
}

function getBaileysHttpConfig() {
  let url = (process.env.BAILEYS_API_URL || 'http://localhost:3001').trim();
  if (url.includes('vercel.app')) {
    url = 'https://gps-cc-whatsapp-bot-production.up.railway.app';
  }
  const apiKey = String(process.env.BAILEYS_API_KEY || 'pupr-garut-baileys-key-2026')
    .replace(/^["']|["']$/g, '')
    .trim();
  return { url: url.replace(/\/$/, ''), apiKey };
}

class FieldFollowUpService {
  constructor(options = {}) {
    this.reportsFilePath = options.reportsFilePath || FIELD_REPORTS_FILE;
    this.whatsappClient = null;
    this.ensureFileExists();
  }

  setWhatsAppClient(client) {
    this.whatsappClient = client;
  }

  ensureFileExists() {
    try {
      const dir = path.dirname(this.reportsFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      if (!fs.existsSync(this.reportsFilePath)) {
        fs.writeFileSync(this.reportsFilePath, JSON.stringify([], null, 2), 'utf8');
      }
    } catch (err) {
      console.warn('[FieldFollowUpService] Gagal memeriksa file laporan lapangan:', err.message);
    }
  }

  readReports(filters = {}) {
    try {
      this.ensureFileExists();
      const parsed = JSON.parse(fs.readFileSync(this.reportsFilePath, 'utf8'));
      let list = Array.isArray(parsed) ? parsed : [];
      if (filters.uptId) {
        list = list.filter((r) => r.uptId === filters.uptId);
      }
      if (filters.bidang) {
        const b = String(filters.bidang).toUpperCase();
        list = list.filter((r) => String(r.bidang || '').toUpperCase() === b);
      }
      if (filters.ticketNumber) {
        const t = String(filters.ticketNumber).trim().toUpperCase();
        list = list.filter((r) => String(r.nomorTiket || '').trim().toUpperCase() === t);
      }
      if (filters.tahap && filters.tahap !== 'ALL') {
        const st = String(filters.tahap).toUpperCase();
        list = list.filter((r) => String(r.tahap || '').toUpperCase() === st);
      }
      return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (err) {
      console.warn('[FieldFollowUpService] Gagal membaca laporan lapangan:', err.message);
      return [];
    }
  }

  writeReports(list) {
    try {
      this.ensureFileExists();
      const trimmed = Array.isArray(list) ? list.slice(0, MAX_FIELD_REPORTS) : [];
      fs.writeFileSync(this.reportsFilePath, JSON.stringify(trimmed, null, 2), 'utf8');
      return true;
    } catch (err) {
      console.warn('[FieldFollowUpService] Gagal menyimpan laporan lapangan:', err.message);
      return false;
    }
  }

  async identifySenderContext({ senderJid = '', cleanPhone = '', msgKey = null } = {}) {
    const candidates = operatorRelayService.collectCandidatePhones({
      senderJid,
      cleanPhone,
      msgKey,
      authDir: operatorRelayService.authDir,
    });
    if (candidates.length === 0) return null;

    // 1. Cek apakah pengirim terdaftar sebagai PIC UPT Kecamatan
    try {
      const uptSettings = await uptForwardingService.getSettings();
      const uptContacts = Object.values(uptSettings?.contacts || {});
      for (const contact of uptContacts) {
        const phone = normalizeWaDigits(contact?.nomorWa || '');
        if (phone && phone.length >= 8 && candidates.includes(phone)) {
          return {
            role: 'UPT',
            uptId: contact.uptId,
            kecamatan: contact.kecamatan,
            namaUpt: contact.namaUpt,
            namaPejabat: contact.namaPejabat,
            phone,
            contact,
          };
        }
      }
    } catch {
      // Ignore settings read warning
    }

    // 2. Cek apakah pengirim terdaftar sebagai PIC Bidang PUPR
    try {
      const bidangSettings = await bidangForwardingService.getSettings();
      const picMatch = operatorRelayService.findPicBidangBySender({
        senderJid,
        cleanPhone,
        msgKey,
        settings: bidangSettings,
      });
      if (picMatch) {
        return {
          role: 'BIDANG',
          bidang: picMatch.bidang,
          namaBidang: picMatch.contact?.namaBidang || picMatch.bidang,
          namaPejabat: picMatch.contact?.namaPejabat || 'PIC Bidang',
          phone: picMatch.normalizedPicPhone,
          contact: picMatch.contact,
        };
      }
    } catch {
      // Ignore settings read warning
    }

    return null;
  }

  resolveCitizenTargetJid(ticket) {
    if (!ticket) return '';
    if (ticket.conversationId && ticket.conversationId.startsWith('conv-')) {
      const candidate = ticket.conversationId.replace(/^conv-/, '').trim();
      if (candidate.endsWith('@lid')) {
        const mapped = operatorRelayService.readLidReversePhone(candidate.split('@')[0]);
        return mapped ? `${mapped}@s.whatsapp.net` : candidate;
      }
      if (candidate.includes('@')) {
        return candidate;
      }
    }
    if (ticket.nomorKontak) {
      if (String(ticket.nomorKontak).includes('@')) {
        return String(ticket.nomorKontak).trim();
      }
      const digits = normalizeWaDigits(ticket.nomorKontak);
      if (digits.length >= 9) {
        return `${digits}@s.whatsapp.net`;
      }
    }
    return '';
  }

  persistIncomingMediaToDisk(ticketNumber, { type, mediaBuffer, mediaBase64, enrichedMetadata } = {}) {
    if (!mediaBuffer && !mediaBase64) return null;
    try {
      const buffer = mediaBuffer
        ? mediaBuffer
        : Buffer.from(
            String(mediaBase64).includes(',') ? String(mediaBase64).split(',').pop() : String(mediaBase64),
            'base64'
          );
      if (!buffer || buffer.length === 0) return null;

      const uploadDir = path.resolve(process.cwd(), 'public/uploads/complaints');
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }
      const mime = enrichedMetadata?.mimetype || (type === 'image' ? 'image/jpeg' : 'application/pdf');
      const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : type === 'image' ? 'jpg' : 'pdf';
      const safeTkt = String(ticketNumber || 'UPT').replace(/[^a-zA-Z0-9]/g, '_');
      const fileName = `tindaklanjut-${safeTkt}-${Date.now()}.${ext}`;
      const filePath = path.join(uploadDir, fileName);
      fs.writeFileSync(filePath, buffer);

      return {
        type: type === 'document' ? 'document' : 'image',
        url: `/uploads/complaints/${fileName}`,
        fileName: enrichedMetadata?.fileName || fileName,
        mimetype: mime,
        size: buffer.length,
        base64: mediaBase64 || buffer.toString('base64'),
        buffer,
        uploadedAt: new Date().toISOString(),
      };
    } catch (err) {
      console.warn('[FieldFollowUpService] Gagal menyimpan media tindak lanjut:', err.message);
      return null;
    }
  }

  async sendMessageWithOptionalAttachment({
    targetJid,
    text,
    attachment = null,
    whatsappClient = null,
    senderTag = 'upt_followup_relay',
  }) {
    const cleanTarget = String(targetJid || '').trim();
    if (!cleanTarget) {
      return { attempted: false, sent: false, error: 'Target WhatsApp tidak tersedia.' };
    }
    const displayTarget = cleanTarget.split('@')[0];
    const activeClient = whatsappClient || this.whatsappClient;

    try {
      if (activeClient && typeof activeClient.sendMessageReliable === 'function') {
        const buffer = attachment?.buffer
          ? attachment.buffer
          : attachment?.base64
            ? Buffer.from(
                String(attachment.base64).includes(',')
                  ? String(attachment.base64).split(',').pop()
                  : String(attachment.base64),
                'base64'
              )
            : null;

        if (buffer && buffer.length > 0 && attachment?.type === 'image') {
          await activeClient.sendMessageReliable(cleanTarget, { text });
          await activeClient.sendMessageReliable(cleanTarget, {
            image: buffer,
            mimetype: attachment.mimetype || 'image/jpeg',
            caption: `📸 Lampiran Foto Tindak Lanjut (${attachment.fileName || 'Bukti_Lapangan.jpg'})`,
          });
        } else if (buffer && buffer.length > 0 && attachment?.type === 'document') {
          await activeClient.sendMessageReliable(cleanTarget, { text });
          await activeClient.sendMessageReliable(cleanTarget, {
            document: buffer,
            mimetype: attachment.mimetype || 'application/pdf',
            fileName: attachment.fileName || 'Laporan_Lapangan.pdf',
            caption: `📄 Lampiran Dokumen Tindak Lanjut`,
          });
        } else {
          await activeClient.sendMessageReliable(cleanTarget, { text });
        }

        return {
          attempted: true,
          sent: true,
          targetWa: displayTarget,
          sentAt: new Date().toISOString(),
        };
      }

      // Fallback via Baileys HTTP API
      const { url: baileysUrl, apiKey } = getBaileysHttpConfig();
      const textRes = await fetch(`${baileysUrl}/api/send-message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-baileys-api-key': apiKey,
        },
        body: JSON.stringify({
          to: cleanTarget,
          text,
          sender: senderTag,
        }),
      });
      const textJson = await textRes.json().catch(() => ({}));
      if (!textRes.ok) {
        return {
          attempted: true,
          sent: false,
          targetWa: displayTarget,
          error: textJson.error || `HTTP ${textRes.status}`,
        };
      }

      if (attachment && (attachment.base64 || attachment.buffer)) {
        const rawB64 = attachment.buffer
          ? attachment.buffer.toString('base64')
          : String(attachment.base64).includes(',')
            ? String(attachment.base64).split(',').pop()
            : String(attachment.base64);
        if (rawB64) {
          await fetch(`${baileysUrl}/api/send-media`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-baileys-api-key': apiKey,
            },
            body: JSON.stringify({
              to: cleanTarget,
              base64Data: rawB64,
              type: attachment.type === 'document' ? 'document' : 'image',
              mimetype: attachment.mimetype || (attachment.type === 'document' ? 'application/pdf' : 'image/jpeg'),
              fileName: attachment.fileName || 'Bukti_Tindak_Lanjut.jpg',
              caption: `📸 Lampiran Tindak Lanjut (${attachment.fileName || 'Bukti Lapangan'})`,
            }),
          }).catch(() => {});
        }
      }

      return {
        attempted: true,
        sent: true,
        targetWa: displayTarget,
        sentAt: new Date().toISOString(),
      };
    } catch (err) {
      return {
        attempted: true,
        sent: false,
        targetWa: displayTarget,
        error: err.message || String(err),
      };
    }
  }

  formatBidangForwardText({ ticket, report, uptName }) {
    const tahapEmoji = {
      SURVEI: '🔍 SURVEI LAPANGAN',
      PENGERJAAN: '🛠️ PENGERJAAN BERJALAN',
      KENDALA: '⚠️ KENDALA / BUTUH DUKUNGAN BIDANG',
      SELESAI: '✅ SELESAI DIKERJAKAN',
      DITOLAK: '❌ DITOLAK / TIDAK VALID',
    };

    const kendalaBlock = report.kendala ? `\n⚠️ *Kendala / Kebutuhan:* ${report.kendala}` : '';
    const formatNote =
      report.tahap !== 'SELESAI'
        ? `\n\n────────────────────────\n${followUpFormatService.buildFormatInstructionBlock({
            ticketNumber: ticket.nomorTiket,
            unitPelapor: `Bidang ${ticket.bidang}`,
            lokasi: report.lokasi || ticket.lokasi,
            recipientRole: 'BIDANG',
          })}`
        : '';

    return (
      `🏛️ *LAPORAN TINDAK LANJUT LAPANGAN UPT — DINAS PUPR GARUT*\n` +
      `────────────────────────\n` +
      `Laporan progres/penanganan lapangan dari *${uptName}* telah dicatat di GPS-CC:\n\n` +
      `📋 *No. Tiket:* ${ticket.nomorTiket}\n` +
      `🏢 *Bidang Terkait:* ${ticket.bidangLabel || ticket.bidang}\n` +
      `📍 *Lokasi:* ${report.lokasi || ticket.lokasi} (Kec. ${report.kecamatan})\n` +
      `⚡ *Tahap:* *${tahapEmoji[report.tahap] || report.tahap}* (${report.progresPersen}%)\n` +
      `👷 *Petugas Lapangan:* ${report.reporterName} (${report.unitPelapor})\n` +
      `👤 *Pelapor Warga:* ${ticket.pelapor} (${ticket.nomorKontak || '-'})\n\n` +
      `📝 *Uraian Pengerjaan:*\n"${report.uraianTindakan}"${kendalaBlock}\n\n` +
      `📡 *Sumber Input:* ${report.sourceChannel === 'WHATSAPP_UPT' ? 'WhatsApp PIC UPT' : 'Portal Web UPT'}\n` +
      `🕐 *Waktu Catat:* ${new Date(report.createdAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB` +
      formatNote
    );
  }

  formatCitizenForwardText({ ticket, report }) {
    const stageHeadline = {
      SURVEI: '🔍 *SURVEI / PENINJAUAN LAPANGAN*',
      PENGERJAAN: `🛠️ *SEDANG DALAM PENGERJAAN (${report.progresPersen}%)*`,
      KENDALA: '⚠️ *PENANGANAN LANJUTAN & KOORDINASI TEKNIS*',
      SELESAI: '✅ *SELESAI DITINDAKLANJUTI (100%)*',
      DITOLAK: 'ℹ️ *KLARIFIKASI LAPORAN*',
    };

    return (
      `🏛️ *DINAS PEKERJAAN UMUM & PENATAAN RUANG KAB. GARUT*\n` +
      `────────────────────────\n` +
      `Yth. Bapak/Ibu *${ticket.pelapor}*,\n\n` +
      `Berikut pembaruan tindak lanjut lapangan untuk laporan pengaduan Anda:\n` +
      `📋 *No. Tiket:* ${ticket.nomorTiket}\n` +
      `📍 *Lokasi:* ${report.lokasi || ticket.lokasi}\n` +
      `⚡ *Status Progres:* ${stageHeadline[report.tahap] || report.tahap}\n\n` +
      `📝 *Keterangan Tim Lapangan:*\n"${report.uraianTindakan}"\n` +
      `${report.kendala ? `\n📌 *Catatan Koordinasi:* ${report.kendala}\n` : ''}` +
      `\n👷 *Ditangani oleh:* ${report.unitPelapor} — ${report.reporterName}\n` +
      `⏱️ *Waktu Update:* ${new Date(report.createdAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB\n` +
      `────────────────────────\n` +
      `${report.attachments.length > 0 ? '📸 _Foto dokumentasi lapangan terlampir berikut ini._\n\n' : ''}` +
      `Terima kasih telah berpartisipasi mengawal infrastruktur Kabupaten Garut. 🙏`
    );
  }

  formatUptCoordinationText({ ticket, report }) {
    return (
      `🏛️ *KOORDINASI TINDAK LANJUT BIDANG — DINAS PUPR GARUT*\n` +
      `────────────────────────\n` +
      `Informasi pembaruan dari *${report.unitPelapor}* untuk wilayah Kecamatan *${report.kecamatan}*:\n\n` +
      `📋 *No. Tiket:* ${ticket.nomorTiket}\n` +
      `📍 *Lokasi:* ${report.lokasi || ticket.lokasi}\n` +
      `⚡ *Tahap:* *${report.tahap}* (${report.progresPersen}%)\n` +
      `👷 *Petugas Bidang:* ${report.reporterName}\n` +
      `📝 *Uraian:* "${report.uraianTindakan}"` +
      `${report.kendala ? `\n⚠️ *Kendala:* ${report.kendala}` : ''}`
    );
  }

  /**
   * Core Unified Workflow:
   * 1) GPS mencatat (ComplaintTicket + upt_field_reports.json)
   * 2) Forward ke PIC Bidang (when reported by UPT) or PIC UPT (when reported by Bidang)
   * 3) Forward ke Pelapor/Pengadu
   */
  async processFieldFollowUp(input, whatsappClient = null) {
    const ticket = complaintService.findComplaintByAnyNumber(input.ticketNumber || input.ticketId);
    if (!ticket) {
      return {
        success: false,
        error: `Tiket "${input.ticketNumber || input.ticketId || '-'}" tidak ditemukan di database GPS-CC.`,
      };
    }

    const stageInfo = followUpFormatService.normalizeStage(input.tahap, input.uraianTindakan);
    const progresPersen =
      stageInfo.tahap === 'SELESAI'
        ? 100
        : typeof input.progresPersen === 'number'
          ? Math.max(0, Math.min(100, Math.round(input.progresPersen)))
          : stageInfo.defaultProgress;

    const uptSettings = await uptForwardingService.getSettings();
    const resolvedUptContact =
      (input.uptId && uptSettings.contacts?.[input.uptId]) ||
      uptForwardingService.resolveUptContact(uptSettings, {
        kecamatan: ticket.kecamatan,
        lokasi: input.lokasi || ticket.lokasi,
        judul: ticket.judul,
        deskripsi: ticket.deskripsi,
      });

    const uptId = input.uptId || resolvedUptContact?.uptId || 'garut-kota';
    const kecamatan = input.kecamatan || resolvedUptContact?.kecamatan || ticket.kecamatan || 'Garut Kota';
    const namaUpt = input.namaUpt || resolvedUptContact?.namaUpt || `UPT PUPR Kec. ${kecamatan}`;
    const reporterRole = input.reporterRole === 'BIDANG' ? 'BIDANG' : 'UPT';
    const unitPelapor =
      input.unitPelapor ||
      (reporterRole === 'UPT' ? namaUpt : `Bidang ${ticket.bidangLabel || ticket.bidang}`);
    const reporterName = input.reporterName || resolvedUptContact?.namaPejabat || 'Petugas Lapangan PUPR';
    const sourceChannel =
      input.sourceChannel || (reporterRole === 'UPT' ? 'WHATSAPP_UPT' : 'WHATSAPP_BIDANG');

    const storedAttachments = [];
    if (Array.isArray(input.attachments)) {
      for (const att of input.attachments) {
        if (!att) continue;
        if (att.buffer || att.base64) {
          const saved = this.persistIncomingMediaToDisk(ticket.nomorTiket, {
            type: att.type || 'image',
            mediaBuffer: att.buffer,
            mediaBase64: att.base64,
            enrichedMetadata: { mimetype: att.mimetype, fileName: att.fileName },
          });
          if (saved) {
            storedAttachments.push(saved);
            continue;
          }
        }
        if (att.url) {
          storedAttachments.push(att);
        }
      }
    }

    const sanitizedMetaAttachments = storedAttachments.map((a) => ({
      type: a.type === 'document' ? 'document' : 'image',
      url: a.url || '',
      fileName: a.fileName || 'Bukti_Lapangan.jpg',
      mimetype: a.mimetype || 'image/jpeg',
      size: a.size,
      uploadedAt: a.uploadedAt || new Date().toISOString(),
    }));

    // 1. GPS MENCATAT ke ComplaintTicket
    const updatedTicket = complaintService.recordFieldFollowUp(ticket.nomorTiket, {
      tahap: stageInfo.tahap,
      ticketStatus: stageInfo.ticketStatus,
      progresPersen,
      uraianTindakan: input.uraianTindakan,
      kendala: input.kendala || '',
      staffName: reporterName,
      staffPhone: input.reporterPhone || '',
      unitPelapor,
      reporterRole,
      attachments: sanitizedMetaAttachments,
      channel: sourceChannel,
    });

    const nowIso = new Date().toISOString();
    const reportRecord = {
      id: `rpt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      ticketId: ticket.id,
      nomorTiket: ticket.nomorTiket,
      uptId,
      kecamatan,
      namaUpt,
      bidang: ticket.bidang || 'SEKRETARIAT',
      pelaporName: ticket.pelapor || 'Warga Garut',
      pelaporPhone: ticket.nomorKontak || '',
      judulTiket: ticket.judul || '-',
      reporterRole,
      reporterName,
      reporterPhone: input.reporterPhone || '',
      unitPelapor,
      tahap: stageInfo.tahap,
      ticketStatus: stageInfo.ticketStatus,
      progresPersen,
      lokasi: input.lokasi || ticket.lokasi || kecamatan,
      uraianTindakan: input.uraianTindakan,
      kendala: input.kendala || undefined,
      attachments: sanitizedMetaAttachments,
      sourceChannel,
      parsedBy: input.parsedBy || 'FORMAT_BAKU',
      rawMessage: input.rawMessage ? String(input.rawMessage).slice(0, 1500) : undefined,
      forwardStatus: {
        gpsRecorded: true,
        picBidang: { attempted: false, sent: false },
        pelapor: { attempted: false, sent: false },
        picUpt: { attempted: false, sent: false },
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const primaryAttachment = storedAttachments[0] || null;
    const activeClient = whatsappClient || this.whatsappClient;

    // 2. FORWARD KE PIC BIDANG (saat pelapor adalah UPT) atau KE UPT (saat pelapor adalah Bidang)
    if (reporterRole === 'UPT' && input.forwardToBidang !== false) {
      const bidangSettings = await bidangForwardingService.getSettings();
      const bidangContact =
        bidangSettings.contacts?.[ticket.bidang] || bidangSettings.contacts?.SEKRETARIAT;
      const bidangDigits = normalizeWaDigits(bidangContact?.nomorWa || '');

      if (bidangContact && bidangContact.isActive !== false && bidangDigits.length >= 9) {
        const bidangMsg = this.formatBidangForwardText({
          ticket,
          report: reportRecord,
          uptName: namaUpt,
        });
        const fwdBidangRes = await this.sendMessageWithOptionalAttachment({
          targetJid: `${bidangDigits}@s.whatsapp.net`,
          text: bidangMsg,
          attachment: primaryAttachment,
          whatsappClient: activeClient,
          senderTag: 'upt_to_bidang_forwarder',
        });
        reportRecord.forwardStatus.picBidang = {
          ...fwdBidangRes,
          targetName: `${bidangContact.namaPejabat || bidangContact.namaBidang}`,
        };
      } else {
        reportRecord.forwardStatus.picBidang = {
          attempted: false,
          sent: false,
          targetName: bidangContact?.namaBidang || ticket.bidang,
          error: 'Nomor WA PIC Bidang belum dikonfigurasi atau nonaktif.',
        };
      }
    } else if (reporterRole === 'BIDANG' && resolvedUptContact) {
      const uptDigits = normalizeWaDigits(resolvedUptContact.nomorWa || '');
      if (resolvedUptContact.isActive !== false && uptDigits.length >= 9) {
        const uptCoordMsg = this.formatUptCoordinationText({ ticket, report: reportRecord });
        const fwdUptRes = await this.sendMessageWithOptionalAttachment({
          targetJid: `${uptDigits}@s.whatsapp.net`,
          text: uptCoordMsg,
          attachment: primaryAttachment,
          whatsappClient: activeClient,
          senderTag: 'bidang_to_upt_forwarder',
        });
        reportRecord.forwardStatus.picUpt = {
          ...fwdUptRes,
          targetName: resolvedUptContact.namaUpt,
        };
      }
    }

    // 3. FORWARD KE PELAPOR / PENGADU
    if (input.forwardToPelapor !== false) {
      const citizenJid = this.resolveCitizenTargetJid(ticket);
      if (citizenJid) {
        const citizenMsg = this.formatCitizenForwardText({ ticket, report: reportRecord });
        const fwdCitizenRes = await this.sendMessageWithOptionalAttachment({
          targetJid: citizenJid,
          text: citizenMsg,
          attachment: primaryAttachment,
          whatsappClient: activeClient,
          senderTag: 'upt_to_citizen_forwarder',
        });
        reportRecord.forwardStatus.pelapor = {
          ...fwdCitizenRes,
          targetName: ticket.pelapor || 'Pelapor',
        };

        if (fwdCitizenRes.sent && ticket.conversationId && typeof supabaseService?.saveMessage === 'function') {
          supabaseService
            .saveMessage(
              ticket.conversationId,
              {
                id: `msg-upt-fwd-${Date.now()}`,
                sender: 'operator',
                senderName: `${unitPelapor} (${reporterName})`,
                text: citizenMsg,
                timestamp: nowIso,
                status: 'sent',
                type: primaryAttachment?.type === 'image' ? 'image' : 'text',
              },
              { name: ticket.pelapor, phoneNumber: ticket.nomorKontak }
            )
            .catch(() => {});
        }
      } else {
        reportRecord.forwardStatus.pelapor = {
          attempted: false,
          sent: false,
          targetName: ticket.pelapor || 'Pelapor',
          error: 'Nomor WA / JID pelapor tidak tersedia pada tiket.',
        };
      }
    }

    // Simpan ke log laporan lapangan persisten
    const existingReports = this.readReports();
    existingReports.unshift(reportRecord);
    this.writeReports(existingReports);

    if (activeClient && typeof activeClient.addLog === 'function') {
      activeClient.addLog(
        'UPT_FIELD_FOLLOWUP',
        `[${ticket.nomorTiket}] Tindak lanjut ${stageInfo.tahap} (${progresPersen}%) oleh ${unitPelapor} dicatat GPS -> Bidang: ${
          reportRecord.forwardStatus.picBidang.sent ? 'Terkirim' : 'Skip/Gagal'
        }, Pelapor: ${reportRecord.forwardStatus.pelapor.sent ? 'Terkirim' : 'Skip/Gagal'}`
      );
    }

    return {
      success: true,
      report: reportRecord,
      ticket: updatedTicket || ticket,
    };
  }

  /**
   * Kirim Format Baku Tindak Lanjut Lapangan ke PIC UPT dan/atau PIC Bidang via WA
   */
  async sendFormatGuide({ mode = 'SINGLE_UPT', uptId = '', bidang = '' } = {}, whatsappClient = null) {
    const activeClient = whatsappClient || this.whatsappClient;
    const uptSettings = await uptForwardingService.getSettings();
    const bidangSettings = await bidangForwardingService.getSettings();

    const targets = [];
    if (mode === 'SINGLE_UPT') {
      const c = uptSettings.contacts?.[uptId];
      if (!c) {
        return { success: false, error: 'UPT tidak ditemukan.' };
      }
      const digits = normalizeWaDigits(c.nomorWa);
      if (digits.length < 9) {
        return { success: false, error: `Nomor WA PIC ${c.namaUpt} belum diisi.` };
      }
      targets.push({
        role: 'UPT',
        name: c.namaUpt,
        unitPelapor: c.namaUpt,
        petugas: c.namaPejabat || `PIC ${c.namaUpt}`,
        phone: digits,
      });
    } else if (mode === 'SINGLE_BIDANG') {
      const bKey = String(bidang || '').toUpperCase();
      const c = bidangSettings.contacts?.[bKey];
      if (!c) {
        return { success: false, error: 'Bidang tidak ditemukan.' };
      }
      const digits = normalizeWaDigits(c.nomorWa);
      if (digits.length < 9) {
        return { success: false, error: `Nomor WA PIC ${c.namaBidang} belum diisi.` };
      }
      targets.push({
        role: 'BIDANG',
        name: c.namaBidang,
        unitPelapor: c.namaBidang,
        petugas: c.namaPejabat || `PIC ${c.namaBidang}`,
        phone: digits,
      });
    } else {
      for (const c of Object.values(uptSettings.contacts || {})) {
        const digits = normalizeWaDigits(c?.nomorWa);
        if (c && c.isActive !== false && digits.length >= 9) {
          targets.push({
            role: 'UPT',
            name: c.namaUpt,
            unitPelapor: c.namaUpt,
            petugas: c.namaPejabat || `PIC ${c.namaUpt}`,
            phone: digits,
          });
        }
      }
      for (const c of Object.values(bidangSettings.contacts || {})) {
        const digits = normalizeWaDigits(c?.nomorWa);
        if (c && c.isActive !== false && digits.length >= 9) {
          targets.push({
            role: 'BIDANG',
            name: c.namaBidang,
            unitPelapor: c.namaBidang,
            petugas: c.namaPejabat || `PIC ${c.namaBidang}`,
            phone: digits,
          });
        }
      }
    }

    if (targets.length === 0) {
      return {
        success: false,
        error: 'Belum ada nomor WA aktif pada daftar PIC UPT maupun Tim Bidang.',
        sentCount: 0,
        failedCount: 0,
        results: [],
      };
    }

    const results = [];
    for (const target of targets) {
      const formatBlock = followUpFormatService.buildFormatInstructionBlock({
        ticketNumber: 'TKT-YYYYMMDD-001',
        unitPelapor: target.unitPelapor,
        petugas: target.petugas,
        lokasi: target.role === 'UPT' ? `Wilayah ${target.name}` : 'Kabupaten Garut',
        recipientRole: target.role,
      });
      const msgText =
        `🏛️ *SOSIALISASI FORMAT BAKU TINDAK LANJUT — DINAS PUPR GARUT*\n` +
        `────────────────────────\n` +
        `Yth. *${target.petugas}* (${target.name}),\n\n` +
        `Agar AI & Sistem Komando GPS-CC dapat mencatat progres pengerjaan lapangan secara otomatis dan meneruskan ke pihak terkait, mohon gunakan format baku berikut saat melapor via WhatsApp:\n\n` +
        `${formatBlock}\n\n` +
        `ℹ️ _Ketik *FORMAT* kapan saja di WhatsApp ini untuk menampilkan ulang format baku._`;

      const sendRes = await this.sendMessageWithOptionalAttachment({
        targetJid: `${target.phone}@s.whatsapp.net`,
        text: msgText,
        whatsappClient: activeClient,
        senderTag: 'format_baku_broadcaster',
      });
      results.push({
        role: target.role,
        name: target.name,
        phone: target.phone,
        sent: sendRes.sent,
        error: sendRes.error,
      });
    }

    const sentCount = results.filter((r) => r.sent).length;
    const failedCount = results.length - sentCount;

    return {
      success: sentCount > 0,
      totalTargets: targets.length,
      sentCount,
      failedCount,
      results,
      message:
        failedCount === 0
          ? `Format baku berhasil dikirim ke ${sentCount} kontak WA (${targets.map((t) => t.name).slice(0, 3).join(', ')}${targets.length > 3 ? ', dll.' : ''}).`
          : `Format baku terkirim ke ${sentCount} dari ${targets.length} kontak (${failedCount} gagal).`,
    };
  }
}

const instance = new FieldFollowUpService();

module.exports = instance;
module.exports.FieldFollowUpService = FieldFollowUpService;
module.exports.normalizeWaDigits = normalizeWaDigits;
