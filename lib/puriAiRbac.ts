import type { SimasetAssetRecord, SimasetMaintenanceRecord, SimasetWaReportRecord } from '@/domain/simaset';
import { normalizeBidangCode, type CommandCenterIncidentRecord } from '@/lib/commandCenterAnalytics';
import { evaluateTicketSla } from '@/lib/commandCenterWorkflow';
import type { AnnualActivityPlan, WorkPackageRecord } from '@/lib/performanceBudget';

export type PuriAiMode =
  | 'sop_qa'
  | 'complaint_analysis'
  | 'bidang_summary'
  | 'damage_analysis'
  | 'maintenance_priority'
  | 'nl_asset_search'
  | 'leadership_report'
  | 'anomaly_detection';

export interface PuriActorScopeInput {
  id: string;
  name: string;
  role: string;
  bidang: string;
  kecamatan?: string;
  uptId?: string;
}

export interface PuriScopeDescription {
  scopeType: 'FULL_AGENCY' | 'BIDANG_ONLY' | 'UPT_ONLY' | 'RESTRICTED_VIEWER';
  label: string;
  allowedBidang: string | null;
  allowedDistrict: string | null;
}

export interface ScopedAgencyDataset {
  scope: PuriScopeDescription;
  assets: SimasetAssetRecord[];
  maintenance: SimasetMaintenanceRecord[];
  waReports: SimasetWaReportRecord[];
  incidents: CommandCenterIncidentRecord[];
  plans: AnnualActivityPlan[];
  packages: WorkPackageRecord[];
}

export interface AnomalyItem {
  id: string;
  category: 'SLA_OVERDUE' | 'BUDGET_DEVIATION' | 'ASSET_CRITICAL_UNSCHEDULED' | 'DATA_ANOMALY';
  severity: 'HIGH' | 'MEDIUM';
  title: string;
  detail: string;
  entityRef: string;
}

const FULL_AGENCY_ROLES = new Set(['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas']);

export function describeActorScope(actor: PuriActorScopeInput): PuriScopeDescription {
  const role = String(actor.role || 'viewer').trim().toLowerCase();
  if (FULL_AGENCY_ROLES.has(role)) {
    return {
      scopeType: 'FULL_AGENCY',
      label: `Akses Penuh Instansi (${role.replaceAll('_', ' ').toUpperCase()})`,
      allowedBidang: null,
      allowedDistrict: null,
    };
  }
  if (role === 'upt') {
    const dist = (actor.kecamatan || actor.uptId || 'Garut').trim();
    return {
      scopeType: 'UPT_ONLY',
      label: `Terbatas Wilayah UPT Kec. ${dist}`,
      allowedBidang: null,
      allowedDistrict: dist,
    };
  }
  if (role === 'bidang' || role === 'operator') {
    const bid = normalizeBidangCode(actor.bidang);
    return {
      scopeType: 'BIDANG_ONLY',
      label: `Terbatas Bidang ${bid.replaceAll('_', ' ')}`,
      allowedBidang: bid,
      allowedDistrict: null,
    };
  }
  return {
    scopeType: 'RESTRICTED_VIEWER',
    label: 'Terbatas Data Publik Terverifikasi',
    allowedBidang: null,
    allowedDistrict: null,
  };
}

function matchesDistrict(target: string | null | undefined, allowedDistrict: string): boolean {
  const a = allowedDistrict.trim().toLowerCase().replace(/-/g, ' ');
  const b = String(target || '').trim().toLowerCase().replace(/-/g, ' ');
  if (!a || !b) return false;
  return b.includes(a) || a.includes(b);
}

