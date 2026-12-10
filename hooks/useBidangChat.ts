'use client';

import { create } from 'zustand';
import { BidangService } from '@/services/bidangService';
import type {
  BidangPUPR,
  BidangChatThread,
  BidangOperatorAlertItem,
} from '@/domain/models';

interface BidangChatState {
  threads: BidangChatThread[];
  alerts: BidangOperatorAlertItem[];
  activeThreadId: string | null;
  isLoading: boolean;
  isSending: boolean;
  error: string | null;
  sendFeedback: { type: 'success' | 'error'; message: string } | null;

  loadChat: (bidang?: BidangPUPR) => Promise<void>;
  setActiveThread: (threadId: string | null) => void;
  sendReply: (bidang: BidangPUPR, conversationId: string, text: string) => Promise<boolean>;
  clearFeedback: () => void;
}

export const useBidangChat = create<BidangChatState>((set, get) => ({
  threads: [],
  alerts: [],
  activeThreadId: null,
  isLoading: false,
  isSending: false,
  error: null,
  sendFeedback: null,

  loadChat: async (bidang?: BidangPUPR) => {
    set({ isLoading: true, error: null });
    try {
      const res = await BidangService.fetchBidangChat(bidang);
      if (res.success && res.data) {
        const nextThreads = res.data.threads;
        const currentActive = get().activeThreadId;
        const hasCurrent = Boolean(
          currentActive && nextThreads.some((t) => t.id === currentActive)
        );
        set({
          threads: nextThreads,
          alerts: res.data.alerts,
          activeThreadId: hasCurrent ? currentActive : (nextThreads[0]?.id || null),
          isLoading: false,
        });
      } else {
        set({
          error: res.error || 'Gagal memuat Ruang Chat Bidang.',
          isLoading: false,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal terhubung ke server Ruang Chat.';
      set({ error: msg, isLoading: false });
    }
  },

  setActiveThread: (threadId) => set({ activeThreadId: threadId, sendFeedback: null }),

  sendReply: async (bidang, conversationId, text) => {
    const trimmed = text.trim();
    if (!trimmed) return false;
    set({ isSending: true, sendFeedback: null });
    try {
      const res = await BidangService.sendBidangChatReply({
        bidang,
        conversationId,
        text: trimmed,
      });

      if (res.success && res.data) {
        const savedMsg = res.data;
        set((state) => ({
          isSending: false,
          sendFeedback: {
            type: 'success',
            message: res.message || 'Balasan WhatsApp terkirim ke pengadu.',
          },
          threads: state.threads.map((t) =>
            t.id === conversationId
              ? {
                  ...t,
                  lastMessage: savedMsg.text,
                  updatedAt: savedMsg.timestamp,
                  status: 'active',
                  needsPicCommunication: false,
                  alertStatus: t.alertStatus ? 'RESPONDED' : undefined,
                  messages: [...t.messages, savedMsg],
                }
              : t
          ),
          alerts: state.alerts.map((al) =>
            al.citizenConvId === conversationId ? { ...al, alertStatus: 'RESPONDED' } : al
          ),
        }));
        return true;
      }

      set({
        isSending: false,
        sendFeedback: {
          type: 'error',
          message: res.error || 'Gagal mengirim pesan WhatsApp.',
        },
      });
      return false;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Koneksi server gagal.';
      set({
        isSending: false,
        sendFeedback: { type: 'error', message: msg },
      });
      return false;
    }
  },

  clearFeedback: () => set({ sendFeedback: null }),
}));
