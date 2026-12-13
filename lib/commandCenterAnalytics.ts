import { BIDANG_LIST_ORDER, BIDANG_META_MAP } from '@/constants/bidangCatalog';
import type { BidangPUPR } from '@/domain/models';

export type CanonicalIncidentStatus =
  | 'PENDING'
  | 'VERIFIKASI'
  | 'DIDISPOSISIKAN'
  | 'DIPROSES'
  | 'MENUNGGU_PERSETUJUAN'
  | 'SELESAI'
  | 'DITOLAK';

export type CanonicalPriority = 'RENDAH' | 'NORMAL' | 'TINGGI' | 'KRITIS';

export type CanonicalCctvStreamType =
  | 'HLS'
  | 'MP4'
  | 'RTSP'
  | 'DASH'
  | 'MJPEG'
  | 'SNAPSHOT'
  | 'UNKNOWN';

export type CanonicalCctvStatus = 'ONLINE' | 'OFFLINE' | 'DEGRADED' | 'MAINTENANCE' | 'UNKNOWN';

export interface CommandCenterIncidentRecord {
  id: string;
  legacy_id?: string | null;
  ticket_number: string;
  reporter_name: string;
  reporter_phone?: string | null;
  title: string;
  description: string;
  category: string;
  department: string;
  upt_code?: string | null;
  priority: string;
  status: string;
  address: string;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  source?: string;
  due_at?: string | null;
  resolved_at?: string | null;
  escalated_at?: string | null;
  escalation_level?: number | null;
  assigned_team?: string | null;
  assigned_officer?: string | null;
  created_at: string;
  updated_at: string;
  legacy_payload?: Record<string, unknown> | null;
}

export interface CommandCenterAssetRecord {
  id: string;
  asset_code?: string | null;
  asset_group?: string | null;
  subgroup?: string | null;
  asset_type: string;
  name: string;
  description?: string | null;
  bidang?: string | null;
  address?: string | null;
  district?: string | null;
  village?: string | null;
  latitude: number;
  longitude: number;
  geometry_type?: string | null;
  geojson?: { type: string; coordinates: unknown } | null;
  length_m?: number;
  area_m2?: number;
  condition: string;
  is_uninspected?: boolean;
  source?: string;
  observed_at?: string | null;
  updated_at?: string;
}

export interface CommandCenterCameraRecord {
  id: string;
  external_id?: string | null;
  name: string;
  provider: string;
  stream_type?: string | null;
  playback_url?: string | null;
  address?: string | null;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  status: string;
  last_seen_at?: string | null;
  last_checked_at?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface CommandCenterHeartbeatRecord {
  id: number | string;
  service_name: string;
  environment: string;
  status: string;
  latency_ms?: number | null;
  cpu_percent?: number | null;
  memory_percent?: number | null;
  disk_percent?: number | null;
  uptime_seconds?: number | null;
  details?: Record<string, unknown> | null;
  observed_at: string;
}

export interface CommandCenterStats {
  total: number;
  pending: number;
  verifikasi: number;
  didisposisikan: number;
  diproses: number;
  active: number;
  resolved: number;
  rejected: number;
  kritis: number;
  tinggi: number;
  normal: number;
  rendah: number;
  completionRatePct: number;
  geotaggedCount: number;
}

export interface BidangPerformanceSummary {
  bidang: BidangPUPR;
  shortLabel: string;
  namaBidang: string;
  accentColor: string;
  total: number;
  pending: number;
  active: number;
  resolved: number;
  critical: number;
  completionRatePct: number;
}

export interface DistrictHotspotSummary {
  district: string;
  total: number;
  open: number;
  critical: number;
  resolved: number;
}

export interface DailyTrendPoint {
  dateKey: string;
  label: string;
  masuk: number;
  selesai: number;
  kritis: number;
}

export interface ServicePortfolioItem {
  key: string;
  label: string;
  bidang: string;
  matchedTickets: number;
}

const VALID_BIDANG = new Set<BidangPUPR>(BIDANG_LIST_ORDER);

export function normalizeTicketStatus(raw?: string | null): CanonicalIncidentStatus {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'VERIFIKASI') return 'VERIFIKASI';
  if (s === 'DIDISPOSISIKAN' || s === 'DISPOSISI') return 'DIDISPOSISIKAN';
  if (s === 'DIPROSES' || s === 'PROSES' || s === 'IN_PROGRESS') return 'DIPROSES';
  if (s === 'MENUNGGU_PERSETUJUAN' || s === 'AWAITING_APPROVAL') return 'MENUNGGU_PERSETUJUAN';
  if (s === 'SELESAI' || s === 'RESOLVED' || s === 'CLOSED') return 'SELESAI';
  if (s === 'DITOLAK' || s === 'REJECTED') return 'DITOLAK';
  return 'PENDING';
}

