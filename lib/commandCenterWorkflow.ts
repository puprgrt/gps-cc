import {
  normalizeBidangCode,
  normalizeTicketPriority,
  normalizeTicketStatus,
  type CanonicalPriority,
  type CommandCenterIncidentRecord,
} from '@/lib/commandCenterAnalytics';

export type DispositionTier = 'PIMPINAN' | 'SEKRETARIAT' | 'BIDANG' | 'UPT' | 'TIM_LAPANGAN';

export interface HierarchicalDispositionStep {
  id: string;
  incident_id: string;
  tier: DispositionTier;
  from_role: string;
  from_name: string;
  to_department: string;
  to_upt_code?: string | null;
  assigned_team?: string | null;
  assigned_officer?: string | null;
  instruction: string;
  due_at: string;
  created_at: string;
}

export interface CompletionProofRecord {
  photo_url: string;
  latitude: number;
  longitude: number;
  location_label?: string | null;
  submitted_by: string;
  submitted_at: string;
  notes?: string | null;
}

export interface OfficialApprovalRecord {
  status: 'MENUNGGU_PERSETUJUAN' | 'DISETUJUI' | 'REVISI';
  approved_by?: string | null;
  approved_role?: string | null;
  approved_at?: string | null;
  notes?: string | null;
}

export interface SlaEvaluationResult {
  incident_id: string;
  ticket_number: string;
  priority: CanonicalPriority;
  slaTargetHours: number;
  dueAt: string;
  isOverdue: boolean;
  overdueHours: number;
  remainingHours: number;
  escalationLevel: 0 | 1 | 2 | 3; // 0 = Aman, 1 = Peringatan (>75% SLA), 2 = Eskalasi Bidang/Sekretariat, 3 = Eskalasi Pimpinan
  escalationLabel: string;
}

export interface RepeatComplaintCluster {
  clusterKey: string;
  district: string;
  category: string;
  damageSignature: string;
  occurrences: number;
  openCount: number;
  criticalCount: number;
  latestTicketNumber: string;
  latestCreatedAt: string;
  ticketNumbers: string[];
}

export const SLA_HOURS_BY_PRIORITY: Record<CanonicalPriority, number> = {
  KRITIS: 4,
  TINGGI: 24,
  NORMAL: 72,
  RENDAH: 120,
};

export const OFFICIAL_APPROVAL_ROLES = new Set([
  'super_admin',
  'admin',
  'kepala_dinas',
  'sekretaris_dinas',
  'bidang',
]);

export function computeSlaDueAt(createdAt: string, priorityInput?: string | null, explicitDueAt?: string | null): {
  dueAt: string;
  slaTargetHours: number;
} {
  const priority = normalizeTicketPriority(priorityInput);
  const slaTargetHours = SLA_HOURS_BY_PRIORITY[priority];
  if (explicitDueAt && !Number.isNaN(new Date(explicitDueAt).getTime())) {
    return {
      dueAt: new Date(explicitDueAt).toISOString(),
      slaTargetHours,
    };
  }
  const baseMs = new Date(createdAt).getTime();
  const anchorMs = Number.isNaN(baseMs) ? Date.now() : baseMs;
  return {
    dueAt: new Date(anchorMs + slaTargetHours * 3600 * 1000).toISOString(),
    slaTargetHours,
  };
}

export function evaluateTicketSla(
  incident: Pick<
    CommandCenterIncidentRecord,
    'id' | 'ticket_number' | 'priority' | 'status' | 'created_at' | 'due_at' | 'resolved_at'
  >,
  now: Date = new Date()
): SlaEvaluationResult {
  const priority = normalizeTicketPriority(incident.priority);
  const status = normalizeTicketStatus(incident.status);
  const { dueAt, slaTargetHours } = computeSlaDueAt(incident.created_at, priority, incident.due_at);

  if (status === 'SELESAI' || status === 'DITOLAK') {
    return {
      incident_id: incident.id,
      ticket_number: incident.ticket_number,
      priority,
      slaTargetHours,
      dueAt,
      isOverdue: false,
      overdueHours: 0,
      remainingHours: 0,
      escalationLevel: 0,
      escalationLabel: status === 'SELESAI' ? 'Tuntas Sesuai Alur' : 'Ditutup / Ditolak',
    };
  }

  const createdMs = new Date(incident.created_at).getTime() || now.getTime();
  const dueMs = new Date(dueAt).getTime();
  const diffHours = (dueMs - now.getTime()) / 3600000;
  const elapsedRatio = Math.max(0, (now.getTime() - createdMs) / Math.max(1, dueMs - createdMs));

  if (diffHours < 0) {
    const overdueHours = Math.round(Math.abs(diffHours) * 10) / 10;
    const escalationLevel: 2 | 3 = overdueHours >= 12 || priority === 'KRITIS' ? 3 : 2;
    return {
      incident_id: incident.id,
      ticket_number: incident.ticket_number,
      priority,
      slaTargetHours,
      dueAt,
      isOverdue: true,
      overdueHours,
      remainingHours: 0,
      escalationLevel,
      escalationLabel:
        escalationLevel === 3
          ? 'Eskalasi Otomatis Pimpinan (Lewat Batas SLA)'
          : 'Eskalasi Otomatis Sekretariat & Bidang',
    };
  }

  if (elapsedRatio >= 0.75) {
    return {
      incident_id: incident.id,
      ticket_number: incident.ticket_number,
      priority,
      slaTargetHours,
      dueAt,
      isOverdue: false,
      overdueHours: 0,
      remainingHours: Math.round(diffHours * 10) / 10,
      escalationLevel: 1,
      escalationLabel: 'Mendekati Batas SLA',
    };
  }

  return {
    incident_id: incident.id,
    ticket_number: incident.ticket_number,
    priority,
    slaTargetHours,
    dueAt,
    isOverdue: false,
    overdueHours: 0,
    remainingHours: Math.round(diffHours * 10) / 10,
    escalationLevel: 0,
    escalationLabel: 'Dalam Target SLA',
  };
}

