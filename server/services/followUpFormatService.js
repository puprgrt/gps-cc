/**
 * ============================================================================
 * FOLLOW-UP FORMAT SERVICE (FORMAT BAKU TINDAK LANJUT LAPANGAN UPT & BIDANG)
 * Dinas Pekerjaan Umum dan Penataan Ruang (PUPR) Kabupaten Garut
 * ============================================================================
 *
 * Single source of truth for parsing, formatting, and distributing the
 * standardized WhatsApp follow-up report format so both deterministic parsers
 * and AI Orchestrator reliably recognize field reports from UPT & Tim Bidang.
 */

const spec = require('../../constants/followUpFormatSpec.json');

const TICKET_REGEX = /#?\b((?:TKT|REG|PURI)[-_A-Za-z0-9]+)\b/i;

const FIELD_KEYS_REGEX =
  /^(?:No\.?\s*Tiket|Nomor\s*Tiket|Tiket|Unit\s*Pelapor|Unit|UPT|Bidang|Petugas|Pelaksana|Tim|Status|Tahap|Progres|Progress|Lokasi|Tindakan|Pengerjaan|Penanganan|Hasil|Keterangan|Uraian|Kendala|Catatan|Kebutuhan)\s*:/i;

function normalizeStage(rawStage = '', fallbackText = '') {
  const upper = String(rawStage || '')
    .trim()
    .toUpperCase()
    .replace(/[_-]+/g, ' ');

  for (const [stageKey, meta] of Object.entries(spec.stages)) {
    const aliases = [stageKey, ...(meta.aliases || [])].map((a) => String(a).toUpperCase());
    if (upper && aliases.some((a) => upper === a || upper.includes(a))) {
      return {
        tahap: stageKey,
        label: meta.label,
        ticketStatus: meta.ticketStatus,
        defaultProgress: meta.defaultProgress,
      };
    }
  }

  const combined = `${upper} ${String(fallbackText || '').toUpperCase()}`;
  if (/\b(100\s*%|SELESAI|RAMPUNG|TUNTAS|RESOLVED|DONE|NORMAL\s+KEMBALI)\b/.test(combined)) {
    const meta = spec.stages.SELESAI;
    return {
      tahap: 'SELESAI',
      label: meta.label,
      ticketStatus: meta.ticketStatus,
      defaultProgress: meta.defaultProgress,
    };
  }
  if (/\b(KENDALA|ESKALASI|TERKENDALA|BUTUH\s+ALAT|BUTUH\s+BANTUAN|ALAT\s+BERAT)\b/.test(combined)) {
    const meta = spec.stages.KENDALA;
    return {
      tahap: 'KENDALA',
      label: meta.label,
      ticketStatus: meta.ticketStatus,
      defaultProgress: meta.defaultProgress,
    };
  }
  if (/\b(SURVEI|SURVEY|TINJAU|PENINJAUAN|CEK\s+LOKASI|DIJADWALKAN)\b/.test(combined)) {
    const meta = spec.stages.SURVEI;
    return {
      tahap: 'SURVEI',
      label: meta.label,
      ticketStatus: meta.ticketStatus,
      defaultProgress: meta.defaultProgress,
    };
  }
  if (/\b(DITOLAK|BUKAN\s+KEWENANGAN|TIDAK\s+VALID)\b/.test(combined)) {
    const meta = spec.stages.DITOLAK;
    return {
      tahap: 'DITOLAK',
      label: meta.label,
      ticketStatus: meta.ticketStatus,
      defaultProgress: meta.defaultProgress,
    };
  }

  const def = spec.stages.PENGERJAAN;
  return {
    tahap: 'PENGERJAAN',
    label: def.label,
    ticketStatus: def.ticketStatus,
    defaultProgress: def.defaultProgress,
  };
}

function isFormatRequestMessage(text = '') {
  const trimmed = String(text || '').trim().toUpperCase();
  if (!trimmed) return false;
  return (spec.formatRequestKeywords || []).some((kw) => trimmed === String(kw).toUpperCase());
}

function parseProgressPercent(rawProgress = '', stageInfo) {
  const match = String(rawProgress || '').match(/(\d{1,3})\s*%?/);
  if (match) {
    const num = Number(match[1]);
    if (!Number.isNaN(num)) {
      return Math.max(0, Math.min(100, num));
    }
  }
  return stageInfo?.defaultProgress ?? 50;
}

