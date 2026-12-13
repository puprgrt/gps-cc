import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePackageDeviations,
  computeBidangBudgetScorecard,
  computeOverallBudgetSummary,
  type AnnualActivityPlan,
  type WorkPackageRecord,
} from './performanceBudget';

test('detects critical physical deviation and financial lead', () => {
  const packages: WorkPackageRecord[] = [
    {
      id: 'pkg-1',
      package_code: 'PKT-BM-01',
      package_name: 'Rehabilitasi Jalan Cikajang',
      bidang: 'BINA_MARGA',
      district: 'Cikajang',
      latitude: -7.36,
      longitude: 107.79,
      contractor: 'CV Karya Garut',
      contract_number: '620/SPK-01/BM/2026',
      contract_value_rupiah: 1_000_000_000,
      paid_financial_rupiah: 400_000_000,
      target_physical_pct: 75,
      realized_physical_pct: 60,
      start_date: '2026-04-01',
      end_date: '2026-11-30',
      status: 'KRITIS_DEVIASI',
      updated_at: '2026-12-10T00:00:00.000Z',
    },
    {
      id: 'pkg-2',
      package_code: 'PKT-SDA-02',
      package_name: 'Normalisasi Saluran Copong',
      bidang: 'SDA',
      district: 'Karangpawitan',
      latitude: -7.21,
      longitude: 107.93,
      contractor: 'PT Tirta Jaya',
      contract_number: '610/SPK-02/SDA/2026',
      contract_value_rupiah: 500_000_000,
      paid_financial_rupiah: 450_000_000,
      target_physical_pct: 88,
      realized_physical_pct: 91,
      start_date: '2026-03-01',
      end_date: '2026-10-30',
      status: 'BERJALAN',
      updated_at: '2026-12-10T00:00:00.000Z',
    },
  ];

  const deviations = analyzePackageDeviations(packages);
  assert.equal(deviations[0].package_code, 'PKT-BM-01');
  assert.equal(deviations[0].severity, 'KRITIS');
  assert.equal(deviations[0].physicalDeviationPct, -15);
  assert.equal(deviations[1].severity, 'AMAN');
});

test('computes overall budget summary and Bidang scorecards', () => {
  const plans: AnnualActivityPlan[] = [
    {
      id: 'plan-1',
      fiscal_year: 2026,
      program_code: '1.03.10',
      program_name: 'Penyelenggaraan Jalan',
      activity_name: 'Pemeliharaan Berkala Jalan Kabupaten',
      bidang: 'BINA_MARGA',
      pagu_rupiah: 2_000_000_000,
      target_physical_pct: 80,
      realized_physical_pct: 68,
      realized_financial_rupiah: 1_400_000_000,
      status: 'DEVIASI_BERAT',
    },
  ];
  const packages: WorkPackageRecord[] = [
    {
      id: 'pkg-1',
      package_code: 'PKT-BM-01',
      package_name: 'Peningkatan Jalan',
      plan_id: 'plan-1',
      bidang: 'BINA_MARGA',
      district: 'Bayongbong',
      latitude: -7.26,
      longitude: 107.82,
      contractor: 'CV Maju',
      contract_number: 'SPK-1',
      contract_value_rupiah: 1_000_000_000,
      paid_financial_rupiah: 700_000_000,
      target_physical_pct: 80,
      realized_physical_pct: 68,
      start_date: '2026-03-01',
      end_date: '2026-11-30',
      status: 'KRITIS_DEVIASI',
      updated_at: '2026-12-10T00:00:00.000Z',
    },
  ];

  const summary = computeOverallBudgetSummary(plans, packages);
  assert.equal(summary.totalPagu, 2_000_000_000);
  assert.equal(summary.financialPct, 70);
  assert.equal(summary.physicalDeviationPct, -12);
  assert.equal(summary.criticalDeviationPackages, 1);

  const scorecards = computeBidangBudgetScorecard(plans, packages);
  assert.equal(scorecards.length, 7);
  const bm = scorecards.find((s) => s.bidang === 'BINA_MARGA')!;
  assert.equal(bm.grade, 'D');
  assert.equal(bm.delayedPackages, 1);
});
