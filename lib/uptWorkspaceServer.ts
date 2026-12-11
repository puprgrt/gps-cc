import fs from 'fs';
import path from 'path';
import { getCanonicalComplaintsAsLegacy } from '@/lib/commandCenterServer';
import { createClient } from '@supabase/supabase-js';
import {
  UPT_KECAMATAN_LIST,
  UPT_META_MAP,
  DEFAULT_UPT_TARGET_BIDANGS,
  findUptByEmail,
  findUptByKecamatanOrLocation,
} from '@/constants/uptCatalog';
import type {
  BidangPUPR,
  ComplaintAttachment,
  ComplaintTicket,
  UptFieldReport,
  UptFieldReportKpiSummary,
  UptForwardingSettings,
  UptWhatsAppContact,
  UptWorkspaceData,
} from '@/domain/models';

const DATA_DIR = path.join(process.cwd(), 'server/data');
const UPT_SETTINGS_PATH = path.join(DATA_DIR, 'upt_forwarding_settings.json');
const COMPLAINTS_PATH = path.join(DATA_DIR, 'puri_complaints.json');
const FIELD_REPORTS_PATH = path.join(DATA_DIR, 'upt_field_reports.json');
const SUPABASE_UPT_ROW_ID = 'upt_global';
const MAX_WEB_ATTACHMENTS = 3;

export interface UptSessionUserShape {
  name?: string | null;
  email?: string | null;
  role?: string;
  kecamatan?: string;
  uptId?: string;
}

export function resolveUserUptId(user: UptSessionUserShape): string {
  if (user.uptId && UPT_META_MAP[user.uptId]) {
    return user.uptId;
  }
  const byEmail = findUptByEmail(user.email);
  if (byEmail) return byEmail.uptId;
  const byKec = findUptByKecamatanOrLocation(user.kecamatan, user.kecamatan);
  if (byKec) return byKec.uptId;
  return UPT_KECAMATAN_LIST[0].uptId;
}

export function getBaileysConfig(): { url: string; apiKey: string } {
  let url = (process.env.BAILEYS_API_URL || 'http://localhost:3001').trim();
  if (url.includes('vercel.app')) {
    url = 'https://gps-cc-whatsapp-bot-production.up.railway.app';
  }
  const apiKey = String(process.env.BAILEYS_API_KEY || 'pupr-garut-baileys-key-2026')
    .replace(/^["']|["']$/g, '')
    .trim();
  return { url: url.replace(/\/$/, ''), apiKey };
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder_key';
  return createClient(url, key);
}

export function buildDefaultUptSettings(): UptForwardingSettings {
  const contacts: Record<string, UptWhatsAppContact> = {};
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
  return {
    isEnabled: true,
    targetBidangs: [...DEFAULT_UPT_TARGET_BIDANGS],
    contacts,
    history: [],
    updatedAt: new Date().toISOString(),
    updatedBy: 'System Default',
  };
}

export function mergeUptSettingsWithCatalog(raw: unknown): UptForwardingSettings {
  const base = buildDefaultUptSettings();
  const incoming = raw && typeof raw === 'object' ? (raw as Partial<UptForwardingSettings>) : {};
  const mergedContacts: Record<string, UptWhatsAppContact> = { ...base.contacts };
  const incomingContacts =
    incoming.contacts && typeof incoming.contacts === 'object' ? incoming.contacts : {};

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
            ? (prev.autoForwardBidangs as BidangPUPR[])
            : [...DEFAULT_UPT_TARGET_BIDANGS],
      };
    }
  }

  return {
    isEnabled: incoming.isEnabled !== undefined ? Boolean(incoming.isEnabled) : base.isEnabled,
    targetBidangs:
      Array.isArray(incoming.targetBidangs) && incoming.targetBidangs.length > 0
        ? (incoming.targetBidangs as BidangPUPR[])
        : base.targetBidangs,
    contacts: mergedContacts,
    history: Array.isArray(incoming.history) ? incoming.history.slice(0, 150) : [],
    updatedAt: incoming.updatedAt || base.updatedAt,
    updatedBy: incoming.updatedBy || base.updatedBy,
  };
}

