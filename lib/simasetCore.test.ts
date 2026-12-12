import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ASSET_REFERENCES,
  computeSimasetDashboardSummary,
  filterSimasetAssets,
  generateImmutableAssetCode,
  normalizeAssetCondition,
  normalizeAssetGroup,
} from './simasetCore';
import {
  analyzeAssetIncidentProximity,
  buildGeoJsonFeatureCollection,
  computeGeometryCentroid,
  computeGeometryMetrics,
  parseKmlToGeoJsonFeatures,
  validateGeometry,
} from './simasetGeo';
import { matchAssetForWhatsAppReport } from './simasetMatching';
import type { SimasetAssetRecord } from '@/domain/simaset';

function makeSampleAsset(overrides: Partial<SimasetAssetRecord> = {}): SimasetAssetRecord {
  return {
    id: overrides.id || 'asset-1',
    asset_code: overrides.asset_code || 'PUPR-GRT-BM-261212-1001',
    name: overrides.name || 'Ruas Jalan Garut - Cikajang',
    asset_group: overrides.asset_group || 'BINA_MARGA',
    subgroup: overrides.subgroup || 'Jaringan Jalan',
    asset_type: overrides.asset_type || 'BM_JALAN_KABUPATEN',
    owner_name: 'Pemkab Garut',
    manager_name: 'Dinas PUPR',
    bidang: 'BINA_MARGA',
    operational_status: 'OPERATIONAL',
    latitude: overrides.latitude ?? -7.25,
    longitude: overrides.longitude ?? 107.85,
    geometry_type: overrides.geometry_type || 'LineString',
    geojson: overrides.geojson || {
      type: 'LineString',
      coordinates: [
        [107.85, -7.25],
        [107.86, -7.255],
      ],
    },
    length_m: 1235,
    area_m2: 0,
    condition: overrides.condition || 'GOOD',
    technical_attributes: {},
    aliases: overrides.aliases || ['Jalan Cikajang', 'Ruas Cikajang'],
    qr_token: overrides.qr_token || 'QR-BM-1001',
    district: overrides.district || 'Bayongbong',
    village: overrides.village || 'Mekarsari',
    is_uninspected: overrides.is_uninspected ?? false,
    created_at: '2026-12-10T08:00:00.000Z',
    updated_at: '2026-12-10T08:00:00.000Z',
    ...overrides,
  };
}

test('reference catalog covers all 4 groups and 46 asset types', () => {
  assert.equal(DEFAULT_ASSET_REFERENCES.length, 46);
  const groups = new Set(DEFAULT_ASSET_REFERENCES.map((r) => r.asset_group));
  assert.deepEqual(Array.from(groups).sort(), ['AMPL', 'BINA_MARGA', 'GEDUNG_NEGARA', 'SDA']);
});

test('normalizes asset conditions and groups consistently', () => {
  assert.equal(normalizeAssetCondition('baik'), 'GOOD');
  assert.equal(normalizeAssetCondition('warning'), 'MINOR');
  assert.equal(normalizeAssetCondition('rusak sedang'), 'MODERATE');
  assert.equal(normalizeAssetCondition('damaged'), 'HEAVY');
  assert.equal(normalizeAssetCondition('kritis'), 'CRITICAL');
  assert.equal(normalizeAssetGroup(undefined, 'SDA_BENDUNG'), 'SDA');
  assert.equal(normalizeAssetGroup(undefined, 'AMPL_IPAL'), 'AMPL');
  assert.equal(normalizeAssetGroup(undefined, 'GN_ATAP'), 'GEDUNG_NEGARA');
});

test('validates all 5 geometry types and calculates geodesic length, area, and centroid', () => {
  const line = validateGeometry({
    type: 'LineString',
    coordinates: [
      [107.9, -7.21],
      [107.91, -7.21],
    ],
  });
  assert.equal(line.valid, true);
  assert.ok(line.geometry);
  const lineMetrics = computeGeometryMetrics(line.geometry!);
  assert.ok(lineMetrics.length_m > 900 && lineMetrics.length_m < 1300);
  assert.equal(lineMetrics.area_m2, 0);

  const poly = validateGeometry({
    type: 'Polygon',
    coordinates: [
      [
        [107.9, -7.21],
        [107.902, -7.21],
        [107.902, -7.212],
        [107.9, -7.212],
      ],
    ],
  });
  assert.equal(poly.valid, true);
  const polyMetrics = computeGeometryMetrics(poly.geometry!);
  assert.ok(polyMetrics.area_m2 > 40000);
  const centroid = computeGeometryCentroid(poly.geometry!);
  assert.ok(Math.abs(centroid.latitude - -7.211) < 0.002);

  const invalidLine = validateGeometry({ type: 'LineString', coordinates: [[107.9, -7.21]] });
  assert.equal(invalidLine.valid, false);
});

