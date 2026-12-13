import { BIDANG_LIST_ORDER, BIDANG_META_MAP } from '@/constants/bidangCatalog';
import { UPT_KECAMATAN_LIST } from '@/constants/uptCatalog';
import type { BidangPUPR } from '@/domain/models';
import { normalizeBidangCode, normalizeTicketStatus, type CommandCenterIncidentRecord } from '@/lib/commandCenterAnalytics';

export interface ServiceOutageRecord {
  id: string;
  service_key: string;
  service_name: string;
  severity: 'WARNING' | 'CRITICAL';
  status: 'ACTIVE' | 'RESOLVED';
  started_at: string;
  resolved_at?: string | null;
  recovery_minutes?: number | null;
  summary: string;
  root_cause?: string | null;
}

export interface FieldOfficerActivityRecord {
  id: string;
  officer_name: string;
  unit_label: string;
  bidang: BidangPUPR;
  upt_code?: string | null;
  district: string;
  activity_type: 'INSPEKSI_ASET' | 'PENANGANAN_TIKET' | 'SURVEI_LOKASI' | 'PATROLI_RUTIN';
  status: 'BERTUGAS' | 'PERJALANAN' | 'SELESAI' | 'SIAGA';
  ticket_or_asset_ref?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  reported_at: string;
  notes?: string | null;
}

export interface OperationalAlertItem {
  id: string;
  code: string;
  severity: 'CRITICAL' | 'WARNING';
  service: string;
  message: string;
  triggeredAt: string;
}

export interface UnitReadinessItem {
  unitId: string;
  unitType: 'BIDANG' | 'UPT';
  label: string;
  readinessScore: number; // 0-100
  readinessLevel: 'SIAGA_PENUH' | 'TERKENDALI' | 'BEBAN_TINGGI';
  activeTickets: number;
  activeOfficers: number;
  slaCompliancePct: number;
}

export interface OutageAnalyticsSummary {
  activeOutages: number;
  resolvedOutages: number;
  mttrMinutes: number;
  availabilityPct: number;
}

export function detectServiceDisconnectionAlerts(params: {
  webOnline: boolean;
  baileysOnline: boolean;
  offlineCameraCount: number;
  activeOutages: ReadonlyArray<ServiceOutageRecord>;
  now?: Date;
}): OperationalAlertItem[] {
  const alerts: OperationalAlertItem[] = [];
  const ts = (params.now || new Date()).toISOString();

  if (!params.webOnline) {
    alerts.push({
      id: 'alert-web-down',
      code: 'WEB_APP_OFFLINE',
      severity: 'CRITICAL',
      service: 'GPS-CC Web Core',
      message: 'Aplikasi web Command Center tidak merespons probe kesehatan.',
      triggeredAt: ts,
    });
  }

  if (!params.baileysOnline) {
    alerts.push({
      id: 'alert-wa-down',
      code: 'WHATSAPP_GATEWAY_DISCONNECTED',
      severity: 'CRITICAL',
      service: 'WhatsApp Gateway PURI',
      message: 'Koneksi socket WhatsApp Gateway terputus; pesan warga dialihkan ke antrean cadangan.',
      triggeredAt: ts,
    });
  }

  if (params.offlineCameraCount > 0) {
    alerts.push({
      id: 'alert-cctv-offline',
      code: 'CCTV_FEED_INTERRUPTED',
      severity: 'WARNING',
      service: 'Jaringan CCTV Pengawasan',
      message: `${params.offlineCameraCount} titik kamera CCTV terdeteksi offline atau dalam pemeliharaan.`,
      triggeredAt: ts,
    });
  }

  for (const out of params.activeOutages) {
    if (out.status === 'ACTIVE') {
      alerts.push({
        id: `alert-outage-${out.id}`,
        code: out.service_key,
        severity: out.severity,
        service: out.service_name,
        message: out.summary,
        triggeredAt: out.started_at,
      });
    }
  }

  return alerts;
}

export function computeOutageMttrAndAvailability(
  outages: ReadonlyArray<ServiceOutageRecord>,
  windowDays = 30
): OutageAnalyticsSummary {
  let activeOutages = 0;
  let resolvedOutages = 0;
  let totalDowntimeMinutes = 0;
  let resolvedRecoverySum = 0;

  for (const out of outages) {
    if (out.status === 'ACTIVE') {
      activeOutages += 1;
      continue;
    }
    resolvedOutages += 1;
    let mins = typeof out.recovery_minutes === 'number' && Number.isFinite(out.recovery_minutes)
      ? Math.max(0, out.recovery_minutes)
      : 0;
    if (mins === 0 && out.resolved_at) {
      const diff = (new Date(out.resolved_at).getTime() - new Date(out.started_at).getTime()) / 60000;
      if (Number.isFinite(diff) && diff > 0) mins = Math.round(diff);
    }
    resolvedRecoverySum += mins;
    totalDowntimeMinutes += mins;
  }

  const mttrMinutes = resolvedOutages > 0 ? Math.round(resolvedRecoverySum / resolvedOutages) : 0;
  const totalWindowMinutes = Math.max(1, windowDays * 24 * 60);
  const availabilityPct = Math.max(
    0,
    Math.min(100, Math.round(((totalWindowMinutes - totalDowntimeMinutes) / totalWindowMinutes) * 1000) / 10)
  );

  return {
    activeOutages,
    resolvedOutages,
    mttrMinutes,
    availabilityPct,
  };
}

