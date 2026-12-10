/**
 * ============================================================================
 * DOMAIN MODEL: PORTAL KERJA ROLE BIDANG (7 BIDANG DINAS PUPR GARUT)
 * Dinas Pekerjaan Umum dan Penataan Ruang (PUPR) Kabupaten Garut
 * ============================================================================
 *
 * Pure TypeScript interfaces & types (Clean Architecture - No external imports)
 */

import type { BidangPUPR } from './aiRouting';
import type { ComplaintTicket, ComplaintStatus, ComplaintAttachment } from './complaint';
import type { BidangWhatsAppContact, ForwardHistoryItem } from './whatsappIntegration';
import type { PSICConversation } from './psic';

export interface BidangServiceCatalogItem {
  id: string;
  namaLayanan: string;
  deskripsi: string;
  persyaratanUtama: string[];
  estimasiSla: string;
  biaya: string;
  kanalUtama: string;
}

export interface BidangSopSnippet {
  id: string;
  title: string;
  content: string;
  keywords: string[];
}

export interface BidangKpiSummary {
  totalTiket: number;
  pending: number;
  diproses: number;
  selesai: number;
  ditolak: number;
  kritis: number;
  tinggi: number;
  tingkatPenyelesaianPersen: number;
  totalDisposisiWa: number;
  totalOmnichannelMasuk: number;
}

export interface BidangDirectoryAccount {
  bidang: BidangPUPR;
  namaBidang: string;
  email: string;
  namaPejabat: string;
  jabatan: string;
  nomorWa: string;
  isActive: boolean;
  autoForwardPengaduan: boolean;
  autoForwardPermohonan: boolean;
  forwardEmergencyOnly: boolean;
  totalForwardedCount: number;
  lastForwardedAt?: string | null;
}

export interface BidangOperatorAlertItem {
  id: string;
  bidang: BidangPUPR;
  namaBidang: string;
  picName: string;
  picPhone: string;
  citizenName: string;
  citizenPhone: string;
  citizenConvId: string;
  citizenJid: string;
  lastMessageText: string;
  ticketNumber?: string | null;
  alertStatus: 'WAITING' | 'RESPONDED';
  connectedAt: string;
  lastActivityAt: string;
  lastRespondedVia?: 'whatsapp' | 'web';
  lastRespondedBy?: string;
}

export interface BidangChatMessage {
  id: string;
  conversationId: string;
  senderType: 'user' | 'bot' | 'operator';
  senderName: string;
  text: string;
  mediaUrl?: string | null;
  mediaType?: string | null;
  status: string;
  timestamp: string;
}

export interface BidangChatThread {
  id: string;
  bidang: BidangPUPR;
  contactName: string;
  contactPhone: string;
  lastMessage: string;
  updatedAt: string;
  unreadCount: number;
  status: 'pending' | 'active' | 'bot_handling' | 'resolved';
  layanan?: string;
  prioritas?: string;
  ticketNumber?: string | null;
  needsPicCommunication: boolean;
  alertStatus?: 'WAITING' | 'RESPONDED';
  messages: BidangChatMessage[];
}

export interface BidangWorkspaceData {
  bidang: BidangPUPR;
  namaBidang: string;
  deskripsiBidang: string;
  akunEmail: string;
  viewerRole: string;
  canSwitchBidang: boolean;
  contact: BidangWhatsAppContact;
  forwardingGlobalEnabled: boolean;
  kpi: BidangKpiSummary;
  complaints: ComplaintTicket[];
  forwardHistory: ForwardHistoryItem[];
  omnichannelConversations: PSICConversation[];
  operatorAlerts: BidangOperatorAlertItem[];
  layananCatalog: BidangServiceCatalogItem[];
  sopReferences: BidangSopSnippet[];
  directory7Bidang: BidangDirectoryAccount[];
  lastSyncedAt: string;
}

export interface BidangTicketUpdatePayload {
  ticketId: string;
  status: ComplaintStatus;
  catatanPetugas?: string;
  jawabanPetugas?: string;
  namaPetugas?: string;
  buktiLampiran?: ComplaintAttachment[];
  notifyCitizen?: boolean;
}

export interface BidangSettingsUpdatePayload {
  bidang: BidangPUPR;
  isActive?: boolean;
  namaPejabat?: string;
  jabatan?: string;
  nomorWa?: string;
  autoForwardPengaduan?: boolean;
  autoForwardPermohonan?: boolean;
  forwardEmergencyOnly?: boolean;
}
