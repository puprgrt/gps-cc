import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeRepeatComplaints,
  canApproveCompletion,
  evaluateTicketSla,
  getNextDispositionTier,
  validateCompletionProofInput,
} from './commandCenterWorkflow';
import type { CommandCenterIncidentRecord } from './commandCenterAnalytics';

function makeIncident(overrides: Partial<CommandCenterIncidentRecord> = {}): CommandCenterIncidentRecord {
  return {
    id: overrides.id || 'inc-1',
    ticket_number: overrides.ticket_number || 'PURI-2026-001',
    reporter_name: 'Warga Garut',
    title: overrides.title || 'Jalan berlubang di depan pasar',
    description: overrides.description || 'Kerusakan aspal dan jalan berlubang parah',
    category: overrides.category || 'Infrastruktur Jalan',
    department: overrides.department || 'BINA_MARGA',
    priority: overrides.priority || 'TINGGI',
    status: overrides.status || 'DIPROSES',
    address: 'Jl. Raya Bayongbong',
    district: overrides.district || 'Bayongbong',
    created_at: overrides.created_at || '2026-12-10T00:00:00.000Z',
    updated_at: overrides.updated_at || '2026-12-10T00:00:00.000Z',
    ...overrides,
  };
}

test('evaluates SLA overdue and escalates to leadership when overdue >= 12h or KRITIS', () => {
  const overdueKritis = makeIncident({
    priority: 'KRITIS',
    status: 'DIPROSES',
    created_at: '2026-12-10T00:00:00.000Z',
  });
  const res = evaluateTicketSla(overdueKritis, new Date('2026-12-10T06:00:00.000Z'));
  assert.equal(res.isOverdue, true);
  assert.equal(res.escalationLevel, 3);
  assert.equal(res.overdueHours, 2);

  const settled = makeIncident({ status: 'SELESAI' });
  const settledRes = evaluateTicketSla(settled, new Date('2026-12-20T00:00:00.000Z'));
  assert.equal(settledRes.isOverdue, false);
  assert.equal(settledRes.escalationLevel, 0);
});

test('enforces completion proof photo + Garut/Indonesia GPS bounds and official approval role', () => {
  assert.equal(validateCompletionProofInput({ photo_url: '', latitude: -7.21, longitude: 107.9 }).valid, false);
  assert.equal(validateCompletionProofInput({ photo_url: '/proof.jpg', latitude: 45, longitude: 107.9 }).valid, false);
  assert.equal(validateCompletionProofInput({ photo_url: '/proof.jpg', latitude: -7.21, longitude: 107.9 }).valid, true);

  assert.equal(canApproveCompletion('kepala_dinas'), true);
  assert.equal(canApproveCompletion('bidang'), true);
  assert.equal(canApproveCompletion('viewer'), false);
  assert.equal(canApproveCompletion('upt'), false);
});

test('computes hierarchical disposition tiers and clusters repeat complaints', () => {
  assert.equal(getNextDispositionTier('PIMPINAN'), 'SEKRETARIAT');
  assert.equal(getNextDispositionTier('SEKRETARIAT'), 'BIDANG');
  assert.equal(getNextDispositionTier('BIDANG'), 'UPT');

  const incidents: CommandCenterIncidentRecord[] = [
    makeIncident({ id: '1', ticket_number: 'P-1', district: 'Cikajang', title: 'Jalan berlubang KM 12' }),
    makeIncident({ id: '2', ticket_number: 'P-2', district: 'Cikajang', title: 'Aspal jalan berlubang lagi' }),
    makeIncident({ id: '3', ticket_number: 'P-3', district: 'Leles', title: 'Irigasi jebol' }),
  ];

  const clusters = analyzeRepeatComplaints(incidents, 2);
  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].district, 'Cikajang');
  assert.equal(clusters[0].occurrences, 2);
  assert.equal(clusters[0].damageSignature, 'Jalan Berlubang / Aspal Rusak');
});