export function computeUnitOperationalReadiness(params: {
  incidents: ReadonlyArray<CommandCenterIncidentRecord>;
  officerActivities: ReadonlyArray<FieldOfficerActivityRecord>;
}): {
  bidangReadiness: UnitReadinessItem[];
  uptReadiness: UnitReadinessItem[];
} {
  const bidangReadiness: UnitReadinessItem[] = BIDANG_LIST_ORDER.map((bidang) => {
    const meta = BIDANG_META_MAP[bidang];
    const rows = params.incidents.filter((i) => normalizeBidangCode(i.department) === bidang);
    const activeRows = rows.filter((i) => {
      const s = normalizeTicketStatus(i.status);
      return s !== 'SELESAI' && s !== 'DITOLAK';
    });
    const resolvedRows = rows.filter((i) => normalizeTicketStatus(i.status) === 'SELESAI');
    const officers = params.officerActivities.filter(
      (a) => a.bidang === bidang && a.status !== 'SELESAI'
    );
    const slaCompliancePct =
      rows.length > 0 ? Math.round((resolvedRows.length / rows.length) * 100) : 100;
    const backlogPenalty = Math.min(35, activeRows.length * 6);
    const readinessScore = Math.max(
      40,
      Math.min(100, Math.round(85 + Math.min(15, officers.length * 5) - backlogPenalty))
    );

    const readinessLevel: UnitReadinessItem['readinessLevel'] =
      readinessScore >= 82 ? 'SIAGA_PENUH' : readinessScore >= 65 ? 'TERKENDALI' : 'BEBAN_TINGGI';

    return {
      unitId: bidang,
      unitType: 'BIDANG',
      label: meta.shortLabel,
      readinessScore,
      readinessLevel,
      activeTickets: activeRows.length,
      activeOfficers: officers.length,
      slaCompliancePct,
    };
  });

  // Top operational UPTs with activity or fallback primary regions
  const activeUpts = UPT_KECAMATAN_LIST.filter((u) =>
    params.incidents.some((i) =>
      String(i.district || '').toLowerCase().includes(u.kecamatan.toLowerCase())
    ) ||
    params.officerActivities.some((o) =>
      String(o.district || '').toLowerCase().includes(u.kecamatan.toLowerCase())
    )
  );
  const uptPool = activeUpts.length >= 4 ? activeUpts.slice(0, 8) : UPT_KECAMATAN_LIST.slice(0, 8);

  const uptReadiness: UnitReadinessItem[] = uptPool.map((upt) => {
    const rows = params.incidents.filter((i) =>
      String(i.district || '').toLowerCase().includes(upt.kecamatan.toLowerCase())
    );
    const activeRows = rows.filter((i) => {
      const s = normalizeTicketStatus(i.status);
      return s !== 'SELESAI' && s !== 'DITOLAK';
    });
    const resolvedRows = rows.filter((i) => normalizeTicketStatus(i.status) === 'SELESAI');
    const officers = params.officerActivities.filter(
      (a) =>
        (a.upt_code === upt.uptId ||
          String(a.district || '').toLowerCase().includes(upt.kecamatan.toLowerCase())) &&
        a.status !== 'SELESAI'
    );
    const slaCompliancePct =
      rows.length > 0 ? Math.round((resolvedRows.length / rows.length) * 100) : 100;
    const readinessScore = Math.max(
      45,
      Math.min(100, 88 + Math.min(12, officers.length * 6) - Math.min(35, activeRows.length * 8))
    );
    const readinessLevel: UnitReadinessItem['readinessLevel'] =
      readinessScore >= 82 ? 'SIAGA_PENUH' : readinessScore >= 65 ? 'TERKENDALI' : 'BEBAN_TINGGI';

    return {
      unitId: upt.uptId,
      unitType: 'UPT',
      label: upt.namaUpt,
      readinessScore,
      readinessLevel,
      activeTickets: activeRows.length,
      activeOfficers: officers.length,
      slaCompliancePct,
    };
  });

  return { bidangReadiness, uptReadiness };
}
