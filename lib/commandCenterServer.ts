import fs from 'fs';
import path from 'path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { auth } from '@/auth';
import { BIDANG_META_MAP } from '@/constants/bidangCatalog';
import {
  computeCommandCenterStats,
  normalizeBidangCode,
  normalizeCctvStatus,
  normalizeCctvStreamType,
  normalizeTicketPriority,
  normalizeTicketStatus,
  type CommandCenterAssetRecord,
  type CommandCenterCameraRecord,
  type CommandCenterHeartbeatRecord,
  type CommandCenterIncidentRecord,
} from '@/lib/commandCenterAnalytics';
import { resolveWhatsAppTarget } from '@/lib/whatsappTargetResolver';
import type { ComplaintTicket } from '@/domain/complaint';
import type { BidangPUPR } from '@/domain/models';
import {
  SEED_CAMERAS,
  SEED_OFFICER_ACTIVITIES,
  SEED_OUTAGES,
} from '@/lib/puprSeedData';
import {
  canApproveCompletion,
  computeSlaDueAt,
  evaluateTicketSla,
  getNextDispositionTier,
  validateCompletionProofInput,
  type CompletionProofRecord,
  type DispositionTier,
  type HierarchicalDispositionStep,
  type OfficialApprovalRecord,
} from '@/lib/commandCenterWorkflow';
import type {
  FieldOfficerActivityRecord,
  ServiceOutageRecord,
} from '@/lib/operationsMonitoring';

export const COMMAND_CENTER_ROLES = [
  'super_admin',
  'admin',
  'kepala_dinas',
  'sekretaris_dinas',
  'operator',
  'bidang',
  'upt',
] as const;

export const MANAGEMENT_ROLES = [
  'super_admin',
  'admin',
  'kepala_dinas',
  'sekretaris_dinas',
  'operator',
] as const;

export interface CommandCenterActor {
  id: string;
  name: string;
  email: string;
  role: string;
  bidang: string;
  kecamatan: string;
  uptId: string;
}

export interface CommandCenterMessageRecord {
  id: string;
  incident_id: string;
  sender_user_id?: string | null;
  sender_name: string;
  sender_role: string;
  audience: 'INTERNAL' | 'REPORTER' | 'ALL';
  message_type: 'MESSAGE' | 'DISPOSITION' | 'STATUS' | 'SYSTEM';
  body: string;
  attachments?: unknown[];
  created_at: string;
}

