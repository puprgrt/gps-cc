import { useEffect } from 'react';
import { create } from 'zustand';
import { WhatsAppConnectionStatus, WhatsAppConversation, WhatsAppBotLog, OperatorStatus, WhatsAppMessage } from '../domain/whatsapp';
import { WhatsAppService } from '../services/whatsappService';
import { BaileysService } from '../services/baileysService';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

interface WhatsAppState {
  activeTab: string;
  connectionStatus: WhatsAppConnectionStatus | null;
  conversations: WhatsAppConversation[];
  activeConversationId: string | null;
  operators: OperatorStatus[];
  logs: WhatsAppBotLog[];
  loading: boolean;
  error: string | null;
  showQrModal: boolean;
  pairingMode: 'qr' | 'pairing';
  
  setActiveTab: (tab: string) => void;
  setActiveConversationId: (id: string | null) => void;
  startNewConversation: (phone: string, name?: string) => string;
  setShowQrModal: (show: boolean) => void;
  setPairingMode: (mode: 'qr' | 'pairing') => void;
  fetchData: (silent?: boolean) => Promise<void>;
  sendMessage: (conversationId: string, text: string, sender?: 'user' | 'bot' | 'operator') => void;
  sendMedia: (conversationId: string, file: File, caption?: string) => Promise<void>;
  addInternalNote: (conversationId: string, note: string) => void;
  applyAiSuggestedReply: (conversationId: string) => void;
  updateConversationStatus: (conversationId: string, status: 'bot_handling' | 'pending' | 'active' | 'resolved') => Promise<void>;
  connect: (mode?: 'qr' | 'pairing', phoneNumber?: string) => Promise<void>;
  confirmAuthentication: () => Promise<void>;
  regenerateBaileysQr: () => Promise<void>;
  disconnect: () => Promise<void>;
  refreshConnection: () => Promise<void>;
  refreshLogs: () => Promise<void>;
}