function extractKeyValueFields(text = '') {
  const lines = String(text || '').split(/\r?\n/);
  const extracted = {};
  let activeKey = null;

  const mapFieldKey = (rawKey) => {
    const k = rawKey.toLowerCase().replace(/\s+/g, ' ').trim();
    if (k.includes('tiket')) return 'ticketNumber';
    if (k === 'unit pelapor' || k === 'unit' || k === 'upt' || k === 'bidang') return 'unitPelapor';
    if (k === 'petugas' || k === 'pelaksana' || k === 'tim') return 'petugas';
    if (k === 'status' || k === 'tahap') return 'statusRaw';
    if (k === 'progres' || k === 'progress') return 'progresRaw';
    if (k === 'lokasi') return 'lokasi';
    if (
      k === 'tindakan' ||
      k === 'pengerjaan' ||
      k === 'penanganan' ||
      k === 'hasil' ||
      k === 'keterangan' ||
      k === 'uraian'
    ) {
      return 'tindakan';
    }
    if (k === 'kendala' || k === 'catatan' || k === 'kebutuhan') return 'kendala';
    return null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      activeKey = null;
      continue;
    }

    const cleanLine = line.replace(/^[*•-]+\s*/, '');
    const match = cleanLine.match(/^([A-Za-z.\s]{2,25}):\s*(.*)$/);
    if (match && FIELD_KEYS_REGEX.test(`${match[1]}:`)) {
      const mapped = mapFieldKey(match[1]);
      if (mapped) {
        const val = match[2].replace(/^\*+|\*+$/g, '').trim();
        extracted[mapped] = val;
        activeKey = mapped;
        continue;
      }
    }

    if (activeKey && (activeKey === 'tindakan' || activeKey === 'kendala')) {
      extracted[activeKey] = [extracted[activeKey], cleanLine].filter(Boolean).join('\n');
    }
  }

  return extracted;
}