export interface CommandCenterAssignmentRecord {
  id: string;
  incident_id: string;
  assigned_by?: string | null;
  assigned_to?: string | null;
  department: string;
  upt_code?: string | null;
  instruction: string;
  due_at?: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface CommandCenterIntegrationRecord {
  id: string;
  provider: string;
  integration_key: string;
  display_name: string;
  status: string;
  endpoint_url?: string | null;
  last_success_at?: string | null;
  last_error?: string | null;
  updated_at?: string | null;
}

export interface CommandCenterAuditRecord {
  id: number | string;
  actor_user_id?: string | null;
  actor_name?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  before_data?: Record<string, unknown> | null;
  after_data?: Record<string, unknown> | null;
  created_at: string;
}

interface LocalOperationalStore {
  assets: CommandCenterAssetRecord[];
  cameras: CommandCenterCameraRecord[];
  heartbeats: CommandCenterHeartbeatRecord[];
  integrations: CommandCenterIntegrationRecord[];
  messages: CommandCenterMessageRecord[];
  assignments: CommandCenterAssignmentRecord[];
  audit_events: CommandCenterAuditRecord[];
  outages: ServiceOutageRecord[];
  officer_activities: FieldOfficerActivityRecord[];
}

const DATA_DIR = path.join(process.cwd(), 'server/data');
const LEGACY_COMPLAINTS_PATH = path.join(DATA_DIR, 'puri_complaints.json');
const LOCAL_STORE_PATH = path.join(DATA_DIR, 'cc_operational_store.json');

export function isSupabaseServerConfigured(): boolean {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return Boolean(
    url &&
      key &&
      !url.includes('placeholder.supabase.co') &&
      key !== 'placeholder_key'
  );
}

export function getCommandCenterDb(): SupabaseClient | null {
  if (!isSupabaseServerConfigured()) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!.trim();
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getCommandCenterActor(): Promise<CommandCenterActor | null> {
  const session = await auth();
  const raw = session?.user as
    | {
        id?: string;
        name?: string | null;
        email?: string | null;
        role?: string;
        bidang?: string;
        kecamatan?: string;
        uptId?: string;
      }
    | undefined;
  if (!raw?.id) return null;
  const role = String(raw.role || '').trim();
  if (!(COMMAND_CENTER_ROLES as readonly string[]).includes(role)) {
    return null;
  }
  return {
    id: String(raw.id),
    name: String(raw.name || raw.email || 'Petugas PUPR'),
    email: String(raw.email || ''),
    role,
    bidang: String(raw.bidang || 'SEKRETARIAT').toUpperCase(),
    kecamatan: String(raw.kecamatan || ''),
    uptId: String(raw.uptId || ''),
  };
}

export function canManageCommandCenter(role: string): boolean {
  return (MANAGEMENT_ROLES as readonly string[]).includes(role);
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch (err) {
    console.warn(`[commandCenterServer] Failed to read ${path.basename(filePath)}:`, err);
    return fallback;
  }
}

function writeJsonFile(filePath: string, value: unknown): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(value, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.warn(`[commandCenterServer] Failed to write ${path.basename(filePath)}:`, err);
    return false;
  }
}

function buildDefaultIntegrations(): CommandCenterIntegrationRecord[] {
  const baileysUrl = (process.env.BAILEYS_API_URL || '').trim();
  return [
    {
      id: 'int-supabase',
      provider: 'SUPABASE',
      integration_key: 'supabase_core',
      display_name: 'Database Supabase & Realtime',
      status: isSupabaseServerConfigured() ? 'CONNECTED' : 'NOT_CONFIGURED',
      endpoint_url: isSupabaseServerConfigured()
        ? (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim()
        : null,
      last_success_at: isSupabaseServerConfigured() ? new Date().toISOString() : null,
      last_error: isSupabaseServerConfigured()
        ? null
        : 'Menggunakan sinkronisasi JSON lokal (server/data).',
      updated_at: new Date().toISOString(),
    },
    {
      id: 'int-baileys',
      provider: 'WHATSAPP',
      integration_key: 'baileys_gateway',
      display_name: 'WhatsApp Gateway Baileys (PURI)',
      status: baileysUrl ? 'CONNECTED' : 'NOT_CONFIGURED',
      endpoint_url: baileysUrl || null,
      last_success_at: null,
      last_error: baileysUrl ? null : 'BAILEYS_API_URL belum dikonfigurasi.',
      updated_at: new Date().toISOString(),
    },
    {
      id: 'int-dishub-cctv',
      provider: 'DISHUB',
      integration_key: 'dishub_cctv',
      display_name: 'CCTV Dishub Kabupaten Garut',
      status: 'NOT_CONFIGURED',
      endpoint_url: null,
      last_success_at: null,
      last_error: null,
      updated_at: new Date().toISOString(),
    },
  ];
}

const DEFAULT_REGISTERED_CAMERAS: CommandCenterCameraRecord[] = [
  {
    id: 'cam-shinobi-garut-suci',
    external_id: 'shinobi-garut-suci',
    name: 'CCTV Simpang Suci (Shinobi Garut)',
    provider: 'DISKOMINFO',
    stream_type: 'MP4',
    playback_url:
      'https://shinobi.garutkab.go.id/DiDBfpnNM5aXISsEM5ZD4nrdEC8tav/mp4/garut/suci/s.mp4',
    address: 'Kawasan Suci / Jl. Raya Garut-Wanaraja',
    district: 'Karangpawitan',
    latitude: null,
    longitude: null,
    status: 'ONLINE',
    last_seen_at: '2026-12-11T07:00:00.000Z',
    last_checked_at: '2026-12-11T07:00:00.000Z',
    metadata: { source: 'shinobi.garutkab.go.id', format: 'mp4' },
  },
];

const DISTRICT_CENTROIDS: Record<string, [number, number]> = {
  'garut kota': [-7.2195, 107.9052],
  'tarogong kidul': [-7.2138, 107.8965],
  'tarogong kaler': [-7.1862, 107.8825],
  karangpawitan: [-7.2118, 107.9265],
  cikajang: [-7.3584, 107.7912],
  cisewu: [-7.3885, 107.4792],
  samarang: [-7.1942, 107.8264],
  banyuresmi: [-7.1572, 107.9475],
  bayongbong: [-7.2578, 107.8235],
  kadungora: [-7.1105, 107.905],
  leles: [-7.1165, 107.8935],
  malangbong: [-7.0585, 108.0812],
  'balubur limbangan': [-7.035, 107.982],
  cilawu: [-7.2695, 107.9342],
  cisurupan: [-7.3264, 107.7881],
  bungbulang: [-7.4562, 107.6034],
  pameungpeuk: [-7.6572, 107.6941],
  wanaraja: [-7.1815, 107.9812],
};

function inferDistrictCoords(district?: string | null, seedKey = ''): [number, number] | null {
  const key = String(district || '').trim().toLowerCase();
  if (!key) return null;
  for (const [name, coords] of Object.entries(DISTRICT_CENTROIDS)) {
    if (key.includes(name) || name.includes(key)) {
      const hash = Array.from(seedKey).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      const jitterLat = ((hash % 9) - 4) * 0.0012;
      const jitterLng = (((hash >> 2) % 9) - 4) * 0.0012;
      return [Number((coords[0] + jitterLat).toFixed(5)), Number((coords[1] + jitterLng).toFixed(5))];
    }
  }
  return null;
}

function readLocalOperationalStore(): LocalOperationalStore {
  const store = readJsonFile<Partial<LocalOperationalStore>>(LOCAL_STORE_PATH, {});
  const existingCameras = Array.isArray(store.cameras) ? store.cameras : [];
  let cameras = existingCameras;
  let needsWrite = false;
  if (existingCameras.length <= 1) {
    const existingById = new Map(existingCameras.map((c) => [c.id, c]));
    cameras = SEED_CAMERAS.map((seedCam) => {
      const prev = existingById.get(seedCam.id);
      return prev
        ? {
            ...seedCam,
            ...prev,
            latitude: prev.latitude ?? seedCam.latitude,
            longitude: prev.longitude ?? seedCam.longitude,
          }
        : seedCam;
    });
    needsWrite = true;
  }
  const outages =
    Array.isArray(store.outages) && store.outages.length > 0 ? store.outages : [...SEED_OUTAGES];
  const officer_activities =
    Array.isArray(store.officer_activities) && store.officer_activities.length > 0
      ? store.officer_activities
      : [...SEED_OFFICER_ACTIVITIES];

  if (!Array.isArray(store.outages) || !Array.isArray(store.officer_activities)) {
    needsWrite = true;
  }

  const normalized: LocalOperationalStore = {
    assets: Array.isArray(store.assets) ? store.assets : [],
    cameras,
    heartbeats: Array.isArray(store.heartbeats) ? store.heartbeats : [],
    integrations:
      Array.isArray(store.integrations) && store.integrations.length > 0
        ? store.integrations
        : buildDefaultIntegrations(),
    messages: Array.isArray(store.messages) ? store.messages : [],
    assignments: Array.isArray(store.assignments) ? store.assignments : [],
    audit_events: Array.isArray(store.audit_events) ? store.audit_events : [],
    outages,
    officer_activities,
  };
  if (needsWrite) {
    writeLocalOperationalStore(normalized);
  }
  return normalized;
}

function writeLocalOperationalStore(store: LocalOperationalStore): void {
  writeJsonFile(LOCAL_STORE_PATH, store);
}

export function legacyComplaintToCanonical(ticket: ComplaintTicket): CommandCenterIncidentRecord {
  const payload = ticket as unknown as Record<string, unknown>;
  const bidang = normalizeBidangCode(ticket.bidang || ticket.bidangLabel);
  const rawLat = payload.latitude;
  const rawLng = payload.longitude;
  const fallbackCoords = inferDistrictCoords(ticket.kecamatan || ticket.lokasi, ticket.nomorTiket || ticket.id);
  const latitude =
    typeof rawLat === 'number' && Number.isFinite(rawLat)
      ? rawLat
      : fallbackCoords
        ? fallbackCoords[0]
        : null;
  const longitude =
    typeof rawLng === 'number' && Number.isFinite(rawLng)
      ? rawLng
      : fallbackCoords
        ? fallbackCoords[1]
        : null;

  const createdAt = String(ticket.createdAt || new Date().toISOString());
  const priority = normalizeTicketPriority(ticket.prioritas);
  const dueAt =
    typeof payload.dueAt === 'string' && payload.dueAt
      ? payload.dueAt
      : computeSlaDueAt(createdAt, priority).dueAt;

  return {
    id: String(ticket.id || ticket.nomorTiket),
    legacy_id: String(ticket.id || ''),
    ticket_number: String(ticket.nomorTiket || ticket.id),
    reporter_name: String(ticket.pelapor || 'Warga Garut'),
    reporter_phone: ticket.nomorKontak || null,
    title: String(ticket.judul || 'Pengaduan Infrastruktur'),
    description: String(ticket.deskripsi || ticket.pesanLaporan || ticket.judul || ''),
    category: String(ticket.kategori || 'Pengaduan Layanan'),
    department: bidang,
    upt_code: typeof payload.uptCode === 'string' ? payload.uptCode : null,
    priority,
    status: normalizeTicketStatus(ticket.status),
    address: String(ticket.lokasi || 'Kabupaten Garut'),
    district: ticket.kecamatan || null,
    latitude,
    longitude,
    source: ticket.source || 'MANUAL',
    due_at: dueAt,
    resolved_at:
      normalizeTicketStatus(ticket.status) === 'SELESAI'
        ? ticket.tindakLanjut?.waktuSelesai || ticket.updatedAt
        : null,
    escalated_at: typeof payload.escalated_at === 'string' ? payload.escalated_at : null,
    escalation_level: typeof payload.escalation_level === 'number' ? payload.escalation_level : 0,
    assigned_team: typeof payload.assigned_team === 'string' ? payload.assigned_team : null,
    assigned_officer:
      typeof payload.assigned_officer === 'string'
        ? payload.assigned_officer
        : ticket.assignedOperator || null,
    created_at: createdAt,
    updated_at: String(ticket.updatedAt || ticket.createdAt || new Date().toISOString()),
    legacy_payload: payload,
  };
}

export function canonicalIncidentToLegacy(
  row: CommandCenterIncidentRecord | Record<string, unknown>
): ComplaintTicket {
  const rec = row as CommandCenterIncidentRecord;
  const p =
    rec.legacy_payload && typeof rec.legacy_payload === 'object'
      ? rec.legacy_payload
      : ({} as Record<string, unknown>);
  const normalizedStatus = normalizeTicketStatus(rec.status);
  const legacyStatus: ComplaintTicket['status'] =
    normalizedStatus === 'SELESAI'
      ? 'SELESAI'
      : normalizedStatus === 'DITOLAK'
        ? 'DITOLAK'
        : normalizedStatus === 'PENDING' || normalizedStatus === 'VERIFIKASI'
          ? 'PENDING'
          : 'DIPROSES';

  const department = normalizeBidangCode(rec.department || (p.bidang as string | undefined));
  const meta = BIDANG_META_MAP[department as BidangPUPR];

  return {
    ...p,
    id: String(rec.legacy_id || rec.id),
    nomorTiket: String(rec.ticket_number || p.nomorTiket || rec.id),
    pelapor: String(rec.reporter_name || p.pelapor || 'Warga Garut'),
    nomorKontak: String(rec.reporter_phone || p.nomorKontak || ''),
    lokasi: String(rec.address || p.lokasi || ''),
    kecamatan: String(rec.district || p.kecamatan || ''),
    judul: String(rec.title || p.judul || ''),
    deskripsi: String(rec.description || p.deskripsi || ''),
    bidang: department,
    bidangLabel: String(p.bidangLabel || meta?.namaBidang || department),
    kategori: String(rec.category || p.kategori || 'UMUM'),
    prioritas: normalizeTicketPriority(rec.priority || (p.prioritas as string | undefined)),
    status: legacyStatus,
    createdAt: String(rec.created_at || p.createdAt || new Date().toISOString()),
    updatedAt: String(rec.updated_at || p.updatedAt || rec.created_at || new Date().toISOString()),
    source: (rec.source || p.source || 'MANUAL') as ComplaintTicket['source'],
  } as ComplaintTicket;
}

function readLegacyComplaints(): ComplaintTicket[] {
  const rows = readJsonFile<ComplaintTicket[]>(LEGACY_COMPLAINTS_PATH, []);
  return Array.isArray(rows) ? rows : [];
}

function writeLegacyComplaints(rows: ComplaintTicket[]): boolean {
  return writeJsonFile(LEGACY_COMPLAINTS_PATH, rows);
}

function filterByActorScope<T extends { department?: string | null; district?: string | null }>(
  items: T[],
  actor?: CommandCenterActor | null
): T[] {
  if (!actor) return items;
  if (actor.role === 'bidang' && actor.bidang) {
    const target = normalizeBidangCode(actor.bidang);
    return items.filter((item) => normalizeBidangCode(item.department) === target);
  }
  if (actor.role === 'upt' && actor.kecamatan) {
    const kec = actor.kecamatan.trim().toLowerCase();
    return items.filter((item) =>
      String(item.district || '').trim().toLowerCase().includes(kec)
    );
  }
  return items;
}

export async function readCommandCenterOverview(actor?: CommandCenterActor | null) {
  const db = getCommandCenterDb();
  const localStore = readLocalOperationalStore();
  let dataSource: 'supabase' | 'hybrid' | 'local' = 'local';

  let incidents: CommandCenterIncidentRecord[] = [];
  let assets: CommandCenterAssetRecord[] = [];
  let cameras: CommandCenterCameraRecord[] = [];
  let heartbeats: CommandCenterHeartbeatRecord[] = [];
  let integrations: CommandCenterIntegrationRecord[] = [];
  let auditEvents: CommandCenterAuditRecord[] = [];

  if (db) {
    try {
      let q = db
        .from('cc_incidents')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1000);
      if (actor?.role === 'bidang' && actor.bidang) {
        q = q.eq('department', normalizeBidangCode(actor.bidang));
      }
      if (actor?.role === 'upt' && actor.kecamatan) {
        q = q.ilike('district', `%${actor.kecamatan}%`);
      }

      const [incRes, astRes, camRes, hbRes, intRes, audRes] = await Promise.all([
        q,
        db.from('cc_infrastructure_assets').select('*').order('updated_at', { ascending: false }).limit(1000),
        db
          .from('cc_cctv_cameras')
          .select('id,external_id,name,provider,stream_type,playback_url,address,district,latitude,longitude,status,last_seen_at,last_checked_at,metadata')
          .order('name')
          .limit(500),
        db.from('cc_server_heartbeats').select('*').order('observed_at', { ascending: false }).limit(120),
        db
          .from('cc_integrations')
          .select('id,provider,integration_key,display_name,status,endpoint_url,last_success_at,last_error,updated_at')
          .order('display_name'),
        db.from('cc_audit_events').select('*').order('created_at', { ascending: false }).limit(40),
      ]);

      if (!incRes.error) {
        const rows = (incRes.data || []) as CommandCenterIncidentRecord[];
        if (rows.length > 0) {
          incidents = rows;
          dataSource = 'supabase';
        } else {
          const legacy = readLegacyComplaints().map(legacyComplaintToCanonical);
          incidents = filterByActorScope(legacy, actor);
          dataSource = 'hybrid';
        }
      }
      if (!astRes.error) assets = (astRes.data || []) as CommandCenterAssetRecord[];
      if (!camRes.error) cameras = (camRes.data || []) as CommandCenterCameraRecord[];
      if (!hbRes.error) heartbeats = (hbRes.data || []) as CommandCenterHeartbeatRecord[];
      if (!intRes.error && intRes.data?.length) {
        integrations = intRes.data as CommandCenterIntegrationRecord[];
      }
      if (!audRes.error) auditEvents = (audRes.data || []) as CommandCenterAuditRecord[];
    } catch (err) {
      console.warn('[commandCenterServer] Supabase query failed, falling back to local store:', err);
    }
  }

  if (incidents.length === 0 && dataSource === 'local') {
    const legacy = readLegacyComplaints()
      .map(legacyComplaintToCanonical)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    incidents = filterByActorScope(legacy, actor);
    assets = localStore.assets;
    cameras = localStore.cameras;
    heartbeats = localStore.heartbeats;
    integrations = localStore.integrations;
    auditEvents = localStore.audit_events.slice(0, 40);
  } else if (dataSource !== 'supabase') {
    if (!assets.length) assets = localStore.assets;
    if (!cameras.length) cameras = localStore.cameras;
    if (!heartbeats.length) heartbeats = localStore.heartbeats;
    if (!integrations.length) integrations = localStore.integrations;
    if (!auditEvents.length) auditEvents = localStore.audit_events.slice(0, 40);
  }

  const stats = computeCommandCenterStats(incidents);

  return {
    dataSource,
    incidents,
    assets,
    cameras,
    heartbeats,
    integrations,
    auditEvents,
    stats,
  };
}

export async function getCanonicalComplaintsAsLegacy(
  actor?: CommandCenterActor | null
): Promise<ComplaintTicket[]> {
  const { incidents } = await readCommandCenterOverview(actor);
  return incidents
    .map((item) => canonicalIncidentToLegacy(item))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function findCanonicalIncident(
  idOrTicket: string
): Promise<CommandCenterIncidentRecord | null> {
  const db = getCommandCenterDb();
  if (db) {
    try {
      let res = await db.from('cc_incidents').select('*').eq('legacy_id', idOrTicket).maybeSingle();
      if (!res.data && !res.error) {
        res = await db.from('cc_incidents').select('*').eq('ticket_number', idOrTicket).maybeSingle();
      }
      if (!res.data && !res.error && isUuid(idOrTicket)) {
        res = await db.from('cc_incidents').select('*').eq('id', idOrTicket).maybeSingle();
      }
      if (res.data) return res.data as CommandCenterIncidentRecord;
    } catch (err) {
      console.warn('[commandCenterServer] findCanonicalIncident Supabase fallback:', err);
    }
  }

  const legacy = readLegacyComplaints();
  const match = legacy.find(
    (item) => item.id === idOrTicket || item.nomorTiket === idOrTicket
  );
  return match ? legacyComplaintToCanonical(match) : null;
}

export async function createCanonicalIncident(
  input: Partial<ComplaintTicket> & {
    latitude?: number | null;
    longitude?: number | null;
  },
  actor?: CommandCenterActor | null
): Promise<ComplaintTicket> {
  const now = new Date().toISOString();
  const ticketNumber =
    input.nomorTiket ||
    `TKT-${now.slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-6)}`;
  const legacyId = input.id || `tkt-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const department = normalizeBidangCode(input.bidang || input.bidangLabel);
  const meta = BIDANG_META_MAP[department];
  const priority = normalizeTicketPriority(input.prioritas);

  const legacyTicket: ComplaintTicket = {
    id: legacyId,
    nomorTiket: ticketNumber,
    conversationId: input.conversationId,
    pelapor: String(input.pelapor || 'Masyarakat').trim(),
    nomorKontak: String(input.nomorKontak || '').trim(),
    lokasi: String(input.lokasi || 'Kabupaten Garut').trim(),
    kecamatan: input.kecamatan ? String(input.kecamatan).trim() : '',
    judul: String(input.judul || 'Laporan Infrastruktur').trim(),
    deskripsi: String(input.deskripsi || input.pesanLaporan || input.judul || '').trim(),
    pesanLaporan: input.pesanLaporan,
    bidang: department,
    bidangLabel: input.bidangLabel || meta?.namaBidang || department,
    kategori: String(input.kategori || 'Pengaduan Layanan').trim(),
    prioritas: priority,
    status: 'PENDING',
    assignedOperator: input.assignedOperator || actor?.name,
    catatanPetugas: input.catatanPetugas,
    createdAt: input.createdAt || now,
    updatedAt: now,
    source: input.source || 'MANUAL',
  };

  const payloadWithCoords: Record<string, unknown> = {
    ...legacyTicket,
    ...(typeof input.latitude === 'number' ? { latitude: input.latitude } : {}),
    ...(typeof input.longitude === 'number' ? { longitude: input.longitude } : {}),
  };

  const db = getCommandCenterDb();
  if (db) {
    try {
      const { data, error } = await db
        .from('cc_incidents')
        .insert({
          legacy_id: legacyId,
          legacy_payload: payloadWithCoords,
          ticket_number: ticketNumber,
          reporter_name: legacyTicket.pelapor,
          reporter_phone: legacyTicket.nomorKontak || null,
          title: legacyTicket.judul,
          description: legacyTicket.deskripsi || legacyTicket.judul,
          category: legacyTicket.kategori,
          department,
          priority,
          status: 'PENDING',
          address: legacyTicket.lokasi,
          district: legacyTicket.kecamatan || null,
          latitude: typeof input.latitude === 'number' ? input.latitude : null,
          longitude: typeof input.longitude === 'number' ? input.longitude : null,
          source: legacyTicket.source,
          created_at: legacyTicket.createdAt,
          updated_at: now,
        })
        .select('*')
        .single();

      if (!error && data) {
        await appendAuditEvent({
          actor,
          action: 'CREATE_INCIDENT',
          entity_type: 'incident',
          entity_id: String((data as CommandCenterIncidentRecord).id),
          after_data: { ticket_number: ticketNumber, department, priority },
        });
        return canonicalIncidentToLegacy(data as CommandCenterIncidentRecord);
      }
    } catch (err) {
      console.warn('[commandCenterServer] Supabase createCanonicalIncident fallback:', err);
    }
  }

  const list = readLegacyComplaints();
  const nextTicket = payloadWithCoords as unknown as ComplaintTicket;
  list.unshift(nextTicket);
  writeLegacyComplaints(list);
  await appendAuditEvent({
    actor,
    action: 'CREATE_INCIDENT',
    entity_type: 'incident',
    entity_id: legacyId,
    after_data: { ticket_number: ticketNumber, department, priority },
  });
  return legacyTicket;
}

export async function updateCanonicalIncident(params: {
  idOrTicket: string;
  actor: CommandCenterActor;
  status?: string;
  priority?: string;
  department?: string;
  catatanPetugas?: string;
  assignedOperator?: string;
  tindakLanjut?: unknown;
  buktiLampiran?: unknown[];
  notifyCitizen?: boolean;
}): Promise<{ ticket: ComplaintTicket; record: CommandCenterIncidentRecord } | null> {
  const existing = await findCanonicalIncident(params.idOrTicket);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextStatus = params.status
    ? normalizeTicketStatus(params.status)
    : normalizeTicketStatus(existing.status);
  const nextPriority = params.priority
    ? normalizeTicketPriority(params.priority)
    : normalizeTicketPriority(existing.priority);
  const nextDepartment = params.department
    ? normalizeBidangCode(params.department)
    : normalizeBidangCode(existing.department);

  const prevPayload =
    existing.legacy_payload && typeof existing.legacy_payload === 'object'
      ? existing.legacy_payload
      : {};
  const nextNote =
    params.catatanPetugas !== undefined
      ? params.catatanPetugas
      : (prevPayload.catatanPetugas as string | undefined);

  const legacyMappedStatus: ComplaintTicket['status'] =
    nextStatus === 'SELESAI'
      ? 'SELESAI'
      : nextStatus === 'DITOLAK'
        ? 'DITOLAK'
        : nextStatus === 'PENDING' || nextStatus === 'VERIFIKASI'
          ? 'PENDING'
          : 'DIPROSES';

  const updatedPayload: Record<string, unknown> = {
    ...prevPayload,
    status: legacyMappedStatus,
    prioritas: nextPriority,
    bidang: nextDepartment,
    bidangLabel: BIDANG_META_MAP[nextDepartment]?.namaBidang || nextDepartment,
    updatedAt: now,
    ...(nextNote !== undefined ? { catatanPetugas: nextNote } : {}),
    ...(params.assignedOperator !== undefined ? { assignedOperator: params.assignedOperator } : {}),
    ...(params.tindakLanjut !== undefined ? { tindakLanjut: params.tindakLanjut } : {}),
    ...(Array.isArray(params.buktiLampiran)
      ? {
          buktiLampiran: [
            ...(Array.isArray(prevPayload.buktiLampiran) ? prevPayload.buktiLampiran : []),
            ...params.buktiLampiran,
          ],
        }
      : {}),
  };

  let savedRecord: CommandCenterIncidentRecord = {
    ...existing,
    status: nextStatus,
    priority: nextPriority,
    department: nextDepartment,
    updated_at: now,
    resolved_at: nextStatus === 'SELESAI' ? now : null,
    legacy_payload: updatedPayload,
  };

  const db = getCommandCenterDb();
  if (db && isUuid(existing.id)) {
    try {
      const { data, error } = await db
        .from('cc_incidents')
        .update({
          status: nextStatus,
          priority: nextPriority,
          department: nextDepartment,
          legacy_payload: updatedPayload,
          updated_at: now,
          resolved_at: nextStatus === 'SELESAI' ? now : null,
        })
        .eq('id', existing.id)
        .select('*')
        .single();

      if (!error && data) {
        savedRecord = data as CommandCenterIncidentRecord;
        if (nextNote) {
          await db.from('cc_incident_messages').insert({
            incident_id: existing.id,
            sender_user_id: isUuid(params.actor.id) ? params.actor.id : null,
            sender_name: params.actor.name,
            sender_role: params.actor.role,
            audience: 'INTERNAL',
            message_type: 'STATUS',
            body: String(nextNote),
          });
        }
      }
    } catch (err) {
      console.warn('[commandCenterServer] Supabase updateCanonicalIncident fallback:', err);
    }
  }

  const legacyList = readLegacyComplaints();
  const idx = legacyList.findIndex(
    (c) =>
      c.id === existing.legacy_id ||
      c.id === existing.id ||
      c.nomorTiket === existing.ticket_number
  );
  const convertedTicket = canonicalIncidentToLegacy(savedRecord);
  if (idx !== -1) {
    legacyList[idx] = { ...legacyList[idx], ...convertedTicket, ...(updatedPayload as Partial<ComplaintTicket>) };
    writeLegacyComplaints(legacyList);
  } else if (!db) {
    legacyList.unshift(convertedTicket);
    writeLegacyComplaints(legacyList);
  }

  if (!db && nextNote) {
    const store = readLocalOperationalStore();
    store.messages.push({
      id: `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      incident_id: existing.id,
      sender_user_id: params.actor.id,
      sender_name: params.actor.name,
      sender_role: params.actor.role,
      audience: 'INTERNAL',
      message_type: 'STATUS',
      body: `[${nextStatus}] ${String(nextNote)}`,
      created_at: now,
    });
    writeLocalOperationalStore(store);
  }

  await appendAuditEvent({
    actor: params.actor,
    action: 'UPDATE_INCIDENT_STATUS',
    entity_type: 'incident',
    entity_id: existing.id,
    before_data: { status: existing.status, priority: existing.priority, department: existing.department },
    after_data: { status: nextStatus, priority: nextPriority, department: nextDepartment },
  });

  if (params.notifyCitizen && existing.reporter_phone) {
    const base = process.env.BAILEYS_API_URL;
    const key = process.env.BAILEYS_API_KEY;
    if (base && key) {
      const target = resolveWhatsAppTarget(
        String(prevPayload.conversationId || existing.reporter_phone)
      );
      const to = target.resolvedPhone || target.targetJid;
      const labels: Record<string, string> = {
        SELESAI: 'SELESAI',
        DIPROSES: 'SEDANG DIPROSES',
        DIDISPOSISIKAN: 'DITERUSKAN KE TIM',
        DITOLAK: 'DITOLAK',
        PENDING: 'MENUNGGU VERIFIKASI',
        VERIFIKASI: 'DALAM VERIFIKASI',
      };
      const textMessage =
        `PURI PUPR Garut\nNomor tiket: ${existing.ticket_number}\nStatus: ${labels[nextStatus] || nextStatus}\n` +
        (nextNote ? `Catatan: ${String(nextNote)}` : '');
      try {
        await fetch(`${base.replace(/\/$/, '')}/api/send-message`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-baileys-api-key': key },
          body: JSON.stringify({ to, text: textMessage, sender: 'operator' }),
        });
      } catch (sendError) {
        console.error('[commandCenterServer] WhatsApp notification failed:', sendError);
      }
    }
  }

  return { ticket: convertedTicket, record: savedRecord };
}