export const useWhatsAppStore = create<WhatsAppState>((set, get) => ({
  activeTab: 'conversations',
  connectionStatus: null,
  conversations: [],
  activeConversationId: 'conv-1',
  operators: [],
  logs: [],
  loading: true,
  error: null,
  showQrModal: false,
  pairingMode: 'qr',
  
  setActiveTab: (tab) => set({ activeTab: tab }),
  setActiveConversationId: (id) => set({ activeConversationId: id }),
  
  startNewConversation: (phone, name) => {
    let clean = phone.replace(/\D/g, '');
    if (clean.startsWith('0')) clean = '62' + clean.substring(1);
    else if (clean.startsWith('8')) clean = '62' + clean;

    const convId = `conv-${clean}@s.whatsapp.net`;
    const contactName = name?.trim() || `+${clean}`;

    const existing = get().conversations.find((c) => c.id === convId);
    if (!existing) {
      const newConv: WhatsAppConversation = {
        id: convId,
        contactName: contactName,
        contactNumber: `+${clean}`,
        lastMessage: 'Memulai obrolan baru...',
        timestamp: new Date(),
        unreadCount: 0,
        status: 'active',
        tags: ['Baru'],
        category: 'Umum',
        messages: [],
      };
      set((state) => ({
        conversations: [newConv, ...state.conversations],
        activeConversationId: convId,
      }));
    } else {
      set({ activeConversationId: convId });
    }
    return convId;
  },

  setShowQrModal: (show) => set({ showQrModal: show }),
  setPairingMode: (mode) => set({ pairingMode: mode }),

  fetchData: async (silent = false) => {
    try {
      if (!silent) set({ loading: true, error: null });
      const [statusData, convData, logsData, opData] = await Promise.all([
        WhatsAppService.getConnectionStatus(),
        WhatsAppService.getActiveConversations(),
        WhatsAppService.getBotLogs(),
        WhatsAppService.getOperators(),
      ]);
      set({ 
        connectionStatus: statusData, 
        conversations: convData, 
        logs: logsData,
        operators: opData,
        loading: false 
      });
    } catch {
      set({ error: 'Gagal memuat data WhatsApp Center', loading: false });
    }
  },

  sendMessage: async (conversationId, text, sender = 'operator') => {
    if (!text.trim()) return;
    const newMsg: WhatsAppMessage = {
      id: `msg-${Date.now()}`,
      sender,
      senderName: sender === 'operator' ? 'Admin PUPR' : 'AI Assistant PUPR',
      text,
      timestamp: new Date(),
      status: 'sent',
    };

    set((state) => ({
      conversations: state.conversations.map((c) => {
        if (c.id === conversationId) {
          return {
            ...c,
            lastMessage: text,
            timestamp: new Date(),
            status: sender === 'operator' ? 'active' : c.status,
            messages: [...c.messages, newMsg],
          };
        }
        return c;
      }),
    }));

    // Send via API
    try {
      const apiResult = await WhatsAppService.sendMessageApi(conversationId, text, sender);
      if (apiResult?.error) {
        console.warn('[PUPR WhatsApp] Pesan gagal terkirim:', apiResult.error);
        set((state) => ({
          error: `Gagal mengirim pesan ke ${conversationId.replace('conv-', '')}: ${apiResult.error}`,
          conversations: state.conversations.map((c) => {
            if (c.id === conversationId) {
              return {
                ...c,
                messages: c.messages.map((m) => m.id === newMsg.id ? { ...m, status: 'failed', text: `${m.text} ⚠️ (${apiResult.error})` } : m),
              };
            }
            return c;
          }),
        }));
      } else if (apiResult?.saved) {
        set((state) => ({
          error: null,
          conversations: state.conversations.map((c) => {
            if (c.id === conversationId) {
              return {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === newMsg.id
                    ? { ...m, id: apiResult.saved.id || m.id, status: 'sent' }
                    : m
                ),
              };
            }
            return c;
          }),
        }));
      } else if (apiResult?.updatedConversation) {
        set((state) => ({
          conversations: state.conversations.map((c) => {
            if (c.id === conversationId) {
              return {
                ...apiResult.updatedConversation,
                timestamp: new Date(apiResult.updatedConversation.timestamp),
                messages: (apiResult.updatedConversation.messages || []).map((m: any) => ({
                  ...m,
                  timestamp: new Date(m.timestamp),
                })),
              };
            }
            return c;
          }),
        }));
      }
    } catch (e) {
      console.warn('Error syncing message with backend:', e);
    }
  },

  sendMedia: async (conversationId, file, caption = '') => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = async () => {
        try {
          const base64Data = (reader.result as string).split(',')[1];
          const type = file.type.startsWith('image/') ? 'image' : 'document';
          const apiResult = await WhatsAppService.sendMediaApi(
            conversationId, 
            base64Data, 
            type, 
            caption, 
            file.name, 
            file.type
          );
          
          if (apiResult?.error) {
            set({ error: `Gagal mengirim media: ${apiResult.error}` });
            reject(new Error(apiResult.error));
            return;
          }
          if (apiResult?.saved) {
             // Append visually
             set((state) => ({
                conversations: state.conversations.map((c) => {
                  if (c.id === conversationId) {
                    return {
                      ...c,
                      lastMessage: caption || '[Media]',
                      timestamp: new Date(),
                      messages: [...c.messages, {
                        ...apiResult.saved,
                        timestamp: new Date(apiResult.saved.timestamp)
                      }],
                    };
                  }
                  return c;
                }),
              }));
          }
          resolve();
        } catch (e) {
          console.error(e);
          reject(e);
        }
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  },

  addInternalNote: async (conversationId, note) => {
    if (!note.trim()) return;
    set((state) => ({
      conversations: state.conversations.map((c) => {
        if (c.id === conversationId) {
          return {
            ...c,
            notes: [...(c.notes || []), note],
          };
        }
        return c;
      }),
    }));
    await WhatsAppService.addNoteApi(conversationId, note);
  },

  applyAiSuggestedReply: (conversationId) => {
    const conv = get().conversations.find((c) => c.id === conversationId);
    if (conv && conv.aiSuggestedReply) {
      get().sendMessage(conversationId, conv.aiSuggestedReply.text, 'bot');
    }
  },
  updateConversationStatus: async (conversationId, status) => {
    // Otomatis kirim survei SKM jika status diubah menjadi 'resolved' (selesai)
    if (status === 'resolved') {
      const origin = typeof window !== 'undefined' && !window.location.origin.includes('localhost') 
        ? window.location.origin 
        : 'https://gps-cc.vercel.app';
      const surveyLink = `${origin}/spms/survei`;
      const messageText = `Halo! Laporan/layanan Anda telah kami selesaikan. Sebagai upaya perbaikan layanan DPUPR Kabupaten Garut, mohon kesediaan Bapak/Ibu untuk mengisi Survei Kepuasan Masyarakat (SKM) melalui tautan berikut:\n\n${surveyLink}\n\nTerima kasih atas partisipasi Anda!`;
      
      // Kirim pesan dari bot tanpa memblokir pembaruan status
      try {
        get().sendMessage(conversationId, messageText, 'bot');
      } catch (err) {
        console.warn('Gagal mengirim auto-pesan SKM:', err);
      }
    }

    set((state) => ({
      conversations: state.conversations.map((c) => {
        if (c.id === conversationId) {
          return {
            ...c,
            status,
          };
        }
        return c;
      }),
    }));
    try {
      await supabase
        .from('wa_conversations')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', conversationId);
    } catch (err) {
      console.warn('Gagal merubah status percakapan di Supabase:', err);
    }
  },

  connect: async (mode = 'qr', phoneNumber?: string) => {
    try {
      set({ loading: true, error: null });
      const handshake = await BaileysService.startBaileysHandshake(mode, phoneNumber);
      set({ 
        connectionStatus: handshake.status,
        loading: false,
        showQrModal: true,
        pairingMode: mode,
      });
    } catch {
      set({ error: 'Koneksi Baileys gagal', loading: false });
    }
  },

  regenerateBaileysQr: async () => {
    try {
      const freshStatus = await BaileysService.requestFreshQr();
      set({ connectionStatus: freshStatus });
    } catch {
      set({ error: 'Gagal memperbarui QR Code dari server Baileys' });
    }
  },

  confirmAuthentication: async () => {
    try {
      set({ loading: true });
      const status = await BaileysService.confirmAuthentication();
      set({
        connectionStatus: status,
        loading: false,
        showQrModal: false,
      });
    } catch {
      set({ error: 'Autentikasi gagal', loading: false });
    }
  },

  disconnect: async () => {
    try {
      set({ loading: true, error: null });
      const status = await BaileysService.disconnectBaileys();
      set({ 
        connectionStatus: status,
        loading: false,
        showQrModal: false
      });
    } catch {
      set({ error: 'Gagal memutuskan koneksi', loading: false });
    }
  },

  refreshConnection: async () => {
    try {
      set({ error: null });
      const data = await WhatsAppService.getConnectionStatus();
      set({ connectionStatus: data });
    } catch {
      set({ error: 'Gagal memperbarui status koneksi' });
    }
  },

  refreshLogs: async () => {
    try {
      const data = await WhatsAppService.getBotLogs();
      set({ logs: data });
    } catch {
      set({ error: 'Gagal memperbarui bot logs' });
    }
  }
}));

