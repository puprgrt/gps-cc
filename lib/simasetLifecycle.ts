import type {
  AssetCondition,
  AssetGroup,
  SimasetAssetRecord,
  SimasetDocumentRecord,
  SimasetInspectionRecord,
  SimasetMaintenanceRecord,
  SimasetWaReportRecord,
  YearlyConditionRecord,
} from '@/domain/simaset';
import { ASSET_CONDITION_META, normalizeAssetCondition } from '@/lib/simasetCore';

export interface DamageAssessmentResult {
  condition: AssetCondition;
  conditionScore: number; // 0..100 (100 = prima)
  damageScore: number; // 0..100 (100 = rusak total)
  damageGradeLabel: string;
  recommendedAction: 'MONITORING_RUTIN' | 'PEMELIHARAAN_RUTIN' | 'PEMELIHARAAN_BERKALA' | 'REHABILITASI_SEGERA' | 'TANGGAP_DARURAT';
}

export interface InspectionScheduleStatus {
  assetId: string;
  intervalDays: number;
  lastInspectedAt: string | null;
  nextDueAt: string;
  status: 'TERJADWAL' | 'MENDEKATI_JATUH_TEMPO' | 'TERLAMBAT' | 'BELUM_PERNAH';
  daysRemaining: number;
}

export interface BeforeAfterPhotoPair {
  key: string;
  maintenanceId: string | null;
  title: string;
  beforeDoc: SimasetDocumentRecord | null;
  afterDoc: SimasetDocumentRecord | null;
  beforeUrl: string | null;
  afterUrl: string | null;
  completedAt: string | null;
}

export interface MaintenanceNeedRecommendation {
  asset_id: string;
  asset_code: string;
  asset_name: string;
  asset_group: AssetGroup;
  district: string;
  condition: AssetCondition;
  damageScore: number;
  priorityRankScore: number;
  recommendedType: 'RUTIN' | 'BERKALA' | 'REHABILITASI' | 'DARURAT';
  estimatedCostRupiah: number;
  programLinked: boolean;
  programName: string;
  rationale: string;
}

export interface PermanentAssetDossierSummary {
  permanentId: string;
  assetCode: string;
  qrPath: string;
  damage: DamageAssessmentResult;
  schedule: InspectionScheduleStatus;
  yearlyHistory: YearlyConditionRecord[];
  beforeAfterPairs: BeforeAfterPhotoPair[];
  totalBudgetCommitted: number;
  timelineEvents: Array<{
    id: string;
    type: 'INSPECTION' | 'MAINTENANCE' | 'WA_REPORT' | 'DOCUMENT' | 'CONDITION_YEAR';
    date: string;
    title: string;
    subtitle: string;
  }>;
}

const BASE_CONDITION_SCORE: Record<AssetCondition, number> = {
  GOOD: 94,
  MINOR: 78,
  MODERATE: 58,
  HEAVY: 34,
  CRITICAL: 14,
  UNKNOWN: 50,
};

export function assessAssetDamage(
  conditionInput?: AssetCondition | string | null,
  explicitDamageScore?: number | null
): DamageAssessmentResult {
  const condition = normalizeAssetCondition(conditionInput);
  const baseHealth = BASE_CONDITION_SCORE[condition];
  const damageScore =
    typeof explicitDamageScore === 'number' && Number.isFinite(explicitDamageScore)
      ? Math.max(0, Math.min(100, Math.round(explicitDamageScore)))
      : 100 - baseHealth;
  const conditionScore = Math.max(0, Math.min(100, 100 - damageScore));

  let damageGradeLabel = 'Belum Dinilai';
  let recommendedAction: DamageAssessmentResult['recommendedAction'] = 'MONITORING_RUTIN';

  if (condition === 'CRITICAL' || damageScore >= 80) {
    damageGradeLabel = 'Kerusakan Kritis / Darurat Struktural';
    recommendedAction = 'TANGGAP_DARURAT';
  } else if (condition === 'HEAVY' || damageScore >= 60) {
    damageGradeLabel = 'Kerusakan Berat (Perlu Rehabilitasi)';
    recommendedAction = 'REHABILITASI_SEGERA';
  } else if (condition === 'MODERATE' || damageScore >= 38) {
    damageGradeLabel = 'Kerusakan Sedang (Pemeliharaan Berkala)';
    recommendedAction = 'PEMELIHARAAN_BERKALA';
  } else if (condition === 'MINOR' || damageScore >= 18) {
    damageGradeLabel = 'Kerusakan Ringan (Pemeliharaan Rutin)';
    recommendedAction = 'PEMELIHARAAN_RUTIN';
  } else if (condition === 'GOOD') {
    damageGradeLabel = 'Kondisi Baik / Prima';
    recommendedAction = 'MONITORING_RUTIN';
  }

  return {
    condition,
    conditionScore,
    damageScore,
    damageGradeLabel,
    recommendedAction,
  };
}

