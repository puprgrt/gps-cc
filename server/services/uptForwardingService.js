/**
 * ============================================================================
 * UPT FORWARDING SERVICE (DISPOSISI OTOMATIS KE PIC UPT KECAMATAN GARUT)
 * Dinas Pekerjaan Umum dan Penataan Ruang (PUPR) Kabupaten Garut
 * ============================================================================
 *
 * Meneruskan pelaporan/pengaduan infrastruktur (khususnya Bidang Bina Marga,
 * Sumber Daya Air / SDA, dan AMPL) ke PIC UPT Kecamatan tempat kejadian,
 * berdampingan dengan forwarding ke PIC Bidang terkait.
 */

const fs = require('fs');
const path = require('path');
const supabaseService = require('./supabaseService');
const {
  UPT_KECAMATAN_LIST,
  DEFAULT_UPT_TARGET_BIDANGS,
  findUptByKecamatanOrLocation,
} = require('./uptCatalog');
const followUpFormatService = require('./followUpFormatService');

const LOCAL_UPT_FILE_PATH = path.join(__dirname, '../data/upt_forwarding_settings.json');
const SUPABASE_SETTINGS_ROW_ID = 'upt_global';

function normalizeWaNumber(raw) {
  let clean = String(raw || '').replace(/\D/g, '');
  if (clean.startsWith('0')) {
    clean = `62${clean.substring(1)}`;
  } else if (clean.startsWith('8')) {
    clean = `62${clean}`;
  }
  return clean;
}

class UptForwardingService {
  constructor() {
    this.memoryCache = null;
    this.whatsappClient = null;
    this.ensureFileExists();
  }

  setWhatsAppClient(client) {
    this.whatsappClient = client;
  }

  getDefaultContactsMap() {
    const contacts = {};
    for (const meta of UPT_KECAMATAN_LIST) {
      contacts[meta.uptId] = {
        uptId: meta.uptId,
        kecamatan: meta.kecamatan,
        namaUpt: meta.namaUpt,
        email: meta.defaultEmail,
        nomorWa: '',
        namaPejabat: `PIC ${meta.namaUpt}`,
        jabatan: `Koordinator UPT PUPR Kec. ${meta.kecamatan}`,
        isActive: true,
        autoForwardBidangs: [...DEFAULT_UPT_TARGET_BIDANGS],
        totalForwardedCount: 0,
        lastForwardedAt: null,
      };
    }
    return contacts;
  }

  getDefaultSettings() {
    return {
      isEnabled: true,
      targetBidangs: [...DEFAULT_UPT_TARGET_BIDANGS],
      contacts: this.getDefaultContactsMap(),
      history: [],
      updatedAt: new Date().toISOString(),
      updatedBy: 'System Default',
    };
  }

  mergeWithCatalog(rawSettings) {
    const base = this.getDefaultSettings();
    const incoming = rawSettings && typeof rawSettings === 'object' ? rawSettings : {};
    const mergedContacts = { ...base.contacts };
    const incomingContacts = incoming.contacts && typeof incoming.contacts === 'object' ? incoming.contacts : {};

    for (const meta of UPT_KECAMATAN_LIST) {
      const prev = incomingContacts[meta.uptId];
      if (prev && typeof prev === 'object') {
        mergedContacts[meta.uptId] = {
          ...base.contacts[meta.uptId],
          ...prev,
          uptId: meta.uptId,
          kecamatan: meta.kecamatan,
          namaUpt: prev.namaUpt || meta.namaUpt,
          email: (prev.email || meta.defaultEmail).trim().toLowerCase(),
          autoForwardBidangs:
            Array.isArray(prev.autoForwardBidangs) && prev.autoForwardBidangs.length > 0
              ? prev.autoForwardBidangs
              : [...DEFAULT_UPT_TARGET_BIDANGS],
        };
      }
    }

    return {
      isEnabled: incoming.isEnabled !== undefined ? Boolean(incoming.isEnabled) : base.isEnabled,
      targetBidangs:
        Array.isArray(incoming.targetBidangs) && incoming.targetBidangs.length > 0
          ? incoming.targetBidangs
          : base.targetBidangs,
      contacts: mergedContacts,
      history: Array.isArray(incoming.history) ? incoming.history.slice(0, 150) : [],
      updatedAt: incoming.updatedAt || base.updatedAt,
      updatedBy: incoming.updatedBy || base.updatedBy,
    };
  }