export function filterDatasetByActorScope(params: {
  actor: PuriActorScopeInput;
  assets: ReadonlyArray<SimasetAssetRecord>;
  maintenance: ReadonlyArray<SimasetMaintenanceRecord>;
  waReports: ReadonlyArray<SimasetWaReportRecord>;
  incidents: ReadonlyArray<CommandCenterIncidentRecord>;
  plans: ReadonlyArray<AnnualActivityPlan>;
  packages: ReadonlyArray<WorkPackageRecord>;
}): ScopedAgencyDataset {
  const scope = describeActorScope(params.actor);

  if (scope.scopeType === 'FULL_AGENCY') {
    return {
      scope,
      assets: params.assets.filter((a) => !a.deleted_at),
      maintenance: [...params.maintenance],
      waReports: [...params.waReports],
      incidents: [...params.incidents],
      plans: [...params.plans],
      packages: [...params.packages],
    };
  }

  if (scope.scopeType === 'BIDANG_ONLY' && scope.allowedBidang) {
    const b = scope.allowedBidang;
    const assets = params.assets.filter(
      (a) => !a.deleted_at && normalizeBidangCode(a.bidang) === b
    );
    const assetIds = new Set(assets.map((a) => a.id));
    return {
      scope,
      assets,
      maintenance: params.maintenance.filter((m) => assetIds.has(m.asset_id)),
      waReports: params.waReports.filter(
        (w) => !w.matched_asset_id || assetIds.has(w.matched_asset_id)
      ),
      incidents: params.incidents.filter((i) => normalizeBidangCode(i.department) === b),
      plans: params.plans.filter((p) => normalizeBidangCode(p.bidang) === b),
      packages: params.packages.filter((p) => normalizeBidangCode(p.bidang) === b),
    };
  }

  if (scope.scopeType === 'UPT_ONLY' && scope.allowedDistrict) {
    const d = scope.allowedDistrict;
    const assets = params.assets.filter(
      (a) =>
        !a.deleted_at &&
        (matchesDistrict(a.district, d) || matchesDistrict(a.upt_code, d))
    );
    const assetIds = new Set(assets.map((a) => a.id));
    return {
      scope,
      assets,
      maintenance: params.maintenance.filter((m) => assetIds.has(m.asset_id)),
      waReports: params.waReports.filter(
        (w) =>
          (w.matched_asset_id && assetIds.has(w.matched_asset_id)) ||
          matchesDistrict(w.ai_extraction?.district, d)
      ),
      incidents: params.incidents.filter(
        (i) => matchesDistrict(i.district, d) || matchesDistrict(i.upt_code, d)
      ),
      plans: params.plans.filter((p) => matchesDistrict(p.upt_code, d)),
      packages: params.packages.filter(
        (p) => matchesDistrict(p.district, d) || matchesDistrict(p.upt_code, d)
      ),
    };
  }

  // RESTRICTED_VIEWER: publishable public assets only, no internal tickets or financial budgets
  return {
    scope,
    assets: params.assets.filter((a) => !a.deleted_at && a.is_public_publishable !== false),
    maintenance: [],
    waReports: [],
    incidents: [],
    plans: [],
    packages: params.packages.filter((p) => p.is_public_publishable),
  };
}