export async function getIncidentThread(incidentId: string): Promise<{
  ticket: CommandCenterIncidentRecord;
  messages: CommandCenterMessageRecord[];
  assignments: CommandCenterAssignmentRecord[];
} | null> {
  const ticket = await findCanonicalIncident(incidentId);
  if (!ticket) return null;

  const db = getCommandCenterDb();
  if (db && isUuid(ticket.id)) {
    try {
      const [msgRes, assignRes] = await Promise.all([
        db.from('cc_incident_messages').select('*').eq('incident_id', ticket.id).order('created_at'),
        db
          .from('cc_incident_assignments')
          .select('*')
          .eq('incident_id', ticket.id)
          .order('created_at', { ascending: false }),
      ]);
      if (!msgRes.error && !assignRes.error) {
        return {
          ticket,
          messages: (msgRes.data || []) as CommandCenterMessageRecord[],
          assignments: (assignRes.data || []) as CommandCenterAssignmentRecord[],
        };
      }
    } catch (err) {
      console.warn('[commandCenterServer] getIncidentThread Supabase fallback:', err);
    }
  }

  const store = readLocalOperationalStore();
  const keys = new Set([ticket.id, ticket.legacy_id, ticket.ticket_number].filter(Boolean));
  const messages = store.messages
    .filter((m) => keys.has(m.incident_id))
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  const assignments = store.assignments
    .filter((a) => keys.has(a.incident_id))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  if (messages.length === 0 && ticket.legacy_payload) {
    const p = ticket.legacy_payload;
    if (typeof p.catatanPetugas === 'string' && p.catatanPetugas.trim()) {
      messages.push({
        id: `seed-note-${ticket.id}`,
        incident_id: ticket.id,
        sender_name: String(p.assignedOperator || 'Operator GPS-CC'),
        sender_role: 'operator',
        audience: 'INTERNAL',
        message_type: 'STATUS',
        body: p.catatanPetugas,
        created_at: ticket.updated_at || ticket.created_at,
      });
    }
  }

  return { ticket, messages, assignments };
}