export function readLocalUptSettings(): UptForwardingSettings {
  try {
    if (fs.existsSync(UPT_SETTINGS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(UPT_SETTINGS_PATH, 'utf8'));
      return mergeUptSettingsWithCatalog(parsed);
    }
  } catch (err) {
    console.warn('[UptWorkspaceServer] Gagal membaca upt_forwarding_settings.json:', err);
  }
  const defaults = buildDefaultUptSettings();
  writeLocalUptSettings(defaults);
  return defaults;
}

export function writeLocalUptSettings(settings: UptForwardingSettings): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(UPT_SETTINGS_PATH, JSON.stringify(settings, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.warn('[UptWorkspaceServer] Gagal menulis upt_forwarding_settings.json:', err);
    return false;
  }
}

export async function loadUptSettings(): Promise<UptForwardingSettings> {
  const { url: baileysUrl, apiKey } = getBaileysConfig();
  try {
    const res = await fetch(`${baileysUrl}/api/upt-contacts`, {
      headers: { 'x-baileys-api-key': apiKey },
      cache: 'no-store',
    });
    if (res.ok) {
      const body = (await res.json().catch(() => ({}))) as { data?: unknown };
      if (body.data) {
        const merged = mergeUptSettingsWithCatalog(body.data);
        writeLocalUptSettings(merged);
        return merged;
      }
    }
  } catch {
    // Fallback ke Supabase / JSON lokal
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('wa_bidang_forwarding_settings')
      .select('settings_data')
      .eq('id', SUPABASE_UPT_ROW_ID)
      .maybeSingle();

    if (!error && data?.settings_data) {
      const merged = mergeUptSettingsWithCatalog(data.settings_data);
      writeLocalUptSettings(merged);
      return merged;
    }
  } catch {
    // Fallback ke JSON lokal
  }

  return readLocalUptSettings();
}

