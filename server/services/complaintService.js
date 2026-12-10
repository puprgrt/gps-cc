/**
 * ============================================================================
 * PURI COMPLAINT SERVICE (PENGADUAN OTOMATIS DARI WA BOT & COMMAND CENTER)
 * Dinas Pekerjaan Umum dan Penataan Ruang (PUPR) Kabupaten Garut
 * ============================================================================
 * 
 * Bertanggung jawab menangkap respon "Ringkasan Laporan Pengaduan" dari WA BOT,
 * mengekstraksi data secara otomatis, menyimpannya ke database persisten,
 * serta menyediakannya secara realtime ke Dashboard & Tabel List Pengaduan.
 */

const fs = require('fs');
const path = require('path');
const supabaseService = require('./supabaseService');
const { findUptByKecamatanOrLocation } = require('./uptCatalog');

const DATA_DIR = path.join(__dirname, '../data');
const COMPLAINTS_FILE = path.join(DATA_DIR, 'puri_complaints.json');

// Pastikan direktori data ada
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

class ComplaintService {
  constructor() {
    this.ensureFileExists();
  }

  ensureFileExists() {
    if (!fs.existsSync(COMPLAINTS_FILE)) {
      fs.writeFileSync(COMPLAINTS_FILE, JSON.stringify([], null, 2), 'utf8');
    }
  }

  readComplaints() {
    try {
      this.ensureFileExists();
      const raw = fs.readFileSync(COMPLAINTS_FILE, 'utf8');
      return JSON.parse(raw);
    } catch (err) {
      console.error('[ComplaintService] Error membaca data pengaduan:', err.message);
      return [];
    }
  }

  writeComplaints(data) {
    try {
      this.ensureFileExists();
      fs.writeFileSync(COMPLAINTS_FILE, JSON.stringify(data, null, 2), 'utf8');
      return true;
    } catch (err) {
      console.error('[ComplaintService] Error menyimpan data pengaduan:', err.message);
      return false;
    }
  }

  generateTicketNumber(sequence = 1) {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const seqStr = String(sequence).padStart(3, '0');
    return `TKT-${yyyy}${mm}${dd}-${seqStr}`;
  }

  extractKecamatan(locationText = '') {
    const matched = findUptByKecamatanOrLocation(null, locationText);
    return matched ? matched.kecamatan : 'Garut Kota';
  }

  /**
   * Normalize trusted link verification items for persistence on ComplaintTicket.
   * @param {Object} [linkVerification]
   * @returns {Array<import('../../domain/complaint').ComplaintSourceLink>}
   */
  toSourceLinksMeta(linkVerification) {
    const links = Array.isArray(linkVerification?.links) ? linkVerification.links : [];
    return links.map((l) => ({
      url: l.url,
      resolvedUrl: l.resolvedUrl || undefined,
      platform: l.platform,
      status: l.status,
      authorName: l.authorName || undefined,
      authorHandle: l.authorHandle || undefined,
      title: l.title || undefined,
      caption: l.caption ? String(l.caption).slice(0, 600) : undefined,
      thumbnailUrl: l.thumbnailUrl || undefined,
      reason: l.reason || undefined,
    }));
  }

  mergeSourceLinks(existingLinks = [], newLinks = []) {
    const merged = Array.isArray(existingLinks) ? [...existingLinks] : [];
    const seen = new Set(merged.map((l) => l?.url).filter(Boolean));
    for (const item of (newLinks || [])) {
      if (!item || !item.url || seen.has(item.url)) continue;
      seen.add(item.url);
      merged.push(item);
    }
    return merged;
  }

  formatSourceLinksReportText(sourceLinks = []) {
    if (!Array.isArray(sourceLinks) || sourceLinks.length === 0) return '';
    const blocks = sourceLinks.map((l, idx) => {
      const author = [l.authorName, l.authorHandle].filter(Boolean).join(' ');
      const lines = [
        `[Tautan Terverifikasi #${idx + 1} — ${l.platform} (${l.status})]`,
        `URL: ${l.resolvedUrl || l.url}`,
      ];
      if (author) lines.push(`Akun: ${author}`);
      if (l.caption) lines.push(`Keterangan: ${l.caption}`);
      else if (l.title) lines.push(`Judul: ${l.title}`);
      return lines.join('\n');
    });
    return blocks.join('\n\n');
  }

