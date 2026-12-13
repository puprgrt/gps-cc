'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Layers,
  MapPin,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { ASSET_CONDITION_META, ASSET_GROUP_META, normalizeAssetCondition, normalizeAssetGroup } from '@/lib/simasetCore';
import type { YearlyConditionRecord } from '@/domain/simaset';

interface PublicPassportData {
  asset: {
    id: string;
    permanent_id: string;
    asset_code: string;
    name: string;
    asset_group: string;
    subgroup: string;
    asset_type_label: string;
    description?: string | null;
    bidang: string;
    district?: string | null;
    village?: string | null;
    address?: string | null;
    latitude: number;
    longitude: number;
    geometry_type: string;
    length_m?: number;
    area_m2?: number;
    condition: string;
    operational_status: string;
    built_year?: number;
    program_code?: string | null;
    program_name?: string | null;
    budget_year?: number | null;
    budget_pagu_rupiah?: number | null;
    last_inspected_at?: string | null;
  };
  dossier: {
    permanentId: string;
    assetCode: string;
    damage: {
      conditionScore: number;
      damageScore: number;
      damageGradeLabel: string;
      recommendedAction: string;
    };
    schedule: {
      intervalDays: number;
      nextDueAt: string;
      status: string;
      daysRemaining: number;
    };
    yearlyHistory: YearlyConditionRecord[];
    beforeAfterPairs: Array<{
      key: string;
      title: string;
      beforeUrl: string | null;
      afterUrl: string | null;
      completedAt: string | null;
    }>;
    totalBudgetCommitted: number;
  };
  maintenanceSummary: Array<{
    id: string;
    title: string;
    maintenance_type: string;
    status: string;
    program_name: string | null;
    budget_rupiah: number;
    scheduled_at: string;
    completed_at: string | null;
  }>;
  workPackages: Array<{
    package_code: string;
    package_name: string;
    status: string;
    realized_physical_pct: number;
    target_physical_pct: number;
    start_date: string;
    end_date: string;
  }>;
}

