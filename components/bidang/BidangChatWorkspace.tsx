'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  MessageSquare,
  Search,
  Send,
  RefreshCw,
  BellRing,
  User,
  Check,
  Loader2,
  ChevronLeft,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useBidangChat } from '@/hooks/useBidangChat';
import { ChatFormattingToolbar } from '@/components/chat/ChatFormattingToolbar';
import type { BidangPUPR } from '@/domain/models';
import { cn } from '@/lib/utils';

interface BidangChatWorkspaceProps {
  bidang: BidangPUPR;
  namaBidang: string;
}

export function BidangChatWorkspace({ bidang, namaBidang }: BidangChatWorkspaceProps) {
  const {
    threads,
    activeThreadId,
    isLoading,
    isSending,
    error,
    sendFeedback,
    loadChat,
    setActiveThread,
    sendReply,
    clearFeedback,
  } = useBidangChat();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'pic'>('all');
  const [replyText, setReplyText] = useState('');
  const [showMobileChat, setShowMobileChat] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    void loadChat(bidang);
  }, [bidang, loadChat]);

  const filteredThreads = threads.filter((t) => {
    const matchFilter = filterMode === 'all' || t.needsPicCommunication || t.alertStatus === 'WAITING';
    const q = searchQuery.trim().toLowerCase();
    const matchQuery =
      !q ||
      t.contactName.toLowerCase().includes(q) ||
      t.contactPhone.toLowerCase().includes(q) ||
      t.lastMessage.toLowerCase().includes(q) ||
      (t.ticketNumber || '').toLowerCase().includes(q);
    return matchFilter && matchQuery;
  });

  const activeThread = threads.find((t) => t.id === activeThreadId) || filteredThreads[0] || null;

  const handleSubmitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyText.trim() || isSending) return;
    const sent = await sendReply(bidang, activeThread.id, replyText);
    if (sent) {
      setReplyText('');
    }
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '-';
    return new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: 'short',
    }).format(d);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[600px] lg:h-[640px]">
      {/* Left Thread List */}
      <div
        className={cn(
          'lg:col-span-4 border-r border-slate-200 flex-col bg-white overflow-hidden',
          showMobileChat ? 'hidden lg:flex' : 'flex'
        )}
      >
        <div className="p-3.5 border-b border-slate-200 bg-[#F8FAFC] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-[#0F4C81]" />
                Ruang Chat {namaBidang}
              </h3>
              <p className="text-[11px] text-slate-500">
                Terhubung langsung dengan WhatsApp pengaduan bidang
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadChat(bidang)}
              disabled={isLoading}
              className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-[#0F4C81] hover:border-[#0F4C81]/30 transition-colors cursor-pointer"
              title="Muat ulang percakapan"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama pengadu, nomor, atau tiket..."
              className="w-full bg-white border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0F4C81]"
            />
          </div>

          <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-[11px]">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={cn(
                'py-1 rounded font-semibold transition-colors cursor-pointer',
                filterMode === 'all' ? 'bg-[#0F4C81] text-white' : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Semua ({threads.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('pic')}
              className={cn(
                'py-1 rounded font-semibold transition-colors cursor-pointer',
                filterMode === 'pic' ? 'bg-amber-600 text-white' : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Butuh PIC ({threads.filter((t) => t.needsPicCommunication).length})
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {isLoading && threads.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-xs text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-[#0F4C81]" />
              <span>Memuat percakapan WhatsApp bidang...</span>
            </div>
          ) : error && threads.length === 0 ? (
            <div className="p-4 m-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          ) : filteredThreads.length === 0 ? (
            <div className="text-center py-14 px-4 text-xs text-slate-500">
              Belum ada percakapan WhatsApp pengaduan yang terhubung dengan {namaBidang}.
            </div>
          ) : (
            filteredThreads.map((thread) => {
              const selected = activeThread?.id === thread.id;
              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => {
                    setActiveThread(thread.id);
                    setShowMobileChat(true);
                  }}
                  className={cn(
                    'w-full text-left p-3.5 transition-colors flex items-start gap-3 cursor-pointer',
                    selected
                      ? 'bg-[#0F4C81]/[0.06] border-l-4 border-l-[#0F4C81]'
                      : 'hover:bg-slate-50'
                  )}
                >
                  <div className="w-9 h-9 rounded-full bg-[#0F4C81]/10 border border-[#0F4C81]/20 flex items-center justify-center text-[#0F4C81] font-bold text-xs shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {thread.contactName}
                      </span>
                      <span className="text-[10px] text-slate-500 whitespace-nowrap">
                        {formatTime(thread.updatedAt)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 truncate mt-0.5">{thread.lastMessage || '-'}</p>
                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                      {thread.needsPicCommunication && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold flex items-center gap-1">
                          <BellRing className="w-3 h-3" /> Butuh PIC
                        </span>
                      )}
                      {thread.ticketNumber && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-mono">
                          #{thread.ticketNumber}
                        </span>
                      )}
                      <span className="text-[10px] text-slate-500 font-mono">{thread.contactPhone}</span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Chat Stream & Reply Composer */}
      <div
        className={cn(
          'lg:col-span-8 flex-col bg-[#F4F6F9] overflow-hidden',
          showMobileChat ? 'flex' : 'hidden lg:flex'
        )}
      >
        {activeThread ? (
          <>
            <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setShowMobileChat(false)}
                  className="lg:hidden p-1.5 rounded-lg bg-slate-100 text-slate-700 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="w-9 h-9 rounded-xl bg-[#0F4C81]/10 border border-[#0F4C81]/20 flex items-center justify-center text-[#0F4C81] shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-slate-900 truncate">{activeThread.contactName}</h4>
                    {activeThread.needsPicCommunication && (
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                        Menunggu Komunikasi PIC
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">
                    WA: {activeThread.contactPhone}
                    {activeThread.layanan ? ` • ${activeThread.layanan}` : ''}
                  </p>
                </div>
              </div>
              <span className="text-[11px] px-2.5 py-1 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] font-semibold shrink-0">
                {namaBidang}
              </span>
            </div>

            <div className="flex-1 p-4 overflow-y-auto space-y-3">
              {activeThread.messages.length === 0 ? (
                <div className="text-center py-12 text-xs text-slate-500">
                  Belum ada riwayat pesan tersimpan pada thread ini.
                </div>
              ) : (
                activeThread.messages.map((msg) => {
                  const isCitizen = msg.senderType === 'user';
                  const isBot = msg.senderType === 'bot';
                  return (
                    <div key={msg.id} className={cn('flex flex-col', isCitizen ? 'items-start' : 'items-end')}>
                      <div
                        className={cn(
                          'max-w-[82%] p-3.5 rounded-2xl text-xs leading-relaxed border shadow-xs',
                          isCitizen
                            ? 'bg-white border-slate-200 text-slate-800 rounded-tl-sm'
                            : isBot
                            ? 'bg-emerald-50 border-emerald-200 text-slate-800 rounded-tr-sm'
                            : 'bg-[#0F4C81]/[0.08] border-[#0F4C81]/25 text-slate-900 rounded-tr-sm'
                        )}
                      >
                        {!isCitizen && (
                          <div className="text-[10px] font-bold mb-1 pb-1 border-b border-slate-200/80 text-[#0F4C81]">
                            {isBot ? 'Asisten AI PURI' : msg.senderName}
                          </div>
                        )}
                        <p className="whitespace-pre-line">{msg.text}</p>
                        <div className="text-[10px] text-slate-500 mt-1.5 flex items-center justify-end gap-1">
                          <span>{formatTime(msg.timestamp)}</span>
                          {!isCitizen && <Check className="w-3 h-3 text-[#2E7D32]" />}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-3.5 bg-white border-t border-slate-200 space-y-2">
              {sendFeedback && (
                <div
                  className={cn(
                    'px-3 py-2 rounded-lg border text-[11px] flex items-center justify-between gap-2',
                    sendFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  )}
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    {sendFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#2E7D32]" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                    )}
                    {sendFeedback.message}
                  </span>
                  <button type="button" onClick={clearFeedback} className="underline cursor-pointer">
                    Tutup
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmitReply} className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <ChatFormattingToolbar
                    value={replyText}
                    onChange={setReplyText}
                    textareaRef={textareaRef}
                  />
                  <span className="text-[10px] text-slate-500 hidden sm:inline">
                    <strong>Enter</strong> = Baris baru • <strong>Ctrl+Enter</strong> untuk kirim
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
                  <textarea
                    ref={textareaRef}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        void handleSubmitReply(e);
                      }
                    }}
                    rows={3}
                    placeholder={`Ketik balasan resmi ${namaBidang} ke WhatsApp pengadu... (Enter untuk baris baru)`}
                    className="flex-1 bg-[#F8FAFC] border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#0F4C81] resize-y min-h-[72px]"
                  />
                  <button
                    type="submit"
                    disabled={!replyText.trim() || isSending}
                    className="px-4 py-2.5 bg-[#0F4C81] hover:bg-[#0B3B65] disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {isSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>{isSending ? 'Mengirim...' : 'Kirim ke WA'}</span>
                  </button>
                </div>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-500 text-xs">
            <MessageSquare className="w-8 h-8 text-slate-400 mb-2" />
            <p className="font-semibold text-slate-700">Pilih Percakapan WhatsApp Pengadu</p>
            <p className="mt-1">Semua pesan pengaduan yang terhubung ke {namaBidang} akan tampil di sini.</p>
          </div>
        )}
      </div>
    </div>
  );
}