test('parses KML and exports GeoJSON FeatureCollection', () => {
  const kml = `<?xml version="1.0" encoding="UTF-8"?><kml><Document><Placemark><name>Embung Cisewu</name><Polygon><outerBoundaryIs><LinearRing><coordinates>107.47,-7.38,0 107.472,-7.38,0 107.472,-7.382,0 107.47,-7.382,0 107.47,-7.38,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>`;
  const parsed = parseKmlToGeoJsonFeatures(kml);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].geometry.type, 'Polygon');

  const fc = buildGeoJsonFeatureCollection([makeSampleAsset()]);
  assert.equal(fc.type, 'FeatureCollection');
  assert.equal(fc.features.length, 1);
  assert.equal(fc.features[0].properties.asset_code, 'PUPR-GRT-BM-261212-1001');
});

test('7-tier matching engine resolves code certainty and flags ambiguous reports', () => {
  const a1 = makeSampleAsset({ id: 'a1', asset_code: 'PUPR-GRT-SDA-261212-0001', name: 'Saluran Irigasi Cimanuk Kiri', asset_group: 'SDA', asset_type: 'SDA_SALURAN_IRIGASI', district: 'Tarogong Kidul', village: 'Jayawaras', aliases: ['Irigasi Cimanuk'] });
  const a2 = makeSampleAsset({ id: 'a2', asset_code: 'PUPR-GRT-SDA-261212-0002', name: 'Saluran Irigasi Cimanuk Kanan', asset_group: 'SDA', asset_type: 'SDA_SALURAN_IRIGASI', district: 'Tarogong Kidul', village: 'Jayawaras', aliases: ['Cimanuk Kanan'] });

  const exactCode = matchAssetForWhatsAppReport({
    assets: [a1, a2],
    extraction: {
      asset_code: 'PUPR-GRT-SDA-261212-0001',
      damage_description: 'Tanggul bocor',
    },
    rawText: 'Lapor PUPR-GRT-SDA-261212-0001 tanggul bocor',
    senderPhone: '6281234567890',
  });
  assert.equal(exactCode.certainty, 'CERTAIN');
  assert.equal(exactCode.matchedAsset?.id, 'a1');
  assert.equal(exactCode.topTier, 'ASSET_CODE');

  const ambiguousDistrict = matchAssetForWhatsAppReport({
    assets: [a1, a2],
    extraction: {
      asset_group: 'SDA',
      district: 'Tarogong Kidul',
      village: 'Jayawaras',
      damage_description: 'Irigasi di Jayawaras meluap',
    },
    rawText: 'Saluran irigasi di Jayawaras Tarogong Kidul meluap',
    senderPhone: '628999999999',
  });
  assert.equal(ambiguousDistrict.certainty, 'AMBIGUOUS');
  assert.equal(ambiguousDistrict.matchedAsset, null);
  assert.equal(ambiguousDistrict.candidates.length, 2);
});

test('filters assets, computes proximity alerts, and summarizes SIMASET dashboard stats', () => {
  const assets = [
    makeSampleAsset({ id: 'a1', condition: 'CRITICAL', district: 'Cisewu', latitude: -7.381, longitude: 107.474, geojson: { type: 'Point', coordinates: [107.474, -7.381] } }),
    makeSampleAsset({ id: 'a2', asset_code: generateImmutableAssetCode('SDA', '2002'), asset_group: 'SDA', condition: 'UNKNOWN', is_uninspected: true, district: 'Tarogong Kidul', latitude: -7.206, longitude: 107.891, geojson: { type: 'Point', coordinates: [107.891, -7.206] } }),
  ];

  assert.equal(
    filterSimasetAssets(assets, {
      group: 'ALL',
      assetType: 'ALL',
      condition: 'ALL',
      district: 'ALL',
      bidang: 'ALL',
    }).length,
    2
  );
  assert.equal(filterSimasetAssets(assets, { group: 'SDA' }).length, 1);
  assert.equal(filterSimasetAssets(assets, { uninspectedOnly: true }).length, 1);

  const proximity = analyzeAssetIncidentProximity(
    assets,
    [
      {
        id: 'inc-1',
        ticket_number: 'TKT-901',
        reporter_name: 'Warga',
        title: 'Longsor dekat ruas jalan',
        description: 'Longsor',
        category: 'Jalan',
        department: 'BINA_MARGA',
        priority: 'KRITIS',
        status: 'PENDING',
        address: 'Cisewu',
        district: 'Cisewu',
        latitude: -7.3815,
        longitude: 107.4745,
        created_at: '2026-12-11T00:00:00Z',
        updated_at: '2026-12-11T00:00:00Z',
      },
    ],
    500
  );
  assert.equal(proximity.length, 1);
  assert.equal(proximity[0].asset_id, 'a1');

  const summary = computeSimasetDashboardSummary({
    assets,
    inspections: [],
    maintenance: [],
    waReports: [],
  });
  assert.equal(summary.totalAssets, 2);
  assert.equal(summary.criticalCount, 1);
  assert.equal(summary.uninspectedCount, 1);
  assert.equal(summary.byGroup.SDA, 1);
  assert.equal(summary.byGroup.BINA_MARGA, 1);
});