function parseFollowUpMessage(text = '', options = {}) {
  const rawText = String(text || '').trim();
  const hasMedia = Boolean(options.hasMedia);
  const senderRole = options.senderRole || null; // 'UPT' | 'BIDANG' | null
  const isVerifiedStaffSender = senderRole === 'UPT' || senderRole === 'BIDANG';

  if (!rawText && !hasMedia) {
    return { isFollowUpCandidate: false, isFormatRequest: false };
  }

  if (isFormatRequestMessage(rawText)) {
    return {
      isFollowUpCandidate: false,
      isFormatRequest: true,
      hasStandardHeader: false,
    };
  }

  const upperLines = rawText.split(/\r?\n/).map((l) => l.trim().toUpperCase());
  const hasStandardHeader = (spec.headerAliases || []).some((alias) =>
    upperLines.some((line) => line.startsWith(String(alias).toUpperCase()))
  );

  const kv = extractKeyValueFields(rawText);
  const ticketInKv = kv.ticketNumber ? kv.ticketNumber.match(TICKET_REGEX)?.[1] || kv.ticketNumber.replace(/^#/, '').trim() : null;
  const ticketInBody = rawText.match(TICKET_REGEX)?.[1] || null;
  const ticketNumber = ticketInKv || ticketInBody || null;

  const isExplicitCommand = /^(?:JAWAB|RESPON|SELESAI|SELESAIKAN|TINDAK\s*LANJUT|BUKTI|UPDATE|LAPORAN\s*LAPANGAN|LAPOR\s*TINDAK\s*LANJUT|HASIL|PENANGANAN)\b/i.test(
    rawText
  );
  const hasActionWords =
    /(?:telah|sudah|selesai|rampung|tuntas|ditangani|diperbaiki|dibersihkan|disurvei|survei|pengerjaan|pengaspalan|penambalan|normal\s+kembali|alat\s+berat|hotmix|kendala|progres)/i.test(
      rawText
    );
  const isJustAskingStatus =
    /^(?:cek|lacak|status|info|tanya|bagaimana)\b/i.test(rawText) &&
    !hasStandardHeader &&
    !isExplicitCommand &&
    !hasMedia;

  if (isJustAskingStatus) {
    return {
      isFollowUpCandidate: false,
      isFormatRequest: false,
      hasStandardHeader: false,
      ticketNumber,
    };
  }

  // Important: when PIC Bidang has an active citizen relay chat and writes a normal message
  // without Format Baku and without a ticket number, let OperatorRelay handle it.
  if (senderRole === 'BIDANG' && !hasStandardHeader && !ticketNumber && !isExplicitCommand) {
    return {
      isFollowUpCandidate: false,
      isFormatRequest: false,
      hasStandardHeader: false,
      ticketNumber: null,
    };
  }

  let isFollowUpCandidate = false;
  if (hasStandardHeader) {
    isFollowUpCandidate = true;
  } else if (senderRole === 'UPT' && (ticketNumber || hasActionWords || hasMedia)) {
    isFollowUpCandidate = true;
  } else if (senderRole === 'BIDANG' && ticketNumber && (isExplicitCommand || hasActionWords || hasMedia)) {
    isFollowUpCandidate = true;
  } else if (!isVerifiedStaffSender && ticketNumber && (isExplicitCommand || hasMedia || hasActionWords || rawText.length > 25)) {
    isFollowUpCandidate = true;
  }

  if (!isFollowUpCandidate) {
    return {
      isFollowUpCandidate: false,
      isFormatRequest: false,
      hasStandardHeader,
      ticketNumber,
    };
  }

  const stageInfo = normalizeStage(kv.statusRaw || '', kv.tindakan || rawText);
  const progresPersen = parseProgressPercent(kv.progresRaw || '', stageInfo);

  let uraianTindakan = (kv.tindakan || '').trim();
  if (!uraianTindakan) {
    let cleaned = rawText
      .replace(/^(?:LAPOR\s*TINDAK\s*LANJUT|FORMAT\s*TINDAK\s*LANJUT|TINDAK\s*LANJUT\s*LAPANGAN|LAPORAN\s*PENGERJAAN|JAWAB|RESPON|SELESAI|SELESAIKAN|TINDAK\s*LANJUT|BUKTI|UPDATE|LAPORAN\s*LAPANGAN|HASIL|PENANGANAN)\s*[:#-]?\s*/i, '')
      .trim();
    if (ticketNumber) {
      cleaned = cleaned
        .replace(new RegExp(`#?${ticketNumber.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\s*[:#-]?\\s*`, 'i'), '')
        .trim();
    }
    uraianTindakan = cleaned;
  }

  if (!uraianTindakan) {
    uraianTindakan = hasMedia
      ? 'Telah dilakukan tindak lanjut lapangan sesuai tahap terkait (foto bukti terlampir).'
      : 'Laporan tindak lanjut lapangan telah dicatat oleh petugas.';
  }

  const kendalaRaw = (kv.kendala || '').trim();
  const kendala = /^(-|tidak ada|nihil|none)$/i.test(kendalaRaw) ? '' : kendalaRaw;

  const needsAiEnrichment =
    isVerifiedStaffSender &&
    !hasStandardHeader &&
    (!kv.statusRaw || !kv.tindakan);

  return {
    isFollowUpCandidate: true,
    isFormatRequest: false,
    hasStandardHeader,
    needsAiEnrichment,
    parsedBy: hasStandardHeader ? 'FORMAT_BAKU' : 'HEURISTIC',
    ticketNumber,
    unitPelapor: (kv.unitPelapor || '').trim() || undefined,
    petugas: (kv.petugas || '').trim() || undefined,
    tahap: stageInfo.tahap,
    stageLabel: stageInfo.label,
    ticketStatus: stageInfo.ticketStatus,
    progresPersen,
    lokasi: (kv.lokasi || '').trim() || undefined,
    uraianTindakan,
    kendala: kendala || undefined,
  };
}

function buildStandardFollowUpTemplate({
  ticketNumber = 'TKT-YYYYMMDD-001',
  unitPelapor = 'UPT PUPR Kec. ...',
  petugas = 'Nama Petugas Lapangan',
  status = 'PENGERJAAN',
  progres,
  lokasi = 'Lokasi Pengerjaan',
  tindakan = 'Uraian pengerjaan/survei lapangan yang dilakukan.',
  kendala = 'Tidak ada',
} = {}) {
  const stageInfo = normalizeStage(status);
  const pct = typeof progres === 'number' ? Math.max(0, Math.min(100, progres)) : stageInfo.defaultProgress;

  return [
    spec.headerKeyword,
    `No. Tiket: ${ticketNumber}`,
    `Unit Pelapor: ${unitPelapor}`,
    `Petugas: ${petugas}`,
    `Status: ${stageInfo.tahap}`,
    `Progres: ${pct}%`,
    `Lokasi: ${lokasi}`,
    `Tindakan: ${tindakan}`,
    `Kendala: ${kendala}`,
  ].join('\n');
}

function buildFormatInstructionBlock({
  ticketNumber = 'TKT-YYYYMMDD-001',
  unitPelapor = 'UPT PUPR Kec. ...',
  petugas = 'Nama Petugas Lapangan',
  lokasi = 'Lokasi Kejadian',
  recipientRole = 'UPT',
} = {}) {
  const template = buildStandardFollowUpTemplate({
    ticketNumber,
    unitPelapor,
    petugas,
    status: 'PENGERJAAN',
    progres: 50,
    lokasi,
    tindakan: 'Tuliskan langkah survei/pengerjaan/penyelesaian lapangan.',
    kendala: 'Tidak ada',
  });

  const targetSummary =
    recipientRole === 'UPT'
      ? 'Otomatis dicatat GPS-CC & diteruskan ke PIC Bidang + Pelapor'
      : 'Otomatis dicatat GPS-CC & diteruskan ke Pelapor + UPT terkait';

  return (
    `📝 *FORMAT BAKU TINDAK LANJUT LAPANGAN (Balas ke WA Ini):*\n` +
    `Salin & kirim format berikut (boleh disertai foto bukti):\n\n` +
    `${template}\n\n` +
    `_Pilihan Status: SURVEI | PENGERJAAN | KENDALA | SELESAI_\n` +
    `_Alur Otomatis: ${targetSummary}._`
  );
}

module.exports = {
  spec,
  TICKET_REGEX,
  normalizeStage,
  isFormatRequestMessage,
  parseFollowUpMessage,
  buildStandardFollowUpTemplate,
  buildFormatInstructionBlock,
};