export async function createCanonicalDisposition(params: {
  incidentId: string;
  actor: CommandCenterActor;
  department: string;
  instruction: string;
  upt_code?: string | null;
  assigned_to?: string | null;
  due_at?: string | null;
}): Promise<CommandCenterAssignmentRecord> {
  const ticket = await findCanonicalIncident(params.incidentId);
  if (!ticket) {
    throw new Error('NOT_FOUND');
  }

  const now = new Date().toISOString();
  const department = normalizeBidangCode(params.department);
  const db = getCommandCenterDb();

  if (db && isUuid(ticket.id)) {
    const { data: assignment, error: assignErr } = await db
      .from('cc_incident_assignments')
      .insert({
        incident_id: ticket.id,
        assigned_by: isUuid(params.actor.id) ? params.actor.id : null,
        department,
        upt_code: params.upt_code || null,
        instruction: params.instruction,
        assigned_to: params.assigned_to && isUuid(params.assigned_to) ? params.assigned_to : null,
        due_at: params.due_at || null,
      })
      .select()
      .single();

    if (assignErr) throw assignErr;

    await db.from('cc_incident_messages').insert({
      incident_id: ticket.id,
      sender_user_id: isUuid(params.actor.id) ? params.actor.id : null,
      sender_name: params.actor.name,
      sender_role: params.actor.role,
      audience: 'INTERNAL',
      message_type: 'DISPOSITION',
      body: params.instruction,
    });

    await updateCanonicalIncident({
      idOrTicket: ticket.id,
      actor: params.actor,
      department,
      status: 'DIDISPOSISIKAN',
      catatanPetugas: `[Disposisi ke ${department}] ${params.instruction}`,
    });

    return assignment as CommandCenterAssignmentRecord;
  }

  const store = readLocalOperationalStore();
  const assignment: CommandCenterAssignmentRecord = {
    id: `asg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    incident_id: ticket.id,
    assigned_by: params.actor.id,
    assigned_to: params.assigned_to || null,
    department,
    upt_code: params.upt_code || null,
    instruction: params.instruction,
    due_at: params.due_at || null,
    status: 'OPEN',
    created_at: now,
    updated_at: now,
  };
  store.assignments.unshift(assignment);
  store.messages.push({
    id: `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    incident_id: ticket.id,
    sender_user_id: params.actor.id,
    sender_name: params.actor.name,
    sender_role: params.actor.role,
    audience: 'INTERNAL',
    message_type: 'DISPOSITION',
    body: params.instruction,
    created_at: now,
  });
  writeLocalOperationalStore(store);

  await updateCanonicalIncident({
    idOrTicket: ticket.id,
    actor: params.actor,
    department,
    status: 'DIDISPOSISIKAN',
    catatanPetugas: `[Disposisi ke ${department}${params.upt_code ? ` / ${params.upt_code}` : ''}] ${params.instruction}`,
  });

  return assignment;
}