  /**
   * Ekstraksi cerdas entitas pengaduan dari teks jawaban WA BOT & AI Routing
   */
  extractComplaintFromBotReply(replyText, userMessageText = '', senderInfo = {}, routingDecision = {}) {
    if (!replyText) return null;

    const sourceLinks = this.toSourceLinksMeta(senderInfo.linkVerification);
    const verifiedLinkText = sourceLinks
      .filter((l) => l.status === 'VERIFIED' || l.status === 'PARTIAL')
      .map((l) => l.caption || l.title || '')
      .filter(Boolean)
      .join(' ');
    const combinedUserAndLinkText = [userMessageText, verifiedLinkText].filter(Boolean).join('\n').trim();

    const hasRecapTitle =
      /Ringkasan Laporan Pengaduan/i.test(replyText) ||
      /Rekapitulasi (?:Laporan )?Pengaduan/i.test(replyText) ||
      /Laporan Pengaduan Resmi/i.test(replyText) ||
      /Ringkasan Laporan/i.test(replyText);

    const isEmergencyRouting = routingDecision?.isEmergency === true || routingDecision?.prioritas === 'KRITIS';
    const isComplaintIntent = routingDecision?.intent === 'PENGADUAN';
    const hasLocationHint = /\b(jl\.?|jalan|desa|kelurahan|kec\.?|kecamatan|kp\.?|kampung|rt|rw|jembatan|saluran|irigasi|sungai|tebing|garut)\b/i.test(combinedUserAndLinkText);
    const botAskingMissingInfo = /(?:mohon|silakan)\s+(?:sertakan|lengkapi|kirimkan|informasikan)\s+.*(?:lokasi|alamat|detail)/i.test(replyText);

    // Tangkap jika ada ringkasan resmi, ATAU jika kondisi darurat/KRITIS, ATAU pengaduan lengkap dengan lokasi
    if (!hasRecapTitle && !isEmergencyRouting && !(isComplaintIntent && hasLocationHint && !botAskingMissingInfo && combinedUserAndLinkText.length >= 25)) {
      return null;
    }

    const cleanVal = (val) => val ? val.replace(/^\*+|\*+$/g, '').trim() : '';

    // Regex pencocokan format terstruktur PURI AI
    const pelaporMatch = replyText.match(/[-*•]\s*\*?Pelapor:\*?\s*([^\n\r]+)/i);
    const lokasiMatch = replyText.match(/[-*•]\s*\*?Lokasi(?:\s*Detail)?:\*?\s*([^\n\r]+)/i);
    const jenisMatch = 
      replyText.match(/[-*•]\s*\*?Jenis Permasalahan:\*?\s*([^\n\r]+)/i) || 
      replyText.match(/[-*•]\s*\*?Permasalahan:\*?\s*([^\n\r]+)/i) ||
      replyText.match(/[-*•]\s*\*?Kerusakan:\*?\s*([^\n\r]+)/i);
    const bidangMatch = 
      replyText.match(/[-*•]\s*\*?Kategori Bidang:\*?\s*([^\n\r]+)/i) ||
      replyText.match(/[-*•]\s*\*?Bidang:\*?\s*([^\n\r]+)/i);
    const prioritasMatch = 
      replyText.match(/[-*•]\s*\*?Tingkat Prioritas:\*?\s*([^\n\r]+)/i) ||
      replyText.match(/[-*•]\s*\*?Prioritas:\*?\s*([^\n\r]+)/i);
    const langkahMatch = 
      replyText.match(/\*?Langkah Penanganan:\*?\s*\n?([^\n\r]+(?:\n[^\n\r]+)*?)(?=\n\n|\n[A-Z]|$)/i);

    let rawPelapor = cleanVal(pelaporMatch?.[1]) || senderInfo.name || 'Warga PUPR';
    let rawLokasi = cleanVal(lokasiMatch?.[1]) || 'Kabupaten Garut';
    let rawJudul = cleanVal(jenisMatch?.[1]) || (userMessageText ? userMessageText.slice(0, 100) : 'Laporan Pengaduan Infrastruktur PUPR');
    let rawBidang = cleanVal(bidangMatch?.[1]) || routingDecision?.primaryBidang || 'SEKRETARIAT';
    let rawPrioritas = cleanVal(prioritasMatch?.[1]) || routingDecision?.prioritas || 'NORMAL';
    let langkah = cleanVal(langkahMatch?.[1]) || 'Laporan diprioritaskan dan diteruskan kepada Tim Teknis terkait untuk peninjauan lokasi.';

    // Normalisasi Bidang PUPR (urutan spesifik agar Drainase tidak salah masuk ke AMPL)
    let bidang = 'SEKRETARIAT';
    let bidangLabel = 'Sekretariat';
    const combinedBidangSource = `${rawBidang} ${rawJudul}`;
    if (/Bina Marga|Jalan|Jembatan|Aspal|TRC/i.test(rawBidang) || (/Bina Marga/i.test(combinedBidangSource) && routingDecision?.primaryBidang === 'BINA_MARGA')) {
      bidang = 'BINA_MARGA';
      bidangLabel = 'Bina Marga (Jalan & Jembatan)';
    } else if (/SDA|Sumber Daya Air|Sungai|Banjir|Irigasi|Drainase|Gorong|Tebing|Kirmir|Ciwalen/i.test(rawBidang)) {
      bidang = 'SDA';
      bidangLabel = 'Sumber Daya Air (SDA)';
    } else if (/Bangunan|Gedung|PBG|SLF|BGN/i.test(rawBidang)) {
      bidang = 'BANGUNAN_GEDUNG';
      bidangLabel = 'Bangunan Gedung';
    } else if (/AMPL|Air Minum|Sanitasi|SPAM|Limbah|Septik|MCK/i.test(rawBidang)) {
      bidang = 'AMPL';
      bidangLabel = 'Air Minum & Penyehatan Lingkungan (AMPL)';
    } else if (/Penataan Ruang|KRK|PKKPR|Tata Ruang|Siteplan/i.test(rawBidang)) {
      bidang = 'PENATAAN_RUANG';
      bidangLabel = 'Penataan Ruang';
    } else if (/Jasa Konstruksi|BUJK|Jakon/i.test(rawBidang)) {
      bidang = 'JASA_KONSTRUKSI';
      bidangLabel = 'Jasa Konstruksi';
    } else if (routingDecision?.primaryBidang && ['BINA_MARGA', 'SDA', 'BANGUNAN_GEDUNG', 'PENATAAN_RUANG', 'AMPL', 'JASA_KONSTRUKSI'].includes(routingDecision.primaryBidang)) {
      bidang = routingDecision.primaryBidang;
      const labelMap = {
        BINA_MARGA: 'Bina Marga (Jalan & Jembatan)',
        SDA: 'Sumber Daya Air (SDA)',
        BANGUNAN_GEDUNG: 'Bangunan Gedung',
        PENATAAN_RUANG: 'Penataan Ruang',
        AMPL: 'Air Minum & Penyehatan Lingkungan (AMPL)',
        JASA_KONSTRUKSI: 'Jasa Konstruksi',
      };
      bidangLabel = labelMap[bidang] || 'Sekretariat';
    }

    // Normalisasi Prioritas
    let prioritas = 'NORMAL';
    if (/KRITIS|EMERGENCY|DARURAT|Banjir|Jembatan Ambruk|Jalan Putus/i.test(rawPrioritas)) {
      prioritas = 'KRITIS';
    } else if (/TINGGI|HIGH/i.test(rawPrioritas)) {
      prioritas = 'TINGGI';
    } else if (/RENDAH|LOW/i.test(rawPrioritas)) {
      prioritas = 'RENDAH';
    }

    // Tentukan Kategori Singkat
    let kategori = 'Infrastruktur Publik';
    if (/sungai|limbah|sampah|banjir/i.test(rawJudul)) kategori = 'Sungai & Pengendalian Banjir';
    else if (/jalan/i.test(rawJudul)) kategori = 'Kerusakan Jalan';
    else if (/jembatan/i.test(rawJudul)) kategori = 'Kerusakan Jembatan';
    else if (/irigasi/i.test(rawJudul)) kategori = 'Saluran Irigasi';
    else if (/drainase/i.test(rawJudul)) kategori = 'Drainase Tersumbat';

    const kecamatan = this.extractKecamatan(rawLokasi);

    return {
      pelapor: rawPelapor,
      lokasi: rawLokasi,
      kecamatan,
      judul: rawJudul,
      deskripsi: combinedUserAndLinkText || rawJudul,
      bidang,
      bidangLabel,
      kategori,
      prioritas,
      langkahPenanganan: langkah,
      ringkasanBot: replyText,
      sourceLinks,
    };
  }

