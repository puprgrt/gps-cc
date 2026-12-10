/**
 * ============================================================================
 * OPERATOR RELAY SERVICE (ALERT PIC BIDANG & FORWARD BALASAN KE PELAPOR)
 * Dinas Pekerjaan Umum dan Penataan Ruang (PUPR) Kabupaten Garut
 * ============================================================================
 *
 * Fitur:
 * 1. Mendeteksi pesan warga yang mengirim "OPERATOR/Operator/operator" atau
 *    mengandung kata "operator" / permintaan operator manusia.
 * 2. Menentukan Bidang PUPR tujuan secara otomatis dari isi pesan / konteks
 *    percakapan, lalu mengirim Alert & Pesan ke WhatsApp PIC Bidang terkait.
 * 3. Mencatat pelapor/pengirim terakhir yang tersambung ke masing-masing PIC
 *    secara persisten (file JSON) agar aman bila server restart.
 * 4. Saat PIC Bidang membalas lewat WhatsApp (teks / foto / dokumen), otomatis
 *    mem-forward balasan tersebut ke pelapor/pengirim terakhir yang tersambung.
 */

const fs = require('fs');
const path = require('path');
const { SESSION_PATH } = require('../config/baileys');

const DEFAULT_SESSIONS_FILE = path.join(__dirname, '../data/operator_relay_sessions.json');
const DEFAULT_AUTH_DIR = path.resolve(process.cwd(), SESSION_PATH || 'baileys_auth_garut');
const SESSION_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours

const BIDANG_FALLBACK_NAMES = {
  BINA_MARGA: 'Bidang Bina Marga (Jalan & Jembatan)',
  SDA: 'Bidang Sumber Daya Air (SDA)',
  BANGUNAN_GEDUNG: 'Bidang Bangunan Gedung (PBG, SLF & BGN)',
  PENATAAN_RUANG: 'Bidang Penataan Ruang (KRK & PKKPR)',
  AMPL: 'Bidang Air Minum & Penyehatan Lingkungan (AMPL)',
  JASA_KONSTRUKSI: 'Bidang Jasa Konstruksi (Jakon)',
  SEKRETARIAT: 'Sekretariat / Subbagian Umum & Kepegawaian',
};

function normalizePhoneDigits(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const withoutHost = raw.split('@')[0];
  let digits = withoutHost.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  } else if (digits.startsWith('8')) {
    digits = '62' + digits;
  }
  return digits;
}

function toStandardWaJid(phoneOrJid) {
  if (!phoneOrJid || typeof phoneOrJid !== 'string') return '';
  const trimmed = phoneOrJid.trim();
  if (trimmed.includes('@')) {
    return trimmed;
  }
  const digits = normalizePhoneDigits(trimmed);
  return digits.length >= 8 ? `${digits}@s.whatsapp.net` : '';
}

function readLidReversePhone(lidDigits, authDir = DEFAULT_AUTH_DIR) {
  if (!lidDigits) return '';
  try {
    const cleanLid = String(lidDigits).split('@')[0].replace(/\D/g, '');
    if (!cleanLid) return '';
    const filePath = path.join(authDir, `lid-mapping-${cleanLid}_reverse.json`);
    if (!fs.existsSync(filePath)) return '';
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (typeof parsed === 'string') {
      return normalizePhoneDigits(parsed);
    }
    if (parsed && typeof parsed === 'object') {
      return normalizePhoneDigits(parsed.pn || parsed.phone || parsed.jid || '');
    }
  } catch {
    // Ignore unreadable lid mapping file
  }
  return '';
}

function collectCandidatePhones({ senderJid = '', cleanPhone = '', msgKey = null, authDir = DEFAULT_AUTH_DIR } = {}) {
  const candidates = new Set();

  const tryAdd = (val) => {
    const norm = normalizePhoneDigits(val);
    if (norm && norm.length >= 8) candidates.add(norm);
  };

  if (msgKey) {
    if (msgKey.senderPn) tryAdd(msgKey.senderPn);
    if (msgKey.remoteJidAlt) tryAdd(msgKey.remoteJidAlt);
    if (msgKey.participantPn) tryAdd(msgKey.participantPn);
  }

  if (senderJid && !senderJid.endsWith('@lid')) {
    tryAdd(senderJid);
  } else if (senderJid && senderJid.endsWith('@lid')) {
    const lidDigits = senderJid.split('@')[0];
    const mapped = readLidReversePhone(lidDigits, authDir);
    if (mapped) candidates.add(mapped);
  }

  if (cleanPhone) {
    const cleanNoPlus = String(cleanPhone).replace(/^\+/, '');
    if (cleanNoPlus.endsWith('@lid')) {
      const mapped = readLidReversePhone(cleanNoPlus.split('@')[0], authDir);
      if (mapped) candidates.add(mapped);
    } else if (!senderJid || !senderJid.endsWith('@lid') || cleanNoPlus.startsWith('62') || cleanNoPlus.startsWith('08')) {
      tryAdd(cleanNoPlus);
    }
  }

  return Array.from(candidates);
}