export function normalizeTicketPriority(raw?: string | null): CanonicalPriority {
  const p = String(raw || '').trim().toUpperCase();
  if (p === 'KRITIS' || p === 'DARURAT' || p === 'CRITICAL') return 'KRITIS';
  if (p === 'TINGGI' || p === 'HIGH') return 'TINGGI';
  if (p === 'RENDAH' || p === 'LOW') return 'RENDAH';
  return 'NORMAL';
}

export function normalizeBidangCode(raw?: string | null): BidangPUPR {
  const upper = String(raw || '').trim().toUpperCase().replace(/\s+/g, '_');
  if (VALID_BIDANG.has(upper as BidangPUPR)) {
    return upper as BidangPUPR;
  }
  if (upper.includes('BINA') || upper.includes('JALAN') || upper.includes('JEMBATAN')) return 'BINA_MARGA';
  if (upper.includes('SDA') || upper.includes('AIR') || upper.includes('IRIGASI') || upper.includes('BANJIR')) return 'SDA';
  if (upper.includes('GEDUNG') || upper.includes('PBG') || upper.includes('SLF')) return 'BANGUNAN_GEDUNG';
  if (upper.includes('RUANG') || upper.includes('KRK') || upper.includes('PKKPR')) return 'PENATAAN_RUANG';
  if (upper.includes('AMPL') || upper.includes('MINUM') || upper.includes('SANITASI')) return 'AMPL';
  if (upper.includes('JAKON') || upper.includes('KONSTRUKSI')) return 'JASA_KONSTRUKSI';
  return 'SEKRETARIAT';
}

const VALID_CCTV_STREAM_TYPES = new Set<CanonicalCctvStreamType>([
  'HLS',
  'MP4',
  'RTSP',
  'DASH',
  'MJPEG',
  'SNAPSHOT',
  'UNKNOWN',
]);

export function inferCctvStreamTypeFromUrl(playbackUrl?: string | null): CanonicalCctvStreamType | null {
  const raw = String(playbackUrl || '').trim().toLowerCase();
  if (!raw) return null;
  if (raw.startsWith('rtsp://')) return 'RTSP';
  const pathOnly = raw.split('?')[0].split('#')[0];
  if (pathOnly.endsWith('.mp4') || pathOnly.includes('/mp4/')) return 'MP4';
  if (pathOnly.endsWith('.m3u8') || pathOnly.includes('/hls/')) return 'HLS';
  if (pathOnly.endsWith('.mpd')) return 'DASH';
  if (pathOnly.endsWith('.mjpg') || pathOnly.endsWith('.mjpeg') || pathOnly.includes('/mjpeg')) {
    return 'MJPEG';
  }
  if (
    pathOnly.endsWith('.jpg') ||
    pathOnly.endsWith('.jpeg') ||
    pathOnly.endsWith('.png') ||
    pathOnly.includes('/jpeg') ||
    pathOnly.includes('snapshot')
  ) {
    return 'SNAPSHOT';
  }
  return null;
}

export function normalizeCctvStreamType(
  streamType?: string | null,
  playbackUrl?: string | null
): CanonicalCctvStreamType {
  const explicit = String(streamType || '').trim().toUpperCase() as CanonicalCctvStreamType;
  if (explicit && explicit !== 'UNKNOWN' && VALID_CCTV_STREAM_TYPES.has(explicit)) {
    return explicit;
  }
  const inferred = inferCctvStreamTypeFromUrl(playbackUrl);
  if (inferred) return inferred;
  return String(playbackUrl || '').trim() ? 'HLS' : 'UNKNOWN';
}

