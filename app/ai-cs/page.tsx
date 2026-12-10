'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Sparkles,
  User as UserIcon,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  HelpCircle,
  Link2,
  ExternalLink,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

import type { AIOrchestratorResponse, TrustedLinkSummary } from '@/domain/models';
import { cn } from '@/lib/utils';

interface ChatMessageItem {
  id: string;
  sender: 'user' | 'ai';
  senderName: string;
  text: string;
  timestamp: string;
  metadata?: {
    providerUsed?: string;
    modelName?: string;
    isFromCache?: boolean;
    confidenceScore?: number;
    latencyMs?: number;
    routingBidang?: string;
    layanan?: string;
    sla?: string;
    kbSource?: string;
    prioritas?: string;
    linkVerification?: TrustedLinkSummary;
    savedTicketNumber?: string;
  };
  sourceUserText?: string;
}

export default function AICustomerServicePage() {
  const [messages, setMessages] = useState<ChatMessageItem[]>([
    {
      id: 'welcome-1',
      sender: 'ai',
      senderName: 'PURI (AI Front Office)',
      text: '🏛️ *PURI (Pelayanan Umum & Informasi PUPR Garut)*\n────────────────────────\nSelamat datang di Layanan Customer Service Digital 24/7 Dinas Pekerjaan Umum dan Penataan Ruang Kabupaten Garut.\n\nSilakan ajukan pertanyaan seputar pelayanan (PBG, SLF, KRK, PKKPR), laporkan infrastruktur jalan/jembatan rusak, atau konsultasikan informasi teknik sipil Anda.',
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      metadata: {
        providerUsed: 'LOCAL',
        modelName: 'PURI-System-Greeting',
        isFromCache: true,
        confidenceScore: 100,
        latencyMs: 1,
      },
    },
  ]);
  const [input, setInput] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [savingTicketMsgId, setSavingTicketMsgId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userText = input.trim();
    const newUserMsg: ChatMessageItem = {
      id: `user-${Date.now()}`,
      sender: 'user',
      senderName: 'Warga / Pemohon',
      text: userText,
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, newUserMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const historyPayload = messages
        .filter((m) => m.id !== 'welcome-1' && !m.id.startsWith('err-'))
        .slice(-8)
        .map((m) => ({
          sender_type: m.sender === 'user' ? 'user' : 'bot',
          text: m.text,
        }));

      const res = await fetch('/api/ai-orchestrator/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: userText,
          conversationHistory: historyPayload,
        }),
      });

      const json = await res.json();
      if (json.success && json.data) {
        const data = json.data as AIOrchestratorResponse;
        const newAiMsg: ChatMessageItem = {
          id: `ai-${Date.now()}`,
          sender: 'ai',
          senderName: 'PURI AI Orchestrator',
          text: data.text,
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          sourceUserText: userText,
          metadata: {
            providerUsed: data.providerUsed,
            modelName: data.modelName,
            isFromCache: data.isFromCache,
            confidenceScore: data.confidenceScore,
            latencyMs: data.executionTimeMs,
            routingBidang: data.routingDecision?.primaryBidang,
            layanan: data.routingDecision?.layanan,
            sla: data.routingDecision?.slaDuration,
            kbSource: data.routingDecision?.draftResponse?.knowledgeBaseSource,
            prioritas: data.routingDecision?.prioritas,
            linkVerification: data.linkVerification,
          },
        };
        setMessages((prev) => [...prev, newAiMsg]);
      } else {
        throw new Error(json.error || 'Gagal memproses pesan');
      }
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Terjadi kesalahan sistem';
      const errorAiMsg: ChatMessageItem = {
        id: `err-${Date.now()}`,
        sender: 'ai',
        senderName: 'PURI (System Notice)',
        text: `🙏 Mohon maaf, terjadi kendala saat menghubungi AI Gateway: ${errorMsg}. Silakan coba beberapa saat lagi.`,
        timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorAiMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickQuestion = (questionText: string) => {
    setInput(questionText);
  };

  const handleSaveReportTicket = async (msg: ChatMessageItem) => {
    if (savingTicketMsgId || msg.metadata?.savedTicketNumber) return;
    setSavingTicketMsgId(msg.id);

    try {
      const lokasiMatch = msg.text.match(/[-*•]\s*\*?Lokasi(?:\s*Detail)?:\*?\s*([^\n\r]+)/i);
      const jenisMatch =
        msg.text.match(/[-*•]\s*\*?Jenis Permasalahan:\*?\s*([^\n\r]+)/i) ||
        msg.text.match(/[-*•]\s*\*?Permasalahan:\*?\s*([^\n\r]+)/i);
      const clean = (v?: string) => (v ? v.replace(/^\*+|\*+$/g, '').trim() : '');

      const verifiedLinks = (msg.metadata?.linkVerification?.links || []).filter(
        (l) => l.status === 'VERIFIED' || l.status === 'PARTIAL'
      );
      const judul =
        clean(jenisMatch?.[1]) ||
        verifiedLinks[0]?.caption?.slice(0, 100) ||
        msg.sourceUserText?.slice(0, 100) ||
        'Laporan Pengaduan dari AI CS PURI';
      const lokasi = clean(lokasiMatch?.[1]) || 'Kabupaten Garut';

      const res = await fetch('/api/pengaduan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pelapor: 'Pelapor AI CS Portal',
          lokasi,
          judul,
          deskripsi: msg.sourceUserText || judul,
          pesanLaporan: msg.text,
          bidang: msg.metadata?.routingBidang || 'SEKRETARIAT',
          prioritas: msg.metadata?.prioritas || 'TINGGI',
          ringkasanBot: msg.text,
          sourceLinks: msg.metadata?.linkVerification?.links,
          source: 'PORTAL',
        }),
      });
      const json = await res.json();
      if (json.success && json.data?.nomorTiket) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id
              ? { ...m, metadata: { ...m.metadata, savedTicketNumber: json.data.nomorTiket } }
              : m
          )
        );
      }
    } catch {
      // Silent reset in finally
    } finally {
      setSavingTicketMsgId(null);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto space-y-5 pb-10">
      {/* Focused Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 p-1.5 flex items-center justify-center shrink-0 shadow-2xs">
            <img src="/puri.png" alt="Logo PURI PUPR Garut" className="h-full w-full object-contain" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                AI Customer Service &amp; Konsultasi Publik
              </h1>
              <Badge variant="success" className="text-[10px]">
                <ShieldCheck className="h-3 w-3" /> PURI 24/7
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              6-Tier Hierarchical Routing &amp; Verifikasi Tautan TikTok/Instagram Dinas PUPR Garut
            </p>
          </div>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Quick Prompts (3 cols) */}
        <div className="lg:col-span-4 xl:col-span-3 space-y-4">
          <Card className="bg-white border-slate-200 shadow-2xs">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-[#F4B400]" />
                Contoh Pertanyaan
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Klik untuk mengisi prompt konsultasi cepat
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {[
                'Apa syarat PBG persetujuan bangunan gedung?',
                'Dimana alamat kantor PUPR Garut?',
                'Bagaimana cara lapor jalan rusak?',
                'Apa perbedaan KRK dengan PKKPR?',
                'Siapa yang mengelola irigasi persawahan?',
              ].map((q, idx) => (
                <button
                  key={idx}
                  onClick={() => handleQuickQuestion(q)}
                  className="w-full text-left p-2.5 rounded-lg bg-slate-50 hover:bg-blue-50/70 border border-slate-200 hover:border-[#0F4C81]/40 text-xs text-slate-700 transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Right Chat Area (8/9 cols) */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col h-[680px] rounded-2xl bg-white border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <Sparkles className="h-4 w-4 text-[#0F4C81]" />
              <span>Percakapan Konsultasi Layanan PUPR Garut</span>
            </div>
            <span className="text-[11px] text-slate-500 font-mono">RAG + Trusted Link Check</span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5 bg-slate-50/40 custom-scrollbar">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  'flex gap-3 max-w-[90%] md:max-w-[78%]',
                  msg.sender === 'user' ? 'ml-auto flex-row-reverse' : 'mr-auto'
                )}
              >
                <div
                  className={cn(
                    'h-8 w-8 rounded-full flex items-center justify-center shrink-0 border',
                    msg.sender === 'user'
                      ? 'bg-[#0F4C81] text-white border-[#0B3A63]'
                      : 'bg-white border-slate-200 p-1'
                  )}
                >
                  {msg.sender === 'user' ? (
                    <UserIcon className="h-4 w-4" />
                  ) : (
                    <img src="/puri.png" alt="PURI" className="h-full w-full object-contain" />
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className={cn('flex items-center gap-2 text-[11px] text-slate-500', msg.sender === 'user' && 'justify-end')}>
                    <span className="font-semibold text-slate-700">{msg.senderName}</span>
                    <span>•</span>
                    <span>{msg.timestamp}</span>
                  </div>

                  <div
                    className={cn(
                      'p-3.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap font-sans',
                      msg.sender === 'user'
                        ? 'bg-[#0F4C81] text-white rounded-tr-none shadow-xs'
                        : 'bg-white text-slate-800 border border-slate-200 rounded-tl-none shadow-2xs'
                    )}
                  >
                    {msg.text}
                  </div>

                  {msg.sender === 'ai' && msg.metadata && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <Badge variant="neutral" className="text-[10px]">
                        Provider: <strong>{msg.metadata.providerUsed || 'LOCAL'}</strong>
                      </Badge>

                      {msg.metadata.isFromCache ? (
                        <Badge variant="warning" className="text-[10px]">
                          Cache Hit (&lt; {msg.metadata.latencyMs || 5}ms)
                        </Badge>
                      ) : (
                        <Badge variant="info" className="text-[10px]">
                          {msg.metadata.modelName} ({msg.metadata.latencyMs}ms)
                        </Badge>
                      )}

                      {msg.metadata.routingBidang && (
                        <Badge variant="success" className="text-[10px]">
                          Bidang: <strong>{msg.metadata.routingBidang}</strong>
                        </Badge>
                      )}

                      {msg.metadata.sla && (
                        <Badge variant="danger" className="text-[10px]">
                          SLA: <strong>{msg.metadata.sla}</strong>
                        </Badge>
                      )}

                      {msg.metadata.linkVerification?.hasLinks && (
                        <Badge variant="neutral" className="text-[10px] flex items-center gap-1">
                          <Link2 className="h-3 w-3 text-[#0F4C81]" />
                          Link Dicek: {msg.metadata.linkVerification.verifiedCount}/{msg.metadata.linkVerification.checkedCount}
                        </Badge>
                      )}
                    </div>
                  )}

                  {msg.sender === 'ai' && msg.metadata?.linkVerification?.links && msg.metadata.linkVerification.links.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {msg.metadata.linkVerification.links.map((linkItem, idx) => (
                        <div
                          key={`${linkItem.url}-${idx}`}
                          className="rounded-lg bg-white border border-slate-200 p-2.5 text-xs space-y-1 shadow-2xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                              <Link2 className="h-3.5 w-3.5 text-[#0F4C81]" />
                              {linkItem.platform}{' '}
                              {linkItem.authorHandle || linkItem.authorName
                                ? `• ${linkItem.authorHandle || linkItem.authorName}`
                                : ''}
                            </span>
                            <Badge
                              variant={linkItem.status === 'VERIFIED' || linkItem.status === 'PARTIAL' ? 'success' : 'warning'}
                              className="text-[10px]"
                            >
                              {linkItem.status}
                            </Badge>
                          </div>
                          {linkItem.caption && (
                            <p className="text-slate-600 text-[11px] line-clamp-2">&quot;{linkItem.caption}&quot;</p>
                          )}
                          {linkItem.reason && !linkItem.caption && (
                            <p className="text-amber-700 text-[11px]">{linkItem.reason}</p>
                          )}
                          <a
                            href={linkItem.resolvedUrl || linkItem.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] text-[#0F4C81] font-medium hover:underline break-all"
                          >
                            {linkItem.resolvedUrl || linkItem.url} <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                          </a>
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.sender === 'ai' && /Ringkasan Laporan Pengaduan/i.test(msg.text) && (
                    <div className="pt-1">
                      {msg.metadata?.savedTicketNumber ? (
                        <Badge variant="success" className="text-xs px-2.5 py-1 flex items-center gap-1.5 w-fit">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Tercatat sebagai Tiket #{msg.metadata.savedTicketNumber}
                        </Badge>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={savingTicketMsgId === msg.id}
                          onClick={() => handleSaveReportTicket(msg)}
                          className="h-7 text-xs bg-emerald-50 hover:bg-emerald-100 text-[#2E7D32] border-emerald-200 cursor-pointer"
                        >
                          {savingTicketMsgId === msg.id ? 'Menyimpan...' : 'Catat sebagai Tiket Pengaduan'}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex items-center gap-3 mr-auto max-w-[75%]">
                <div className="h-8 w-8 rounded-full bg-white border border-slate-200 flex items-center justify-center p-1 overflow-hidden">
                  <img src="/favicon.ico" alt="PURI" className="h-full w-full object-contain animate-pulse" />
                </div>
                <div className="p-3.5 rounded-2xl bg-white border border-slate-200 text-xs text-slate-600 flex items-center gap-2 shadow-2xs">
                  <RefreshCw className="h-4 w-4 animate-spin text-[#0F4C81]" />
                  <span>PURI sedang menganalisis dokumen &amp; rute 6-Tier...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="p-4 bg-white border-t border-slate-200">
            <form onSubmit={handleSendMessage} className="flex items-center gap-2.5">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ketik pertanyaan layanan, tautan laporan, atau aduan infrastruktur..."
                disabled={isLoading}
                className="flex-1 bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-500 h-11 rounded-xl focus:bg-white focus:border-[#0F4C81]"
              />
              <Button
                type="submit"
                disabled={isLoading || !input.trim()}
                className="bg-[#0F4C81] hover:bg-[#0B3A63] text-white font-semibold h-11 px-5 rounded-xl cursor-pointer"
              >
                {isLoading ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <span>Kirim</span>
                    <Send className="h-4 w-4 ml-1.5" />
                  </>
                )}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