  getAttachmentKey(att) {
    if (!att) return '';
    return att.messageId || att.storagePath || att.url || att.fileName || '';
  }

  toTicketAttachmentMeta(att) {
    if (!att) return null;
    return {
      messageId: att.messageId || undefined,
      type: att.type === 'image' ? 'image' : att.type === 'video' ? 'video' : 'document',
      fileName: att.fileName || (att.type === 'image' ? 'Foto_Laporan.jpg' : 'Dokumen_Pelapor.pdf'),
      mimetype: att.mimetype || (att.type === 'image' ? 'image/jpeg' : 'application/pdf'),
      size: att.size || undefined,
      url: att.storagePath || att.url || '',
      storagePath: att.storagePath || undefined,
      storageBucket: att.storageBucket || undefined,
      caption: att.caption || undefined,
      uploadedAt: att.uploadedAt || att.timestamp || new Date().toISOString(),
    };
  }

  mergeTicketAttachments(existingList = [], newItems = []) {
    const merged = Array.isArray(existingList) ? [...existingList] : [];
    const seen = new Set(merged.map(item => this.getAttachmentKey(item)).filter(Boolean));
    for (const rawItem of (newItems || [])) {
      const meta = this.toTicketAttachmentMeta(rawItem);
      if (!meta) continue;
      const key = this.getAttachmentKey(meta);
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      merged.push(meta);
    }
    return merged;
  }

  async collectReportMessagesAndAttachments(conversationId, userMessageText, senderInfo = {}) {
    let reportContext = { userMessages: [], rawReportText: '', attachments: [] };
    if (conversationId && typeof supabaseService.getConversationReportContext === 'function') {
      try {
        reportContext = await supabaseService.getConversationReportContext(conversationId, {
          windowHours: 12,
          maxMessages: 20,
        });
      } catch {
        // Fallback cleanly to current turn message & attachment
      }
    }

    const messageParts = Array.isArray(reportContext.userMessages) ? [...reportContext.userMessages] : [];
    const currentText = String(userMessageText || '').trim();
    if (currentText && !messageParts.includes(currentText)) {
      messageParts.push(currentText);
    }
    const fullReportText = messageParts.join('\n\n').trim() || currentText;

    const attachmentMap = new Map();
    for (const ctxAtt of (reportContext.attachments || [])) {
      const key = this.getAttachmentKey(ctxAtt);
      if (key) attachmentMap.set(key, ctxAtt);
    }
    const liveAttachments = [
      ...(Array.isArray(senderInfo.attachments) ? senderInfo.attachments : []),
      ...(senderInfo.attachment ? [senderInfo.attachment] : []),
    ];
    for (const liveAtt of liveAttachments) {
      if (!liveAtt) continue;
      const key = this.getAttachmentKey(liveAtt);
      if (key) {
        const prev = attachmentMap.get(key) || {};
        attachmentMap.set(key, {
          ...prev,
          ...liveAtt,
          storagePath: liveAtt.storagePath || prev.storagePath || null,
          storageBucket: liveAtt.storageBucket || prev.storageBucket || null,
          fileName: liveAtt.fileName || prev.fileName,
          caption: liveAtt.caption || prev.caption,
        });
      }
    }

    return {
      fullReportText,
      attachments: Array.from(attachmentMap.values()),
    };
  }

  findByTicketNumber(ticketNumber) {
    if (!ticketNumber) return null;
    const normalized = String(ticketNumber).trim().toUpperCase();
    return this.readComplaints().find(
      c => String(c.nomorTiket || '').trim().toUpperCase() === normalized
    ) || null;
  }