export default function PublicAssetPassportPage() {
  const params = useParams<{ code: string }>();
  const code = params?.code || '';
  const [data, setData] = useState<PublicPassportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    setOrigin(window.location.origin);
    if (!code) return;
    let active = true;
    fetch(`/api/public/assets/${encodeURIComponent(code)}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((json: { success?: boolean; data?: PublicPassportData; error?: string }) => {
        if (!active) return;
        if (json.success && json.data) {
          setData(json.data);
        } else {
          setError(json.error || 'Aset infrastruktur tidak ditemukan.');
        }
      })
      .catch(() => {
        if (active) setError('Gagal memuat paspor aset SIMASET.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  if (loading) {
    return (
      <main className="min-h-screen bg-[#F5F7FA] px-4 py-12 text-slate-800">
        <div className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-8 text-center text-sm font-medium text-slate-600">
          Memuat Paspor Identitas Permanen SIMASET…
        </div>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="min-h-screen bg-[#F5F7FA] px-4 py-12 text-slate-800">
        <div className="mx-auto max-w-2xl rounded-xl border border-rose-200 bg-white p-8 text-center space-y-4">
          <h1 className="text-lg font-bold text-slate-900">Aset Tidak Ditemukan</h1>
          <p className="text-sm text-slate-600">{error}</p>
          <Link
            href="/publik"
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white"
          >
            <ArrowLeft size={14} /> Kembali ke Portal Publik
          </Link>
        </div>
      </main>
    );
  }

  const { asset, dossier, maintenanceSummary, workPackages } = data;
  const cond = normalizeAssetCondition(asset.condition);
  const condMeta = ASSET_CONDITION_META[cond];
  const group = normalizeAssetGroup(asset.asset_group);
  const qrValue = `${origin || 'https://gps-cc.pupr.garutkab.go.id'}/aset/${encodeURIComponent(asset.asset_code)}`;

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-slate-900">
      <header className="border-b border-slate-200 bg-[#0A2540] text-white">
        <div className="h-1 bg-[#F4B400]" />
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-lg bg-[#F4B400] text-[#071326]">
              <ShieldCheck size={18} />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#F4B400]">
                Paspor Identitas Permanen SIMASET · DPUPR Kab. Garut
              </p>
              <h1 className="text-base font-extrabold text-white">{asset.name}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/publik"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 whitespace-nowrap"
            >
              <ArrowLeft size={13} /> Portal Publik
            </Link>
            <Link
              href={`/command-center/pusat-infrastruktur?asset=${encodeURIComponent(asset.id)}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4B400] px-3 py-1.5 text-xs font-extrabold text-[#071326] whitespace-nowrap"
            >
              Buka di Command Center <ExternalLink size={12} />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6">
        {/* Top Identity & QR Card */}
        <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-12">
          <div className="space-y-3 md:col-span-8">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded bg-[#0F4C81] px-2.5 py-1 font-mono font-bold text-white">
                {asset.asset_code}
              </span>
              <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700">
                ID Permanen: {dossier.permanentId}
              </span>
              <span
                className="rounded px-2.5 py-1 font-extrabold"
                style={{ color: condMeta.color, backgroundColor: `${condMeta.color}18` }}
              >
                {condMeta.label}
              </span>
            </div>

            <p className="text-sm leading-relaxed text-slate-600">
              {asset.description || `${asset.asset_type_label} di wilayah ${asset.district || 'Garut'}.`}
            </p>

            <div className="grid gap-2.5 sm:grid-cols-3 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Kelompok & Wilayah</p>
                <p className="mt-0.5 font-bold text-slate-900">
                  {ASSET_GROUP_META[group].shortLabel} · Kec. {asset.district || 'Garut'}
                </p>
                <p className="text-[11px] text-slate-600">{asset.address || asset.village || 'Kab. Garut'}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Skor Kondisi & Kerusakan</p>
                <p className="mt-0.5 font-mono text-base font-extrabold text-slate-900 tabular-nums">
                  {dossier.damage.conditionScore}/100{' '}
                  <span className="text-xs font-semibold text-slate-500">
                    (Rusak {dossier.damage.damageScore}%)
                  </span>
                </p>
                <p className="text-[11px] text-slate-600">{dossier.damage.damageGradeLabel}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Program & Pagu Anggaran</p>
                <p className="mt-0.5 font-mono text-sm font-extrabold text-[#0F4C81] tabular-nums">
                  Rp {Number(asset.budget_pagu_rupiah || 0).toLocaleString('id-ID')}
                </p>
                <p className="truncate text-[11px] text-slate-600">
                  {asset.program_name || 'Pemeliharaan Infrastruktur PUPR'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <MapPin size={14} className="text-[#0F4C81]" />
                {asset.latitude.toFixed(5)}, {asset.longitude.toFixed(5)} ({asset.geometry_type})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock size={14} className="text-[#0F4C81]" />
                Inspeksi Berkala: {dossier.schedule.intervalDays} hari ({dossier.schedule.status})
              </span>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-4 md:col-span-4">
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <QRCodeSVG value={qrValue} size={136} level="M" />
            </div>
            <p className="mt-2 font-mono text-[11px] font-bold text-slate-700">{asset.asset_code}</p>
            <button
              type="button"
              onClick={() => window.print()}
              className="mt-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Cetak Label QR Aset
            </button>
          </div>
        </section>

        {/* Yearly Condition History */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Layers size={16} className="text-[#0F4C81]" />
            <h2 className="text-sm font-extrabold text-slate-900">
              Riwayat Kondisi Aset dari Tahun ke Tahun
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th className="py-2 pr-3">Tahun</th>
                  <th className="py-2 pr-3">Kondisi</th>
                  <th className="py-2 pr-3">Skor Kesehatan</th>
                  <th className="py-2 pr-3">Tingkat Kerusakan</th>
                  <th className="py-2">Catatan Lapangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dossier.yearlyHistory.map((row) => (
                  <tr key={row.year}>
                    <td className="py-2.5 pr-3 font-mono font-bold text-slate-900 tabular-nums">
                      {row.year}
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-slate-800">{row.condition}</td>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-emerald-700 tabular-nums">
                      {row.condition_score}/100
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-rose-700 tabular-nums">
                      {row.damage_pct}%
                    </td>
                    <td className="py-2.5 text-slate-600">{row.notes || 'Inspeksi berkala tahunan'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Before & After Documentation */}
        {dossier.beforeAfterPairs.length > 0 && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ClipboardCheck size={16} className="text-[#0F4C81]" />
              <h2 className="text-sm font-extrabold text-slate-900">
                Dokumentasi Foto Sebelum &amp; Sesudah Pekerjaan
              </h2>
            </div>
            <div className="space-y-4">
              {dossier.beforeAfterPairs.map((pair) => (
                <div key={pair.key} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <p className="mb-2 text-xs font-bold text-slate-900">{pair.title}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 bg-white p-2">
                      <p className="mb-1 text-[10px] font-bold uppercase text-amber-700">
                        Kondisi Sebelum
                      </p>
                      {pair.beforeUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={pair.beforeUrl}
                          alt="Foto sebelum pekerjaan"
                          className="h-44 w-full rounded object-cover bg-slate-100"
                        />
                      ) : (
                        <div className="grid h-44 place-items-center text-xs text-slate-400">
                          Belum ada foto sebelum
                        </div>
                      )}
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-2">
                      <p className="mb-1 text-[10px] font-bold uppercase text-emerald-700">
                        Kondisi Sesudah
                      </p>
                      {pair.afterUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={pair.afterUrl}
                          alt="Foto sesudah pekerjaan"
                          className="h-44 w-full rounded object-cover bg-slate-100"
                        />
                      ) : (
                        <div className="grid h-44 place-items-center text-xs text-slate-400">
                          Menunggu foto sesudah selesai
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Maintenance & Work Packages */}
        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Wrench size={16} className="text-[#0F4C81]" />
              <h2 className="text-sm font-extrabold text-slate-900">
                Riwayat Pemeliharaan ({maintenanceSummary.length})
              </h2>
            </div>
            {maintenanceSummary.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada paket pemeliharaan tercatat.</p>
            ) : (
              <div className="space-y-2">
                {maintenanceSummary.map((m) => (
                  <div key={m.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{m.title}</span>
                      <span className="rounded bg-[#0F4C81]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#0F4C81]">
                        {m.status}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-slate-600 tabular-nums">
                      Rp {Number(m.budget_rupiah || 0).toLocaleString('id-ID')} · {m.maintenance_type}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-700" />
              <h2 className="text-sm font-extrabold text-slate-900">
                Paket Pekerjaan Anggaran Terkait ({workPackages.length})
              </h2>
            </div>
            {workPackages.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada paket pekerjaan fisik terkait aset ini.</p>
            ) : (
              <div className="space-y-2">
                {workPackages.map((pkg) => (
                  <div
                    key={pkg.package_code}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[#0F4C81]">{pkg.package_code}</span>
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        {pkg.status}
                      </span>
                    </div>
                    <p className="mt-1 font-semibold text-slate-900">{pkg.package_name}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-600 tabular-nums">
                      Realisasi Fisik: {pkg.realized_physical_pct}% / Target {pkg.target_physical_pct}%
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
