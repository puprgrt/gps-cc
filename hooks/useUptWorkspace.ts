'use client';

import { create } from 'zustand';
import { UptService } from '@/services/uptService';
import type {
  UptOwnSettingsUpdatePayload,
  UptTicketUpdatePayload,
  UptWorkspaceData,
} from '@/domain/models';

interface UptWorkspaceState {
  workspace: UptWorkspaceData | null;
  selectedUptId: string | null;
  isLoading: boolean;
  isUpdating: boolean;
  error: string | null;
  actionFeedback: { type: 'success' | 'error'; message: string } | null;

  loadWorkspace: (uptId?: string) => Promise<void>;
  updateTicket: (payload: UptTicketUpdatePayload) => Promise<boolean>;
  updateSettings: (payload: UptOwnSettingsUpdatePayload) => Promise<boolean>;
  forwardTicketToWa: (ticketId: string, catatan?: string) => Promise<boolean>;
  clearFeedback: () => void;
}

export const useUptWorkspace = create<UptWorkspaceState>((set, get) => ({
  workspace: null,
  selectedUptId: null,
  isLoading: false,
  isUpdating: false,
  error: null,
  actionFeedback: null,

  loadWorkspace: async (uptId?: string) => {
    set({ isLoading: true, error: null });
    try {
      const target = uptId || get().selectedUptId || undefined;
      const res = await UptService.fetchWorkspace(target);
      if (res.success && res.data) {
        set({
          workspace: res.data,
          selectedUptId: res.data.uptId,
          isLoading: false,
        });
      } else {
        set({
          error: res.error || 'Gagal memuat Portal Dashboard UPT.',
          isLoading: false,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Kesalahan koneksi server.';
      set({ error: msg, isLoading: false });
    }
  },

  updateTicket: async (payload) => {
    set({ isUpdating: true, actionFeedback: null });
    try {
      const res = await UptService.updateTicketStatus(payload);
      if (res.success && res.data) {
        await get().loadWorkspace(get().selectedUptId || undefined);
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

  updateSettings: async (payload) => {
    set({ isUpdating: true, actionFeedback: null });
    try {
      const res = await UptService.updateOwnSettings(payload);
      if (res.success) {
        await get().loadWorkspace(payload.uptId);
        set({
          isUpdating: false,
          actionFeedback: {
            type: 'success',
            message: res.message || 'Profil & status kesiapan UPT berhasil disimpan.',
          },
        });
        return true;
      }
      set({
        isUpdating: false,
        actionFeedback: { type: 'error', message: res.error || 'Gagal menyimpan profil UPT.' },
      });
      return false;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan profil UPT.';
      set({ isUpdating: false, actionFeedback: { type: 'error', message: msg } });
      return false;
    }
  },

  forwardTicketToWa: async (ticketId, catatan) => {
    const ticket = get().workspace?.complaints.find(
      (c) => c.id === ticketId || c.nomorTiket === ticketId
    );
    if (!ticket) return false;
    set({ isUpdating: true, actionFeedback: null });
    try {
      const res = await UptService.forwardTicketToWa(ticket, catatan);
      await get().loadWorkspace(get().selectedUptId || undefined);
      set({
        isUpdating: false,
        actionFeedback: {
          type: res.success ? 'success' : 'error',
          message: res.success
            ? `Tiket ${ticket.nomorTiket} diteruskan ke WhatsApp Bidang & PIC UPT.`
            : res.error || 'Gagal meneruskan tiket ke WhatsApp.',
        },
      });
      return Boolean(res.success);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal meneruskan ke WhatsApp.';
      set({ isUpdating: false, actionFeedback: { type: 'error', message: msg } });
      return false;
    }
  },

  clearFeedback: () => set({ actionFeedback: null }),
}));