export function validateCompletionProofInput(input: {
  photo_url?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}): { valid: boolean; error?: string } {
  const photo = String(input.photo_url || '').trim();
  if (!photo) {
    return { valid: false, error: 'Bukti foto penyelesaian lapangan wajib disertakan.' };
  }
  if (
    typeof input.latitude !== 'number' ||
    !Number.isFinite(input.latitude) ||
    typeof input.longitude !== 'number' ||
    !Number.isFinite(input.longitude)
  ) {
    return { valid: false, error: 'Koordinat lokasi GPS penyelesaian wajib valid.' };
  }
  if (input.latitude < -11 || input.latitude > 6 || input.longitude < 95 || input.longitude > 142) {
    return { valid: false, error: 'Koordinat GPS berada di luar wilayah Indonesia.' };
  }
  return { valid: true };
}

export function canApproveCompletion(actorRole: string): boolean {
  return OFFICIAL_APPROVAL_ROLES.has(String(actorRole || '').trim().toLowerCase());
}

export function getNextDispositionTier(currentTier?: DispositionTier | null, actorRole?: string): DispositionTier {
  if (currentTier) {
    if (currentTier === 'PIMPINAN') return 'SEKRETARIAT';
    if (currentTier === 'SEKRETARIAT') return 'BIDANG';
    if (currentTier === 'BIDANG') return 'UPT';
    return 'TIM_LAPANGAN';
  }
  const r = String(actorRole || '').toLowerCase();
  if (r === 'kepala_dinas' || r === 'super_admin' || r === 'admin') return 'SEKRETARIAT';
  if (r === 'sekretaris_dinas' || r === 'operator') return 'BIDANG';
  if (r === 'bidang') return 'UPT';
  return 'TIM_LAPANGAN';
}

export function analyzeRepeatComplaints(
  incidents: ReadonlyArray<CommandCenterIncidentRecord>,
  minOccurrences = 2
): RepeatComplaintCluster[] {
  const map = new Map<
    string,
    {
      district: string;
      category: string;
      damageSignature: string;
      items: CommandCenterIncidentRecord[];
    }
  >();

  for (const item of incidents) {
    const district = (item.district || 'Garut').trim() || 'Garut';
    const category = (item.category || normalizeBidangCode(item.department)).trim();
    const keywords = `${item.title} ${item.description}`.toLowerCase();

    let signature = category;
    if (keywords.includes('berlubang') || keywords.includes('lubang') || keywords.includes('aspal')) {
      signature = 'Jalan Berlubang / Aspal Rusak';
    } else if (keywords.includes('longsor') || keywords.includes('amblas') || keywords.includes('kirmir')) {
      signature = 'Longsor / Amblas / Kirmir';
    } else if (keywords.includes('banjir') || keywords.includes('genangan') || keywords.includes('drainase')) {
      signature = 'Drainase Tersumbat / Genangan';
    } else if (keywords.includes('irigasi') || keywords.includes('tanggul') || keywords.includes('bendung')) {
      signature = 'Saluran Irigasi / Tanggul';
    } else if (keywords.includes('jembatan') || keywords.includes('abutmen')) {
      signature = 'Kerusakan Jembatan';
    } else if (keywords.includes('air bersih') || keywords.includes('pipa') || keywords.includes('spam')) {
      signature = 'Pipa Air Bersih / AMPL';
    }

    const clusterKey = `${district.toLowerCase()}::${signature.toLowerCase()}`;
    const existing = map.get(clusterKey) || {
      district,
      category,
      damageSignature: signature,
      items: [],
    };
    existing.items.push(item);
    map.set(clusterKey, existing);
  }

  const clusters: RepeatComplaintCluster[] = [];
  for (const [clusterKey, bucket] of Array.from(map.entries())) {
    if (bucket.items.length < minOccurrences) continue;
    const sorted = bucket.items
      .slice()
      .sort((a: CommandCenterIncidentRecord, b: CommandCenterIncidentRecord) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    let openCount = 0;
    let criticalCount = 0;
    for (const it of sorted) {
      const st = normalizeTicketStatus(it.status);
      const pr = normalizeTicketPriority(it.priority);
      if (st !== 'SELESAI' && st !== 'DITOLAK') openCount += 1;
      if (pr === 'KRITIS' || pr === 'TINGGI') criticalCount += 1;
    }

    clusters.push({
      clusterKey,
      district: bucket.district,
      category: bucket.category,
      damageSignature: bucket.damageSignature,
      occurrences: sorted.length,
      openCount,
      criticalCount,
      latestTicketNumber: sorted[0].ticket_number,
      latestCreatedAt: sorted[0].created_at,
      ticketNumbers: sorted.map((s: CommandCenterIncidentRecord) => s.ticket_number),
    });
  }

  return clusters.sort((a, b) => b.occurrences - a.occurrences || b.openCount - a.openCount);
}
