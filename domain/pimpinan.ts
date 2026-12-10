/**
 * ============================================================================
 * DOMAIN MODEL: DASHBOARD EKSEKUTIF PIMPINAN (KEPALA & SEKRETARIS DINAS)
 * Dinas Pekerjaan Umum dan Penataan Ruang (PUPR) Kabupaten Garut
 * ============================================================================
 *
 * Pure TypeScript interfaces & types (Clean Architecture - No external imports)
 */

import type { BidangPUPR } from './aiRouting';
import type { ComplaintTicket } from './complaint';
import type { BidangDirectoryAccount, BidangKpiSummary } from './bidang';
import type { ForwardHistoryItem } from './whatsappIntegration';

export type PimpinanMode = 'KEPALA_DINAS' | 'SEKRETARIS_DINAS';

export interface PimpinanBidangPerformanceRow extends BidangKpiSummary {
  bidang: BidangPUPR;
  namaBidang: string;
  shortLabel: string;
  email: string;
  namaPejabat: string;
  jabatan: string;
  nomorWa: string;
  isActive: boolean;
  lastForwardedAt?: string | null;
}

export interface PimpinanKecamatanHotspot {
  kecamatan: string;
  total: number;
  kritis: number;
  belumSelesai: number;
}

export interface PimpinanExecutiveSummary {
  totalPengaduan: number;
  menungguVerifikasi: number;
  sedangDiproses: number;
  selesaiDitangani: number;
  kasusKritisAktif: number;
  kasusTinggiAktif: number;
  tingkatPenyelesaianPersen: number;
  totalDisposisiWa: number;
  totalBidangAktif: number;
  totalOmnichannel: number;
  skorIkm: number;
  kepatuhanSlaPersen: number;
}

export interface PimpinanDashboardData {
  mode: PimpinanMode;
  viewerName: string;
  viewerEmail: string;
  viewerRole: string;
  viewerJabatan: string;
  summary: PimpinanExecutiveSummary;
  bidangPerformance: PimpinanBidangPerformanceRow[];
  priorityEscalations: ComplaintTicket[];
  recentComplaints: ComplaintTicket[];
  kecamatanHotspots: PimpinanKecamatanHotspot[];
  recentDispositions: ForwardHistoryItem[];
  directory7Bidang: BidangDirectoryAccount[];
  lastSyncedAt: string;
}

export interface PimpinanInstructionPayload {
  ticketId: string;
  arahanPimpinan: string;
  targetStatus?: 'PENDING' | 'DIPROSES' | 'SELESAI' | 'DITOLAK';
  targetPrioritas?: 'KRITIS' | 'TINGGI' | 'NORMAL' | 'RENDAH';
  dispatchToWaBidang?: boolean;
}