export function computeYearlyConditionHistory(
  asset: SimasetAssetRecord,
  inspections: ReadonlyArray<SimasetInspectionRecord>
): YearlyConditionRecord[] {
  const byYear = new Map<number, YearlyConditionRecord>();

  for (const row of asset.yearly_conditions || []) {
    if (Number.isFinite(row.year)) {
      const cond = normalizeAssetCondition(row.condition);
      const dmg =
        typeof row.damage_pct === 'number' && Number.isFinite(row.damage_pct)
          ? row.damage_pct
          : assessAssetDamage(cond).damageScore;
      byYear.set(row.year, {
        ...row,
        condition: cond,
        damage_pct: dmg,
        condition_score:
          typeof row.condition_score === 'number' && Number.isFinite(row.condition_score)
            ? row.condition_score
            : 100 - dmg,
      });
    }
  }

  const assetInspections = inspections
    .filter((i) => i.asset_id === asset.id && i.validation_status !== 'REJECTED')
    .slice()
    .sort((a, b) => new Date(a.inspected_at).getTime() - new Date(b.inspected_at).getTime());

  for (const insp of assetInspections) {
    const dt = new Date(insp.inspected_at);
    if (Number.isNaN(dt.getTime())) continue;
    const yr = dt.getUTCFullYear();
    const assessment = assessAssetDamage(insp.overall_condition, insp.damage_score);
    byYear.set(yr, {
      year: yr,
      condition: assessment.condition,
      condition_score: assessment.conditionScore,
      damage_pct: assessment.damageScore,
      notes: insp.notes || null,
      inspector_name: insp.inspector_name,
      recorded_at: insp.inspected_at,
    });
  }

  const currentYear = new Date().getUTCFullYear();
  if (!byYear.has(currentYear)) {
    const assessment = assessAssetDamage(asset.condition, asset.damage_score);
    byYear.set(currentYear, {
      year: currentYear,
      condition: assessment.condition,
      condition_score: assessment.conditionScore,
      damage_pct: assessment.damageScore,
      notes: `Kondisi terkini (${ASSET_CONDITION_META[assessment.condition].label})`,
      inspector_name: asset.last_validated_by || 'SIMASET',
      recorded_at: asset.last_inspected_at || asset.updated_at || asset.created_at,
    });
  }

  return Array.from(byYear.values()).sort((a, b) => a.year - b.year);
}

export function evaluateInspectionSchedule(
  asset: SimasetAssetRecord,
  now: Date = new Date()
): InspectionScheduleStatus {
  const cond = normalizeAssetCondition(asset.condition);
  const defaultInterval =
    cond === 'CRITICAL' ? 14 : cond === 'HEAVY' ? 30 : cond === 'MODERATE' ? 60 : 90;
  const intervalDays =
    typeof asset.inspection_interval_days === 'number' && asset.inspection_interval_days > 0
      ? asset.inspection_interval_days
      : defaultInterval;

  if (!asset.last_inspected_at && asset.is_uninspected) {
    const due = asset.next_inspection_due
      ? new Date(asset.next_inspection_due)
      : new Date(now.getTime() + 7 * 86400000);
    const daysRemaining = Math.ceil((due.getTime() - now.getTime()) / 86400000);
    return {
      assetId: asset.id,
      intervalDays,
      lastInspectedAt: null,
      nextDueAt: due.toISOString(),
      status: 'BELUM_PERNAH',
      daysRemaining,
    };
  }

  const anchorStr = asset.last_inspected_at || asset.updated_at || asset.created_at;
  const anchor = new Date(anchorStr);
  const due = asset.next_inspection_due
    ? new Date(asset.next_inspection_due)
    : new Date(anchor.getTime() + intervalDays * 86400000);
  const daysRemaining = Math.ceil((due.getTime() - now.getTime()) / 86400000);

  let status: InspectionScheduleStatus['status'] = 'TERJADWAL';
  if (daysRemaining < 0) status = 'TERLAMBAT';
  else if (daysRemaining <= 14) status = 'MENDEKATI_JATUH_TEMPO';

  return {
    assetId: asset.id,
    intervalDays,
    lastInspectedAt: asset.last_inspected_at || null,
    nextDueAt: due.toISOString(),
    status,
    daysRemaining,
  };
}

