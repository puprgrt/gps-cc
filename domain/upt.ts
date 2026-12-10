/**
 * ============================================================================
 * DOMAIN MODEL: PORTAL UPT PUPR KECAMATAN (42 KECAMATAN KABUPATEN GARUT)
 * ============================================================================
 * Pure TypeScript interfaces & types (No external imports)
 */

import type { BidangPUPR } from './aiRouting';
import type { ComplaintTicket, ComplaintStatus, ComplaintAttachment } from './complaint';

export interface UptWhatsAppContact {
  uptId: string;
  kecamatan: string;
  namaUpt: string;
  email: string;
  nomorWa: string;
  namaPejabat: string;
  jabatan: string;
  isActive: boolean;
  autoForwardBidangs: BidangPUPR[];
  totalForwardedCount: number;
  lastForwardedAt?: string | null;
}

export interface UptForwardHistoryItem {
  id: string;
  ticketNumber?: string;
  type: 'PENGADUAN' | 'PERMOHONAN' | 'DARURAT' | 'KONSULTASI';
  bidang: BidangPUPR;
  uptId: string;
  kecamatan: string;
  namaUpt: string;
  targetNomorWa: string;
  targetName: string;
  pelaporName: string;
  judul: string;
  prioritas: string;
  dispatchedBy: string;
  status: 'SUCCESS' | 'FAILED';
  errorMessage?: string;
  createdAt: string;
}

export interface UptForwardingSettings {
  isEnabled: boolean;
  targetBidangs: BidangPUPR[];
  contacts: Record<string, UptWhatsAppContact>;
  history: UptForwardHistoryItem[];
  updatedAt: string;
  updatedBy?: string;
}

export interface UptKpiSummary {
  totalTiket: number;
  pending: number;
  diproses: number;
  selesai: number;
  ditolak: number;
  kritis: number;
  binaMargaCount: number;
  sdaCount: number;
  amplCount: number;
  totalDisposisiWa: number;
}

export interface UptWorkspaceData {
  uptId: string;
  kecamatan: string;
  namaUpt: string;
  akunEmail: string;
  viewerRole: string;
  canSwitchUpt: boolean;
  contact: UptWhatsAppContact;
  forwardingGlobalEnabled: boolean;
  targetBidangs: BidangPUPR[];
  kpi: UptKpiSummary;
  complaints: ComplaintTicket[];
  forwardHistory: UptForwardHistoryItem[];
  directoryAllUpt: UptWhatsAppContact[];
  lastSyncedAt: string;
}

export interface UptTicketUpdatePayload {
  ticketId: string;
  status: ComplaintStatus;
  catatanPetugas?: string;
  jawabanPetugas?: string;
  namaPetugas?: string;
  buktiLampiran?: ComplaintAttachment[];
  notifyCitizen?: boolean;
}

export interface UptOwnSettingsUpdatePayload {
  uptId: string;
  isActive?: boolean;
  namaPejabat?: string;
  jabatan?: string;
  nomorWa?: string;
}

export type UptFollowUpStage = 'SURVEI' | 'PENGERJAAN' | 'KENDALA' | 'SELESAI' | 'DITOLAK';

export type UptFieldReportSource = 'WHATSAPP_UPT' | 'WHATSAPP_BIDANG' | 'WEB_PORTAL_UPT';

export type UptFieldReportParsedBy = 'FORMAT_BAKU' | 'AI_EXTRACTOR' | 'WEB_FORM';

export interface UptForwardDeliveryTarget {
  attempted: boolean;
  sent: boolean;
  targetWa?: string;
  targetName?: string;
  error?: string;
  sentAt?: string;
}

export interface UptFieldReportForwardStatus {
  gpsRecorded: boolean;
  picBidang: UptForwardDeliveryTarget;
  pelapor: UptForwardDeliveryTarget;
  picUpt?: UptForwardDeliveryTarget;
}

export interface UptFieldReport {
  id: string;
  ticketId: string;
  nomorTiket: string;
  uptId: string;
  kecamatan: string;
  namaUpt: string;
  bidang: BidangPUPR;
  pelaporName: string;
  pelaporPhone?: string;
  judulTiket: string;
  reporterRole: 'UPT' | 'BIDANG';
  reporterName: string;
  reporterPhone?: string;
  unitPelapor: string;
  tahap: UptFollowUpStage;
  ticketStatus: ComplaintStatus;
  progresPersen: number;
  lokasi: string;
  uraianTindakan: string;
  kendala?: string;
  attachments: ComplaintAttachment[];
  sourceChannel: UptFieldReportSource;
  parsedBy: UptFieldReportParsedBy;
  rawMessage?: string;
  forwardStatus: UptFieldReportForwardStatus;
  createdAt: string;
  updatedAt: string;
}

export interface UptFieldReportKpiSummary {
  totalLaporan: number;
  survei: number;
  pengerjaan: number;
  kendala: number;
  selesai: number;
  dariWhatsapp: number;
  dariPortalWeb: number;
  forwardBidangTerkirim: number;
  forwardPelaporTerkirim: number;
}

export interface UptFieldReportSubmitPayload {
  uptId?: string;
  ticketId: string;
  tahap: UptFollowUpStage;
  progresPersen: number;
  namaPetugas: string;
  lokasi?: string;
  uraianTindakan: string;
  kendala?: string;
  buktiLampiran?: ComplaintAttachment[];
  forwardToBidang?: boolean;
  forwardToPelapor?: boolean;
}

export interface UptPelaporanWorkspaceData {
  workspace: UptWorkspaceData;
  reports: UptFieldReport[];
  reportKpi: UptFieldReportKpiSummary;
  formatTemplateUpt: string;
  formatTemplateBidang: string;
}
