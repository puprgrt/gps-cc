import test from 'node:test';
import assert from 'node:assert/strict';
import {
  describeActorScope,
  detectScopedAnomalies,
  filterDatasetByActorScope,
  searchScopedAssetsNaturalLanguage,
} from './puriAiRbac';
import type { SimasetAssetRecord } from '@/domain/simaset';
import type { CommandCenterIncidentRecord } from './commandCenterAnalytics';
import type { AnnualActivityPlan, WorkPackageRecord } from './performanceBudget';

const ASSETS: SimasetAssetRecord[] = [
  {
    id: 'a-bm',
    asset_code: 'PUPR-GRT-BM-01',
    name: 'Ruas Jalan Cikajang',
    asset_group: 'BINA_MARGA',
    subgroup: 'Jalan',
    asset_type: 'BM_JALAN_KABUPATEN',
    owner_name: 'Pemkab Garut',
    manager_name: 'Dinas PUPR',
    bidang: 'BINA_MARGA',
    operational_status: 'OPERATIONAL',
    latitude: -7.36,
    longitude: 107.79,
    geometry_type: 'LineString',
    geojson: { type: 'LineString', coordinates: [[107.79, -7.36], [107.8, -7.37]] },
    condition: 'CRITICAL',
    district: 'Cikajang',
    technical_attributes: {},
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'a-sda',
    asset_code: 'PUPR-GRT-SDA-02',
    name: 'Bendung Copong',
    asset_group: 'SDA',
    subgroup: 'Bendung',
    asset_type: 'SDA_BENDUNG',
    owner_name: 'Pemkab Garut',
    manager_name: 'Dinas PUPR',
    bidang: 'SDA',
    operational_status: 'OPERATIONAL',
    latitude: -7.21,
    longitude: 107.93,
    geometry_type: 'Polygon',
    geojson: { type: 'Polygon', coordinates: [[[107.93, -7.21], [107.94, -7.21], [107.94, -7.22], [107.93, -7.21]]] },
    condition: 'GOOD',
    district: 'Karangpawitan',
    technical_attributes: {},
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
];

const INCIDENTS: CommandCenterIncidentRecord[] = [
  {
    id: 'i-bm',
    ticket_number: 'PURI-BM-1',
    reporter_name: 'Warga',
    title: 'Jalan putus',
    description: 'Jalan Cikajang putus',
    category: 'Jalan',
    department: 'BINA_MARGA',
    priority: 'KRITIS',
    status: 'DIPROSES',
    address: 'Cikajang',
    district: 'Cikajang',
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'i-sda',
    ticket_number: 'PURI-SDA-2',
    reporter_name: 'Warga 2',
    title: 'Tanggul bocor',
    description: 'Bendung bocor',
    category: 'Irigasi',
    department: 'SDA',
    priority: 'TINGGI',
    status: 'PENDING',
    address: 'Karangpawitan',
    district: 'Karangpawitan',
    created_at: '2026-12-10T00:00:00.000Z',
    updated_at: '2026-12-10T00:00:00.000Z',
  },
];

const PLANS: AnnualActivityPlan[] = [
  {
    id: 'pl-bm',
    fiscal_year: 2026,
    program_code: 'P-BM',
    program_name: 'Jalan',
    activity_name: 'Rehab Jalan',
    bidang: 'BINA_MARGA',
    pagu_rupiah: 1_000_000_000,
    target_physical_pct: 70,
    realized_physical_pct: 55,
    realized_financial_rupiah: 500_000_000,
    status: 'DEVIASI_BERAT',
  },
  {
    id: 'pl-sda',
    fiscal_year: 2026,
    program_code: 'P-SDA',
    program_name: 'SDA',
    activity_name: 'Irigasi',
    bidang: 'SDA',
    pagu_rupiah: 800_000_000,
    target_physical_pct: 70,
    realized_physical_pct: 72,
    realized_financial_rupiah: 600_000_000,
    status: 'ON_TRACK',
  },
];

const PACKAGES: WorkPackageRecord[] = [
  {
    id: 'pk-bm',
    package_code: 'PKT-BM-1',
    package_name: 'Rehab Jalan Cikajang',
    bidang: 'BINA_MARGA',
    district: 'Cikajang',
    latitude: -7.36,
    longitude: 107.79,
    contractor: 'CV A',
    contract_number: 'SPK-1',
    contract_value_rupiah: 900_000_000,
    paid_financial_rupiah: 400_000_000,
    target_physical_pct: 80,
    realized_physical_pct: 62,
    start_date: '2026-04-01',
    end_date: '2026-11-30',
    status: 'KRITIS_DEVIASI',
    updated_at: '2026-12-10T00:00:00.000Z',
  },
];

test('strictly isolates Bidang and UPT actor scope so restricted users cannot see other units', () => {
  const bidangScope = filterDatasetByActorScope({
    actor: { id: 'u1', name: 'Kabid SDA', role: 'bidang', bidang: 'SDA' },
    assets: ASSETS,
    maintenance: [],
    waReports: [],
    incidents: INCIDENTS,
    plans: PLANS,
    packages: PACKAGES,
  });

  assert.equal(bidangScope.scope.scopeType, 'BIDANG_ONLY');
  assert.equal(bidangScope.assets.length, 1);
  assert.equal(bidangScope.assets[0].asset_code, 'PUPR-GRT-SDA-02');
  assert.equal(bidangScope.incidents.length, 1);
  assert.equal(bidangScope.incidents[0].department, 'SDA');
  assert.equal(bidangScope.packages.length, 0);

  const uptScope = filterDatasetByActorScope({
    actor: { id: 'u2', name: 'PIC Cikajang', role: 'upt', bidang: 'UPT', kecamatan: 'Cikajang' },
    assets: ASSETS,
    maintenance: [],
    waReports: [],
    incidents: INCIDENTS,
    plans: PLANS,
    packages: PACKAGES,
  });
  assert.equal(uptScope.assets.length, 1);
  assert.equal(uptScope.assets[0].district, 'Cikajang');
  assert.equal(uptScope.incidents.length, 1);

  const kadis = describeActorScope({ id: 'u3', name: 'Kadis', role: 'kepala_dinas', bidang: 'SEKRETARIAT' });
  assert.equal(kadis.scopeType, 'FULL_AGENCY');
});

test('supports natural-language asset search and detects overdue/unscheduled/deviation anomalies within scope', () => {
  const full = filterDatasetByActorScope({
    actor: { id: 'k', name: 'Kadis', role: 'kepala_dinas', bidang: 'SEKRETARIAT' },
    assets: ASSETS,
    maintenance: [],
    waReports: [],
    incidents: INCIDENTS,
    plans: PLANS,
    packages: PACKAGES,
  });

  const matched = searchScopedAssetsNaturalLanguage('jalan kritis di cikajang', full.assets);
  assert.equal(matched[0].asset_code, 'PUPR-GRT-BM-01');

  const anomalies = detectScopedAnomalies(full, new Date('2026-12-12T00:00:00.000Z'));
  assert.ok(anomalies.some((a) => a.category === 'SLA_OVERDUE'));
  assert.ok(anomalies.some((a) => a.category === 'BUDGET_DEVIATION'));
  assert.ok(anomalies.some((a) => a.category === 'ASSET_CRITICAL_UNSCHEDULED'));
});
