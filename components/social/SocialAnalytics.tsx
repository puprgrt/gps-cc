'use client';

import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  TrendingUp,
  MapPin,
  Users,
  ShieldCheck,
  Building2,
  Share2,
} from 'lucide-react';
import type { PSICConversation, PSICReputationIndex } from '@/domain/psic';

export function SocialAnalytics() {
  const [reputation, setReputation] = useState<PSICReputationIndex | null>(null);
  const [conversations, setConversations] = useState<PSICConversation[]>([]);

  useEffect(() => {
    let mounted = true;
    async function loadData() {
      try {
        const res = await fetch('/api/psic/omnichannel');
        const json = await res.json();
        if (mounted && json?.data) {
          if (json.data.reputation) setReputation(json.data.reputation);
          if (Array.isArray(json.data.conversations)) setConversations(json.data.conversations);
        }
      } catch {
        // Offline / empty silently
      }
    }
    loadData();
    return () => {
      mounted = false;
    };
  }, []);

  const pos = reputation?.positivePercentage ?? 0;
  const neu = reputation?.neutralPercentage ?? 0;
  const neg = reputation?.negativePercentage ?? 0;
  const score = reputation?.score ?? 0;
  const totalConv = conversations.length;

  const pct = (count: number) => (totalConv > 0 ? Math.round((count / totalConv) * 100) : 0);
  const bidangRows = [
    { topic: 'Bina Marga (Jalan & Jembatan)', key: 'BINA_MARGA', color: 'bg-blue-500' },
    { topic: 'SDA (Irigasi, Drainase, Banjir)', key: 'SDA', color: 'bg-cyan-500' },
    { topic: 'Bangunan (PBG & SLF)', key: 'BANGUNAN_GEDUNG', color: 'bg-indigo-500' },
    { topic: 'Penataan Ruang (KRK & Tata Ruang)', key: 'PENATAAN_RUANG', color: 'bg-purple-500' },
    { topic: 'AMPL & Jasa Konstruksi / Sekretariat', key: 'OTHER', color: 'bg-emerald-500' },
  ].map((row) => {
    const count =
      row.key === 'OTHER'
        ? conversations.filter((c) => !['BINA_MARGA', 'SDA', 'BANGUNAN_GEDUNG', 'PENATAAN_RUANG'].includes(String(c.bidang))).length
        : conversations.filter((c) => String(c.bidang) === row.key).length;
    return { ...row, percent: pct(count) };
  });

  const channelCounts = conversations.reduce<Record<string, number>>((acc, c) => {
    const key = String(c.channelType || 'lainnya').toUpperCase();
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  const topChannel = Object.entries(channelCounts).sort((a, b) => b[1] - a[1])[0];

  const districtCounts = conversations.reduce<Record<string, number>>((acc, c) => {
    const kec = c.location?.kecamatan;
    if (kec) acc[kec] = (acc[kec] || 0) + 1;
    return acc;
  }, {});
  const topDistrict = Object.entries(districtCounts).sort((a, b) => b[1] - a[1])[0];

  return (
    <div className="space-y-4">
      {/* Top 7 Bidang PUPR Distribution */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 shadow-sm">
        <h3 className="text-xs font-bold text-slate-900 mb-3 flex items-center gap-1.5 uppercase tracking-wider">
          <Building2 className="w-4 h-4 text-[#0F4C81]" />
          <span>Distribusi Aduan 7 Bidang PUPR</span>
        </h3>
        <div className="space-y-2.5">
          {bidangRows.map((item, i) => (
            <div key={i}>
              <div className="flex justify-between text-[11px] text-slate-700 mb-1">
                <span className="font-medium">{item.topic}</span>
                <span className="font-bold text-slate-800">{item.percent}%</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-1.5">
                <div
                  className={`${item.color} h-1.5 rounded-full transition-all duration-500`}
                  style={{ width: `${item.percent}%` }}
                ></div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Sentiment & Reputation Health */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 shadow-sm">
        <h3 className="text-xs font-bold text-slate-900 mb-3 flex items-center gap-1.5 uppercase tracking-wider">
          <TrendingUp className="w-4 h-4 text-[#2E7D32]" />
          <span>Sentimen & Reputasi Digital</span>
        </h3>
        <div className="flex items-center justify-between gap-4 py-2">
          <div className="relative w-20 h-20 rounded-full border-4 border-slate-200 flex flex-col items-center justify-center shrink-0">
            <span className="text-sm font-extrabold text-[#2E7D32]">{pos}%</span>
            <span className="text-[9px] text-slate-500 font-medium uppercase">Positif</span>
          </div>
          <div className="space-y-1.5 flex-1 text-xs">
            <div className="flex items-center justify-between text-slate-700">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Positif
              </span>
              <span className="font-bold">{pos}%</span>
            </div>
            <div className="flex items-center justify-between text-slate-700">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400"></span> Netral
              </span>
              <span className="font-bold">{neu}%</span>
            </div>
            <div className="flex items-center justify-between text-slate-700">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-400"></span> Negatif
              </span>
              <span className="font-bold">{neg}%</span>
            </div>
          </div>
        </div>
        <p className="text-[11px] text-slate-500 mt-2 pt-2 border-t border-slate-200 text-center leading-normal">
          {score > 0 ? (
            <>
              Indeks Reputasi Dinas PUPR Garut berada di skor <strong className="text-[#2E7D32]">{score}/100</strong>.
            </>
          ) : (
            'Belum ada data indeks reputasi untuk hari ini.'
          )}
        </p>
      </div>

      {/* 11 Channel Volume & Top Wilayah */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 shadow-sm">
        <h3 className="text-xs font-bold text-slate-900 mb-2 flex items-center justify-between uppercase tracking-wider">
          <span className="flex items-center gap-1.5">
            <Share2 className="w-4 h-4 text-purple-700" />
            <span>Top Kanal & Wilayah</span>
          </span>
          <span className="text-[10px] text-slate-500 font-normal">{totalConv} Percakapan</span>
        </h3>

        <div className="grid grid-cols-2 gap-2 text-xs pt-2">
          <div className="bg-slate-100 p-2.5 rounded-lg border border-slate-200">
            <span className="text-[10px] text-slate-500 block mb-1">Kanal Teraktif</span>
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              <span>{topChannel ? `${topChannel[0]} (${pct(topChannel[1])}%)` : 'Belum ada data'}</span>
            </div>
            <span className="text-[10px] text-slate-700 block mt-0.5">
              {topChannel ? `${topChannel[1]} interaksi` : '-'}
            </span>
          </div>

          <div className="bg-slate-100 p-2.5 rounded-lg border border-slate-200">
            <span className="text-[10px] text-slate-500 block mb-1">Wilayah Terbanyak</span>
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <MapPin className="w-3 h-3 text-rose-700" />
              <span>{topDistrict ? topDistrict[0] : 'Belum ada data'}</span>
            </div>
            <span className="text-[10px] text-slate-700 block mt-0.5">
              {topDistrict ? `${topDistrict[1]} aduan aktif` : '-'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