export function useWhatsApp() {
  const store = useWhatsAppStore();
  
  useEffect(() => {
    if (!store.conversations.length) {
      store.fetchData();
    }

    // Smart Silent Polling Fallback: Memastikan pesan baru dan status selalu sinkron setiap 5 detik
    // bahkan jika koneksi WebSocket Supabase Realtime gagal atau belum diaktifkan (Replication).
    const pollingInterval = setInterval(() => {
      store.fetchData(true);
    }, 5000);

    // Supabase Realtime Subscription (Hanya jika Supabase sudah dikonfigurasi)
    let channel: ReturnType<typeof supabase.channel> | null = null;
    if (isSupabaseConfigured) {
      channel = supabase.channel('whatsapp_realtime')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'wa_messages' },
          (payload) => {
            console.log('[Supabase Realtime] Pesan baru:', payload);
            // Silent fetch to prevent UI reload/flicker
            store.fetchData(true);
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'wa_conversations' },
          (payload) => {
            console.log('[Supabase Realtime] Update percakapan:', payload);
            store.fetchData(true);
          }
        )
        .subscribe((status, err) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || err) {
            console.warn('[Supabase Realtime] WebSocket tidak dapat terhubung (menggunakan polling auto-refresh 5 detik sebagai fallback):', status);
          }
        });
    }

    return () => {
      clearInterval(pollingInterval);
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  
  return store;
}