function isOperatorRequestMessage(text) {
  if (!text || typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();

  // Match "OPERATOR", "Operator", "operator", or any message containing the word "operator"
  if (/\boperator\b/i.test(trimmed)) {
    return true;
  }

  const exactEscalateCommands = new Set([
    'admin',
    'petugas',
    'staf',
    'manusia',
    'cs',
    'bantuan langsung',
    'hubungi petugas',
    'hubungi admin',
    'minta admin',
  ]);

  if (exactEscalateCommands.has(lower)) {
    return true;
  }

  return /\b(hubungi|minta|sambungkan|terhubung|bicara|chat|komunikasi)\s+(?:ke|dengan)?\s*(admin|petugas|staf|cs|manusia)\b/i.test(
    lower
  );
}

function isCloseRelayCommand(text) {
  if (!text || typeof text !== 'string') return false;
  return /^(?:SELESAI\s*OPERATOR|TUTUP\s*OPERATOR|AKHIRI\s*OPERATOR|PUTUS\s*OPERATOR|AKHIRI\s*SESI)$/i.test(
    text.trim()
  );
}

function isStatusRelayCommand(text) {
  if (!text || typeof text !== 'string') return false;
  return /^(?:CEK\s*PELAPOR|STATUS\s*OPERATOR|INFO\s*PELAPOR)$/i.test(text.trim());
}

function detectTargetBidangForOperatorMessage(text = '', conversationBidang = null) {
  const s = String(text || '');

  if (/\b(jalan|jembatan|aspal|berlubang|trotoar|rumija|bina\s*marga|gorong|ambles)\b/i.test(s)) {
    return 'BINA_MARGA';
  }
  if (/\b(irigasi|sungai|banjir|tanggul|drainase|bendungan|peil\s*banjir|sda|sumber\s*daya\s*air|selokan|longsor)\b/i.test(s)) {
    return 'SDA';
  }
  if (/\b(pbg|imb|slf|gedung|bangunan|renovasi|siteplan|penilik|bangunan\s*gedung)\b/i.test(s)) {
    return 'BANGUNAN_GEDUNG';
  }
  if (/\b(krk|pkkpr|tata\s*ruang|penataan\s*ruang|zonasi|rtrw|pelipur|sempadan)\b/i.test(s)) {
    return 'PENATAAN_RUANG';
  }
  if (/\b(air\s*minum|air\s*bersih|spam|pdam|sanitasi|septic\s*tank|septictank|limbah|ipal|ampl)\b/i.test(s)) {
    return 'AMPL';
  }
  if (/\b(jakon|jasa\s*konstruksi|bujk|kontraktor|tender|tukang|konstruksi)\b/i.test(s)) {
    return 'JASA_KONSTRUKSI';
  }
  if (/\b(sekretariat|ppid|surat|umum|kepegawaian)\b/i.test(s)) {
    return 'SEKRETARIAT';
  }

  if (conversationBidang && BIDANG_FALLBACK_NAMES[String(conversationBidang).toUpperCase()]) {
    return String(conversationBidang).toUpperCase();
  }

  return 'SEKRETARIAT';
}

function resolveActiveContactForBidang(settings, preferredBidang) {
  const contacts = settings?.contacts || {};
  const orderedKeys = [preferredBidang, 'SEKRETARIAT', ...Object.keys(contacts)];

  for (const key of orderedKeys) {
    const contact = contacts[key];
    if (contact && contact.isActive !== false) {
      const digits = normalizePhoneDigits(contact.nomorWa);
      if (digits.length >= 8) {
        return {
          bidang: key,
          contact,
          picPhone: digits,
          picJid: `${digits}@s.whatsapp.net`,
        };
      }
    }
  }
  return null;
}

class OperatorRelayService {
  constructor(options = {}) {
    this.sessionsFilePath = options.sessionsFilePath || DEFAULT_SESSIONS_FILE;
    this.authDir = options.authDir || DEFAULT_AUTH_DIR;
    this.sessionsByPic = new Map();
    this.loaded = false;
  }

  ensureLoaded() {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const dir = path.dirname(this.sessionsFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      if (fs.existsSync(this.sessionsFilePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.sessionsFilePath, 'utf8'));
        if (parsed && typeof parsed === 'object' && parsed.activeByPic) {
          for (const [picPhone, session] of Object.entries(parsed.activeByPic)) {
            if (picPhone && session) {
              this.sessionsByPic.set(picPhone, session);
            }
          }
        }
      }
    } catch (err) {
      console.warn('[OperatorRelayService] Gagal membaca sesi operator relay:', err.message);
    }
  }

  persist() {
    try {
      const dir = path.dirname(this.sessionsFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const activeByPic = {};
      for (const [picPhone, session] of this.sessionsByPic.entries()) {
        activeByPic[picPhone] = session;
      }
      fs.writeFileSync(
        this.sessionsFilePath,
        JSON.stringify({ activeByPic, updatedAt: new Date().toISOString() }, null, 2),
        'utf8'
      );
    } catch (err) {
      console.warn('[OperatorRelayService] Gagal menyimpan sesi operator relay:', err.message);
    }
  }

  findPicBidangBySender({ senderJid = '', cleanPhone = '', msgKey = null, settings = null } = {}) {
    const contacts = settings?.contacts || {};
    const candidates = collectCandidatePhones({
      senderJid,
      cleanPhone,
      msgKey,
      authDir: this.authDir,
    });

    if (candidates.length === 0) return null;

    for (const [bidangKey, contact] of Object.entries(contacts)) {
      const contactPhone = normalizePhoneDigits(contact?.nomorWa || '');
      if (!contactPhone) continue;
      if (candidates.includes(contactPhone)) {
        return {
          bidang: bidangKey,
          contact,
          normalizedPicPhone: contactPhone,
        };
      }
    }

    return null;
  }

  registerConnectedSession({
    picPhone,
    bidang,
    namaBidang,
    picName,
    citizenJid,
    citizenConvId,
    citizenPhone,
    citizenName,
    lastMessageText = '',
    ticketNumber = null,
    source = 'OPERATOR_REQUEST',
  }) {
    this.ensureLoaded();
    const normalizedPic = normalizePhoneDigits(picPhone);
    const resolvedCitizenJid = toStandardWaJid(citizenJid || citizenPhone);
    if (!normalizedPic || !resolvedCitizenJid) return null;

    const nowIso = new Date().toISOString();
    const session = {
      picPhone: normalizedPic,
      bidang: bidang || 'SEKRETARIAT',
      namaBidang: namaBidang || BIDANG_FALLBACK_NAMES[bidang] || 'Sekretariat',
      picName: picName || 'PIC Bidang PUPR',
      citizenJid: resolvedCitizenJid,
      citizenConvId: citizenConvId || `conv-${resolvedCitizenJid}`,
      citizenPhone: normalizePhoneDigits(citizenPhone || resolvedCitizenJid) || resolvedCitizenJid.split('@')[0],
      citizenName: citizenName || 'Warga Garut',
      lastMessageText: String(lastMessageText || '').slice(0, 500),
      ticketNumber: ticketNumber || null,
      source,
      status: 'ACTIVE',
      alertStatus: 'WAITING',
      connectedAt: nowIso,
      lastActivityAt: nowIso,
    };

    this.sessionsByPic.set(normalizedPic, session);
    this.persist();
    return session;
  }

  getActiveSessionForPic(picPhone) {
    this.ensureLoaded();
    const normalizedPic = normalizePhoneDigits(picPhone);
    if (!normalizedPic) return null;

    const session = this.sessionsByPic.get(normalizedPic);
    if (!session || session.status !== 'ACTIVE') return null;

    const lastMs = new Date(session.lastActivityAt || session.connectedAt || 0).getTime();
    if (Date.now() - lastMs > SESSION_TTL_MS) {
      session.status = 'EXPIRED';
      this.sessionsByPic.set(normalizedPic, session);
      this.persist();
      return null;
    }

    return session;
  }

  listActiveAlertsForBidang(bidang) {
    this.ensureLoaded();
    const targetBidang = bidang ? String(bidang).toUpperCase() : null;
    let dirty = false;
    const now = Date.now();
    const alerts = [];

    for (const [picPhone, session] of this.sessionsByPic.entries()) {
      if (!session || session.status !== 'ACTIVE') continue;
      const lastMs = new Date(session.lastActivityAt || session.connectedAt || 0).getTime();
      if (now - lastMs > SESSION_TTL_MS) {
        session.status = 'EXPIRED';
        this.sessionsByPic.set(picPhone, session);
        dirty = true;
        continue;
      }
      if (targetBidang && String(session.bidang || '').toUpperCase() !== targetBidang) {
        continue;
      }
      alerts.push({
        ...session,
        alertStatus: session.alertStatus || 'WAITING',
      });
    }

    if (dirty) {
      this.persist();
    }

    return alerts.sort((a, b) => {
      const aTime = new Date(a.lastActivityAt || a.connectedAt || 0).getTime();
      const bTime = new Date(b.lastActivityAt || b.connectedAt || 0).getTime();
      return bTime - aTime;
    });
  }

  markSessionRespondedByWeb({ bidang, citizenConvId, operatorName }) {
    this.ensureLoaded();
    const targetBidang = bidang ? String(bidang).toUpperCase() : null;
    let updated = null;
    const nowIso = new Date().toISOString();

    for (const [picPhone, session] of this.sessionsByPic.entries()) {
      if (!session || session.status !== 'ACTIVE') continue;
      if (targetBidang && String(session.bidang || '').toUpperCase() !== targetBidang) continue;
      if (citizenConvId && session.citizenConvId !== citizenConvId) continue;

      session.alertStatus = 'RESPONDED';
      session.lastActivityAt = nowIso;
      session.lastRespondedVia = 'web';
      session.lastRespondedBy = operatorName || session.picName;
      this.sessionsByPic.set(picPhone, session);
      updated = session;
    }

    if (updated) {
      this.persist();
    }
    return updated;
  }

  touchSession(picPhone) {
    const session = this.getActiveSessionForPic(picPhone);
    if (!session) return null;
    session.alertStatus = 'RESPONDED';
    session.lastRespondedVia = 'whatsapp';
    session.lastActivityAt = new Date().toISOString();
    this.sessionsByPic.set(session.picPhone, session);
    this.persist();
    return session;
  }

  closeSessionForPic(picPhone) {
    this.ensureLoaded();
    const normalizedPic = normalizePhoneDigits(picPhone);
    if (!normalizedPic) return null;
    const session = this.sessionsByPic.get(normalizedPic);
    if (!session) return null;
    session.status = 'CLOSED';
    session.closedAt = new Date().toISOString();
    this.sessionsByPic.set(normalizedPic, session);
    this.persist();
    return session;
  }

  formatPicAlertMessage({ contact, bidang, pushName, cleanPhone, text, recentContextLines = [] }) {
    const waktuWib = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
    const contextBlock =
      recentContextLines.length > 0
        ? `\n📜 *Riwayat Pesan Terakhir Pengadu:*\n${recentContextLines.map((l) => `• ${l}`).join('\n')}\n`
        : '';

    return (
      `🔔 *PEMBERITAHUAN KOMUNIKASI PIC BIDANG — DINAS PUPR KAB. GARUT*\n` +
      `────────────────────────\n` +
      `Yth. *${contact.namaPejabat || 'PIC Bidang'}* (${contact.namaBidang || bidang}),\n\n` +
      `Terdapat *pengadu / pengirim* yang membutuhkan komunikasi langsung dengan *PIC Bidang*:\n` +
      `👤 *Pengadu / Pengirim:* ${pushName || 'Warga Garut'}\n` +
      `📱 *Kontak / ID WA:* ${cleanPhone}\n` +
      `🏢 *Bidang Tujuan:* ${contact.namaBidang || bidang}\n` +
      `🕐 *Waktu:* ${waktuWib} WIB\n\n` +
      `📩 *Pesan Pengadu:*\n"${text}"\n` +
      contextBlock +
      `────────────────────────\n` +
      `💬 *Cara Menanggapi:*\n` +
      `1️⃣ *Balas langsung di WhatsApp ini* (teks, foto, atau dokumen) — pesan otomatis diteruskan ke *${pushName || 'Pengadu'}*.\n` +
      `2️⃣ Atau balas langsung melalui *Ruang Chat Akun Bidang* di Portal Web GPS-CC.\n` +
      `ℹ️ Ketik *SELESAI OPERATOR* di WA jika komunikasi telah selesai.`
    );
  }

  formatCitizenForwardFromPic({ session, text, hasMedia = false }) {
    const header =
      `🏛️ *BALASAN OPERATOR ${String(session.namaBidang || session.bidang).toUpperCase()}*\n` +
      `────────────────────────\n` +
      `👤 *${session.picName}*\n\n`;

    if (hasMedia && (!text || text === '[Gambar]' || text === '[Dokumen]')) {
      return `${header}Lampiran informasi/tindak lanjut dari petugas bidang terlampir.`;
    }
    return `${header}${text || ''}`;
  }
}

const instance = new OperatorRelayService();

module.exports = instance;
module.exports.OperatorRelayService = OperatorRelayService;
module.exports.normalizePhoneDigits = normalizePhoneDigits;
module.exports.toStandardWaJid = toStandardWaJid;
module.exports.readLidReversePhone = readLidReversePhone;
module.exports.collectCandidatePhones = collectCandidatePhones;
module.exports.isOperatorRequestMessage = isOperatorRequestMessage;
module.exports.isCloseRelayCommand = isCloseRelayCommand;
module.exports.isStatusRelayCommand = isStatusRelayCommand;
module.exports.detectTargetBidangForOperatorMessage = detectTargetBidangForOperatorMessage;
module.exports.resolveActiveContactForBidang = resolveActiveContactForBidang;
