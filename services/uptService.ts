import type {
  ComplaintTicket,
  UptFieldReport,
  UptFieldReportSubmitPayload,
  UptOwnSettingsUpdatePayload,
  UptPelaporanWorkspaceData,
  UptTicketUpdatePayload,
  UptWhatsAppContact,
  UptWorkspaceData,
} from '@/domain/models';

export const UptService = {
  async fetchWorkspace(
    uptId?: string
  ): Promise<{ success: boolean; data?: UptWorkspaceData; error?: string }> {
    const qs = uptId ? `?uptId=${encodeURIComponent(uptId)}` : '';
    const res = await fetch(`/api/upt/workspace${qs}`, { cache: 'no-store' });
    const parsed = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      data?: UptWorkspaceData;
      error?: string;
    };
    return { success: Boolean(res.ok && parsed.success), data: parsed.data, error: parsed.error };
  },

  async updateTicketStatus(
    payload: UptTicketUpdatePayload
  ): Promise<{ success: boolean; data?: ComplaintTicket; message?: string; error?: string }> {
    const res = await fetch('/api/upt/workspace', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'UPDATE_TICKET',
        ...payload,
      }),
    });
    const parsed = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      data?: ComplaintTicket;
      message?: string;
      error?: string;
    };
    return {
      success: Boolean(res.ok && parsed.success),
      data: parsed.data,
      message: parsed.message,
      error: parsed.error,
    };
  },

  async updateOwnSettings(
    payload: UptOwnSettingsUpdatePayload
  ): Promise<{ success: boolean; data?: UptWhatsAppContact; message?: string; error?: string }> {
    const res = await fetch('/api/upt/workspace', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'UPDATE_UPT_SETTINGS',
        ...payload,
      }),
    });
    const parsed = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      data?: UptWhatsAppContact;
      message?: string;
      error?: string;
    };
    return {
      success: Boolean(res.ok && parsed.success),
      data: parsed.data,
      message: parsed.message,
      error: parsed.error,
    };
  },

  async forwardTicketToWa(ticket: ComplaintTicket, catatanDisposisi?: string) {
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
        catatanDisposisi:
          catatanDisposisi || 'Disposisi ulang melalui Portal Dashboard UPT Kecamatan.',
        conversationId: ticket.conversationId,
        sendCitizenConfirmation: false,
      }),
    });
    return res.json() as Promise<{ success: boolean; error?: string; message?: string }>;
  },

  async fetchPelaporanWorkspace(
    uptId?: string
  ): Promise<{ success: boolean; data?: UptPelaporanWorkspaceData; error?: string }> {
    const qs = uptId ? `?uptId=${encodeURIComponent(uptId)}` : '';
    const res = await fetch(`/api/upt/pelaporan${qs}`, { cache: 'no-store' });
    const parsed = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      data?: UptPelaporanWorkspaceData;
      error?: string;
    };
    return { success: Boolean(res.ok && parsed.success), data: parsed.data, error: parsed.error };
  },

  async submitFieldReport(payload: UptFieldReportSubmitPayload): Promise<{
    success: boolean;
    report?: UptFieldReport;
    message?: string;
    error?: string;
  }> {
    const res = await fetch('/api/upt/pelaporan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'SUBMIT_REPORT',
        ...payload,
      }),
    });
    const parsed = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      report?: UptFieldReport;
      message?: string;
      error?: string;
    };
    return {
      success: Boolean(res.ok && parsed.success),
      report: parsed.report,
      message: parsed.message,
      error: parsed.error,
    };
  },

  async sendFormatGuide(params: {
    mode: 'SINGLE_UPT' | 'ALL_UPT_AND_BIDANG';
    uptId?: string;
  }): Promise<{
    success: boolean;
    sentCount?: number;
    failedCount?: number;
    message?: string;
    error?: string;
  }> {
    const res = await fetch('/api/upt/pelaporan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'SEND_FORMAT_GUIDE',
        ...params,
      }),
    });
    const parsed = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      sentCount?: number;
      failedCount?: number;
      message?: string;
      error?: string;
    };
    return {
      success: Boolean(res.ok && parsed.success),
      sentCount: parsed.sentCount,
      failedCount: parsed.failedCount,
      message: parsed.message,
      error: parsed.error,
    };
  },
};
