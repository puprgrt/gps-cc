'use client';

import React from 'react';
import Link from 'next/link';
import { ExternalLink, MapPin } from 'lucide-react';
import type {
  PimpinanBidangPerformanceRow,
  PimpinanKecamatanHotspot,
} from '@/domain/models';
import { cn } from '@/lib/utils';

interface PimpinanBidangMatrixProps {
  rows: PimpinanBidangPerformanceRow[];
  hotspots: PimpinanKecamatanHotspot[];
}

export function PimpinanBidangMatrix({ rows, hotspots }: PimpinanBidangMatrixProps) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Matriks 7 Bidang */}
      <div className="xl:col-span-8 glass-card overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Kinerja &amp; Beban Kerja 7 Bidang PUPR Garut
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Monitoring antrean tiket, penyelesaian, PIC pejabat, dan disposisi WA per bidang.
            </p>
          </div>
          <Link
            href="/bidang"
            className="text-xs font-semibold text-[#0F4C81] hover:underline inline-flex items-center gap-1"
          >
            <span>Portal Bidang</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Bidang / PIC</th>
                <th className="py-3 px-3 text-center">Total</th>
                <th className="py-3 px-3 text-center">Pending</th>
                <th className="py-3 px-3 text-center">Proses</th>
                <th className="py-3 px-3 text-center">Selesai</th>
                <th className="py-3 px-3 text-center">Kritis</th>
                <th className="py-3 px-3 text-center">Disposisi WA</th>
                <th className="py-3 px-4">SLA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.bidang} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'w-2 h-2 rounded-full shrink-0',
                          r.isActive ? 'bg-[#2E7D32]' : 'bg-slate-400'
                        )}
                      />
                      <div>
                        <Link
                          href={`/bidang?bidang=${r.bidang}`}
                          className="font-semibold text-slate-900 hover:text-[#0F4C81] transition-colors"
                        >
                          {r.shortLabel}
                        </Link>
                        <div className="text-[10px] text-slate-500">
                          {r.namaPejabat} • <span className="font-mono text-slate-600">{r.email}</span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-center font-mono font-bold text-slate-900">{r.totalTiket}</td>
                  <td className="py-3 px-3 text-center font-mono text-amber-700 font-semibold">{r.pending}</td>
                  <td className="py-3 px-3 text-center font-mono text-sky-700 font-semibold">{r.diproses}</td>
                  <td className="py-3 px-3 text-center font-mono text-[#2E7D32] font-semibold">{r.selesai}</td>
                  <td className="py-3 px-3 text-center font-mono">
                    {r.kritis > 0 ? (
                      <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold">{r.kritis}</span>
                    ) : (
                      <span className="text-slate-400">0</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-center font-mono text-slate-700">{r.totalDisposisiWa}</td>
                  <td className="py-3 px-4 min-w-[110px]">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full',
                            r.tingkatPenyelesaianPersen >= 80
                              ? 'bg-[#2E7D32]'
                              : r.tingkatPenyelesaianPersen >= 50
                                ? 'bg-[#F4B400]'
                                : 'bg-rose-600'
                          )}
                          style={{ width: `${r.tingkatPenyelesaianPersen}%` }}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-slate-700 w-8 text-right font-semibold">
                        {r.tingkatPenyelesaianPersen}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sebaran Kecamatan / Hotspot */}
      <div className="xl:col-span-4 glass-card p-5 space-y-3">
        <div>
          <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-[#0F4C81]" />
            Wilayah Pengaduan Terbanyak
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">Sebaran kecamatan di Kabupaten Garut.</p>
        </div>

        {hotspots.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">Belum ada data wilayah pengaduan.</p>
        ) : (
          <div className="space-y-2">
            {hotspots.map((h) => (
              <div key={h.kecamatan} className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">{h.kecamatan}</span>
                  <span className="font-mono text-slate-900 font-bold">{h.total} Laporan</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Terbuka: <strong className="text-amber-700">{h.belumSelesai}</strong></span>
                  <span>Kritis: <strong className="text-rose-700">{h.kritis}</strong></span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