  ensureFileExists() {
    try {
      const dir = path.dirname(LOCAL_UPT_FILE_PATH);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      if (!fs.existsSync(LOCAL_UPT_FILE_PATH)) {
        fs.writeFileSync(
          LOCAL_UPT_FILE_PATH,
          JSON.stringify(this.getDefaultSettings(), null, 2),
          'utf8'
        );
      }
    } catch (e) {
      console.warn('[UptForwardingService] Gagal memeriksa file lokal UPT:', e.message);
    }
  }

  readLocalSettings() {
    try {
      this.ensureFileExists();
      if (fs.existsSync(LOCAL_UPT_FILE_PATH)) {
        const raw = fs.readFileSync(LOCAL_UPT_FILE_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        const merged = this.mergeWithCatalog(parsed);
        this.memoryCache = merged;
        return merged;
      }
    } catch (e) {
      console.warn('[UptForwardingService] Gagal membaca pengaturan lokal UPT:', e.message);
    }
    return this.memoryCache || this.getDefaultSettings();
  }

  writeLocalSettings(data) {
    try {
      const dir = path.dirname(LOCAL_UPT_FILE_PATH);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(LOCAL_UPT_FILE_PATH, JSON.stringify(data, null, 2), 'utf8');
      this.memoryCache = data;
      return true;
    } catch (e) {
      console.warn('[UptForwardingService] Gagal menyimpan pengaturan lokal UPT:', e.message);
      return false;
    }
  }

  async getSettings() {
    if (this.memoryCache) {
      return this.memoryCache;
    }

    if (supabaseService && supabaseService.supabase) {
      try {
        const { data, error } = await supabaseService.supabase
          .from('wa_bidang_forwarding_settings')
          .select('settings_data')
          .eq('id', SUPABASE_SETTINGS_ROW_ID)
          .maybeSingle();

        if (!error && data && data.settings_data) {
          const merged = this.mergeWithCatalog(data.settings_data);
          this.writeLocalSettings(merged);
          return merged;
        }
      } catch {
        // Fallback ke file JSON lokal
      }
    }

    return this.readLocalSettings();
  }

  async saveSettings(newSettings, updatedBy = 'Admin Command Center') {
    const merged = this.mergeWithCatalog({
      ...newSettings,
      updatedAt: new Date().toISOString(),
      updatedBy,
    });

    this.writeLocalSettings(merged);

    if (supabaseService && supabaseService.supabase) {
      try {
        await supabaseService.supabase
          .from('wa_bidang_forwarding_settings')
          .upsert(
            {
              id: SUPABASE_SETTINGS_ROW_ID,
              settings_data: merged,
              updated_at: merged.updatedAt,
            },
            { onConflict: 'id' }
          );
      } catch (e) {
        console.warn('[UptForwardingService] Supabase sync warning (data tersimpan lokal):', e.message);
      }
    }

    return merged;
  }

  resolveUptContact(settings, input = {}) {
    if (input.targetUptId && settings.contacts[input.targetUptId]) {
      return settings.contacts[input.targetUptId];
    }
    const meta = findUptByKecamatanOrLocation(
      input.kecamatan,
      input.lokasi,
      `${input.judul || ''} ${input.deskripsi || ''}`
    );
    if (!meta) return null;
    return settings.contacts[meta.uptId] || null;
  }

  formatUptForwardMessage(input, uptContact, reportContext = null) {
    const ticketNo = input.ticketNumber || `TKT-${Date.now().toString().slice(-6)}`;
    const prioritas = input.prioritas || 'NORMAL';
    const rawReportText = (reportContext && reportContext.rawReportText) || input.rawReportText || '';
    const extraRawBlock =
      rawReportText && rawReportText.trim() !== String(input.deskripsi || '').trim()
        ? `\n\n📄 *Kutipan Asli Laporan Warga:*\n"${rawReportText.trim().slice(0, 700)}"`
        : '';
    const attachCount = reportContext?.attachments?.length || 0;
    const attachLine = attachCount > 0 ? `\n📎 *Lampiran Pelapor:* ${attachCount} berkas ikut diteruskan.` : '';

    const formatBlock = followUpFormatService.buildFormatInstructionBlock({
      ticketNumber: ticketNo,
      unitPelapor: uptContact.namaUpt,
      petugas: uptContact.namaPejabat || uptContact.namaUpt,
      lokasi: `${input.lokasi || '-'}, Kec. ${uptContact.kecamatan}`,
      recipientRole: 'UPT',
    });

    return (
      `🏛️ *DISPOSISI PENGADUAN UPT KECAMATAN — DINAS PUPR GARUT*\n` +
      `────────────────────────\n` +
      `Yth. *${uptContact.namaPejabat || uptContact.namaUpt}* (${uptContact.namaUpt}),\n` +
      `Berikut laporan/pengaduan wilayah Kecamatan *${uptContact.kecamatan}* yang diteruskan bersamaan dengan *Bidang ${input.bidang}*:\n\n` +
      `📋 *No. Tiket:* ${ticketNo}\n` +
      `🚨 *Prioritas:* ${prioritas}\n` +
      `🏢 *Bidang Terkait:* ${input.bidang}\n` +
      `👤 *Pelapor:* ${input.pelaporName || 'Warga Garut'} (${input.pelaporPhone || '-'})\n` +
      `📍 *Lokasi:* ${input.lokasi || '-'}, Kec. *${uptContact.kecamatan}*\n` +
      `📝 *Ringkasan Masalah:*\n"${input.deskripsi || input.judul || '-'}"${extraRawBlock}${attachLine}\n\n` +
      `💡 *Rekomendasi Tindak Lanjut:*\n${input.langkahPenanganan || 'Mohon koordinasi lapangan bersama Bidang teknis terkait dan laporkan progres di Portal Dashboard UPT.'}\n` +
      `────────────────────────\n` +
      `${formatBlock}\n\n` +
      `────────────────────────\n` +
      `_Akses Portal Dashboard UPT: login menggunakan akun *${uptContact.email}* (menu Pelaporan Lapangan)._`
    );
  }

  async dispatchForwardToUpt(input, whatsappClient = null, reportContext = null) {
    const settings = await this.getSettings();
    if (!settings.isEnabled) {
      return {
        success: false,
        skipped: true,
        reason: 'upt_forwarding_disabled',
        error: 'Forwarding otomatis ke PIC UPT Kecamatan sedang dinonaktifkan.',
      };
    }

    const uptContact = this.resolveUptContact(settings, input);
    if (!uptContact) {
      return {
        success: false,
        skipped: true,
        reason: 'kecamatan_not_matched',
        error: 'Kecamatan kejadian belum terpetakan ke daftar 42 UPT Garut.',
      };
    }

    const normalizedBidang = String(input.bidang || 'SEKRETARIAT').toUpperCase();
    const allowedBidangs =
      Array.isArray(uptContact.autoForwardBidangs) && uptContact.autoForwardBidangs.length > 0
        ? uptContact.autoForwardBidangs
        : settings.targetBidangs || DEFAULT_UPT_TARGET_BIDANGS;

    if (!input.isUptTest && !allowedBidangs.includes(normalizedBidang)) {
      return {
        success: false,
        skipped: true,
        uptId: uptContact.uptId,
        kecamatan: uptContact.kecamatan,
        reason: 'bidang_not_targeted',
        error: `Bidang ${normalizedBidang} tidak termasuk cakupan auto-forward UPT ini.`,
      };
    }

    if (!uptContact.isActive) {
      return {
        success: false,
        skipped: true,
        uptId: uptContact.uptId,
        kecamatan: uptContact.kecamatan,
        reason: 'upt_inactive',
        error: `PIC ${uptContact.namaUpt} sedang dalam status nonaktif.`,
      };
    }

    const cleanWa = normalizeWaNumber(input.targetUptNomorWa || uptContact.nomorWa);
    if (!cleanWa || cleanWa.length < 9) {
      return {
        success: false,
        skipped: true,
        uptId: uptContact.uptId,
        kecamatan: uptContact.kecamatan,
        reason: 'nomor_wa_belum_diisi',
        error: `Nomor WhatsApp PIC ${uptContact.namaUpt} belum diisi di pengaturan Admin.`,
      };
    }

    const formattedMessage = this.formatUptForwardMessage(input, uptContact, reportContext);
    const targetJid = `${cleanWa}@s.whatsapp.net`;
    const activeClient = whatsappClient || this.whatsappClient;

    let messageId = `fwd-upt-${Date.now()}`;
    let isSuccess = false;
    let errorMessage = null;

    try {
      if (activeClient && typeof activeClient.sendMessageReliable === 'function') {
        const sent = await activeClient.sendMessageReliable(targetJid, { text: formattedMessage });
        messageId = sent?.key?.id || messageId;
        isSuccess = true;
        if (typeof activeClient.addLog === 'function') {
          activeClient.addLog(
            'FORWARD_UPT_DISPATCH',
            `Disposisi ${input.type || 'PENGADUAN'} [${input.ticketNumber || 'TKT'}] diteruskan ke ${uptContact.namaUpt} (${cleanWa})`
          );
        }
      } else {
        const BAILEYS_URL = (process.env.BAILEYS_API_URL || 'http://localhost:3001').replace(/\/$/, '');
        const BAILEYS_API_KEY = String(
          process.env.BAILEYS_API_KEY || 'pupr-garut-baileys-key-2026'
        )
          .replace(/^["']|["']$/g, '')
          .trim();

        const res = await fetch(`${BAILEYS_URL}/api/send-message`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-baileys-api-key': BAILEYS_API_KEY,
          },
          body: JSON.stringify({
            to: cleanWa,
            text: formattedMessage,
            sender: 'command_center_upt_forwarder',
          }),
        });

        const resData = await res.json().catch(() => ({}));
        if (res.ok) {
          messageId = resData?.saved?.id || resData?.data?.key?.id || messageId;
          isSuccess = true;
        } else {
          errorMessage = resData.error || `Server WhatsApp merespons status ${res.status}`;
        }
      }
    } catch (sendErr) {
      errorMessage = sendErr.message || String(sendErr);
    }

    const historyItem = {
      id: `upt-hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      ticketNumber: input.ticketNumber || '-',
      type: input.type || 'PENGADUAN',
      bidang: normalizedBidang,
      uptId: uptContact.uptId,
      kecamatan: uptContact.kecamatan,
      namaUpt: uptContact.namaUpt,
      targetNomorWa: cleanWa,
      targetName: uptContact.namaPejabat || uptContact.namaUpt,
      pelaporName: input.pelaporName || 'Warga Garut',
      judul: input.judul || '-',
      prioritas: input.prioritas || 'NORMAL',
      dispatchedBy: input.dispatchedBy || 'PURI AI UPT Router',
      status: isSuccess ? 'SUCCESS' : 'FAILED',
      errorMessage: errorMessage || undefined,
      createdAt: new Date().toISOString(),
    };

    if (settings.contacts[uptContact.uptId]) {
      settings.contacts[uptContact.uptId].totalForwardedCount =
        (settings.contacts[uptContact.uptId].totalForwardedCount || 0) + (isSuccess ? 1 : 0);
      settings.contacts[uptContact.uptId].lastForwardedAt = new Date().toISOString();
    }

    if (!Array.isArray(settings.history)) settings.history = [];
    settings.history.unshift(historyItem);
    if (settings.history.length > 150) settings.history = settings.history.slice(0, 150);

    await this.saveSettings(settings, settings.updatedBy || 'PURI AI UPT Router');

    return {
      success: isSuccess,
      messageId,
      uptId: uptContact.uptId,
      kecamatan: uptContact.kecamatan,
      namaUpt: uptContact.namaUpt,
      targetWa: cleanWa,
      targetName: uptContact.namaPejabat || uptContact.namaUpt,
      dispatchedAt: historyItem.createdAt,
      error: errorMessage || undefined,
    };
  }
}

module.exports = new UptForwardingService();