export function normalizeCctvStatus(
  status?: string | null,
  playbackUrl?: string | null
): CanonicalCctvStatus {
  const s = String(status || '').trim().toUpperCase();
  if (s === 'ONLINE' || s === 'OFFLINE' || s === 'DEGRADED' || s === 'MAINTENANCE') {
    return s;
  }
  return String(playbackUrl || '').trim() ? 'ONLINE' : 'UNKNOWN';
}

export function computeCommandCenterStats(
  incidents: ReadonlyArray<Pick<CommandCenterIncidentRecord, 'status' | 'priority' | 'latitude' | 'longitude'>>
): CommandCenterStats {
  let pending = 0;
  let verifikasi = 0;
  let didisposisikan = 0;
  let diproses = 0;
  let resolved = 0;
  let rejected = 0;
  let kritis = 0;
  let tinggi = 0;
  let normal = 0;
  let rendah = 0;
  let geotaggedCount = 0;

  for (const item of incidents) {
    const status = normalizeTicketStatus(item.status);
    const priority = normalizeTicketPriority(item.priority);

    if (status === 'PENDING') pending += 1;
    else if (status === 'VERIFIKASI') verifikasi += 1;
    else if (status === 'DIDISPOSISIKAN') didisposisikan += 1;
    else if (status === 'DIPROSES' || status === 'MENUNGGU_PERSETUJUAN') diproses += 1;
    else if (status === 'SELESAI') resolved += 1;
    else if (status === 'DITOLAK') rejected += 1;

    if (priority === 'KRITIS') kritis += 1;
    else if (priority === 'TINGGI') tinggi += 1;
    else if (priority === 'RENDAH') rendah += 1;
    else normal += 1;

    if (
      typeof item.latitude === 'number' &&
      Number.isFinite(item.latitude) &&
      typeof item.longitude === 'number' &&
      Number.isFinite(item.longitude)
    ) {
      geotaggedCount += 1;
    }
  }

  const total = incidents.length;
  const active = didisposisikan + diproses;
  const completionRatePct = total > 0 ? Math.round((resolved / total) * 100) : 0;

  return {
    total,
    pending: pending + verifikasi,
    verifikasi,
    didisposisikan,
    diproses,
    active,
    resolved,
    rejected,
    kritis,
    tinggi,
    normal: normal + rendah,
    rendah,
    completionRatePct,
    geotaggedCount,
  };
}

export function computeBidangPerformance(
  incidents: ReadonlyArray<Pick<CommandCenterIncidentRecord, 'department' | 'status' | 'priority'>>
): BidangPerformanceSummary[] {
  return BIDANG_LIST_ORDER.map((bidang) => {
    const meta = BIDANG_META_MAP[bidang];
    const rows = incidents.filter((item) => normalizeBidangCode(item.department) === bidang);
    const stats = computeCommandCenterStats(
      rows.map((r) => ({ ...r, latitude: null, longitude: null }))
    );

    return {
      bidang,
      shortLabel: meta.shortLabel,
      namaBidang: meta.namaBidang,
      accentColor: meta.accentColor,
      total: stats.total,
      pending: stats.pending,
      active: stats.active,
      resolved: stats.resolved,
      critical: stats.kritis,
      completionRatePct: stats.total > 0 ? stats.completionRatePct : 100,
    };
  });
}

export function computeDistrictHotspots(
  incidents: ReadonlyArray<Pick<CommandCenterIncidentRecord, 'district' | 'address' | 'status' | 'priority'>>,
  limit = 10
): DistrictHotspotSummary[] {
  const map = new Map<string, DistrictHotspotSummary>();

  for (const item of incidents) {
    const rawDistrict = (item.district || '').trim();
    const district = rawDistrict || 'Belum Tercatat';
    const current = map.get(district) || {
      district,
      total: 0,
      open: 0,
      critical: 0,
      resolved: 0,
    };
    const status = normalizeTicketStatus(item.status);
    const priority = normalizeTicketPriority(item.priority);

    current.total += 1;
    if (status === 'SELESAI') {
      current.resolved += 1;
    } else if (status !== 'DITOLAK') {
      current.open += 1;
    }
    if (priority === 'KRITIS' && status !== 'SELESAI' && status !== 'DITOLAK') {
      current.critical += 1;
    }
    map.set(district, current);
  }

  return Array.from(map.values())
    .sort((a, b) => b.open - a.open || b.critical - a.critical || b.total - a.total)
    .slice(0, Math.max(1, limit));
}