  /**
   * Menangani auto-ingest pengaduan dari pesan bot secara otomatis
   */
  async handleAutoIngest(replyText, userMessageText = '', senderInfo = {}, routingDecision = {}, whatsappClient = null) {
    try {
      const complaints = this.readComplaints();
      const conversationId = senderInfo.conversationId || (senderInfo.senderJid ? `conv-${senderInfo.senderJid}` : undefined);
      const phone = senderInfo.phoneNumber || (senderInfo.senderJid ? senderInfo.senderJid.split('@')[0] : '628xxxxxxxx');
      const twoHoursAgo = Date.now() - 2 * 3600 * 1000;

      const incomingAttachments = [
        ...(Array.isArray(senderInfo.attachments) ? senderInfo.attachments : []),
        ...(senderInfo.attachment ? [senderInfo.attachment] : []),
      ].filter(Boolean);
      const uniqueIncomingMap = new Map();
      for (const att of incomingAttachments) {
        const k = this.getAttachmentKey(att);
        if (k && !uniqueIncomingMap.has(k)) uniqueIncomingMap.set(k, att);
      }
      const uniqueIncoming = Array.from(uniqueIncomingMap.values());

      const extracted = this.extractComplaintFromBotReply(replyText, userMessageText, senderInfo, routingDecision);
      if (!extracted) {
        // Jika pelapor mengirim lampiran dokumen/foto susulan tepat setelah tiket pengaduan terbuka dibuat
        if (uniqueIncoming.length > 0) {
          const openTicket = complaints.find(c => {
            const isRecent = new Date(c.createdAt).getTime() >= twoHoursAgo;
            const isOpen = c.status !== 'SELESAI';
            const sameConv = conversationId && c.conversationId === conversationId;
            const samePhone = c.nomorKontak === phone;
            return isOpen && isRecent && (sameConv || samePhone);
          });

          if (openTicket) {
            const forwardedKeys = new Set(Array.isArray(openTicket.forwardedAttachmentKeys) ? openTicket.forwardedAttachmentKeys : []);
            openTicket.buktiLampiran = this.mergeTicketAttachments(openTicket.buktiLampiran, uniqueIncoming);
            const followUpText = String(userMessageText || '').trim();
            if (followUpText && openTicket.pesanLaporan && !openTicket.pesanLaporan.includes(followUpText)) {
              openTicket.pesanLaporan = `${openTicket.pesanLaporan}\n\n${followUpText}`;
            } else if (followUpText && !openTicket.pesanLaporan) {
              openTicket.pesanLaporan = followUpText;
            }
            openTicket.updatedAt = new Date().toISOString();

            const unsentAttachments = uniqueIncoming.filter(att => {
              const attKey = this.getAttachmentKey(att);
              return !attKey || !forwardedKeys.has(attKey);
            });
            if (unsentAttachments.length > 0) {
              for (const att of unsentAttachments) {
                const attKey = this.getAttachmentKey(att);
                if (attKey) forwardedKeys.add(attKey);
              }
              openTicket.forwardedAttachmentKeys = Array.from(forwardedKeys);
              this.writeComplaints(complaints);

              try {
                const bidangForwardingService = require('./bidangForwardingService');
                const forwardSettings = await bidangForwardingService.getSettings();
                const contact = forwardSettings.contacts ? forwardSettings.contacts[openTicket.bidang] : null;
                if (forwardSettings.isEnabled && contact && contact.isActive && contact.autoForwardPengaduan) {
                  bidangForwardingService.dispatchForward({
                    type: openTicket.prioritas === 'KRITIS' ? 'DARURAT' : 'PENGADUAN',
                    bidang: openTicket.bidang,
                    ticketNumber: openTicket.nomorTiket,
                    conversationId,
                    pelaporName: openTicket.pelapor,
                    pelaporPhone: openTicket.nomorKontak,
                    pelaporJid: senderInfo.senderJid,
                    lokasi: openTicket.lokasi,
                    kecamatan: openTicket.kecamatan,
                    judul: `${openTicket.judul} (Lampiran Susulan Pelapor)`,
                    deskripsi: openTicket.deskripsi,
                    rawReportText: followUpText || openTicket.pesanLaporan || openTicket.deskripsi,
                    attachments: unsentAttachments,
                    onlyProvidedAttachments: true,
                    prioritas: openTicket.prioritas,
                    langkahPenanganan: openTicket.langkahPenanganan,
                    catatanDisposisi: `Lampiran dokumen/foto susulan (${unsentAttachments.length} berkas) dari pelapor untuk tiket ${openTicket.nomorTiket}.`,
                    dispatchedBy: 'AI PURI Auto-Forward Engine',
                    sendCitizenConfirmation: false,
                  }, whatsappClient).catch(e => console.error('[ComplaintService] Gagal auto-forward lampiran susulan:', e.message));
                }
              } catch (fwdErr) {
                console.warn('[ComplaintService] Warning auto-forward lampiran susulan:', fwdErr.message);
              }
            } else {
              this.writeComplaints(complaints);
            }
            return openTicket;
          }
        }
        return null;
      }

      const { fullReportText, attachments } = await this.collectReportMessagesAndAttachments(
        conversationId,
        userMessageText,
        senderInfo
      );
      const sourceLinksReportBlock = this.formatSourceLinksReportText(extracted.sourceLinks);
      const enrichedFullReportText = sourceLinksReportBlock
        ? [fullReportText, sourceLinksReportBlock].filter(Boolean).join('\n\n')
        : fullReportText;

      // Cek apakah sudah ada tiket aktif (PENDING/DIPROSES) pada percakapan & bidang yang sama dalam 2 jam terakhir
      // atau percakapan yang sama dalam 5 menit terakhir (cegah tiket ganda saat pelapor melengkapi detail beruntun)
      const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
      const existing = complaints.find(c => {
        const createdMs = new Date(c.createdAt).getTime();
        const isRecent = createdMs >= twoHoursAgo;
        const isOpen = c.status !== 'SELESAI';
        const sameConvAndBidang = conversationId && c.conversationId === conversationId && c.bidang === extracted.bidang && isOpen && isRecent;
        const sameConvSameBurst = conversationId && c.conversationId === conversationId && isOpen && createdMs >= fiveMinutesAgo;
        const samePhoneAndTitle = c.nomorKontak === phone && c.judul === extracted.judul && isRecent;
        return sameConvAndBidang || sameConvSameBurst || samePhoneAndTitle;
      });

      if (existing) {
        const wasNonCritical = existing.prioritas !== 'KRITIS';
        const becameCritical = extracted.prioritas === 'KRITIS';
        const existingFwdKeys = new Set(Array.isArray(existing.forwardedAttachmentKeys) ? existing.forwardedAttachmentKeys : []);
        const newAttachmentsToForward = attachments.filter(att => {
          const key = this.getAttachmentKey(att);
          return key && !existingFwdKeys.has(key);
        });

        existing.ringkasanBot = replyText;
        if (userMessageText && userMessageText.length > (existing.deskripsi || '').length) {
          existing.deskripsi = userMessageText;
        }
        if (enrichedFullReportText) {
          existing.pesanLaporan = enrichedFullReportText;
        }
        if (extracted.sourceLinks && extracted.sourceLinks.length > 0) {
          existing.sourceLinks = this.mergeSourceLinks(existing.sourceLinks, extracted.sourceLinks);
        }
        if (attachments.length > 0) {
          existing.buktiLampiran = this.mergeTicketAttachments(existing.buktiLampiran, attachments);
        }
        if (extracted.lokasi && extracted.lokasi !== 'Kabupaten Garut') {
          existing.lokasi = extracted.lokasi;
          existing.kecamatan = extracted.kecamatan;
        }
        if (becameCritical) {
          existing.prioritas = 'KRITIS';
        }
        existing.updatedAt = new Date().toISOString();

        const shouldDispatchUpdate = (wasNonCritical && becameCritical) || newAttachmentsToForward.length > 0;
        if (shouldDispatchUpdate) {
          for (const att of newAttachmentsToForward) {
            const key = this.getAttachmentKey(att);
            if (key) existingFwdKeys.add(key);
          }
          existing.forwardedAttachmentKeys = Array.from(existingFwdKeys);
        }

        this.writeComplaints(complaints);
        console.log(`[ComplaintService] Memperbarui pengaduan tiket existing: ${existing.nomorTiket}`);

        // Jika status naik menjadi KRITIS darurat ATAU ada dokumen/foto lampiran baru dari pelapor, teruskan ke bidang
        if (shouldDispatchUpdate) {
          const bidangForwardingService = require('./bidangForwardingService');
          const forwardSettings = await bidangForwardingService.getSettings();
          const contact = forwardSettings.contacts ? forwardSettings.contacts[existing.bidang] : null;
          if (forwardSettings.isEnabled && contact && contact.isActive && contact.autoForwardPengaduan) {
            bidangForwardingService.dispatchForward({
              type: existing.prioritas === 'KRITIS' ? 'DARURAT' : 'PENGADUAN',
              bidang: existing.bidang,
              ticketNumber: existing.nomorTiket,
              conversationId,
              pelaporName: existing.pelapor,
              pelaporPhone: existing.nomorKontak,
              pelaporJid: senderInfo.senderJid,
              lokasi: existing.lokasi,
              kecamatan: existing.kecamatan,
              judul: existing.judul,
              deskripsi: existing.deskripsi,
              rawReportText: existing.pesanLaporan || fullReportText || existing.deskripsi,
              attachments: newAttachmentsToForward.length > 0 ? newAttachmentsToForward : [],
              onlyProvidedAttachments: true,
              prioritas: existing.prioritas,
              langkahPenanganan: existing.langkahPenanganan,
              catatanDisposisi: (wasNonCritical && becameCritical)
                ? 'Eskalasi prioritas menjadi DARURAT / KRITIS berdasarkan update pelapor.'
                : `Pembaruan laporan & lampiran dokumen pelapor untuk tiket ${existing.nomorTiket}.`,
              dispatchedBy: 'AI PURI Auto-Forward Engine',
              sendCitizenConfirmation: wasNonCritical && becameCritical,
            }, whatsappClient).catch(() => {});
          }
        }
        return existing;
      }

      // Buat nomor tiket baru
      const seq = complaints.length + 1;
      const nomorTiket = this.generateTicketNumber(seq);
      const ticketId = `tkt-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const attachmentKeys = attachments.map(a => this.getAttachmentKey(a)).filter(Boolean);

      const newTicket = {
        id: ticketId,
        nomorTiket,
        conversationId,
        pelapor: extracted.pelapor,
        nomorKontak: phone,
        lokasi: extracted.lokasi,
        kecamatan: extracted.kecamatan,
        judul: extracted.judul,
        deskripsi: extracted.deskripsi,
        pesanLaporan: enrichedFullReportText || extracted.deskripsi,
        buktiLampiran: this.mergeTicketAttachments([], attachments),
        sourceLinks: extracted.sourceLinks && extracted.sourceLinks.length > 0 ? extracted.sourceLinks : undefined,
        forwardedAttachmentKeys: attachmentKeys,
        bidang: extracted.bidang,
        bidangLabel: extracted.bidangLabel,
        kategori: extracted.kategori,
        prioritas: extracted.prioritas,
        status: 'PENDING',
        langkahPenanganan: extracted.langkahPenanganan,
        ringkasanBot: replyText,
        assignedOperator: routingDecision?.assignedOperatorId || 'OP-SDA-01 (TRC)',
        catatanPetugas: 'Diteruskan otomatis dari Ringkasan Laporan AI PURI ke TRC Bidang.',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        source: 'WHATSAPP_BOT'
      };

      complaints.unshift(newTicket);
      this.writeComplaints(complaints);

      console.log(`[ComplaintService] ✅ PENGADUAN BARU TERDAFTAR SECARA OTOMATIS: ${newTicket.nomorTiket} (${newTicket.pelapor} - ${newTicket.bidang})`);

      // Update percakapan di Supabase agar kategori percakapan menjadi 'PENGADUAN'
      if (conversationId) {
        await supabaseService.updateConversationStatus(
          conversationId,
          'pending',
          {
            category: 'PENGADUAN',
            bidang: newTicket.bidang,
            prioritas: newTicket.prioritas,
            layanan: 'Pengaduan Masyarakat',
            smart_labels: ['Pengaduan', newTicket.kategori, newTicket.bidang]
          }
        );
      }

      // Auto-Forward ke WhatsApp Resmi Bidang Terkait & PIC UPT Kecamatan jika diaktifkan
      try {
        const bidangForwardingService = require('./bidangForwardingService');
        const uptForwardingService = require('./uptForwardingService');
        const forwardSettings = await bidangForwardingService.getSettings();
        const contact = forwardSettings.contacts ? forwardSettings.contacts[newTicket.bidang] : null;
        const isEmergency = newTicket.prioritas === 'KRITIS' || routingDecision?.isEmergency === true;

        if (forwardSettings.isEnabled && contact && contact.isActive && contact.autoForwardPengaduan) {
          const shouldForward = !contact.forwardEmergencyOnly || isEmergency;
          if (shouldForward) {
            console.log(`[ComplaintService] 🚀 Mem-forward otomatis pengaduan [${newTicket.nomorTiket}] ke WA ${contact.namaBidang} (${contact.nomorWa})`);
            bidangForwardingService.dispatchForward({
              type: isEmergency ? 'DARURAT' : 'PENGADUAN',
              bidang: newTicket.bidang,
              ticketNumber: newTicket.nomorTiket,
              conversationId,
              pelaporName: newTicket.pelapor,
              pelaporPhone: newTicket.nomorKontak,
              pelaporJid: senderInfo.senderJid,
              lokasi: newTicket.lokasi,
              kecamatan: newTicket.kecamatan,
              judul: newTicket.judul,
              deskripsi: newTicket.deskripsi,
              rawReportText: newTicket.pesanLaporan,
              attachments,
              prioritas: newTicket.prioritas,
              langkahPenanganan: newTicket.langkahPenanganan,
              catatanDisposisi: 'Disposisi otomatis oleh AI PURI dari chat WhatsApp warga.',
              dispatchedBy: 'AI PURI Auto-Forward Engine'
            }, whatsappClient).catch(e => console.error('[ComplaintService] Gagal auto-forward ke bidang:', e.message));
          } else {
            uptForwardingService.dispatchForwardToUpt({
              type: isEmergency ? 'DARURAT' : 'PENGADUAN',
              bidang: newTicket.bidang,
              ticketNumber: newTicket.nomorTiket,
              pelaporName: newTicket.pelapor,
              pelaporPhone: newTicket.nomorKontak,
              lokasi: newTicket.lokasi,
              kecamatan: newTicket.kecamatan,
              judul: newTicket.judul,
              deskripsi: newTicket.deskripsi,
              rawReportText: newTicket.pesanLaporan,
              prioritas: newTicket.prioritas,
              langkahPenanganan: newTicket.langkahPenanganan,
              dispatchedBy: 'AI PURI UPT Auto-Forward',
            }, whatsappClient, { rawReportText: newTicket.pesanLaporan, attachments }).catch(() => {});
          }
        } else {
          uptForwardingService.dispatchForwardToUpt({
            type: isEmergency ? 'DARURAT' : 'PENGADUAN',
            bidang: newTicket.bidang,
            ticketNumber: newTicket.nomorTiket,
            pelaporName: newTicket.pelapor,
            pelaporPhone: newTicket.nomorKontak,
            lokasi: newTicket.lokasi,
            kecamatan: newTicket.kecamatan,
            judul: newTicket.judul,
            deskripsi: newTicket.deskripsi,
            rawReportText: newTicket.pesanLaporan,
            prioritas: newTicket.prioritas,
            langkahPenanganan: newTicket.langkahPenanganan,
            dispatchedBy: 'AI PURI UPT Auto-Forward',
          }, whatsappClient, { rawReportText: newTicket.pesanLaporan, attachments }).catch(() => {});
        }
      } catch (fwdErr) {
        console.warn('[ComplaintService] Warning auto-forward:', fwdErr.message);
      }

      return newTicket;
    } catch (err) {
      console.error('[ComplaintService] Error auto-ingesting complaint:', err);
      return null;
    }
  }

  getAllComplaints(filters = {}) {
    let list = this.readComplaints();

    if (filters.status && filters.status !== 'SEMUA') {
      list = list.filter(c => c.status.toLowerCase() === filters.status.toLowerCase());
    }
    if (filters.bidang && filters.bidang !== 'SEMUA') {
      list = list.filter(c => c.bidang.toUpperCase() === filters.bidang.toUpperCase());
    }
    if (filters.prioritas && filters.prioritas !== 'SEMUA') {
      list = list.filter(c => c.prioritas.toUpperCase() === filters.prioritas.toUpperCase());
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      list = list.filter(c => 
        (c.nomorTiket && c.nomorTiket.toLowerCase().includes(q)) ||
        (c.pelapor && c.pelapor.toLowerCase().includes(q)) ||
        (c.lokasi && c.lokasi.toLowerCase().includes(q)) ||
        (c.judul && c.judul.toLowerCase().includes(q)) ||
        (c.nomorKontak && c.nomorKontak.includes(q))
      );
    }

    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  getComplaintById(id) {
    const list = this.readComplaints();
    return this.findComplaintByAnyNumber(id, list);
  }

  /**
   * Cari tiket berdasarkan nomor registrasi tiket fleksibel
   * Mendukung: TKT-PUPR-2026-0001, #TKT-0001, TKT-0001, PURI-xxxx
   */
  findComplaintByAnyNumber(rawQuery, existingList = null) {
    if (!rawQuery) return null;
    const list = existingList || this.readComplaints();
    const clean = String(rawQuery).trim().replace(/^[#\s]+/, '').toUpperCase();

    // 1. Exact match ID atau nomorTiket
    const exact = list.find(c => 
      c.id.toUpperCase() === clean || 
      c.nomorTiket.toUpperCase() === clean ||
      c.nomorTiket.toUpperCase().replace(/^[#\s]+/, '') === clean
    );
    if (exact) return exact;

    // 2. Partial suffix match (contoh input '0001' atau '2026-0001')
    return list.find(c => {
      const tkt = c.nomorTiket.toUpperCase();
      return tkt.endsWith(clean) || clean.endsWith(tkt);
    }) || null;
  }

  /**
   * Catat jawaban / tindak lanjut dari staf / tim teknis lapangan PUPR
   */
  recordStaffResolution(ticketQuery, {
    jawaban,
    staffName = 'Staf Teknis Dinas PUPR',
    staffPhone = '',
    media = null,
    status = 'SELESAI',
    channel = 'WHATSAPP_BOT'
  }) {
    const list = this.readComplaints();
    const item = this.findComplaintByAnyNumber(ticketQuery, list);
    if (!item) return null;

    item.status = (status || 'SELESAI').toUpperCase();
    if (jawaban) {
      item.catatanPetugas = jawaban;
    }
    item.updatedAt = new Date().toISOString();

    const buktiList = [];
    if (media && (media.url || media.base64)) {
      buktiList.push({
        type: media.type || 'image',
        url: media.url || '',
        fileName: media.fileName || 'Bukti_Penanganan_Lapangan.jpg',
        mimetype: media.mimetype || 'image/jpeg',
        size: media.size,
        base64: media.base64,
        uploadedAt: new Date().toISOString()
      });
    }

    item.tindakLanjut = {
      jawabanPetugas: jawaban || item.catatanPetugas || 'Laporan telah ditindaklanjuti dan diselesaikan oleh tim teknis lapangan Dinas PUPR Garut.',
      namaPetugas: staffName,
      nomorKontakPetugas: staffPhone,
      waktuSelesai: new Date().toISOString(),
      buktiLampiran: buktiList.length > 0 ? buktiList : (item.tindakLanjut?.buktiLampiran || []),
      channel
    };

    if (buktiList.length > 0) {
      item.buktiLampiran = [...(item.buktiLampiran || []), ...buktiList];
    }

    this.writeComplaints(list);
    console.log(`[ComplaintService] ✅ Tindak lanjut staf berhasil dicatat: [${item.nomorTiket}] (${item.status}) oleh ${staffName}`);
    return item;
  }

  /**
   * Catat progres / penyelesaian tindak lanjut lapangan terstruktur (dari UPT maupun Tim Bidang)
   */
  recordFieldFollowUp(ticketQuery, {
    tahap = 'PENGERJAAN',
    ticketStatus = 'DIPROSES',
    progresPersen = 50,
    uraianTindakan = '',
    kendala = '',
    staffName = 'Petugas Lapangan PUPR',
    staffPhone = '',
    unitPelapor = 'UPT PUPR Garut',
    reporterRole = 'UPT',
    attachments = [],
    channel = 'WHATSAPP_UPT',
  }) {
    const list = this.readComplaints();
    const item = this.findComplaintByAnyNumber(ticketQuery, list);
    if (!item) return null;

    const normalizedStatus = String(ticketStatus || 'DIPROSES').toUpperCase();
    item.status = normalizedStatus;
    item.assignedOperator = staffName || item.assignedOperator;
    if (uraianTindakan) {
      item.catatanPetugas = `[${tahap} ${progresPersen}% - ${unitPelapor}] ${uraianTindakan}${kendala ? ` | Kendala: ${kendala}` : ''}`;
    }
    item.updatedAt = new Date().toISOString();

    const cleanAttachments = Array.isArray(attachments) ? attachments.filter(Boolean) : [];
    if (cleanAttachments.length > 0) {
      item.buktiLampiran = this.mergeTicketAttachments(item.buktiLampiran, cleanAttachments);
    }

    const existingTlAttachments = Array.isArray(item.tindakLanjut?.buktiLampiran)
      ? item.tindakLanjut.buktiLampiran
      : [];
    const mergedTlAttachments = cleanAttachments.length > 0
      ? this.mergeTicketAttachments(existingTlAttachments, cleanAttachments)
      : existingTlAttachments;

    item.tindakLanjut = {
      jawabanPetugas:
        uraianTindakan ||
        item.tindakLanjut?.jawabanPetugas ||
        item.catatanPetugas ||
        'Laporan tindak lanjut lapangan telah dicatat.',
      namaPetugas: `${staffName} (${unitPelapor})`,
      nomorKontakPetugas: staffPhone || item.tindakLanjut?.nomorKontakPetugas || '',
      waktuSelesai: new Date().toISOString(),
      buktiLampiran: mergedTlAttachments,
      channel,
    };

    if (!Array.isArray(item.riwayatTindakLanjut)) {
      item.riwayatTindakLanjut = [];
    }
    item.riwayatTindakLanjut.unshift({
      id: `flw-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tahap,
      progresPersen,
      uraianTindakan,
      kendala: kendala || undefined,
      namaPetugas: staffName,
      unitPelapor,
      reporterRole,
      sourceChannel: channel,
      createdAt: new Date().toISOString(),
    });
    if (item.riwayatTindakLanjut.length > 50) {
      item.riwayatTindakLanjut = item.riwayatTindakLanjut.slice(0, 50);
    }