export function extractBeforeAfterPhotoPairs(
  assetId: string,
  documents: ReadonlyArray<SimasetDocumentRecord>,
  maintenance: ReadonlyArray<SimasetMaintenanceRecord>
): BeforeAfterPhotoPair[] {
  const pairs: BeforeAfterPhotoPair[] = [];
  const assetMaint = maintenance.filter((m) => m.asset_id === assetId);
  const assetDocs = documents.filter((d) => d.asset_id === assetId);

  for (const m of assetMaint) {
    const beforeDoc =
      assetDocs.find(
        (d) =>
          (d.maintenance_id === m.id && d.work_phase === 'SEBELUM') ||
          (d.maintenance_id === m.id && d.doc_category === 'FOTO_SEBELUM')
      ) || null;
    const afterDoc =
      assetDocs.find(
        (d) =>
          (d.maintenance_id === m.id && d.work_phase === 'SESUDAH') ||
          (d.maintenance_id === m.id && d.doc_category === 'FOTO_SESUDAH')
      ) || null;

    if (beforeDoc || afterDoc || m.before_photo_url || m.after_photo_url) {
      pairs.push({
        key: `maint-${m.id}`,
        maintenanceId: m.id,
        title: m.title,
        beforeDoc,
        afterDoc,
        beforeUrl: beforeDoc?.url || m.before_photo_url || null,
        afterUrl: afterDoc?.url || m.after_photo_url || null,
        completedAt: m.completed_at || null,
      });
    }
  }

  // Also group standalone SEBELUM / SESUDAH documents not bound to a maintenance ID
  const standaloneBefore = assetDocs.filter(
    (d) =>
      !d.maintenance_id &&
      (d.work_phase === 'SEBELUM' || d.doc_category === 'FOTO_SEBELUM')
  );
  const standaloneAfter = assetDocs.filter(
    (d) =>
      !d.maintenance_id &&
      (d.work_phase === 'SESUDAH' || d.doc_category === 'FOTO_SESUDAH')
  );

  const maxLen = Math.max(standaloneBefore.length, standaloneAfter.length);
  for (let i = 0; i < maxLen; i += 1) {
    const b = standaloneBefore[i] || null;
    const a = standaloneAfter[i] || null;
    pairs.push({
      key: `doc-pair-${i}`,
      maintenanceId: null,
      title: a?.caption || b?.caption || `Dokumentasi Pekerjaan #${i + 1}`,
      beforeDoc: b,
      afterDoc: a,
      beforeUrl: b?.url || null,
      afterUrl: a?.url || null,
      completedAt: a?.created_at || null,
    });
  }

  return pairs;
}

const UNIT_COST_ESTIMATE_BY_GROUP: Record<AssetGroup, number> = {
  BINA_MARGA: 185_000_000,
  SDA: 145_000_000,
  AMPL: 95_000_000,
  GEDUNG_NEGARA: 120_000_000,
};