export function computeCategoryDistribution(
  incidents: ReadonlyArray<Pick<CommandCenterIncidentRecord, 'category'>>,
  limit = 8
): Array<{ category: string; count: number }> {
  const map = new Map<string, number>();
  for (const item of incidents) {
    const category = (item.category || 'Lainnya').trim() || 'Lainnya';
    map.set(category, (map.get(category) || 0) + 1);
  }
  return Array.from(map.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category))
    .slice(0, Math.max(1, limit));
}

export function computeDailyTrend(
  incidents: ReadonlyArray<Pick<CommandCenterIncidentRecord, 'created_at' | 'status' | 'priority'>>,
  maxDays = 10
): DailyTrendPoint[] {
  const buckets = new Map<string, DailyTrendPoint>();

  for (const item of incidents) {
    const parsed = new Date(item.created_at);
    if (Number.isNaN(parsed.getTime())) continue;
    const dateKey = parsed.toISOString().slice(0, 10);
    const label = parsed.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
    const entry = buckets.get(dateKey) || { dateKey, label, masuk: 0, selesai: 0, kritis: 0 };
    entry.masuk += 1;
    if (normalizeTicketStatus(item.status) === 'SELESAI') entry.selesai += 1;
    if (normalizeTicketPriority(item.priority) === 'KRITIS') entry.kritis += 1;
    buckets.set(dateKey, entry);
  }

  return Array.from(buckets.values())
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .slice(-Math.max(1, maxDays));
}