export function searchScopedAssetsNaturalLanguage(
  query: string,
  assets: ReadonlyArray<SimasetAssetRecord>
): SimasetAssetRecord[] {
  const normalized = query.toLowerCase();
  const tokens = normalized
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !['cari', 'aset', 'yang', 'atau', 'dengan', 'di', 'kabupaten', 'garut', 'tampilkan', 'mana'].includes(t));

  const conditionBoost: string[] = [];
  if (normalized.includes('rusak berat') || normalized.includes('berat')) conditionBoost.push('HEAVY');
  if (normalized.includes('kritis') || normalized.includes('darurat') || normalized.includes('putus')) conditionBoost.push('CRITICAL');
  if (normalized.includes('sedang')) conditionBoost.push('MODERATE');
  if (normalized.includes('ringan')) conditionBoost.push('MINOR');
  if (normalized.includes('baik') || normalized.includes('bagus')) conditionBoost.push('GOOD');

  const groupBoost: string[] = [];
  if (normalized.includes('jalan') || normalized.includes('jembatan')) groupBoost.push('BINA_MARGA');
  if (normalized.includes('irigasi') || normalized.includes('bendung') || normalized.includes('sungai') || normalized.includes('sda')) groupBoost.push('SDA');
  if (normalized.includes('air') || normalized.includes('ipal') || normalized.includes('spam') || normalized.includes('sanitasi')) groupBoost.push('AMPL');
  if (normalized.includes('gedung') || normalized.includes('kantor')) groupBoost.push('GEDUNG_NEGARA');

  return assets
    .map((asset) => {
      let score = 0;
      const hay = [
        asset.asset_code,
        asset.name,
        asset.asset_group,
        asset.subgroup,
        asset.asset_type_label,
        asset.district,
        asset.village,
        asset.address,
        asset.program_name,
        ...(asset.aliases || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (conditionBoost.length > 0 && conditionBoost.includes(asset.condition)) score += 20;
      if (groupBoost.length > 0 && groupBoost.includes(asset.asset_group)) score += 15;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 10;
      }
      if (tokens.length === 0 && conditionBoost.length === 0 && groupBoost.length === 0) {
        score = 1;
      }
      return { asset, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map((entry) => entry.asset);
}

export function detectScopedAnomalies(
  scoped: ScopedAgencyDataset,
  now: Date = new Date()
): AnomalyItem[] {
  const anomalies: AnomalyItem[] = [];

  for (const inc of scoped.incidents) {
    const sla = evaluateTicketSla(inc, now);
    if (sla.isOverdue) {
      anomalies.push({
        id: `anom-sla-${inc.id}`,
        category: 'SLA_OVERDUE',
        severity: sla.escalationLevel === 3 ? 'HIGH' : 'MEDIUM',
        title: `Tiket ${inc.ticket_number} Terlambat ${sla.overdueHours} Jam`,
        detail: `${inc.title} (${inc.district || 'Garut'}) — ${sla.escalationLabel}`,
        entityRef: inc.ticket_number,
      });
    }
  }

  for (const pkg of scoped.packages) {
    const dev = Math.round((pkg.realized_physical_pct - pkg.target_physical_pct) * 10) / 10;
    if (dev <= -5) {
      anomalies.push({
        id: `anom-pkg-${pkg.id}`,
        category: 'BUDGET_DEVIATION',
        severity: dev <= -10 ? 'HIGH' : 'MEDIUM',
        title: `Deviasi Progres ${pkg.package_code} (${dev}%)`,
        detail: `${pkg.package_name}: Realisasi ${pkg.realized_physical_pct}% vs Target ${pkg.target_physical_pct}%`,
        entityRef: pkg.package_code,
      });
    }
  }

  for (const asset of scoped.assets) {
    if (asset.condition === 'CRITICAL' || asset.condition === 'HEAVY') {
      const hasMaint = scoped.maintenance.some(
        (m) => m.asset_id === asset.id && m.status !== 'SELESAI' && m.status !== 'DIBATALKAN'
      );
      if (!hasMaint) {
        anomalies.push({
          id: `anom-asset-${asset.id}`,
          category: 'ASSET_CRITICAL_UNSCHEDULED',
          severity: asset.condition === 'CRITICAL' ? 'HIGH' : 'MEDIUM',
          title: `Aset ${asset.asset_code} (${asset.condition}) Belum Terjadwal`,
          detail: `${asset.name} di Kec. ${asset.district || 'Garut'} belum memiliki paket pemeliharaan aktif.`,
          entityRef: asset.asset_code,
        });
      }
    }
    if (!Number.isFinite(asset.latitude) || !Number.isFinite(asset.longitude) || asset.latitude === 0) {
      anomalies.push({
        id: `anom-geo-${asset.id}`,
        category: 'DATA_ANOMALY',
        severity: 'MEDIUM',
        title: `Koordinat Anomali pada ${asset.asset_code}`,
        detail: `${asset.name} memiliki koordinat GPS tidak valid.`,
        entityRef: asset.asset_code,
      });
    }
  }

  return anomalies.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'HIGH' ? -1 : 1));
}
