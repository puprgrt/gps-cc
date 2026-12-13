import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeMaintenanceNeeds,
  assessAssetDamage,
  buildPermanentAssetDossier,
  computeYearlyConditionHistory,
  evaluateInspectionSchedule,
  extractBeforeAfterPhotoPairs,
} from './simasetLifecycle';
import type {
  SimasetAssetRecord,
  SimasetDocumentRecord,
  SimasetInspectionRecord,
  SimasetMaintenanceRecord,
} from '@/domain/simaset';

function makeAsset(overrides: Partial<SimasetAssetRecord> = {}): SimasetAssetRecord {
  return {
    id: 'asset-perm-1',
    permanent_id: 'PERM-GRT-BM-001',
    asset_code: 'PUPR-GRT-BM-261212-1001',
    name: 'Ruas Jalan Garut - Cikajang',
    asset_group: 'BINA_MARGA',
    subgroup: 'Jaringan Jalan',
    asset_type: 'BM_JALAN_KABUPATEN',
    owner_name: 'Pemkab Garut',
    manager_name: 'Dinas PUPR',
    bidang: 'BINA_MARGA',
    operational_status: 'OPERATIONAL',
    latitude: -7.25,
    longitude: 107.85,
    geometry_type: 'LineString',
    geojson: {
      type: 'LineString',
      coordinates: [
        [107.85, -7.25],
        [107.88, -7.27],
      ],
    },
    length_m: 3200,
    area_m2: 0,
    condition: 'MODERATE',
    program_code: '1.03.10.2.01',
    program_name: 'Program Penyelenggaraan Jalan',
    budget_pagu_rupiah: 450_000_000,
    yearly_conditions: [
      {
        year: 2023,
        condition: 'GOOD',
        condition_score: 92,
        damage_pct: 8,
        recorded_at: '2023-11-10T08:00:00.000Z',
      },
      {
        year: 2024,
        condition: 'MINOR',
        condition_score: 76,
        damage_pct: 24,
        recorded_at: '2024-11-10T08:00:00.000Z',
      },
    ],
    technical_attributes: {},
    qr_token: 'QR-PUPR-GRT-BM-261212-1001',
    district: 'Bayongbong',
    is_uninspected: false,
    last_inspected_at: '2026-09-01T08:00:00.000Z',
    created_at: '2023-01-01T08:00:00.000Z',
    updated_at: '2026-09-01T08:00:00.000Z',
    ...overrides,
  };
}

test('assesses damage score and recommended action deterministically', () => {
  const critical = assessAssetDamage('CRITICAL');
  assert.equal(critical.recommendedAction, 'TANGGAP_DARURAT');
  assert.ok(critical.damageScore >= 80);

  const good = assessAssetDamage('GOOD');
  assert.equal(good.recommendedAction, 'MONITORING_RUTIN');
  assert.ok(good.conditionScore >= 90);
});

test('computes multi-year condition history sorted chronologically', () => {
  const asset = makeAsset();
  const inspections: SimasetInspectionRecord[] = [
    {
      id: 'insp-2025',
      asset_id: asset.id,
      inspector_name: 'Petugas A',
      overall_condition: 'MODERATE',
      damage_score: 45,
      source_channel: 'MANUAL_INSPECTION',
      validation_status: 'VALIDATED',
      inspected_at: '2025-10-15T08:00:00.000Z',
      created_at: '2025-10-15T08:00:00.000Z',
    },
  ];
  const history = computeYearlyConditionHistory(asset, inspections);
  assert.ok(history.length >= 3);
  assert.equal(history[0].year, 2023);
  assert.equal(history[1].year, 2024);
  assert.equal(history[2].year, 2025);
  assert.equal(history[2].damage_pct, 45);
});

test('evaluates overdue periodic inspection schedule', () => {
  const asset = makeAsset({
    condition: 'HEAVY',
    inspection_interval_days: 30,
    last_inspected_at: '2026-01-01T00:00:00.000Z',
  });
  const evalRes = evaluateInspectionSchedule(asset, new Date('2026-03-01T00:00:00.000Z'));
  assert.equal(evalRes.status, 'TERLAMBAT');
  assert.ok(evalRes.daysRemaining < 0);
});

test('pairs before and after work photos cleanly and builds permanent dossier', () => {
  const asset = makeAsset({ condition: 'HEAVY' });
  const maint: SimasetMaintenanceRecord[] = [
    {
      id: 'm-1',
      asset_id: asset.id,
      title: 'Tambal Sulam KM 14',
      status: 'SELESAI',
      budget_rupiah: 125_000_000,
      completed_at: '2026-10-20T10:00:00.000Z',
      created_at: '2026-10-10T10:00:00.000Z',
    },
  ];
  const docs: SimasetDocumentRecord[] = [
    {
      id: 'd-before',
      asset_id: asset.id,
      maintenance_id: 'm-1',
      work_phase: 'SEBELUM',
      doc_category: 'FOTO_SEBELUM',
      file_name: 'before.svg',
      mime_type: 'image/svg+xml',
      url: '/simaset-uploads/before-sample.svg',
      created_at: '2026-10-10T10:00:00.000Z',
    },
    {
      id: 'd-after',
      asset_id: asset.id,
      maintenance_id: 'm-1',
      work_phase: 'SESUDAH',
      doc_category: 'FOTO_SESUDAH',
      file_name: 'after.svg',
      mime_type: 'image/svg+xml',
      url: '/simaset-uploads/after-sample.svg',
      created_at: '2026-10-20T10:00:00.000Z',
    },
  ];

  const pairs = extractBeforeAfterPhotoPairs(asset.id, docs, maint);
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].beforeUrl, '/simaset-uploads/before-sample.svg');
  assert.equal(pairs[0].afterUrl, '/simaset-uploads/after-sample.svg');

  const needs = analyzeMaintenanceNeeds([asset], maint);
  assert.equal(needs.length, 1);
  assert.equal(needs[0].recommendedType, 'REHABILITASI');
  assert.ok(needs[0].estimatedCostRupiah > 0);

  const dossier = buildPermanentAssetDossier({
    asset,
    inspections: [],
    documents: docs,
    maintenance: maint,
    waReports: [],
  });
  assert.equal(dossier.permanentId, 'PERM-GRT-BM-001');
  assert.equal(dossier.totalBudgetCommitted, 125_000_000);
  assert.equal(dossier.qrPath, '/aset/PUPR-GRT-BM-261212-1001');
});