export function filterIncidents(
  incidents: ReadonlyArray<CommandCenterIncidentRecord>,
  filters: {
    search?: string;
    status?: string;
    priority?: string;
    department?: string;
  }
): CommandCenterIncidentRecord[] {
  const q = (filters.search || '').trim().toLowerCase();
  const statusFilter = (filters.status || 'ALL').trim().toUpperCase();
  const priorityFilter = (filters.priority || 'ALL').trim().toUpperCase();
  const departmentFilter = (filters.department || 'ALL').trim().toUpperCase();

  return incidents.filter((item) => {
    const normalizedStatus = normalizeTicketStatus(item.status);
    const normalizedPriority = normalizeTicketPriority(item.priority);
    const normalizedDept = normalizeBidangCode(item.department);

    if (statusFilter !== 'ALL' && statusFilter !== 'SEMUA') {
      if (statusFilter === 'AKTIF') {
        if (normalizedStatus !== 'DIDISPOSISIKAN' && normalizedStatus !== 'DIPROSES') return false;
      } else if (statusFilter === 'MENUNGGU') {
        if (normalizedStatus !== 'PENDING' && normalizedStatus !== 'VERIFIKASI') return false;
      } else if (normalizedStatus !== statusFilter) {
        return false;
      }
    }

    if (priorityFilter !== 'ALL' && priorityFilter !== 'SEMUA' && normalizedPriority !== priorityFilter) {
      return false;
    }

    if (departmentFilter !== 'ALL' && departmentFilter !== 'SEMUA' && normalizedDept !== departmentFilter) {
      return false;
    }

    if (q) {
      const hay = [
        item.ticket_number,
        item.title,
        item.reporter_name,
        item.address,
        item.district,
        item.category,
        item.department,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

export function filterMapPoints(params: {
  assets: ReadonlyArray<CommandCenterAssetRecord>;
  incidents: ReadonlyArray<CommandCenterIncidentRecord>;
  cameras: ReadonlyArray<CommandCenterCameraRecord>;
  query?: string;
  showAssets?: boolean;
  showIncidents?: boolean;
  showCameras?: boolean;
}) {
  const q = (params.query || '').trim().toLowerCase();
  const matches = (fields: Array<string | null | undefined>) =>
    !q || fields.some((v) => String(v || '').toLowerCase().includes(q));

  const assets =
    params.showAssets === false
      ? []
      : params.assets.filter(
          (a) =>
            Number.isFinite(a.latitude) &&
            Number.isFinite(a.longitude) &&
            matches([a.name, a.asset_type, a.asset_code, a.address, a.district, a.condition])
        );

  const incidents =
    params.showIncidents === false
      ? []
      : params.incidents.filter(
          (i) =>
            typeof i.latitude === 'number' &&
            Number.isFinite(i.latitude) &&
            typeof i.longitude === 'number' &&
            Number.isFinite(i.longitude) &&
            matches([i.ticket_number, i.title, i.address, i.district, i.department, i.category])
        );

  const cameras =
    params.showCameras === false
      ? []
      : params.cameras.filter(
          (c) =>
            typeof c.latitude === 'number' &&
            Number.isFinite(c.latitude) &&
            typeof c.longitude === 'number' &&
            Number.isFinite(c.longitude) &&
            matches([c.name, c.provider, c.address, c.district, c.status])
        );

  return { assets, incidents, cameras };
}

export function getLatestHeartbeats(
  heartbeats: ReadonlyArray<CommandCenterHeartbeatRecord>
): CommandCenterHeartbeatRecord[] {
  const latest = new Map<string, CommandCenterHeartbeatRecord>();
  for (const hb of heartbeats) {
    const key = hb.service_name || 'unknown';
    const existing = latest.get(key);
    if (!existing || new Date(hb.observed_at).getTime() > new Date(existing.observed_at).getTime()) {
      latest.set(key, hb);
    }
  }
  return Array.from(latest.values()).sort((a, b) => a.service_name.localeCompare(b.service_name));
}

const PUPR_PORTFOLIO_CATALOG: Array<{ key: string; label: string; bidang: string; keywords: string[] }> = [
  { key: 'PBG', label: 'PBG', bidang: 'BANGUNAN_GEDUNG', keywords: ['pbg', 'imb', 'bangunan gedung'] },
  { key: 'SLF', label: 'SLF', bidang: 'BANGUNAN_GEDUNG', keywords: ['slf', 'laik fungsi', 'sertifikat laik'] },
  { key: 'KRK', label: 'KRK', bidang: 'PENATAAN_RUANG', keywords: ['krk', 'keterangan rencana'] },
  { key: 'PKKPR', label: 'PKKPR', bidang: 'PENATAAN_RUANG', keywords: ['pkkpr', 'tata ruang', 'zonasi'] },
  { key: 'PEIL_BANJIR', label: 'Peil Banjir', bidang: 'SDA', keywords: ['peil', 'banjir', 'genangan', 'drainase'] },
  { key: 'IRIGASI', label: 'Irigasi', bidang: 'SDA', keywords: ['irigasi', 'sungai', 'tanggul', 'kirmir'] },
  { key: 'RUMIJA', label: 'RUMIJA & Jalan', bidang: 'BINA_MARGA', keywords: ['rumija', 'sempadan jalan', 'jalan', 'jembatan'] },
  { key: 'SITEPLAN', label: 'Siteplan & AMPL', bidang: 'AMPL', keywords: ['siteplan', 'psu', 'air minum', 'sanitasi', 'spam'] },
];

export function computeServicePortfolio(
  incidents: ReadonlyArray<Pick<CommandCenterIncidentRecord, 'category' | 'title' | 'description'>>
): ServicePortfolioItem[] {
  return PUPR_PORTFOLIO_CATALOG.map((svc) => {
    const matchedTickets = incidents.filter((item) => {
      const hay = `${item.category || ''} ${item.title || ''} ${item.description || ''}`.toLowerCase();
      return svc.keywords.some((kw) => hay.includes(kw));
    }).length;
    return {
      key: svc.key,
      label: svc.label,
      bidang: svc.bidang,
      matchedTickets,
    };
  });
}

export function prioritizeEscalations(
  incidents: ReadonlyArray<CommandCenterIncidentRecord>,
  limit = 10
): CommandCenterIncidentRecord[] {
  const rank: Record<CanonicalPriority, number> = {
    KRITIS: 4,
    TINGGI: 3,
    NORMAL: 2,
    RENDAH: 1,
  };

  return incidents
    .filter((item) => {
      const st = normalizeTicketStatus(item.status);
      return st !== 'SELESAI' && st !== 'DITOLAK';
    })
    .slice()
    .sort((a, b) => {
      const diff = rank[normalizeTicketPriority(b.priority)] - rank[normalizeTicketPriority(a.priority)];
      if (diff !== 0) return diff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    })
    .slice(0, Math.max(1, limit));
}
