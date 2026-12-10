import type {
  PimpinanDashboardData,
  PimpinanInstructionPayload,
  PimpinanMode,
  ComplaintTicket,
} from '@/domain/models';

export const PimpinanService = {
  async fetchDashboard(
    mode?: PimpinanMode
  ): Promise<{ success: boolean; data?: PimpinanDashboardData; error?: string }> {
    const qs = mode ? `?mode=${encodeURIComponent(mode)}` : '';
    const res = await fetch(`/api/pimpinan/dashboard${qs}`, { cache: 'no-store' });
    return res.json() as Promise<{ success: boolean; data?: PimpinanDashboardData; error?: string }>;
  },

  async submitInstruction(
    payload: PimpinanInstructionPayload
  ): Promise<{ success: boolean; data?: ComplaintTicket; message?: string; error?: string; waDispatched?: boolean }> {
    const res = await fetch('/api/pimpinan/dashboard', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.json() as Promise<{
      success: boolean;
      data?: ComplaintTicket;
      message?: string;
      error?: string;
      waDispatched?: boolean;
    }>;
  },
};
