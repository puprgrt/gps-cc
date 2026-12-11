import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBidangPerformance,
  computeCategoryDistribution,
  computeCommandCenterStats,
  computeDailyTrend,
  computeDistrictHotspots,
  computeServicePortfolio,
  filterIncidents,
  filterMapPoints,
  getLatestHeartbeats,
  normalizeBidangCode,
  normalizeCctvStatus,
  normalizeCctvStreamType,
  normalizeTicketPriority,
  normalizeTicketStatus,
  prioritizeEscalations,
  type CommandCenterAssetRecord,
  type CommandCenterCameraRecord,
  type CommandCenterHeartbeatRecord,
  type CommandCenterIncidentRecord,
} from './commandCenterAnalytics';

const SAMPLE_INCIDENTS: CommandCenterIncidentRecord[] = [
  {
    id: '1',
    ticket_number: 'TKT-001',
    reporter_name: 'Asep',
    title: 'Jalan amblas ruas Cisewu',
    description: 'Jalan provinsi terputus longsor',
    category: 'Kerusakan Jalan',
    department: 'BINA_MARGA',
    priority: 'KRITIS',
    status: 'PENDING',
    address: 'Ruas Cisewu',
    district: 'Cisewu',
    latitude: -7.451,
    longitude: 107.551,
    created_at: '2026-12-10T08:00:00Z',
    updated_at: '2026-12-10T08:00:00Z',
  },
  {
    id: '2',
    ticket_number: 'TKT-002',
    reporter_name: 'Dedi',
    title: 'Normalisasi saluran irigasi Tarogong',
    description: 'Tanggul meluap saat hujan deras',
    category: 'Peil Banjir & Irigasi',
    department: 'SDA',
    priority: 'TINGGI',
    status: 'DIDISPOSISIKAN',
    address: 'Tarogong Kidul',
    district: 'Tarogong Kidul',
    latitude: null,
    longitude: null,
    created_at: '2026-12-10T09:00:00Z',
    updated_at: '2026-12-10T09:30:00Z',
  },
  {
    id: '3',
    ticket_number: 'TKT-003',
    reporter_name: 'Siti',
    title: 'Verifikasi SLF gedung sekolah',
    description: 'Permohonan pengkajian SLF dan PBG',
    category: 'PBG & SLF',
    department: 'BANGUNAN_GEDUNG',
    priority: 'NORMAL',
    status: 'SELESAI',
    address: 'Garut Kota',
    district: 'Garut Kota',
    latitude: -7.214,
    longitude: 107.906,
    created_at: '2026-12-09T10:00:00Z',
    updated_at: '2026-12-10T11:00:00Z',
  },
];

test('normalizes status, priority, and bidang codes consistently', () => {
  assert.equal(normalizeTicketStatus('disposisi'), 'DIDISPOSISIKAN');
  assert.equal(normalizeTicketStatus('resolved'), 'SELESAI');
  assert.equal(normalizeTicketPriority('darurat'), 'KRITIS');
  assert.equal(normalizeBidangCode('Jalan & Jembatan'), 'BINA_MARGA');
  assert.equal(normalizeBidangCode('Sumber Daya Air'), 'SDA');
  assert.equal(normalizeBidangCode('unknown_unit'), 'SEKRETARIAT');
});

test('computes Command Center summary stats and 7-Bidang breakdown accurately', () => {
  const stats = computeCommandCenterStats(SAMPLE_INCIDENTS);
  assert.equal(stats.total, 3);
  assert.equal(stats.pending, 1);
  assert.equal(stats.active, 1);
  assert.equal(stats.resolved, 1);
  assert.equal(stats.kritis, 1);
  assert.equal(stats.tinggi, 1);
  assert.equal(stats.geotaggedCount, 2);
  assert.equal(stats.completionRatePct, 33);

  const bidangRows = computeBidangPerformance(SAMPLE_INCIDENTS);
  assert.equal(bidangRows.length, 7);
  const bm = bidangRows.find((r) => r.bidang === 'BINA_MARGA');
  assert.equal(bm?.total, 1);
  assert.equal(bm?.critical, 1);
});

