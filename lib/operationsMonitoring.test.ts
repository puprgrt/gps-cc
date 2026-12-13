import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOutageMttrAndAvailability,
  computeUnitOperationalReadiness,
  detectServiceDisconnectionAlerts,
  type FieldOfficerActivityRecord,
  type ServiceOutageRecord,
} from './operationsMonitoring';
import type { CommandCenterIncidentRecord } from './commandCenterAnalytics';

test('triggers disconnection alerts when WhatsApp or CCTV offline', () => {
  const alerts = detectServiceDisconnectionAlerts({
    webOnline: true,
    baileysOnline: false,
    offlineCameraCount: 2,
    activeOutages: [],
  });
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].code, 'WHATSAPP_GATEWAY_DISCONNECTED');
  assert.equal(alerts[1].code, 'CCTV_FEED_INTERRUPTED');
});

test('computes MTTR and availability from resolved outages', () => {
  const outages: ServiceOutageRecord[] = [
    {
      id: 'o-1',
      service_key: 'wa_gateway',
      service_name: 'WhatsApp Gateway',
      severity: 'CRITICAL',
      status: 'RESOLVED',
      started_at: '2026-12-01T08:00:00.000Z',
      resolved_at: '2026-12-01T08:30:00.000Z',
      recovery_minutes: 30,
      summary: 'Socket terputus',
    },
    {
      id: 'o-2',
      service_key: 'gis_pemda',
      service_name: 'GIS Pemda Sync',
      severity: 'WARNING',
      status: 'RESOLVED',
      started_at: '2026-12-05T10:00:00.000Z',
      resolved_at: '2026-12-05T10:50:00.000Z',
      recovery_minutes: 50,
      summary: 'Timeout WMS',
    },
  ];
  const stats = computeOutageMttrAndAvailability(outages, 30);
  assert.equal(stats.mttrMinutes, 40);
  assert.equal(stats.resolvedOutages, 2);
  assert.ok(stats.availabilityPct > 99.5);
});

test('computes operational readiness across all 7 Bidang and active UPTs', () => {
  const incidents: CommandCenterIncidentRecord[] = [
    {
      id: 'i-1',
      ticket_number: 'T-1',
      reporter_name: 'A',
      title: 'Jalan amblas',
      description: 'Amblas',
      category: 'Jalan',
      department: 'BINA_MARGA',
      priority: 'TINGGI',
      status: 'DIPROSES',
      address: 'Cikajang',
      district: 'Cikajang',
      created_at: '2026-12-10T00:00:00.000Z',
      updated_at: '2026-12-10T00:00:00.000Z',
    },
  ];
  const activities: FieldOfficerActivityRecord[] = [
    {
      id: 'act-1',
      officer_name: 'Tim TRC 1',
      unit_label: 'Bidang Bina Marga',
      bidang: 'BINA_MARGA',
      upt_code: 'cikajang',
      district: 'Cikajang',
      activity_type: 'PENANGANAN_TIKET',
      status: 'BERTUGAS',
      reported_at: '2026-12-12T08:00:00.000Z',
    },
  ];

  const { bidangReadiness, uptReadiness } = computeUnitOperationalReadiness({
    incidents,
    officerActivities: activities,
  });
  assert.equal(bidangReadiness.length, 7);
  assert.ok(uptReadiness.length >= 1);
  const bm = bidangReadiness.find((b) => b.unitId === 'BINA_MARGA')!;
  assert.equal(bm.activeTickets, 1);
  assert.equal(bm.activeOfficers, 1);
});