export async function sendCanonicalIncidentMessage(params: {
  incidentId: string;
  actor: CommandCenterActor;
  message: string;
  audience: 'INTERNAL' | 'REPORTER';
}): Promise<CommandCenterMessageRecord> {
  const ticket = await findCanonicalIncident(params.incidentId);
  if (!ticket) throw new Error('NOT_FOUND');

  const now = new Date().toISOString();
  const db = getCommandCenterDb();
  if (db && isUuid(ticket.id)) {
    const { data, error } = await db
      .from('cc_incident_messages')
      .insert({
        incident_id: ticket.id,
        sender_user_id: isUuid(params.actor.id) ? params.actor.id : null,
        sender_name: params.actor.name,
        sender_role: params.actor.role,
        audience: params.audience,
        message_type: 'MESSAGE',
        body: params.message,
      })
      .select()
      .single();
    if (error) throw error;
    await appendAuditEvent({
      actor: params.actor,
      action: 'SEND_INCIDENT_MESSAGE',
      entity_type: 'incident',
      entity_id: ticket.id,
      after_data: { message_id: (data as CommandCenterMessageRecord).id, audience: params.audience },
    });
    return data as CommandCenterMessageRecord;
  }

  const store = readLocalOperationalStore();
  const record: CommandCenterMessageRecord = {
    id: `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    incident_id: ticket.id,
    sender_user_id: params.actor.id,
    sender_name: params.actor.name,
    sender_role: params.actor.role,
    audience: params.audience,
    message_type: 'MESSAGE',
    body: params.message,
    created_at: now,
  };
  store.messages.push(record);
  writeLocalOperationalStore(store);

  await appendAuditEvent({
    actor: params.actor,
    action: 'SEND_INCIDENT_MESSAGE',
    entity_type: 'incident',
    entity_id: ticket.id,
    after_data: { message_id: record.id, audience: params.audience },
  });
  return record;
}

export async function upsertCanonicalAsset(
  input: Partial<CommandCenterAssetRecord> & {
    name: string;
    asset_type: string;
    latitude: number;
    longitude: number;
  },
  actor: CommandCenterActor
): Promise<CommandCenterAssetRecord> {
  const now = new Date().toISOString();
  const db = getCommandCenterDb();
  const assetCode = input.asset_code || `AST-${Date.now().toString().slice(-6)}`;

  if (db) {
    const { data, error } = await db
      .from('cc_infrastructure_assets')
      .upsert(
        {
          ...(input.id && isUuid(input.id) ? { id: input.id } : {}),
          asset_code: assetCode,
          asset_type: input.asset_type.toUpperCase(),
          name: input.name.trim(),
          description: input.description || null,
          address: input.address || null,
          district: input.district || null,
          latitude: input.latitude,
          longitude: input.longitude,
          condition: ['GOOD', 'WARNING', 'DAMAGED', 'CRITICAL', 'UNKNOWN'].includes(
            String(input.condition).toUpperCase()
          )
            ? String(input.condition).toUpperCase()
            : 'GOOD',
          source: input.source || 'MANUAL',
          observed_at: now,
          updated_at: now,
        },
        { onConflict: 'asset_code' }
      )
      .select()
      .single();

    if (!error && data) {
      await appendAuditEvent({
        actor,
        action: 'UPSERT_INFRASTRUCTURE_ASSET',
        entity_type: 'asset',
        entity_id: String((data as CommandCenterAssetRecord).id),
        after_data: { name: input.name, asset_type: input.asset_type },
      });
      return data as CommandCenterAssetRecord;
    }
  }

  const store = readLocalOperationalStore();
  const existingIndex = store.assets.findIndex(
    (a) => (input.id && a.id === input.id) || (input.asset_code && a.asset_code === input.asset_code)
  );
  const record: CommandCenterAssetRecord = {
    id: existingIndex !== -1 ? store.assets[existingIndex].id : `ast-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    asset_code: assetCode,
    asset_type: input.asset_type.toUpperCase(),
    name: input.name.trim(),
    description: input.description || null,
    address: input.address || null,
    district: input.district || null,
    latitude: input.latitude,
    longitude: input.longitude,
    condition: ['GOOD', 'WARNING', 'DAMAGED', 'CRITICAL', 'UNKNOWN'].includes(
      String(input.condition).toUpperCase()
    )
      ? String(input.condition).toUpperCase()
      : 'GOOD',
    source: input.source || 'MANUAL',
    observed_at: now,
    updated_at: now,
  };
  if (existingIndex !== -1) store.assets[existingIndex] = record;
  else store.assets.unshift(record);
  writeLocalOperationalStore(store);

  await appendAuditEvent({
    actor,
    action: 'UPSERT_INFRASTRUCTURE_ASSET',
    entity_type: 'asset',
    entity_id: record.id,
    after_data: { name: record.name, asset_type: record.asset_type },
  });
  return record;
}

