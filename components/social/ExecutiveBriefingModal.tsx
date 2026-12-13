'use client';

import React, { useEffect, useState } from 'react';
import {
  FileText,
  ShieldCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Copy,
  Printer,
  X,
  Sparkles,
  Check,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { motion } from 'motion/react';
import type { PSICConversation, PSICReputationIndex } from '@/domain/psic';

interface ExecutiveBriefingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ExecutiveBriefingModal({ isOpen, onClose }: ExecutiveBriefingModalProps) {
  const [copied, setCopied] = useState(false);
  const [reputation, setReputation] = useState<PSICReputationIndex | null>(null);
  const [conversations, setConversations] = useState<PSICConversation[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/psic/omnichannel')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json?.data) {
          if (json.data.reputation) setReputation(json.data.reputation);
          if (Array.isArray(json.data.conversations)) setConversations(json.data.conversations);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const score = reputation?.score ?? 0;
  const slaRate = reputation?.slaComplianceRate ?? 0;
  const totalConv = reputation?.totalConversations ?? conversations.length;
  const resolvedAi = reputation?.totalResolvedByAI ?? 0;
  const resolvedOp = reputation?.totalResolvedByOperator ?? 0;
  const aiRatioPct = totalConv > 0 ? ((resolvedAi / totalConv) * 100).toFixed(1) : '0.0';
  const topIssues = conversations.slice(0, 3);

  const handleCopyWA = () => {
    const issueLines =
      topIssues.length > 0
        ? topIssues
            .map(
              (c, idx) =>
                `${idx + 1}. *[${c.priority}]* ${c.title} (${c.bidang}) - ${c.status}`
            )
            .join('\n')
        : 'Belum ada isu aktif tercatat hari ini.';

    const text = `*🏛️ LAPORAN EKSEKUTIF HARIAN PSIC - DINAS PUPR KABUPATEN GARUT*
*Tanggal:* ${new Date().toLocaleDateString('id-ID', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })}
*AI Digital Reputation Index:* ${score.toFixed(1)} / 100
*Kepatuhan SLA Operator:* ${slaRate.toFixed(1)}%

*🚨 ISU INFRASTRUKTUR TERKINI:*
${issueLines}

*📊 STATISTIK PELAYANAN OMNICHANNEL:*
• Total Percakapan Masuk: ${totalConv} Tiket
• Diselesaikan Otomatis oleh AI: ${resolvedAi} Tiket (${aiRatioPct}%)
• Ditangani Operator Bidang: ${resolvedOp} Tiket

_Dihasilkan oleh PURI Social Intelligence Center (PSIC) GPS-CC Dinas PUPR Kab. Garut_`;

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-50 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="relative w-full max-w-4xl bg-slate-50 border border-slate-200 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-white border-t-4 border-t-[#0F4C81]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-500/20 border border-blue-500/40 text-[#0F4C81]">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-900">
                  AI Executive Briefing — Kepala Dinas PUPR Garut
                </h3>
                <Badge className="bg-purple-500/20 text-purple-700 border-purple-500/30 text-[10px]">
                  Daily Report
                </Badge>
              </div>
              <p className="text-xs text-slate-500">
                Ringkasan Intelijen Sosial, Indeks Reputasi, dan Kepatuhan SLA •{' '}
                {new Date().toLocaleDateString('id-ID', {
                  weekday: 'long',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-slate-800">
          {/* Top Score Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                <span>Indeks Reputasi Digital</span>
                <ShieldCheck className="w-4 h-4 text-[#2E7D32]" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">{score.toFixed(1)}</span>
                <span className="text-xs text-[#2E7D32] font-semibold">/ 100</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-2 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2E7D32]" />
                {score > 0 ? 'Status terhitung dari kanal aktif' : 'Belum ada data indeks hari ini'}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                <span>Kepatuhan SLA (24 Jam Terakhir)</span>
                <Clock className="w-4 h-4 text-[#0F4C81]" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">{slaRate.toFixed(1)}%</span>
                <span className="text-xs text-slate-500">Tepat Waktu</span>
              </div>
              <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden mt-3">
                <div className="bg-blue-500 h-full" style={{ width: `${Math.min(100, slaRate)}%` }} />
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                <span>Tingkat Penyelesaian Otomatis AI</span>
                <Sparkles className="w-4 h-4 text-purple-700" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">{aiRatioPct}%</span>
                <span className="text-xs text-purple-700">{resolvedAi} dari {totalConv} Tiket</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-2">
                Ditangani operator: {resolvedOp} tiket
              </p>
            </div>
          </div>

          {/* Top Isu Darurat Infrastruktur */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500" />
              <span>Isu Infrastruktur Terkini (Data Live Omnichannel)</span>
            </h4>

            {topIssues.length > 0 ? (
              <div className="space-y-2">
                {topIssues.map((issue) => (
                  <div
                    key={issue.id}
                    className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <Badge className="bg-blue-500/20 text-[#0F4C81] border-blue-500/30 text-[10px]">
                          {issue.priority}
                        </Badge>
                        <span className="text-xs font-bold text-slate-900">{issue.title}</span>
                      </div>
                      <p className="text-xs text-slate-700">
                        Kanal: {issue.channelType} • Pelapor: {issue.author?.name || issue.author?.username || '-'}
                      </p>
                    </div>
                    <div className="text-right">
                      <Badge className="bg-slate-200 text-slate-700 border-slate-300 text-[10px]">
                        {issue.bidang}
                      </Badge>
                      <p className="text-[10px] text-slate-600 mt-1 font-semibold">{issue.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 rounded-xl bg-slate-100 border border-slate-200 text-center text-xs text-slate-500">
                Belum ada isu aktif dari kanal media sosial untuk hari ini.
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50">
          <span className="text-xs text-slate-500">
            Dihasilkan oleh PURI AI Engine v2.0 • Data sinkron realtime dari 11 kanal Omnichannel
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors border border-slate-200"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak / PDF</span>
            </button>

            <button
              onClick={handleCopyWA}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors shadow-lg shadow-emerald-600/20"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Tersalin ke Clipboard!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Salin Format WA Kadis</span>
                </>
              )}
            </button>

            <button
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