export async function saveUptSettings(
  rawSettings: unknown,
  updatedBy = 'Admin Command Center'
): Promise<UptForwardingSettings> {
  const incoming = rawSettings && typeof rawSettings === 'object' ? rawSettings : {};
  const merged = mergeUptSettingsWithCatalog({
    ...incoming,
    updatedAt: new Date().toISOString(),
    updatedBy,
  });

  writeLocalUptSettings(merged);

  try {
    const supabase = getSupabaseAdmin();
    await supabase.from('wa_bidang_forwarding_settings').upsert(
      {
        id: SUPABASE_UPT_ROW_ID,
        settings_data: merged,
        updated_at: merged.updatedAt,
      },
      { onConflict: 'id' }
    );
  } catch {
    // Non-blocking
  }

  const { url: baileysUrl, apiKey } = getBaileysConfig();
  try {
    await fetch(`${baileysUrl}/api/upt-contacts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-baileys-api-key': apiKey,
      },
      body: JSON.stringify({ settings: merged, updatedBy }),
    });
  } catch {
    // Non-blocking bila Baileys server sedang offline
  }

  return merged;
}

export function readAllComplaints(): ComplaintTicket[] {
  try {
    if (!fs.existsSync(COMPLAINTS_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(COMPLAINTS_PATH, 'utf8'));
    return Array.isArray(parsed) ? (parsed as ComplaintTicket[]) : [];
  } catch {
    return [];
  }
}

export function writeAllComplaints(complaints: ComplaintTicket[]): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(COMPLAINTS_PATH, JSON.stringify(complaints, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}

export function ticketMatchesUpt(ticket: ComplaintTicket, targetUptId: string): boolean {
  const meta = findUptByKecamatanOrLocation(
    ticket.kecamatan,
    ticket.lokasi,
    `${ticket.judul || ''} ${ticket.deskripsi || ''}`
  );
  return meta?.uptId === targetUptId;
}

export function sanitizeUptAttachments(raw: unknown): ComplaintAttachment[] {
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
      fileName:
        typeof obj.fileName === 'string'
          ? obj.fileName.slice(0, 120)
          : `Bukti_UPT_${clean.length + 1}.jpg`,
      mimetype: typeof obj.mimetype === 'string' ? obj.mimetype.slice(0, 60) : 'image/jpeg',
      uploadedAt: typeof obj.uploadedAt === 'string' ? obj.uploadedAt : new Date().toISOString(),
    });
  }
  return clean;
}

export async function buildUptWorkspaceData(params: {
  targetUptId: string;
  user: UptSessionUserShape;
  role: string;
  canSwitchUpt: boolean;
}): Promise<UptWorkspaceData> {
  const settings = await loadUptSettings();
  const meta = UPT_META_MAP[params.targetUptId] || UPT_KECAMATAN_LIST[0];
  const contact = settings.contacts[meta.uptId];

  const allComplaints = await getCanonicalComplaintsAsLegacy();
  const uptComplaints = allComplaints
    .filter((c) => ticketMatchesUpt(c, meta.uptId))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const forwardHistory = (settings.history || [])
    .filter((h) => h.uptId === meta.uptId)
    .slice(0, 60);

  const totalTiket = uptComplaints.length;
  const pending = uptComplaints.filter((c) => c.status === 'PENDING').length;
  const diproses = uptComplaints.filter((c) => c.status === 'DIPROSES').length;
  const selesai = uptComplaints.filter((c) => c.status === 'SELESAI').length;
  const ditolak = uptComplaints.filter((c) => c.status === 'DITOLAK').length;
  const kritis = uptComplaints.filter((c) => c.prioritas === 'KRITIS').length;
  const binaMargaCount = uptComplaints.filter((c) => c.bidang === 'BINA_MARGA').length;
  const sdaCount = uptComplaints.filter((c) => c.bidang === 'SDA').length;
  const amplCount = uptComplaints.filter((c) => c.bidang === 'AMPL').length;

  const directoryAllUpt = UPT_KECAMATAN_LIST.map((item) => settings.contacts[item.uptId]).filter(
    Boolean
  );

  return {
    uptId: meta.uptId,
    kecamatan: meta.kecamatan,
    namaUpt: contact.namaUpt || meta.namaUpt,
    akunEmail: contact.email || params.user.email || meta.defaultEmail,
    viewerRole: params.role,
    canSwitchUpt: params.canSwitchUpt,
    contact,
    forwardingGlobalEnabled: settings.isEnabled,
    targetBidangs: contact.autoForwardBidangs || settings.targetBidangs,
    kpi: {
      totalTiket,
      pending,
      diproses,
      selesai,
      ditolak,
      kritis,
      binaMargaCount,
      sdaCount,
      amplCount,
      totalDisposisiWa: contact.totalForwardedCount || forwardHistory.length,
    },
    complaints: uptComplaints,
    forwardHistory,
    directoryAllUpt,
    lastSyncedAt: new Date().toISOString(),
  };
}

export function readLocalFieldReports(uptId?: string): UptFieldReport[] {
  try {
    if (!fs.existsSync(FIELD_REPORTS_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(FIELD_REPORTS_PATH, 'utf8'));
    const list = Array.isArray(parsed) ? (parsed as UptFieldReport[]) : [];
    const filtered = uptId ? list.filter((r) => r.uptId === uptId) : list;
    return filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch {
    return [];
  }
}

export async function loadUptFieldReports(uptId?: string): Promise<UptFieldReport[]> {
  const { url: baileysUrl, apiKey } = getBaileysConfig();
  try {
    const qs = uptId ? `?uptId=${encodeURIComponent(uptId)}` : '';
    const res = await fetch(`${baileysUrl}/api/upt-field-reports${qs}`, {
      headers: { 'x-baileys-api-key': apiKey },
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const parsed = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        data?: UptFieldReport[];
      };
      if (parsed.success && Array.isArray(parsed.data)) {
        return parsed.data;
      }
    }
  } catch {
    // Fallback to local JSON file
  }
  return readLocalFieldReports(uptId);
}

export function summarizeFieldReports(reports: UptFieldReport[]): UptFieldReportKpiSummary {
  return {
    totalLaporan: reports.length,
    survei: reports.filter((r) => r.tahap === 'SURVEI').length,
    pengerjaan: reports.filter((r) => r.tahap === 'PENGERJAAN').length,
    kendala: reports.filter((r) => r.tahap === 'KENDALA').length,
    selesai: reports.filter((r) => r.tahap === 'SELESAI').length,
    dariWhatsapp: reports.filter(
      (r) => r.sourceChannel === 'WHATSAPP_UPT' || r.sourceChannel === 'WHATSAPP_BIDANG'
    ).length,
    dariPortalWeb: reports.filter((r) => r.sourceChannel === 'WEB_PORTAL_UPT').length,
    forwardBidangTerkirim: reports.filter((r) => r.forwardStatus?.picBidang?.sent).length,
    forwardPelaporTerkirim: reports.filter((r) => r.forwardStatus?.pelapor?.sent).length,
  };
}