export async function upsertCanonicalCamera(
  input: Partial<CommandCenterCameraRecord> & { name: string },
  actor: CommandCenterActor
): Promise<CommandCenterCameraRecord> {
  const now = new Date().toISOString();
  const externalId = input.external_id || `cam-${Date.now().toString().slice(-6)}`;
  const streamType = normalizeCctvStreamType(input.stream_type, input.playback_url);
  const status = normalizeCctvStatus(input.status, input.playback_url);

  const db = getCommandCenterDb();
  if (db) {
    const { data, error } = await db
      .from('cc_cctv_cameras')
      .upsert(
        {
          ...(input.id && isUuid(input.id) ? { id: input.id } : {}),
          external_id: externalId,
          name: input.name.trim(),
          provider: (input.provider || 'DISHUB').trim().toUpperCase(),
          stream_type: streamType,
          playback_url: input.playback_url || null,
          address: input.address || null,
          district: input.district || null,
          latitude: typeof input.latitude === 'number' ? input.latitude : null,
          longitude: typeof input.longitude === 'number' ? input.longitude : null,
          status,
          last_checked_at: now,
          last_seen_at: status === 'ONLINE' ? now : null,
          updated_at: now,
        },
        { onConflict: 'external_id' }
      )
      .select()
      .single();

    if (!error && data) {
      await appendAuditEvent({
        actor,
        action: 'UPSERT_CCTV_CAMERA',
        entity_type: 'camera',
        entity_id: String((data as CommandCenterCameraRecord).id),
        after_data: { name: input.name, provider: input.provider || 'DISHUB', status },
      });
      return data as CommandCenterCameraRecord;
    }
  }

  const store = readLocalOperationalStore();
  const record: CommandCenterCameraRecord = {
    id: input.id || `cam-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    external_id: externalId,
    name: input.name.trim(),
    provider: (input.provider || 'DISHUB').trim().toUpperCase(),
    stream_type: streamType,
    playback_url: input.playback_url || null,
    address: input.address || null,
    district: input.district || null,
    latitude: typeof input.latitude === 'number' ? input.latitude : null,
    longitude: typeof input.longitude === 'number' ? input.longitude : null,
    status,
    last_checked_at: now,
    last_seen_at: status === 'ONLINE' ? now : null,
  };
  const existingIdx = store.cameras.findIndex((c) => c.id === record.id || c.external_id === externalId);
  if (existingIdx !== -1) store.cameras[existingIdx] = record;
  else store.cameras.unshift(record);
  writeLocalOperationalStore(store);

  await appendAuditEvent({
    actor,
    action: 'UPSERT_CCTV_CAMERA',
    entity_type: 'camera',
    entity_id: record.id,
    after_data: { name: record.name, provider: record.provider, status },
  });
  return record;
}

export async function recordCanonicalHeartbeat(
  actor: CommandCenterActor,
  input?: {
    service_name?: string;
    environment?: string;
    status?: string;
    latency_ms?: number | null;
    cpu_percent?: number | null;
    memory_percent?: number | null;
    disk_percent?: number | null;
    uptime_seconds?: number | null;
  }
): Promise<CommandCenterHeartbeatRecord> {
  const now = new Date().toISOString();
  const mem = process.memoryUsage();
  const memoryPct =
    input?.memory_percent ??
    Math.min(100, Math.round((mem.heapUsed / Math.max(mem.heapTotal, 1)) * 1000) / 10);

  const payload = {
    service_name: input?.service_name || 'gps-cc-web',
    environment: input?.environment || (process.env.NODE_ENV === 'production' ? 'production' : 'development'),
    status: input?.status || 'ONLINE',
    latency_ms: input?.latency_ms ?? 1,
    cpu_percent: input?.cpu_percent ?? null,
    memory_percent: memoryPct,
    disk_percent: input?.disk_percent ?? null,
    uptime_seconds: input?.uptime_seconds ?? Math.round(process.uptime()),
    observed_at: now,
  };

  const db = getCommandCenterDb();
  if (db) {
    try {
      const { data, error } = await db
        .from('cc_server_heartbeats')
        .insert(payload)
        .select()
        .single();
      if (!error && data) {
        await appendAuditEvent({
          actor,
          action: 'RECORD_SERVER_HEARTBEAT',
          entity_type: 'heartbeat',
          entity_id: String((data as CommandCenterHeartbeatRecord).id),
          after_data: { service_name: payload.service_name, status: payload.status },
        });
        return data as CommandCenterHeartbeatRecord;
      }
    } catch (err) {
      console.warn('[commandCenterServer] recordCanonicalHeartbeat Supabase fallback:', err);
    }
  }

  const store = readLocalOperationalStore();
  const record: CommandCenterHeartbeatRecord = {
    id: Date.now(),
    ...payload,
  };
  store.heartbeats.unshift(record);
  store.heartbeats = store.heartbeats.slice(0, 120);
  writeLocalOperationalStore(store);

  await appendAuditEvent({
    actor,
    action: 'RECORD_SERVER_HEARTBEAT',
    entity_type: 'heartbeat',
    entity_id: String(record.id),
    after_data: { service_name: payload.service_name, status: payload.status },
  });
  return record;
}

export async function appendAuditEvent(params: {
  actor?: CommandCenterActor | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  before_data?: Record<string, unknown> | null;
  after_data?: Record<string, unknown> | null;
}): Promise<void> {
  const now = new Date().toISOString();
  const db = getCommandCenterDb();
  if (db) {
    try {
      await db.from('cc_audit_events').insert({
        actor_user_id: params.actor?.id && isUuid(params.actor.id) ? params.actor.id : null,
        actor_name: params.actor?.name || params.actor?.email || 'Sistem',
        action: params.action,
        entity_type: params.entity_type,
        entity_id: params.entity_id || null,
        before_data: params.before_data || null,
        after_data: params.after_data || null,
      });
      return;
    } catch {
      // Fallback to local audit store
    }
  }

  const store = readLocalOperationalStore();
  store.audit_events.unshift({
    id: Date.now(),
    actor_user_id: params.actor?.id || null,
    actor_name: params.actor?.name || params.actor?.email || 'Sistem',
    action: params.action,
    entity_type: params.entity_type,
    entity_id: params.entity_id || null,
    before_data: params.before_data || null,
    after_data: params.after_data || null,
    created_at: now,
  });
  store.audit_events = store.audit_events.slice(0, 150);
  writeLocalOperationalStore(store);
}

export async function createHierarchicalDisposition(params: {
  incidentId: string;
  actor: CommandCenterActor;
  tier?: DispositionTier;
  department: string;
  upt_code?: string | null;
  assigned_team?: string | null;
  assigned_officer?: string | null;
  instruction: string;
  due_at?: string | null;
}): Promise<HierarchicalDispositionStep> {
  const ticket = await findCanonicalIncident(params.incidentId);
  if (!ticket) {
    throw new Error('NOT_FOUND');
  }

  const now = new Date().toISOString();
  const department = normalizeBidangCode(params.department);
  const dueAt =
    params.due_at && !Number.isNaN(new Date(params.due_at).getTime())
      ? new Date(params.due_at).toISOString()
      : computeSlaDueAt(ticket.created_at, ticket.priority).dueAt;

  const existingChain = Array.isArray(ticket.legacy_payload?.disposition_chain)
    ? (ticket.legacy_payload.disposition_chain as HierarchicalDispositionStep[])
    : [];
  const lastTier = existingChain[existingChain.length - 1]?.tier || null;
  const tier = params.tier || getNextDispositionTier(lastTier, params.actor.role);

  const step: HierarchicalDispositionStep = {
    id: `disp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    incident_id: ticket.id,
    tier,
    from_role: params.actor.role,
    from_name: params.actor.name,
    to_department: department,
    to_upt_code: params.upt_code || null,
    assigned_team: params.assigned_team || null,
    assigned_officer: params.assigned_officer || null,
    instruction: params.instruction,
    due_at: dueAt,
    created_at: now,
  };

  const legacyList = readLegacyComplaints();
  const idx = legacyList.findIndex(
    (c) =>
      c.id === ticket.legacy_id ||
      c.id === ticket.id ||
      c.nomorTiket === ticket.ticket_number
  );
  if (idx !== -1) {
    const prev = legacyList[idx] as unknown as Record<string, unknown>;
    legacyList[idx] = {
      ...legacyList[idx],
      ...(prev as Partial<ComplaintTicket>),
      status: 'DIPROSES',
      bidang: department,
      bidangLabel: BIDANG_META_MAP[department]?.namaBidang || department,
      assignedOperator: params.assigned_officer || params.assigned_team || legacyList[idx].assignedOperator,
      updatedAt: now,
      catatanPetugas: `[Disposisi ${tier} -> ${department}${params.assigned_team ? ` / ${params.assigned_team}` : ''}] ${params.instruction}`,
      dueAt,
      assigned_team: params.assigned_team || prev.assigned_team || null,
      assigned_officer: params.assigned_officer || prev.assigned_officer || null,
      disposition_chain: [...existingChain, step],
    } as ComplaintTicket;
    writeLegacyComplaints(legacyList);
  }

  await createCanonicalDisposition({
    incidentId: ticket.id,
    actor: params.actor,
    department,
    upt_code: params.upt_code || null,
    assigned_to: params.assigned_officer || params.assigned_team || null,
    instruction: `[${tier}${params.assigned_team ? ` · ${params.assigned_team}` : ''}] ${params.instruction}`,
    due_at: dueAt,
  });

  return step;
}