test('computes district hotspots, category distribution, daily trends, and escalation order', () => {
  const hotspots = computeDistrictHotspots(SAMPLE_INCIDENTS, 5);
  assert.equal(hotspots[0].district, 'Cisewu');
  assert.equal(hotspots[0].critical, 1);

  const cats = computeCategoryDistribution(SAMPLE_INCIDENTS, 5);
  assert.equal(cats.length, 3);

  const trend = computeDailyTrend(SAMPLE_INCIDENTS, 5);
  assert.equal(trend.length, 2);
  assert.equal(trend[1].masuk, 2);

  const escalations = prioritizeEscalations(SAMPLE_INCIDENTS, 5);
  assert.equal(escalations.length, 2);
  assert.equal(escalations[0].ticket_number, 'TKT-001');
});

test('filters incidents by search, status bucket, priority, and department', () => {
  assert.equal(filterIncidents(SAMPLE_INCIDENTS, { search: 'cisewu' }).length, 1);
  assert.equal(filterIncidents(SAMPLE_INCIDENTS, { status: 'AKTIF' }).length, 1);
  assert.equal(filterIncidents(SAMPLE_INCIDENTS, { priority: 'KRITIS' }).length, 1);
  assert.equal(filterIncidents(SAMPLE_INCIDENTS, { department: 'BANGUNAN_GEDUNG' }).length, 1);
});

test('filters WebGIS points by layer visibility and coordinate validity', () => {
  const assets: CommandCenterAssetRecord[] = [
    { id: 'a1', asset_type: 'JEMBATAN', name: 'Jembatan Cimanuk', latitude: -7.21, longitude: 107.9, condition: 'GOOD' },
  ];
  const cameras: CommandCenterCameraRecord[] = [
    { id: 'c1', name: 'CCTV Alun-alun', provider: 'DISHUB', status: 'ONLINE', latitude: -7.215, longitude: 107.902 },
    { id: 'c2', name: 'CCTV Tanpa Koordinat', provider: 'DISHUB', status: 'OFFLINE', latitude: null, longitude: null },
  ];
  const filtered = filterMapPoints({
    assets,
    incidents: SAMPLE_INCIDENTS,
    cameras,
    showAssets: true,
    showIncidents: true,
    showCameras: true,
  });
  assert.equal(filtered.assets.length, 1);
  assert.equal(filtered.incidents.length, 2);
  assert.equal(filtered.cameras.length, 1);

  const hiddenAssets = filterMapPoints({
    assets,
    incidents: SAMPLE_INCIDENTS,
    cameras,
    showAssets: false,
  });
  assert.equal(hiddenAssets.assets.length, 0);
});

test('deduplicates latest heartbeats per service and matches PUPR service portfolio', () => {
  const heartbeats: CommandCenterHeartbeatRecord[] = [
    { id: 1, service_name: 'gps-cc-web', environment: 'prod', status: 'DEGRADED', observed_at: '2026-12-10T08:00:00Z' },
    { id: 2, service_name: 'gps-cc-web', environment: 'prod', status: 'ONLINE', observed_at: '2026-12-10T09:00:00Z' },
  ];
  const latest = getLatestHeartbeats(heartbeats);
  assert.equal(latest.length, 1);
  assert.equal(latest[0].status, 'ONLINE');

  const portfolio = computeServicePortfolio(SAMPLE_INCIDENTS);
  assert.equal(portfolio.length, 8);
  assert.equal(portfolio.find((p) => p.key === 'SLF')?.matchedTickets, 1);
  assert.equal(portfolio.find((p) => p.key === 'IRIGASI')?.matchedTickets, 1);
});

test('normalizes CCTV stream types including Shinobi .mp4 streams and statuses', () => {
  assert.equal(
    normalizeCctvStreamType(
      undefined,
      'https://shinobi.garutkab.go.id/DiDBfpnNM5aXISsEM5ZD4nrdEC8tav/mp4/garut/suci/s.mp4'
    ),
    'MP4'
  );
  assert.equal(normalizeCctvStreamType('MP4', 'https://example.com/live'), 'MP4');
  assert.equal(normalizeCctvStreamType(null, 'https://example.com/stream/index.m3u8'), 'HLS');
  assert.equal(normalizeCctvStreamType(null, 'https://example.com/cam.mjpeg'), 'MJPEG');
  assert.equal(normalizeCctvStreamType('SNAPSHOT', 'https://example.com/snap.jpg'), 'SNAPSHOT');
  assert.equal(normalizeCctvStatus('MAINTENANCE', 'https://example.com/s.mp4'), 'MAINTENANCE');
  assert.equal(normalizeCctvStatus(undefined, 'https://example.com/s.mp4'), 'ONLINE');
});
