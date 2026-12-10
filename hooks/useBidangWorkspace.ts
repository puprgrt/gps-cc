'use client';

import { create } from 'zustand';
import { BidangService } from '@/services/bidangService';
import type {
  BidangPUPR,
  BidangWorkspaceData,
  BidangTicketUpdatePayload,
  BidangSettingsUpdatePayload,
} from '@/domain/models';

interface BidangWorkspaceState {
  workspace: BidangWorkspaceData | null;
  selectedBidang: BidangPUPR | null;
  isLoading: boolean;
  isUpdating: boolean;
  error: string | null;
  actionFeedback: { type: 'success' | 'error'; message: string } | null;

  loadWorkspace: (bidang?: BidangPUPR) => Promise<void>;
  updateTicket: (payload: BidangTicketUpdatePayload) => Promise<boolean>;
  updateSettings: (payload: BidangSettingsUpdatePayload) => Promise<boolean>;
  forwardTicketToWa: (ticketId: string, catatan?: string) => Promise<boolean>;
  clearFeedback: () => void;
}

export const useBidangWorkspace = create<BidangWorkspaceState>((set, get) => ({
  workspace: null,
  selectedBidang: null,
  isLoading: false,
  isUpdating: false,
  error: null,
  actionFeedback: null,

  loadWorkspace: async (bidang?: BidangPUPR) => {
    set({ isLoading: true, error: null });
    try {
      const target = bidang || get().selectedBidang || undefined;
      const res = await BidangService.fetchWorkspace(target);
      if (res.success && res.data) {
        set({
          workspace: res.data,
          selectedBidang: res.data.bidang,
          isLoading: false,
        });
      } else {
        set({
          error: res.error || 'Gagal memuat workspace bidang.',
          isLoading: false,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Kesalahan koneksi server.';
      set({ error: msg, isLoading: false });
    }
  },

  updateTicket: async (payload: BidangTicketUpdatePayload) => {
    set({ isUpdating: true, actionFeedback: null });
    try {
      const res = await BidangService.updateTicketStatus(payload);
      if (res.success && res.data) {
        await get().loadWorkspace(get().selectedBidang || undefined);
        set({
          isUpdating: false,
          actionFeedback: {
            type: 'success',
            message: res.message || `Tiket ${res.data.nomorTiket} berhasil diperbarui.`,
          },
        });
        return true;
      }
      set({
        isUpdating: false,
        actionFeedback: { type: 'error', message: res.error || 'Gagal memperbarui tiket.' },
      });
      return false;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui tiket.';
      set({ isUpdating: false, actionFeedback: { type: 'error', message: msg } });
      return false;
    }
  },

  updateSettings: async (payload: BidangSettingsUpdatePayload) => {
    set({ isUpdating: true, actionFeedback: null });
    try {
      const res = await BidangService.updateBidangSettings(payload);
      if (res.success) {
        await get().loadWorkspace(payload.bidang);
        set({
          isUpdating: false,
          actionFeedback: {
            type: 'success',
            message: res.message || 'Profil & status kesiapan bidang berhasil disimpan.',
          },
        });
        return true;
      }
      set({
        isUpdating: false,
        actionFeedback: { type: 'error', message: res.error || 'Gagal menyimpan pengaturan bidang.' },
      });
      return false;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan pengaturan bidang.';
      set({ isUpdating: false, actionFeedback: { type: 'error', message: msg } });
      return false;
    }
  },

  forwardTicketToWa: async (ticketId: string, catatan?: string) => {
    const ws = get().workspace;
    const ticket = ws?.complaints.find((c) => c.id === ticketId || c.nomorTiket === ticketId);
    if (!ticket) return false;

    set({ isUpdating: true, actionFeedback: null });
    try {
      const res = await BidangService.forwardTicketToWaBidang(ticket, catatan);
      await get().loadWorkspace(ws?.bidang);
      set({
        isUpdating: false,
        actionFeedback: res.success
          ? { type: 'success', message: `Tiket #${ticket.nomorTiket} berhasil didisposisikan ke WA ${ws?.namaBidang}.` }
          : { type: 'error', message: res.error || 'Gagal mengirim disposisi ke WhatsApp bidang.' },
      });
      return Boolean(res.success);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim disposisi WA.';
      set({ isUpdating: false, actionFeedback: { type: 'error', message: msg } });
      return false;
    }
  },

  clearFeedback: () => set({ actionFeedback: null }),
}));