export async function runSlaAutoEscalation(actor: CommandCenterActor): Promise<{
  checkedCount: number;
  escalatedTickets: Array<{
    ticket_number: string;
    escalationLevel: 2 | 3;
    overdueHours: number;
    label: string;
  }>;
}> {
  const now = new Date();
  const nowIso = now.toISOString();
  const legacyList = readLegacyComplaints();
  const store = readLocalOperationalStore();
  const escalatedTickets: Array<{
    ticket_number: string;
    escalationLevel: 2 | 3;
    overdueHours: number;
    label: string;
  }> = [];

  for (let i = 0; i < legacyList.length; i += 1) {
    const raw = legacyList[i];
    const canonical = legacyComplaintToCanonical(raw);
    const sla = evaluateTicketSla(canonical, now);
    if (!sla.isOverdue) continue;

    const p = raw as unknown as Record<string, unknown>;
    const prevLevel = Number(p.escalation_level || 0);
    if (prevLevel >= sla.escalationLevel) continue;

    const promotedPriority =
      sla.escalationLevel === 3 ? 'KRITIS' : canonical.priority === 'RENDAH' ? 'NORMAL' : canonical.priority;

    legacyList[i] = {
      ...raw,
      prioritas: promotedPriority,
      updatedAt: nowIso,
      escalated_at: nowIso,
      escalation_level: sla.escalationLevel,
      escalation_label: sla.escalationLabel,
    } as ComplaintTicket;

    store.messages.push({
      id: `msg-sla-${Date.now()}-${i}`,
      incident_id: canonical.id,
      sender_user_id: actor.id,
      sender_name: 'SLA Watchdog GPS-CC',
      sender_role: 'system',
      audience: 'INTERNAL',
      message_type: 'SYSTEM',
      body: `[ESKALASI OTOMATIS LV.${sla.escalationLevel}] Tiket ${canonical.ticket_number} melewati batas SLA (${sla.overdueHours} jam terlambat). ${sla.escalationLabel}.`,
      created_at: nowIso,
    });

    escalatedTickets.push({
      ticket_number: canonical.ticket_number,
      escalationLevel: sla.escalationLevel as 2 | 3,
      overdueHours: sla.overdueHours,
      label: sla.escalationLabel,
    });
  }

  if (escalatedTickets.length > 0) {
    writeLegacyComplaints(legacyList);
    writeLocalOperationalStore(store);
    await appendAuditEvent({
      actor,
      action: 'RUN_SLA_AUTO_ESCALATION',
      entity_type: 'incident_batch',
      entity_id: `escalated-${escalatedTickets.length}`,
      after_data: { count: escalatedTickets.length, tickets: escalatedTickets.map((t) => t.ticket_number) },
    });
  }

  return {
    checkedCount: legacyList.length,
    escalatedTickets,
  };
}

