'use client';

import { create } from 'zustand';
import { PimpinanService } from '@/services/pimpinanService';
import type {
  PimpinanDashboardData,
  PimpinanInstructionPayload,
  PimpinanMode,
} from '@/domain/models';

interface PimpinanDashboardState {
  dashboard: PimpinanDashboardData | null;
  selectedMode: PimpinanMode | null;
  isLoading: boolean;
  isSubmitting: boolean;
  error: string | null;
  feedback: { type: 'success' | 'error'; message: string } | null;

  loadDashboard: (mode?: PimpinanMode) => Promise<void>;
  sendInstruction: (payload: PimpinanInstructionPayload) => Promise<boolean>;
  clearFeedback: () => void;
}

export const usePimpinanDashboard = create<PimpinanDashboardState>((set, get) => ({
  dashboard: null,
  selectedMode: null,
  isLoading: false,
  isSubmitting: false,
  error: null,
  feedback: null,

  loadDashboard: async (mode?: PimpinanMode) => {
    set({ isLoading: true, error: null });
    try {
      const targetMode = mode || get().selectedMode || undefined;
      const res = await PimpinanService.fetchDashboard(targetMode);
      if (res.success && res.data) {
        set({
          dashboard: res.data,
          selectedMode: res.data.mode,
          isLoading: false,
        });
      } else {
        set({
          error: res.error || 'Gagal memuat Dashboard Pimpinan.',
          isLoading: false,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal terhubung ke server.';
      set({ error: msg, isLoading: false });
    }
  },

  sendInstruction: async (payload: PimpinanInstructionPayload) => {
    set({ isSubmitting: true, feedback: null });
    try {
      const res = await PimpinanService.submitInstruction(payload);
      if (res.success) {
        await get().loadDashboard(get().selectedMode || undefined);
        set({
          isSubmitting: false,
          feedback: {
            type: 'success',
            message: res.message || 'Arahan pimpinan berhasil disimpan.',
          },
        });
        return true;
      }
      set({
        isSubmitting: false,
        feedback: { type: 'error', message: res.error || 'Gagal menyimpan arahan.' },
      });
      return false;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim arahan pimpinan.';
      set({ isSubmitting: false, feedback: { type: 'error', message: msg } });
      return false;
    }
  },

  clearFeedback: () => set({ feedback: null }),
}));
