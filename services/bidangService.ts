import type {
  BidangPUPR,
  BidangWorkspaceData,
  BidangTicketUpdatePayload,
  BidangSettingsUpdatePayload,
  BidangChatThread,
  BidangChatMessage,
  BidangOperatorAlertItem,
  ComplaintTicket,
} from '@/domain/models';
import type { BidangWhatsAppContact } from '@/domain/whatsappIntegration';

export const BidangService = {
  async fetchWorkspace(bidang?: BidangPUPR): Promise<{ success: boolean; data?: BidangWorkspaceData; error?: string }> {
    const qs = bidang ? `?bidang=${encodeURIComponent(bidang)}` : '';
    const res = await fetch(`/api/bidang/workspace${qs}`, { cache: 'no-store' });
    return res.json() as Promise<{ success: boolean; data?: BidangWorkspaceData; error?: string }>;
  },

  async updateTicketStatus(
    payload: BidangTicketUpdatePayload
  ): Promise<{ success: boolean; data?: ComplaintTicket; message?: string; error?: string }> {
    const res = await fetch('/api/bidang/workspace', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'UPDATE_TICKET',
        ...payload,
      }),
    });
    return res.json() as Promise<{ success: boolean; data?: ComplaintTicket; message?: string; error?: string }>;
  },

  async updateBidangSettings(
    payload: BidangSettingsUpdatePayload
  ): Promise<{ success: boolean; data?: BidangWhatsAppContact; message?: string; error?: string }> {
    const res = await fetch('/api/bidang/workspace', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'UPDATE_SETTINGS',
        ...payload,
      }),
    });
    return res.json() as Promise<{ success: boolean; data?: BidangWhatsAppContact; message?: string; error?: string }>;
  },

  async forwardTicketToWaBidang(ticket: ComplaintTicket, catatanDisposisi?: string) {
    const res = await fetch('/api/whatsapp/forward', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: ticket.prioritas === 'KRITIS' ? 'DARURAT' : 'PENGADUAN',
        bidang: ticket.bidang,
        ticketNumber: ticket.nomorTiket,
        pelaporName: ticket.pelapor,
        pelaporPhone: ticket.nomorKontak,
        lokasi: ticket.lokasi,
        kecamatan: ticket.kecamatan,
        layanan: ticket.kategori,
        judul: ticket.judul,
        deskripsi: ticket.deskripsi || ticket.judul,
        rawReportText: ticket.pesanLaporan,
        prioritas: ticket.prioritas,
        langkahPenanganan: ticket.langkahPenanganan,
        catatanDisposisi: catatanDisposisi || 'Disposisi ulang melalui Portal Kerja Role Bidang GPS-CC.',
        conversationId: ticket.conversationId,
        sendCitizenConfirmation: false,
      }),
    });
    return res.json() as Promise<{ success: boolean; error?: string; message?: string }>;
  },

  async fetchBidangChat(bidang?: BidangPUPR): Promise<{
    success: boolean;
    data?: {
      bidang: BidangPUPR;
      namaBidang: string;
      alerts: BidangOperatorAlertItem[];
      threads: BidangChatThread[];
    };
    error?: string;
  }> {
    const qs = bidang ? `?bidang=${encodeURIComponent(bidang)}` : '';
    const res = await fetch(`/api/bidang/chat${qs}`, { cache: 'no-store' });
    const parsed = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      data?: {
        bidang: BidangPUPR;
        namaBidang: string;
        alerts: BidangOperatorAlertItem[];
        threads: BidangChatThread[];
      };
      error?: string;
    };
    if (!res.ok) {
      return {
        success: false,
        error: parsed.error || `Gagal memuat Ruang Chat Bidang (HTTP ${res.status}).`,
      };
    }
    return { success: Boolean(parsed.success), data: parsed.data, error: parsed.error };
  },

  async sendBidangChatReply(payload: {
    bidang?: BidangPUPR;
    conversationId: string;
    text: string;
  }): Promise<{
    success: boolean;
    data?: BidangChatMessage;
    message?: string;
    error?: string;
  }> {
    const res = await fetch('/api/bidang/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const parsed = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      data?: BidangChatMessage;
      message?: string;
      error?: string;
    };
    if (!res.ok) {
      return {
        success: false,
        error: parsed.error || `Gagal mengirim pesan WhatsApp (HTTP ${res.status}).`,
      };
    }
    return {
      success: Boolean(parsed.success),
      data: parsed.data,
      message: parsed.message,
      error: parsed.error,
    };
  },
};
