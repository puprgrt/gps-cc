'use client';

import React from 'react';
import { Search, Download, X } from 'lucide-react';
import type { UsePengaduanFilters } from '@/hooks/usePengaduan';
import type { BidangPUPR } from '@/domain/models';

interface ComplaintFiltersProps {
  filters: UsePengaduanFilters;
  lockedBidangLabel?: string | null;
  searchInput: string;
  onSearchInputChange: (val: string) => void;
  onSearchSubmit: () => void;
  onStatusChange: (status?: string) => void;
  onPrioritasChange: (prioritas?: string) => void;
  onBidangChange: (bidang?: string) => void;
  onExportCsv: () => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}

const BIDANG_OPTIONS: { id: BidangPUPR | 'SEMUA'; label: string }[] = [
  { id: 'SEMUA', label: 'Semua Bidang' },
  { id: 'BINA_MARGA', label: 'Bina Marga (Jalan & Jembatan)' },
  { id: 'SDA', label: 'Sumber Daya Air (SDA)' },
  { id: 'BANGUNAN_GEDUNG', label: 'Bangunan Gedung' },
  { id: 'AMPL', label: 'AMPL / Sanitasi' },
  { id: 'PENATAAN_RUANG', label: 'Penataan Ruang' },
  { id: 'JASA_KONSTRUKSI', label: 'Jasa Konstruksi' },
  { id: 'SEKRETARIAT', label: 'Sekretariat' },
];

export function ComplaintFilters({
  filters,
  lockedBidangLabel,
  searchInput,
  onSearchInputChange,
  onSearchSubmit,
  onStatusChange,
  onPrioritasChange,
  onBidangChange,
  onExportCsv,
  onResetFilters,
  hasActiveFilters,
}: ComplaintFiltersProps) {
  return (
    <div className="glass-card p-3.5 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 flex-1 min-w-[240px] max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            className="bg-transparent text-xs text-slate-900 placeholder:text-slate-400 outline-none flex-1 px-1"
            placeholder="Cari nomor tiket, pelapor, lokasi, kata kunci..."
            value={searchInput}
            onChange={(e) => onSearchInputChange(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSearchSubmit()}
          />
          {searchInput && (
            <button
              onClick={() => {
                onSearchInputChange('');
                onSearchSubmit();
              }}
              className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <button
            onClick={onSearchSubmit}
            className="text-[11px] text-[#0F4C81] hover:bg-blue-50 font-semibold px-2 py-0.5 rounded cursor-pointer transition-colors"
          >
            Cari
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Bidang:</span>
          {lockedBidangLabel ? (
            <span className="px-2.5 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-xs font-semibold text-[#0F4C81]">
              {lockedBidangLabel}
            </span>
          ) : (
            <select
              value={filters.bidang || 'SEMUA'}
              onChange={(e) => onBidangChange(e.target.value === 'SEMUA' ? undefined : e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs text-slate-800 font-medium rounded-lg px-2.5 py-1.5 outline-none cursor-pointer focus:border-[#0F4C81]"
            >
              {BIDANG_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}
        </div>

        {hasActiveFilters && (
          <button
            onClick={onResetFilters}
            className="flex items-center gap-1 text-[11px] text-rose-700 hover:bg-rose-100 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 font-medium cursor-pointer transition-colors"
          >
            <X className="w-3 h-3" /> Reset
          </button>
        )}

        <button
          onClick={onExportCsv}
          className="ml-auto flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-[#2E7D32] border border-emerald-200 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
        >
          <Download className="w-3.5 h-3.5" /> Ekspor CSV
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Status:</span>
          {['SEMUA', 'PENDING', 'DIPROSES', 'SELESAI', 'DITOLAK'].map((s) => {
            const isSelected = (!filters.status && s === 'SEMUA') || filters.status === s;
            const label =
              s === 'PENDING' ? 'Menunggu' : s === 'DIPROSES' ? 'Diproses' : s === 'SELESAI' ? 'Selesai' : s === 'DITOLAK' ? 'Ditolak' : 'Semua';
            return (
              <button
                key={s}
                onClick={() => onStatusChange(s === 'SEMUA' ? undefined : s)}
                className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#0F4C81] border-[#0F4C81] text-white'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Prioritas:</span>
          {['SEMUA', 'KRITIS', 'TINGGI', 'NORMAL'].map((p) => {
            const isSelected = (!filters.prioritas && p === 'SEMUA') || filters.prioritas === p;
            return (
              <button
                key={p}
                onClick={() => onPrioritasChange(p === 'SEMUA' ? undefined : p)}
                className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                  isSelected
                    ? p === 'KRITIS'
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : p === 'TINGGI'
                        ? 'bg-amber-500 border-amber-500 text-white'
                        : 'bg-[#0F4C81] border-[#0F4C81] text-white'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {p}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
