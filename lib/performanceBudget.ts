import { BIDANG_LIST_ORDER, BIDANG_META_MAP } from '@/constants/bidangCatalog';
import type { BidangPUPR } from '@/domain/models';
import { normalizeBidangCode } from '@/lib/commandCenterAnalytics';

export interface AnnualActivityPlan {
  id: string;
  fiscal_year: number;
  program_code: string;
  program_name: string;
  activity_name: string;
  bidang: BidangPUPR;
  upt_code?: string | null;
  pagu_rupiah: number;
  target_physical_pct: number;
  realized_physical_pct: number;
  realized_financial_rupiah: number;
  status: 'ON_TRACK' | 'WASPADA' | 'DEVIASI_BERAT' | 'SELESAI';
}

export interface ContractDocumentRecord {
  id: string;
  package_id: string;
  doc_type: 'KONTRAK' | 'SPMK' | 'ADDENDUM' | 'PHO' | 'FHO' | 'BAST';
  doc_number: string;
  title: string;
  signed_at: string;
  value_rupiah?: number | null;
  file_url?: string | null;
  uploaded_by: string;
}

export interface WorkPackageRecord {
  id: string;
  package_code: string;
  package_name: string;
  plan_id?: string | null;
  asset_id?: string | null;
  asset_code?: string | null;
  asset_name?: string | null;
  bidang: BidangPUPR;
  upt_code?: string | null;
  district: string;
  latitude: number;
  longitude: number;
  contractor: string;
  contract_number: string;
  contract_value_rupiah: number;
  paid_financial_rupiah: number;
  target_physical_pct: number;
  realized_physical_pct: number;
  start_date: string;
  end_date: string;
  status: 'PERSIAPAN' | 'BERJALAN' | 'KRITIS_DEVIASI' | 'PHO' | 'FHO' | 'SELESAI';
  is_public_publishable?: boolean;
  updated_at: string;
}

export interface MonthlySCurvePoint {
  month: string;
  targetPhysicalPct: number;
  realizedPhysicalPct: number;
  targetFinancialPct: number;
  realizedFinancialPct: number;
}

export interface PackageDeviationAnalysis {
  package_id: string;
  package_code: string;
  package_name: string;
  bidang: BidangPUPR;
  district: string;
  physicalDeviationPct: number; // realized - target
  financialRealizationPct: number;
  financialDeviationPct: number; // financialPct - physicalPct
  severity: 'AMAN' | 'PERINGATAN' | 'KRITIS';
  recommendation: string;
}

export interface BidangPerformanceScorecard {
  bidang: BidangPUPR;
  shortLabel: string;
  totalPaguRupiah: number;
  totalRealizedRupiah: number;
  financialPct: number;
  avgTargetPhysicalPct: number;
  avgRealizedPhysicalPct: number;
  deviationPct: number;
  packageCount: number;
  delayedPackages: number;
  grade: 'A' | 'B' | 'C' | 'D';
}

export function analyzePackageDeviations(
  packages: ReadonlyArray<WorkPackageRecord>
): PackageDeviationAnalysis[] {
  return packages
    .map((pkg) => {
      const physicalDeviationPct =
        Math.round((pkg.realized_physical_pct - pkg.target_physical_pct) * 10) / 10;
      const financialRealizationPct =
        pkg.contract_value_rupiah > 0
          ? Math.round((pkg.paid_financial_rupiah / pkg.contract_value_rupiah) * 1000) / 10
          : 0;
      const financialDeviationPct =
        Math.round((financialRealizationPct - pkg.target_physical_pct) * 10) / 10;

      let severity: PackageDeviationAnalysis['severity'] = 'AMAN';
      let recommendation = 'Progres sesuai jadwal rencana S-Curve.';
      if (physicalDeviationPct <= -10) {
        severity = 'KRITIS';
        recommendation =
          'Deviasi fisik >= 10% (kontrak kritis): lakukan Show Cause Meeting (SCM) dan percepatan lembur lapangan.';
      } else if (physicalDeviationPct <= -4) {
        severity = 'PERINGATAN';
        recommendation =
          'Terjadi keterlambatan ringan: tingkatkan mobilisasi material dan pengawasan pengawas lapangan.';
      } else if (financialRealizationPct - pkg.realized_physical_pct >= 15) {
        severity = 'PERINGATAN';
        recommendation =
          'Realisasi keuangan mendahului progres fisik >15%: verifikasi termin dan opname lapangan.';
      }

      return {
        package_id: pkg.id,
        package_code: pkg.package_code,
        package_name: pkg.package_name,
        bidang: pkg.bidang,
        district: pkg.district,
        physicalDeviationPct,
        financialRealizationPct,
        financialDeviationPct,
        severity,
        recommendation,
      };
    })
    .sort((a, b) => a.physicalDeviationPct - b.physicalDeviationPct);
}