export async function submitIncidentCompletionProof(params: {
  incidentId: string;
  actor: CommandCenterActor;
  photo_url: string;
  latitude: number;
  longitude: number;
  location_label?: string | null;
  notes?: string | null;
}): Promise<{ ticket: ComplaintTicket; proof: CompletionProofRecord }> {
  const check = validateCompletionProofInput({
    photo_url: params.photo_url,
    latitude: params.latitude,
    longitude: params.longitude,
  });
  if (!check.valid) {
    throw new Error(check.error || 'Bukti penyelesaian tidak valid.');
  }

  const existing = await findCanonicalIncident(params.incidentId);
  if (!existing) throw new Error('NOT_FOUND');

  const now = new Date().toISOString();
  const proof: CompletionProofRecord = {
    photo_url: params.photo_url.trim(),
    latitude: params.latitude,
    longitude: params.longitude,
    location_label: params.location_label || existing.address,
    submitted_by: params.actor.name,
    submitted_at: now,
    notes: params.notes || null,
  };
  const approval: OfficialApprovalRecord = {
    status: 'MENUNGGU_PERSETUJUAN',
  };

  const legacyList = readLegacyComplaints();
  const idx = legacyList.findIndex(
    (c) =>
      c.id === existing.legacy_id ||
      c.id === existing.id ||
      c.nomorTiket === existing.ticket_number
  );
  if (idx !== -1) {
    legacyList[idx] = {
      ...legacyList[idx],
      status: 'DIPROSES',
      canonicalStatus: 'MENUNGGU_PERSETUJUAN',
      updatedAt: now,
      catatanPetugas: `[MENUNGGU PERSETUJUAN PEJABAT] Bukti foto & GPS (${params.latitude.toFixed(5)}, ${params.longitude.toFixed(5)}) diunggah oleh ${params.actor.name}.`,
      completion_proof: proof,
      official_approval: approval,
    } as unknown as ComplaintTicket;
    writeLegacyComplaints(legacyList);
  }

  const updated = await updateCanonicalIncident({
    idOrTicket: existing.id,
    actor: params.actor,
    status: 'MENUNGGU_PERSETUJUAN',
    catatanPetugas: `Bukti penyelesaian diunggah (${params.latitude.toFixed(5)}, ${params.longitude.toFixed(5)}) — menunggu persetujuan pejabat berwenang.`,
  });

  await appendAuditEvent({
    actor: params.actor,
    action: 'SUBMIT_COMPLETION_PROOF',
    entity_type: 'incident',
    entity_id: existing.id,
    after_data: { latitude: proof.latitude, longitude: proof.longitude, status: 'MENUNGGU_PERSETUJUAN' },
  });

  return {
    ticket: updated?.ticket || canonicalIncidentToLegacy(existing),
    proof,
  };
}

export async function approveIncidentCompletion(params: {
  incidentId: string;
  actor: CommandCenterActor;
  decision: 'DISETUJUI' | 'REVISI';
  notes?: string | null;
  notifyCitizen?: boolean;
}): Promise<{ ticket: ComplaintTicket; approval: OfficialApprovalRecord }> {
  if (!canApproveCompletion(params.actor.role)) {
    throw new Error('FORBIDDEN_APPROVAL_ROLE');
  }
  const existing = await findCanonicalIncident(params.incidentId);
  if (!existing) throw new Error('NOT_FOUND');

  const now = new Date().toISOString();
  const approval: OfficialApprovalRecord = {
    status: params.decision,
    approved_by: params.actor.name,
    approved_role: params.actor.role,
    approved_at: now,
    notes: params.notes || null,
  };

  const nextStatus = params.decision === 'DISETUJUI' ? 'SELESAI' : 'DIPROSES';
  const legacyList = readLegacyComplaints();
  const idx = legacyList.findIndex(
    (c) =>
      c.id === existing.legacy_id ||
      c.id === existing.id ||
      c.nomorTiket === existing.ticket_number
  );
  if (idx !== -1) {
    legacyList[idx] = {
      ...legacyList[idx],
      status: nextStatus,
      canonicalStatus: nextStatus,
      updatedAt: now,
      official_approval: approval,
    } as unknown as ComplaintTicket;
    writeLegacyComplaints(legacyList);
  }

  const updated = await updateCanonicalIncident({
    idOrTicket: existing.id,
    actor: params.actor,
    status: nextStatus,
    catatanPetugas:
      params.decision === 'DISETUJUI'
        ? `[DISETUJUI PEJABAT: ${params.actor.name}] ${params.notes || 'Pekerjaan disetujui selesai.'}`
        : `[REVISI PEJABAT: ${params.actor.name}] ${params.notes || 'Perlu perbaikan ulang di lapangan.'}`,
    notifyCitizen: params.notifyCitizen,
  });

  await appendAuditEvent({
    actor: params.actor,
    action: 'OFFICIAL_APPROVAL_DECISION',
    entity_type: 'incident',
    entity_id: existing.id,
    after_data: { decision: params.decision, status: nextStatus, approved_by: params.actor.name },
  });

  return {
    ticket: updated?.ticket || canonicalIncidentToLegacy(existing),
    approval,
  };
}

export async function readOperationsStoreData() {
  const store = readLocalOperationalStore();
  return {
    outages: store.outages,
    officerActivities: store.officer_activities,
    cameras: store.cameras,
  };
}

export async function recordServiceOutage(
  input: {
    service_key: string;
    service_name: string;
    severity?: 'WARNING' | 'CRITICAL';
    summary: string;
  },
  actor: CommandCenterActor
): Promise<ServiceOutageRecord> {
  const now = new Date().toISOString();
  const store = readLocalOperationalStore();
  const record: ServiceOutageRecord = {
    id: `out-${Date.now()}`,
    service_key: input.service_key,
    service_name: input.service_name,
    severity: input.severity === 'CRITICAL' ? 'CRITICAL' : 'WARNING',
    status: 'ACTIVE',
    started_at: now,
    resolved_at: null,
    recovery_minutes: null,
    summary: input.summary,
  };
  store.outages.unshift(record);
  writeLocalOperationalStore(store);
  await appendAuditEvent({
    actor,
    action: 'RECORD_SERVICE_OUTAGE',
    entity_type: 'service_outage',
    entity_id: record.id,
    after_data: { service_key: record.service_key, severity: record.severity },
  });
  return record;
}

export async function resolveServiceOutage(
  input: { outageId: string; root_cause?: string },
  actor: CommandCenterActor
): Promise<ServiceOutageRecord | null> {
  const store = readLocalOperationalStore();
  const row = store.outages.find((o) => o.id === input.outageId);
  if (!row) return null;
  const now = new Date();
  const diffMins = Math.max(
    1,
    Math.round((now.getTime() - new Date(row.started_at).getTime()) / 60000)
  );
  row.status = 'RESOLVED';
  row.resolved_at = now.toISOString();
  row.recovery_minutes = diffMins;
  if (input.root_cause) row.root_cause = input.root_cause;
  writeLocalOperationalStore(store);
  await appendAuditEvent({
    actor,
    action: 'RESOLVE_SERVICE_OUTAGE',
    entity_type: 'service_outage',
    entity_id: row.id,
    after_data: { recovery_minutes: diffMins },
  });
  return row;
}

export async function logFieldOfficerActivity(
  input: {
    officer_name: string;
    unit_label: string;
    bidang: BidangPUPR;
    upt_code?: string | null;
    district: string;
    activity_type: FieldOfficerActivityRecord['activity_type'];
    status: FieldOfficerActivityRecord['status'];
    ticket_or_asset_ref?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    notes?: string | null;
  },
  actor: CommandCenterActor
): Promise<FieldOfficerActivityRecord> {
  const now = new Date().toISOString();
  const store = readLocalOperationalStore();
  const record: FieldOfficerActivityRecord = {
    id: `act-${Date.now()}`,
    officer_name: input.officer_name,
    unit_label: input.unit_label,
    bidang: normalizeBidangCode(input.bidang),
    upt_code: input.upt_code || null,
    district: input.district,
    activity_type: input.activity_type,
    status: input.status,
    ticket_or_asset_ref: input.ticket_or_asset_ref || null,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    reported_at: now,
    notes: input.notes || null,
  };
  store.officer_activities.unshift(record);
  store.officer_activities = store.officer_activities.slice(0, 80);
  writeLocalOperationalStore(store);
  await appendAuditEvent({
    actor,
    action: 'LOG_FIELD_OFFICER_ACTIVITY',
    entity_type: 'field_officer',
    entity_id: record.id,
    after_data: { officer_name: record.officer_name, district: record.district },
  });
  return record;
}

