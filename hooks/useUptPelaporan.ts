'use client';

import { create } from 'zustand';
import { UptService } from '@/services/uptService';
import type {
  UptFieldReportSubmitPayload,
  UptPelaporanWorkspaceData,
} from '@/domain/models';

interface UptPelaporanState {
  data: UptPelaporanWorkspaceData | null;
  selectedUptId: string | null;
  isLoading: boolean;
  isSubmitting: boolean;
  isSendingFormat: boolean;
  error: string | null;
  actionFeedback: { type: 'success' | 'error'; message: string } | null;

  loadPelaporan: (uptId?: string) => Promise<void>;
  submitReport: (payload: UptFieldReportSubmitPayload) => Promise<boolean>;
  sendFormatGuide: (mode: 'SINGLE_UPT' | 'ALL_UPT_AND_BIDANG', uptId?: string) => Promise<boolean>;
  clearFeedback: () => void;
}

export const useUptPelaporan = create<UptPelaporanState>((set, get) => ({
  data: null,
  selectedUptId: null,
  isLoading: false,
  isSubmitting: false,
  isSendingFormat: false,
  error: null,
  actionFeedback: null,

  loadPelaporan: async (uptId?: string) => {
    set({ isLoading: true, error: null });
    try {
      const target = uptId || get().selectedUptId || undefined;
      const res = await UptService.fetchPelaporanWorkspace(target);
      if (res.success && res.data) {
        set({
          data: res.data,
          selectedUptId: res.data.workspace.uptId,
          isLoading: false,
        });
      } else {
        set({
          error: res.error || 'Gagal memuat halaman pelaporan lapangan UPT.',
          isLoading: false,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Kesalahan koneksi server.';
      set({ error: msg, isLoading: false });
    }
  },

  submitReport: async (payload) => {
    set({ isSubmitting: true, actionFeedback: null });
    try {
      const res = await UptService.submitFieldReport(payload);
      if (res.success && res.report) {
        await get().loadPelaporan(get().selectedUptId || payload.uptId);
        const fwd = res.report.forwardStatus;
        const bidangLabel = fwd.picBidang.sent
          ? 'PIC Bidang: Terkirim'
          : fwd.picBidang.attempted
            ? 'PIC Bidang: Gagal WA'
            : 'PIC Bidang: Dilewati';
        const pelaporLabel = fwd.pelapor.sent
          ? 'Pelapor: Terkirim'
          : fwd.pelapor.attempted
            ? 'Pelapor: Gagal WA'
            : 'Pelapor: Dilewati';

        set({
          isSubmitting: false,
          actionFeedback: {
            type: 'success',
            message: `${res.message || `Tindak lanjut ${res.report.nomorTiket} tercatat di GPS-CC.`} (${bidangLabel} • ${pelaporLabel})`,
          },
        });
        return true;
      }
      set({
        isSubmitting: false,
        actionFeedback: {
          type: 'error',
          message: res.error || 'Gagal mencatat laporan tindak lanjut lapangan.',
        },
      });
      return false;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim laporan tindak lanjut.';
      set({ isSubmitting: false, actionFeedback: { type: 'error', message: msg } });
      return false;
    }
  },

  sendFormatGuide: async (mode, uptId) => {
    set({ isSendingFormat: true, actionFeedback: null });
    try {
      const res = await UptService.sendFormatGuide({
        mode,
        uptId: uptId || get().selectedUptId || undefined,
      });
      set({
        isSendingFormat: false,
        actionFeedback: {
          type: res.success ? 'success' : 'error',
          message:
            res.message ||
            res.error ||
            (res.success ? 'Format baku berhasil dikirim.' : 'Gagal mengirim format baku.'),
        },
      });
      return res.success;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim format baku via WA.';
      set({ isSendingFormat: false, actionFeedback: { type: 'error', message: msg } });
      return false;
    }
  },

  clearFeedback: () => set({ actionFeedback: null }),
}));