export function computeBidangBudgetScorecard(
  plans: ReadonlyArray<AnnualActivityPlan>,
  packages: ReadonlyArray<WorkPackageRecord>
): BidangPerformanceScorecard[] {
  return BIDANG_LIST_ORDER.map((bidang) => {
    const meta = BIDANG_META_MAP[bidang];
    const bPlans = plans.filter((p) => normalizeBidangCode(p.bidang) === bidang);
    const bPkgs = packages.filter((p) => normalizeBidangCode(p.bidang) === bidang);

    const totalPaguRupiah = bPlans.reduce((s, p) => s + (p.pagu_rupiah || 0), 0);
    const totalRealizedRupiah = bPlans.reduce((s, p) => s + (p.realized_financial_rupiah || 0), 0);
    const financialPct =
      totalPaguRupiah > 0 ? Math.round((totalRealizedRupiah / totalPaguRupiah) * 1000) / 10 : 0;

    const avgTargetPhysicalPct =
      bPkgs.length > 0
        ? Math.round((bPkgs.reduce((s, p) => s + p.target_physical_pct, 0) / bPkgs.length) * 10) / 10
        : bPlans.length > 0
          ? Math.round((bPlans.reduce((s, p) => s + p.target_physical_pct, 0) / bPlans.length) * 10) / 10
          : 0;
    const avgRealizedPhysicalPct =
      bPkgs.length > 0
        ? Math.round((bPkgs.reduce((s, p) => s + p.realized_physical_pct, 0) / bPkgs.length) * 10) / 10
        : bPlans.length > 0
          ? Math.round((bPlans.reduce((s, p) => s + p.realized_physical_pct, 0) / bPlans.length) * 10) / 10
          : 0;

    const deviationPct = Math.round((avgRealizedPhysicalPct - avgTargetPhysicalPct) * 10) / 10;
    const delayedPackages = bPkgs.filter(
      (p) => p.realized_physical_pct - p.target_physical_pct <= -5
    ).length;

    let grade: BidangPerformanceScorecard['grade'] = 'A';
    if (deviationPct <= -10 || (totalPaguRupiah > 0 && financialPct < 45)) grade = 'D';
    else if (deviationPct <= -5) grade = 'C';
    else if (deviationPct < 0) grade = 'B';

    return {
      bidang,
      shortLabel: meta.shortLabel,
      totalPaguRupiah,
      totalRealizedRupiah,
      financialPct,
      avgTargetPhysicalPct,
      avgRealizedPhysicalPct,
      deviationPct,
      packageCount: bPkgs.length,
      delayedPackages,
      grade,
    };
  });
}

export function computeOverallBudgetSummary(
  plans: ReadonlyArray<AnnualActivityPlan>,
  packages: ReadonlyArray<WorkPackageRecord>
) {
  const totalPagu = plans.reduce((s, p) => s + (p.pagu_rupiah || 0), 0);
  const totalFinancialRealized = plans.reduce((s, p) => s + (p.realized_financial_rupiah || 0), 0);
  const financialPct =
    totalPagu > 0 ? Math.round((totalFinancialRealized / totalPagu) * 1000) / 10 : 0;

  const avgTargetPhysical =
    packages.length > 0
      ? Math.round((packages.reduce((s, p) => s + p.target_physical_pct, 0) / packages.length) * 10) / 10
      : 0;
  const avgRealizedPhysical =
    packages.length > 0
      ? Math.round((packages.reduce((s, p) => s + p.realized_physical_pct, 0) / packages.length) * 10) / 10
      : 0;

  return {
    totalPagu,
    totalFinancialRealized,
    financialPct,
    avgTargetPhysical,
    avgRealizedPhysical,
    physicalDeviationPct: Math.round((avgRealizedPhysical - avgTargetPhysical) * 10) / 10,
    totalPackages: packages.length,
    criticalDeviationPackages: packages.filter(
      (p) => p.realized_physical_pct - p.target_physical_pct <= -10
    ).length,
  };
}
