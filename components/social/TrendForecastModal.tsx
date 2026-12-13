'use client';

import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  CloudRain,
  ShieldCheck,
  Clock,
  Sparkles,
  Copy,
  Check,
  X,
  BarChart3,
  Calendar,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { motion, AnimatePresence } from 'motion/react';
import {
  TrendForecastService,
  type TrendForecastReport,
  type TrendComplaintSample,
} from '@/services/trendForecastService';

interface TrendForecastModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function TrendForecastModal({ isOpen, onClose }: TrendForecastModalProps) {
  const [period, setPeriod] = useState<7 | 14 | 30>(14);
  const [copied, setCopied] = useState<boolean>(false);
  const [complaints, setComplaints] = useState<TrendComplaintSample[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/pengaduan?limit=200')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json?.success && Array.isArray(json.data)) {
          setComplaints(json.data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const report: TrendForecastReport = TrendForecastService.getForecast(period, complaints);

  const handleCopyWA = () => {
    const text = `*📈 LAPORAN ANALISIS TREN PENGADUAN (${report.forecastPeriodDays} HARI)*
*Dinas PUPR Kabupaten Garut - PSIC Command Center*
*Total Laporan Periode:* ${report.totalPredictedVolume} tiket (${
      report.changeVsPreviousPeriod >= 0 ? `+${report.changeVsPreviousPeriod}%` : `${report.changeVsPreviousPeriod}%`
    })

*📊 RINCIAN PER BIDANG PUPR:*
${report.bidangForecasts
  .map(
    (b) =>
      `• *[${b.riskLevel}] ${b.bidangLabel}:* ${b.currentWeeklyVolume} -> *${b.predictedWeeklyVolume} tiket (${
        b.changePercentage >= 0 ? `+${b.changePercentage}%` : `${b.changePercentage}%`
      })*\n  _Catatan:_ ${b.primaryDriver}`
  )
  .join('\n\n')}

_Dihasilkan oleh GPS-CC Dinas PUPR Garut_`;

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const getRiskBadge = (risk: 'KRITIS' | 'TINGGI' | 'NORMAL') => {
    if (risk === 'KRITIS') {
      return (
        <Badge className="bg-rose-500/20 text-rose-700 border-rose-500/30 text-[10px]">
          RISIKO KRITIS
        </Badge>
      );
    }
    if (risk === 'TINGGI') {
      return (
        <Badge className="bg-amber-500/20 text-amber-700 border-amber-500/30 text-[10px]">
          RISIKO TINGGI
        </Badge>
      );
    }
    return (
      <Badge className="bg-blue-500/20 text-[#0F4C81] border-blue-500/30 text-[10px]">
        STABIL / NORMAL
      </Badge>
    );
  };

  const getTrendIcon = (trend: 'UP' | 'DOWN' | 'STABLE') => {
    if (trend === 'UP') return <TrendingUp className="w-4 h-4 text-rose-700" />;
    if (trend === 'DOWN') return <TrendingDown className="w-4 h-4 text-[#2E7D32]" />;
    return <Minus className="w-4 h-4 text-slate-500" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-50 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="relative w-full max-w-4xl bg-slate-50 border border-slate-200 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-white border-t-4 border-t-[#0F4C81]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-purple-500/20 border border-purple-500/40 text-purple-700">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-900">
                  AI Trend Forecasting & Predictive Analytics
                </h3>
                <Badge className="bg-purple-500/20 text-purple-700 border-purple-500/30 text-[10px]">
                  Time-Series Model
                </Badge>
              </div>
              <p className="text-xs text-slate-500">
                Proyeksi lonjakan laporan publik dan pemetaan risiko infrastruktur Dinas PUPR Kab. Garut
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

        {/* Period Selector & Weather Alert */}
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>Cakupan Prakiraan:</span>
            </span>
            {([7, 14, 30] as const).map((d) => (
              <button
                key={d}
                onClick={() => setPeriod(d)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  period === d
                    ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {d} Hari Ke Depan
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
            <CloudRain className="w-4 h-4 text-slate-500" />
            <span>{report.weatherCondition}</span>
          </div>
        </div>

        {/* Results Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-slate-800">
          {/* Executive Summary Box */}
          <div className="p-4 rounded-xl bg-white border-t-4 border-t-[#0F4C81] border border-purple-500/30 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-purple-700 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-purple-700" />
                <span>Ringkasan Prediksi AI PURI ({report.forecastPeriodDays} Hari Ke Depan)</span>
              </span>
              <span className="text-xs font-extrabold text-rose-700 bg-rose-500/10 border border-rose-500/30 px-2.5 py-0.5 rounded-full">
                Prediksi Lonjakan: +{report.changeVsPreviousPeriod}%
              </span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{report.executiveSummary}</p>
          </div>

          {/* Bidang Breakdown Cards */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Proyeksi Beban Kerja & Rekomendasi Mitigasi per Bidang PUPR
            </h4>

            <div className="space-y-3">
              {report.bidangForecasts.map((bf) => (
                <div
                  key={bf.bidang}
                  className="p-4 rounded-xl bg-slate-100 border border-slate-200 hover:border-purple-500/50 transition-all space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {getRiskBadge(bf.riskLevel)}
                      <h5 className="text-sm font-extrabold text-slate-900">{bf.bidangLabel}</h5>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1 text-xs font-bold">
                        <span>{bf.currentWeeklyVolume}</span>
                        <span className="text-slate-500">→</span>
                        <span
                          className={
                            bf.changePercentage > 0
                              ? 'text-rose-700'
                              : bf.changePercentage < 0
                              ? 'text-[#2E7D32]'
                              : 'text-slate-700'
                          }
                        >
                          {bf.predictedWeeklyVolume} Tiket (
                          {bf.changePercentage >= 0
                            ? `+${bf.changePercentage}%`
                            : `${bf.changePercentage}%`}
                          )
                        </span>
                        {getTrendIcon(bf.trendDirection)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                      <span className="text-[11px] font-semibold text-slate-500">
                        Pemicu Lonjakan (Driver):
                      </span>
                      <p className="text-slate-700">{bf.primaryDriver}</p>
                    </div>

                    <div className="p-2.5 rounded-lg bg-purple-50 border border-purple-500/30 space-y-1">
                      <span className="text-[11px] font-semibold text-purple-700 flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-purple-700" />
                        <span>Rekomendasi Tindakan Mitigasi:</span>
                      </span>
                      <p className="text-slate-800">{bf.mitigationRecommendation}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50">
          <span className="text-xs text-slate-500">
            Dihasilkan oleh PURI Time-Series AI • Berdasarkan curah hujan BMKG & riwayat GPS-CC
          </span>

          <div className="flex items-center gap-2">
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
                  <span>Salin Prakiraan WA Kadis</span>
                </>
              )}
            </button>
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold transition-colors border border-slate-200"
            >
              Tutup
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