export function analyzeMaintenanceNeeds(
  assets: ReadonlyArray<SimasetAssetRecord>,
  maintenance: ReadonlyArray<SimasetMaintenanceRecord>,
  waReports: ReadonlyArray<SimasetWaReportRecord> = []
): MaintenanceNeedRecommendation[] {
  const results: MaintenanceNeedRecommendation[] = [];

  for (const asset of assets) {
    if (asset.deleted_at) continue;
    const assessment = assessAssetDamage(asset.condition, asset.damage_score);
    const openMaint = maintenance.some(
      (m) => m.asset_id === asset.id && m.status !== 'SELESAI' && m.status !== 'DIBATALKAN'
    );
    const linkedWaCount = waReports.filter((w) => w.matched_asset_id === asset.id).length;

    // Only recommend when damaged, uninspected with complaints, or due
    if (assessment.condition === 'GOOD' && linkedWaCount === 0) continue;

    const factor =
      assessment.condition === 'CRITICAL'
        ? 2.6
        : assessment.condition === 'HEAVY'
          ? 1.75
          : assessment.condition === 'MODERATE'
            ? 1.0
            : 0.45;
    const base = UNIT_COST_ESTIMATE_BY_GROUP[asset.asset_group] || 110_000_000;
    const lengthScale =
      asset.length_m && asset.length_m > 1000
        ? Math.min(2.5, 1 + (asset.length_m - 1000) / 10000)
        : 1;
    const estimatedCostRupiah = Math.round((base * factor * lengthScale) / 1_000_000) * 1_000_000;

    const recommendedType: MaintenanceNeedRecommendation['recommendedType'] =
      assessment.condition === 'CRITICAL'
        ? 'DARURAT'
        : assessment.condition === 'HEAVY'
          ? 'REHABILITASI'
          : assessment.condition === 'MODERATE'
            ? 'BERKALA'
            : 'RUTIN';

    const priorityRankScore = Math.min(
      100,
      assessment.damageScore + linkedWaCount * 6 + (openMaint ? 0 : 8)
    );

    const reasons: string[] = [assessment.damageGradeLabel];
    if (linkedWaCount > 0) reasons.push(`${linkedWaCount} laporan WA terhubung`);
    if (openMaint) reasons.push('paket pekerjaan aktif berjalan');
    else reasons.push('belum ada jadwal penanganan aktif');

    results.push({
      asset_id: asset.id,
      asset_code: asset.asset_code,
      asset_name: asset.name,
      asset_group: asset.asset_group,
      district: asset.district || 'Garut',
      condition: assessment.condition,
      damageScore: assessment.damageScore,
      priorityRankScore,
      recommendedType,
      estimatedCostRupiah,
      programLinked: Boolean(asset.program_name || asset.program_code),
      programName: asset.program_name || 'Program Pemeliharaan Infrastruktur PUPR',
      rationale: reasons.join(' · '),
    });
  }

  return results.sort((a, b) => b.priorityRankScore - a.priorityRankScore);
}

export function buildPermanentAssetDossier(params: {
  asset: SimasetAssetRecord;
  inspections: ReadonlyArray<SimasetInspectionRecord>;
  documents: ReadonlyArray<SimasetDocumentRecord>;
  maintenance: ReadonlyArray<SimasetMaintenanceRecord>;
  waReports: ReadonlyArray<SimasetWaReportRecord>;
  now?: Date;
}): PermanentAssetDossierSummary {
  const { asset, inspections, documents, maintenance, waReports, now } = params;
  const damage = assessAssetDamage(asset.condition, asset.damage_score);
  const schedule = evaluateInspectionSchedule(asset, now);
  const yearlyHistory = computeYearlyConditionHistory(asset, inspections);
  const beforeAfterPairs = extractBeforeAfterPhotoPairs(asset.id, documents, maintenance);

  const assetMaint = maintenance.filter((m) => m.asset_id === asset.id);
  const totalBudgetCommitted = assetMaint.reduce(
    (sum, m) => sum + (Number(m.budget_rupiah) || 0),
    0
  );

  const timelineEvents: PermanentAssetDossierSummary['timelineEvents'] = [];

  for (const i of inspections.filter((x) => x.asset_id === asset.id)) {
    timelineEvents.push({
      id: `insp-${i.id}`,
      type: 'INSPECTION',
      date: i.inspected_at,
      title: `Inspeksi Kondisi: ${ASSET_CONDITION_META[normalizeAssetCondition(i.overall_condition)].label}`,
      subtitle: `${i.inspector_name} (${i.source_channel}) · ${i.validation_status}`,
    });
  }

  for (const m of assetMaint) {
    timelineEvents.push({
      id: `maint-${m.id}`,
      type: 'MAINTENANCE',
      date: m.completed_at || m.scheduled_at || m.created_at,
      title: `${m.title} (${m.status})`,
      subtitle: m.budget_rupiah
        ? `Anggaran Rp ${Number(m.budget_rupiah).toLocaleString('id-ID')}${m.program_name ? ` · ${m.program_name}` : ''}`
        : m.program_name || 'Agenda Pemeliharaan Aset',
    });
  }

  for (const w of waReports.filter((x) => x.matched_asset_id === asset.id)) {
    timelineEvents.push({
      id: `wa-${w.id}`,
      type: 'WA_REPORT',
      date: w.reported_at,
      title: `Laporan WhatsApp dari ${w.sender_name}`,
      subtitle: `${w.verification_status} · ${w.ai_extraction.damage_description.slice(0, 90)}`,
    });
  }

  timelineEvents.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return {
    permanentId: asset.permanent_id || asset.id,
    assetCode: asset.asset_code,
    qrPath: `/aset/${encodeURIComponent(asset.asset_code)}`,
    damage,
    schedule,
    yearlyHistory,
    beforeAfterPairs,
    totalBudgetCommitted,
    timelineEvents,
  };
}
