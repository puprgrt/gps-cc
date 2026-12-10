import followUpSpec from './followUpFormatSpec.json';
import type { UptFollowUpStage } from '@/domain/models';

export const FOLLOW_UP_FORMAT_SPEC = followUpSpec;

export const FOLLOW_UP_STAGE_OPTIONS: Array<{
  value: UptFollowUpStage;
  label: string;
  description: string;
  defaultProgress: number;
  badgeClass: string;
}> = [
  {
    value: 'SURVEI',
    label: 'Survei Lapangan',
    description: 'Tim turun melakukan peninjauan dan pengukuran awal lokasi.',
    defaultProgress: 20,
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  {
    value: 'PENGERJAAN',
    label: 'Sedang Dikerjakan',
    description: 'Pekerjaan perbaikan atau penanganan lapangan sedang berjalan.',
    defaultProgress: 50,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    value: 'KENDALA',
    label: 'Kendala / Eskalasi Bidang',
    description: 'Memerlukan dukungan alat berat, material, atau tim teknis Bidang.',
    defaultProgress: 35,
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  {
    value: 'SELESAI',
    label: 'Selesai Dikerjakan',
    description: 'Pekerjaan lapangan rampung 100% dan siap dilaporkan ke pelapor.',
    defaultProgress: 100,
    badgeClass: 'bg-emerald-50 text-[#2E7D32] border-emerald-200',
  },
];

export interface FollowUpTemplateParams {
  ticketNumber?: string;
  unitPelapor?: string;
  petugas?: string;
  status?: UptFollowUpStage;
  progres?: number;
  lokasi?: string;
  tindakan?: string;
  kendala?: string;
}

export function buildFollowUpTemplate(params: FollowUpTemplateParams = {}): string {
  const status = params.status || 'PENGERJAAN';
  const defaultProg = followUpSpec.stages[status]?.defaultProgress ?? 50;
  const progres = typeof params.progres === 'number' ? Math.max(0, Math.min(100, params.progres)) : defaultProg;

  return [
    followUpSpec.headerKeyword,
    `No. Tiket: ${params.ticketNumber || 'TKT-YYYYMMDD-001'}`,
    `Unit Pelapor: ${params.unitPelapor || 'UPT PUPR Kec. ...'}`,
    `Petugas: ${params.petugas || 'Nama Petugas Lapangan'}`,
    `Status: ${status}`,
    `Progres: ${progres}%`,
    `Lokasi: ${params.lokasi || 'Alamat / Lokasi Pengerjaan'}`,
    `Tindakan: ${params.tindakan || 'Uraian pengerjaan atau survei lapangan yang dilakukan.'}`,
    `Kendala: ${params.kendala || 'Tidak ada'}`,
  ].join('\n');
}