    this.writeComplaints(list);
    console.log(
      `[ComplaintService] ✅ Tindak lanjut lapangan dicatat: [${item.nomorTiket}] ${tahap} (${progresPersen}%) oleh ${unitPelapor}`
    );
    return item;
  }

  updateComplaintStatus(id, newStatus, catatanPetugas, assignedOperator) {
    const list = this.readComplaints();
    const item = this.findComplaintByAnyNumber(id, list);
    if (!item) return null;

    if (newStatus) item.status = newStatus.toUpperCase();
    if (catatanPetugas !== undefined) item.catatanPetugas = catatanPetugas;
    if (assignedOperator !== undefined) item.assignedOperator = assignedOperator;
    item.updatedAt = new Date().toISOString();

    this.writeComplaints(list);
    return item;
  }

  getStats() {
    const list = this.readComplaints();
    const stats = {
      total: list.length,
      kritis: list.filter(c => c.prioritas === 'KRITIS').length,
      tinggi: list.filter(c => c.prioritas === 'TINGGI').length,
      normal: list.filter(c => c.prioritas === 'NORMAL' || c.prioritas === 'RENDAH').length,
      pending: list.filter(c => c.status === 'PENDING').length,
      diproses: list.filter(c => c.status === 'DIPROSES').length,
      selesai: list.filter(c => c.status === 'SELESAI').length,
      byBidang: {}
    };

    list.forEach(c => {
      const b = c.bidang || 'UMUM';
      stats.byBidang[b] = (stats.byBidang[b] || 0) + 1;
    });

    return stats;
  }

  /**
   * Pindai dan masukkan data laporan historis yang sudah ada (misal Pak Beng Beng)
   */
  async initAndSeedPastComplaints() {
    const complaints = this.readComplaints();
    if (complaints.length > 0) {
      console.log(`[ComplaintService] Database pengaduan aktif (${complaints.length} tiket).`);
      return;
    }

    console.log('[ComplaintService] Menginisialisasi & memindai laporan pengaduan historis...');
    
    // Cek di FAQ cache atau data lokal
    const faqPath = path.join(DATA_DIR, 'puri_faq_db.json');
    if (fs.existsSync(faqPath)) {
      try {
        const faqs = JSON.parse(fs.readFileSync(faqPath, 'utf8'));
        for (const item of faqs) {
          if (item.replyText && item.replyText.includes('Ringkasan Laporan Pengaduan')) {
            await this.handleAutoIngest(
              item.replyText,
              item.key || 'Laporan penumpukan sampah di Sungai Ciwalen',
              {
                name: 'Pak Beng Beng (Pengurus RW 18)',
                phoneNumber: '628122299180',
                conversationId: 'conv-225911119020165@lid'
              },
              { primaryBidang: 'SDA', prioritas: 'KRITIS', intent: 'PENGADUAN' }
            );
          }
        }
      } catch (e) {
        console.warn('[ComplaintService] Gagal memindai FAQ DB:', e.message);
      }
    }

    // Tambahkan juga laporan pengaduan sample realistis Dinas PUPR Garut jika belum ada data lain
    const currentComplaints = this.readComplaints();
    if (currentComplaints.length <= 1) {
      const sampleSeed = [
        {
          id: 'tkt-seed-002',
          nomorTiket: 'TKT-20260923-002',
          conversationId: 'conv-6281312345678@s.whatsapp.net',
          pelapor: 'H. Mamat Sudrajat',
          nomorKontak: '6281312345678',
          lokasi: 'Jl. Raya Garut - Bayongbong KM 7, Kp. Pasir Kunci, Kec. Bayongbong',
          kecamatan: 'Bayongbong',
          judul: 'Jalan Ambles dan Lubang Sedalam 30cm Rawan Kecelakaan',
          deskripsi: 'Jalan raya ambles karena terkikis air hujan di dekat jembatan kecil, pengendara motor sering jatuh.',
          bidang: 'BINA_MARGA',
          bidangLabel: 'Bina Marga (Jalan & Jembatan)',
          kategori: 'Kerusakan Jalan',
          prioritas: 'KRITIS',
          status: 'DIPROSES',
          langkahPenanganan: 'Tim Reaksi Cepat (TRC) Bina Marga telah meluncur ke lokasi untuk pemasangan rambu darurat dan pengurukan aspal dingin.',
          ringkasanBot: '🏛️ *PURI (Pelayanan Umum & Informasi PUPR Garut)*\n────────────────────────\nBerdasarkan informasi lengkap yang Bapak sampaikan, berikut adalah *Ringkasan Laporan Pengaduan Resmi* yang telah kami catat dalam sistem:\n\n- *Pelapor:* H. Mamat Sudrajat\n- *Lokasi Detail:* Jl. Raya Garut - Bayongbong KM 7, Kp. Pasir Kunci, Kec. Bayongbong\n- *Jenis Permasalahan:* Jalan Ambles dan Lubang Sedalam 30cm Rawan Kecelakaan\n- *Kategori Bidang:* Bidang Bina Marga (Jalan & Jembatan) Dinas PUPR Kabupaten Garut\n- *Tingkat Prioritas:* *KRITIS / TINGGI*\n\n*Langkah Penanganan:*\nLaporan ini telah kami prioritaskan dan segera kami teruskan kepada Tim Reaksi Cepat (TRC) Bina Marga untuk penanganan perbaikan.',
          assignedOperator: 'TRC Bina Marga (Pak Dedi)',
          catatanPetugas: 'Pemasangan rambu barikade selesai pukul 11:30. Bahan aspal siap gelar sore hari.',
          createdAt: new Date(Date.now() - 3600 * 1000 * 3).toISOString(),
          updatedAt: new Date(Date.now() - 3600 * 1000 * 1).toISOString(),
          source: 'WHATSAPP_BOT'
        },
        {
          id: 'tkt-seed-003',
          nomorTiket: 'TKT-20260923-003',
          conversationId: 'conv-6285223344556@s.whatsapp.net',
          pelapor: 'Ibu Nenden Kurniasih',
          nomorKontak: '6285223344556',
          lokasi: 'Perumahan Puri Cempaka Blok C4, Desa Cempaka, Kec. Samarang',
          kecamatan: 'Samarang',
          judul: 'Drainase Lingkungan Tersumbat dan Meluap Saat Hujan',
          deskripsi: 'Gorong-gorong saluran drainase di depan perumahan tertutup endapan lumpur pekat dan sampah warga.',
          bidang: 'AMPL',
          bidangLabel: 'Air Minum & Penyehatan Lingkungan (AMPL)',
          kategori: 'Drainase Tersumbat',
          prioritas: 'TINGGI',
          status: 'PENDING',
          langkahPenanganan: 'Laporan dijadwalkan untuk peninjauan pembersihan endapan bersama UPT AMPL Wilayah Samarang.',
          ringkasanBot: '🏛️ *PURI (Pelayanan Umum & Informasi PUPR Garut)*\n────────────────────────\nBerdasarkan informasi yang Ibu sampaikan, berikut adalah *Ringkasan Laporan Pengaduan Resmi* yang telah kami catat dalam sistem:\n\n- *Pelapor:* Ibu Nenden Kurniasih\n- *Lokasi Detail:* Perumahan Puri Cempaka Blok C4, Desa Cempaka, Kec. Samarang\n- *Jenis Permasalahan:* Drainase Lingkungan Tersumbat dan Meluap Saat Hujan\n- *Kategori Bidang:* Bidang AMPL / Sanitasi Dinas PUPR Kabupaten Garut\n- *Tingkat Prioritas:* *TINGGI*',
          assignedOperator: 'UPT AMPL Samarang',
          catatanPetugas: 'Menunggu konfirmasi jadwal alat pembersih saluran.',
          createdAt: new Date(Date.now() - 3600 * 1000 * 5).toISOString(),
          updatedAt: new Date(Date.now() - 3600 * 1000 * 5).toISOString(),
          source: 'WHATSAPP_BOT'
        },
        {
          id: 'tkt-seed-004',
          nomorTiket: 'TKT-20260922-004',
          conversationId: 'conv-6287890123456@s.whatsapp.net',
          pelapor: 'Kang Asep Kusnadi',
          nomorKontak: '6287890123456',
          lokasi: 'Saluran Irigasi Blok Cikancana, Desa Sukamukti, Kec. Banyuresmi',
          kecamatan: 'Banyuresmi',
          judul: 'Tanggul Saluran Irigasi Jebol Sepanjang 5 Meter Menggenangi Sawah',
          deskripsi: 'Dinding tanggul saluran irigasi sekunder runtuh, debit air meluap dan merendam sawah siap panen.',
          bidang: 'SDA',
          bidangLabel: 'Sumber Daya Air (SDA)',
          kategori: 'Saluran Irigasi',
          prioritas: 'KRITIS',
          status: 'SELESAI',
          langkahPenanganan: 'Pemasangan bronjong kawat dan karung pasir darurat telah selesai dikerjakan bersama warga dan kelompok P3A.',
          ringkasanBot: '🏛️ *PURI (Pelayanan Umum & Informasi PUPR Garut)*\n────────────────────────\nBerdasarkan informasi lengkap yang disampaikan, berikut adalah *Ringkasan Laporan Pengaduan Resmi* yang telah kami catat dalam sistem:\n\n- *Pelapor:* Kang Asep Kusnadi\n- *Lokasi Detail:* Saluran Irigasi Blok Cikancana, Desa Sukamukti, Kec. Banyuresmi\n- *Jenis Permasalahan:* Tanggul Saluran Irigasi Jebol Sepanjang 5 Meter Menggenangi Sawah\n- *Kategori Bidang:* Bidang Sumber Daya Air (SDA) Dinas PUPR Kabupaten Garut\n- *Tingkat Prioritas:* *KRITIS*',
          assignedOperator: 'Tim OP Irigasi SDA (Pak Yudi)',
          catatanPetugas: 'Penanganan tanggul darurat dengan 150 karung pasir dan bronjong tuntas. Aliran air kembali normal.',
          createdAt: new Date(Date.now() - 3600 * 1000 * 24).toISOString(),
          updatedAt: new Date(Date.now() - 3600 * 1000 * 8).toISOString(),
          source: 'WHATSAPP_BOT'
        }
      ];

      for (const item of sampleSeed) {
        currentComplaints.push(item);
      }
      this.writeComplaints(currentComplaints);
      console.log(`[ComplaintService] Berhasil menyemai data awal (${currentComplaints.length} tiket).`);
    }
  }
}

module.exports = new ComplaintService();
