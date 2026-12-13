'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { MetricCard } from '@/components/dashboard/MetricCard';
import { AIAssistantWidget } from '@/components/dashboard/AIAssistantWidget';
import {
  Map as MapIcon,
  FileCheck,
  Droplet,
  Waves,
  MapPin,
  FileSignature,
  Building,
  FileBadge,
  Calendar,
  CheckCircle,
  Clock,
  AlertCircle,
  RefreshCw,
  ArrowRight,
  Layers,
  BarChart3,
  LayoutDashboard,
  MessageCircle,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

import { useDashboard } from '@/hooks/useDashboard';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { AnimatedNumber } from '@/components/motion/AnimatedNumber';
import { StaggerGroup, StaggerItem } from '@/components/motion/MotionPrimitives';
import { AnimatedCard } from '@/components/ui/animated-card';
import { MorphingPanel } from '@/components/ui/morphing-panel';
import { TRANSITION_PRESETS, resolveTransition } from '@/lib/motion/tokens';

type DashboardTab = 'ringkasan' | 'layanan' | 'wilayah';

export default function Dashboard() {
  const { metrics, layanan, recentComplaints, allComplaints, isLiveSyncing, lastUpdated, refetch } = useDashboard();
  const [activeTab, setActiveTab] = useState<DashboardTab>('ringkasan');
  const { isMinimal } = useMotionPreferences();

  const trendData = useMemo(() => {
    if (!allComplaints || allComplaints.length === 0) return [];
    const buckets = new Map<string, { sortKey: string; name: string; Masuk: number; Selesai: number }>();
    for (const item of allComplaints) {
      const d = item.createdAt ? new Date(item.createdAt) : null;
      if (!d || Number.isNaN(d.getTime())) continue;
      const sortKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const name = d.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
      const prev = buckets.get(sortKey) || { sortKey, name, Masuk: 0, Selesai: 0 };
      prev.Masuk += 1;
      if (String(item.status || '').toUpperCase() === 'SELESAI') {
        prev.Selesai += 1;
      }
      buckets.set(sortKey, prev);
    }
    return Array.from(buckets.values())
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .slice(-6)
      .map(({ name, Masuk, Selesai }) => ({ name, Masuk, Selesai }));
  }, [allComplaints]);

  const topKecamatanData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of allComplaints || []) {
      const kec = String(item.kecamatan || '').trim();
      if (!kec || kec === '-' || kec.toLowerCase() === 'tidak diketahui') continue;
      counts.set(kec, (counts.get(kec) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  }, [allComplaints]);

  const statusBreakdown = useMemo(() => {
    const total = allComplaints?.length || 0;
    if (total === 0) return [];
    let selesai = 0;
    let diproses = 0;
    let pending = 0;
    for (const item of allComplaints) {
      const s = String(item.status || 'PENDING').toUpperCase();
      if (s === 'SELESAI') selesai += 1;
      else if (s === 'PENDING' || s === 'BARU') pending += 1;
      else diproses += 1;
    }
    return [
      { name: 'Selesai', value: selesai, color: '#2E7D32' },
      { name: 'Diproses', value: diproses, color: '#F4B400' },
      { name: 'Menunggu', value: pending, color: '#DC2626' },
    ];
  }, [allComplaints]);
  const totalBreakdownCount = statusBreakdown.reduce((sum, item) => sum + item.value, 0);

  const getLayananData = (nama: string) => {
    const item = layanan.find((l) => l.nama.toLowerCase() === nama.toLowerCase());
    return {
      total: item ? item.total.toLocaleString('id-ID') : '0',
      sla: item ? `${item.sla}%` : '0%',
    };
  };

  const krkData = getLayananData('KRK');
  const pkkprData = getLayananData('PKKPR');
  const peilData = getLayananData('Peil Banjir');
  const irigasiData = getLayananData('Irigasi');
  const rumijaData = getLayananData('RUMIJA');
  const siteplanData = getLayananData('Siteplan');
  const pbgData = getLayananData('PBG');
  const slfData = getLayananData('SLF');

  const selesaiCount = metrics
    ? Math.round(metrics.totalPermohonan * ((metrics.persentasePenyelesaian || 0) / 100))
    : 0;
  const prosesCount = metrics
    ? Math.max(0, metrics.totalPermohonan - selesaiCount)
    : 0;

  return (
    <div className="flex flex-col gap-5 pb-10 w-full max-w-[1440px] mx-auto">
      {/* Focused Page Header + Tab Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Ringkasan Pelayanan Publik PUPR Garut
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#2E7D32]">
              <span className={`w-2 h-2 rounded-full ${isLiveSyncing ? 'bg-[#2E7D32]' : 'bg-amber-500'}`} />
              Sinkronisasi Aktif
            </span>
            <span>•</span>
            <span>Diperbarui pukul {lastUpdated.toLocaleTimeString('id-ID')}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#0F4C81]" />
            Segarkan
          </button>
          <Link
            href="/pengaduan"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F4C81] hover:bg-[#0B3A63] text-xs font-semibold text-white transition-colors"
          >
            Kelola Pengaduan <ArrowRight className="w-3.5 h-3.5 text-[#F4B400]" />
          </Link>
        </div>
      </div>

      {/* Minimalist Focus Tabs with shared layoutId indicator */}
      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto">
        {(
          [
            { id: 'ringkasan', label: 'Ringkasan Utama', icon: LayoutDashboard },
            { id: 'layanan', label: '8 Layanan Teknis', icon: Layers },
            { id: 'wilayah', label: 'Peta Wilayah & Sentimen', icon: BarChart3 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex items-center gap-2 px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                isActive ? 'text-[#0F4C81]' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {isActive && (
                <motion.span
                  layoutId={isMinimal ? undefined : 'dashboard-tab-underline'}
                  transition={resolveTransition(TRANSITION_PRESETS.morph, isMinimal)}
                  className="absolute bottom-0 inset-x-0 h-0.5 bg-[#0F4C81] rounded-full"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: RINGKASAN UTAMA (Clean 4 KPIs + 2 Focused Panels) */}
      <MorphingPanel activeKey={activeTab} variant="fadeUp">
        {activeTab === 'ringkasan' && (
          <div className="space-y-5">
            <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StaggerItem>
                <AnimatedCard className="p-5 border-l-4 border-l-[#0F4C81]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Permohonan</span>
                    <Calendar className="w-4 h-4 text-[#0F4C81]" />
                  </div>
                  <div className="text-3xl font-bold text-slate-900 font-mono mt-2">
                    <AnimatedNumber value={metrics?.totalPermohonan ?? 0} />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Masuk hari ini: <strong className="text-slate-800">{metrics?.hariIni ?? 0}</strong> berkas
                  </p>
                </AnimatedCard>
              </StaggerItem>

              <StaggerItem>
                <AnimatedCard className="p-5 border-l-4 border-l-[#2E7D32]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Penyelesaian SLA</span>
                    <CheckCircle className="w-4 h-4 text-[#2E7D32]" />
                  </div>
                  <div className="text-3xl font-bold text-slate-900 font-mono mt-2">
                    <AnimatedNumber value={metrics?.persentasePenyelesaian ?? 0} suffix="%" />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    <strong className="text-[#2E7D32]">{selesaiCount.toLocaleString('id-ID')}</strong> selesai • {prosesCount.toLocaleString('id-ID')} proses
                  </p>
                </AnimatedCard>
              </StaggerItem>

              <StaggerItem>
                <AnimatedCard className="p-5 border-l-4 border-l-[#F4B400]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Pengaduan Warga</span>
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                  </div>
                  <div className="text-3xl font-bold text-slate-900 font-mono mt-2">
                    <AnimatedNumber value={metrics?.totalPengaduan ?? 0} />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Dominan: <strong className="text-slate-800">{metrics?.totalPengaduan ? 'Jalan & Drainase' : 'Belum Ada'}</strong>
                  </p>
                </AnimatedCard>
              </StaggerItem>

              <StaggerItem>
                <AnimatedCard className="p-5 border-l-4 border-l-sky-600">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">IKM &amp; Respons AI</span>
                    <Clock className="w-4 h-4 text-sky-600" />
                  </div>
                  <div className="text-3xl font-bold text-slate-900 font-mono mt-2">
                    <AnimatedNumber value={metrics?.ikm ?? 0} decimals={metrics?.ikm && metrics.ikm % 1 !== 0 ? 1 : 0} />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Aktivitas PURI AI: <strong className="text-[#0F4C81]">{metrics?.aiActivity ?? 0}</strong> respons
                  </p>
                </AnimatedCard>
              </StaggerItem>
            </StaggerGroup>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Tren Permohonan */}
            <div className="lg:col-span-7 glass-card p-5 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Tren Permohonan &amp; Penyelesaian</h2>
                  <p className="text-xs text-slate-500">Rekapitulasi 6 bulan terakhir (Dinas PUPR Garut)</p>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-600">
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#0F4C81]" /> Masuk</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#2E7D32]" /> Selesai</span>
                </div>
              </div>
              <div className="h-[290px] w-full flex items-center justify-center">
                {trendData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 11 }} />
                      <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '8px', color: '#0F172A', fontSize: '12px' }}
                      />
                      <Line type="monotone" dataKey="Masuk" stroke="#0F4C81" strokeWidth={2.5} dot={{ r: 4, fill: '#0F4C81' }} />
                      <Line type="monotone" dataKey="Selesai" stroke="#2E7D32" strokeWidth={2.5} dot={{ r: 4, fill: '#2E7D32' }} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-xs text-slate-500">Belum ada histori permohonan/pengaduan untuk ditampilkan.</p>
                )}
              </div>
            </div>

            {/* Pengaduan Terkini */}
            <div className="lg:col-span-5 glass-card p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Pengaduan Warga Terkini</h2>
                    <p className="text-xs text-slate-500">Laporan masuk terbaru dari WhatsApp &amp; Web</p>
                  </div>
                  <Link href="/whatsapp" className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E7D32] hover:underline">
                    <MessageCircle className="w-3.5 h-3.5" /> WA Center
                  </Link>
                </div>

                <div className="divide-y divide-slate-100">
                  {recentComplaints.length > 0 ? (
                    recentComplaints.slice(0, 5).map((item, i) => {
                      const timeStr = new Date(item.createdAt).toLocaleTimeString('id-ID', {
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                      const badgeStyle =
                        item.prioritas === 'KRITIS'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : item.prioritas === 'TINGGI'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-blue-50 text-[#0F4C81] border-blue-200';
                      return (
                        <div key={item.id || i} className="py-3 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate">{item.judul}</p>
                            <p className="text-[11px] text-slate-500 truncate mt-0.5">
                              {item.kecamatan || item.lokasi?.slice(0, 35)} • {item.bidangLabel || item.bidang}
                            </p>
                          </div>
                          <div className="flex flex-col items-end shrink-0 gap-1">
                            <span className="text-[10px] font-mono text-slate-400">{timeStr}</span>
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${badgeStyle}`}>
                              {item.prioritas}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-12 text-center text-xs text-slate-500">
                      Belum ada pengaduan masuk saat ini.
                    </div>
                  )}
                </div>
              </div>

              <Link
                href="/pengaduan"
                className="mt-4 w-full py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs text-[#0F4C81] font-semibold rounded-lg transition-colors text-center block"
              >
                Lihat Semua Pengaduan →
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 8 LAYANAN TEKNIS */}
      {activeTab === 'layanan' && (
        <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            title="KRK"
            subtitle="Keterangan Rencana Kota"
            value={krkData.total}
            trend="0%"
            sla={krkData.sla}
            slaTarget="98%"
            icon={<MapIcon className="w-4 h-4 text-white" />}
            color="bg-[#0F4C81]"
            data={[]}
          />
          <MetricCard
            title="PKKPR"
            subtitle="Persetujuan Kesesuaian Kegiatan"
            value={pkkprData.total}
            trend="0%"
            sla={pkkprData.sla}
            slaTarget="96%"
            icon={<FileCheck className="w-4 h-4 text-white" />}
            color="bg-[#2E7D32]"
            data={[]}
          />
          <MetricCard
            title="Peil Banjir"
            subtitle="Rekomendasi Teknis"
            value={peilData.total}
            trend="0%"
            sla={peilData.sla}
            slaTarget="97%"
            icon={<Droplet className="w-4 h-4 text-white" />}
            color="bg-sky-600"
            data={[]}
          />
          <MetricCard
            title="Irigasi"
            subtitle="Rekomendasi Teknis SDA"
            value={irigasiData.total}
            trend="0%"
            sla={irigasiData.sla}
            slaTarget="98%"
            icon={<Waves className="w-4 h-4 text-white" />}
            color="bg-blue-700"
            data={[]}
          />
          <MetricCard
            title="RUMIJA"
            subtitle="Ruang Milik Jalan"
            value={rumijaData.total}
            trend="0%"
            sla={rumijaData.sla}
            slaTarget="98%"
            icon={<MapPin className="w-4 h-4 text-white" />}
            color="bg-amber-600"
            data={[]}
          />
          <MetricCard
            title="Siteplan"
            subtitle="Pengesahan Siteplan"
            value={siteplanData.total}
            trend="0%"
            sla={siteplanData.sla}
            slaTarget="97%"
            icon={<FileSignature className="w-4 h-4 text-white" />}
            color="bg-orange-600"
            data={[]}
          />
          <MetricCard
            title="PBG"
            subtitle="Persetujuan Bangunan Gedung"
            value={pbgData.total}
            trend="0%"
            sla={pbgData.sla}
            slaTarget="97%"
            icon={<Building className="w-4 h-4 text-white" />}
            color="bg-rose-600"
            data={[]}
          />
          <MetricCard
            title="SLF"
            subtitle="Sertifikat Laik Fungsi"
            value={slfData.total}
            trend="0%"
            sla={slfData.sla}
            slaTarget="97%"
            icon={<FileBadge className="w-4 h-4 text-white" />}
            color="bg-teal-600"
            data={[]}
          />
        </StaggerGroup>
      )}

      {/* TAB 3: PETA WILAYAH & PENANGANAN */}
      {activeTab === 'wilayah' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Ringkasan Spasial Wilayah */}
          <div className="lg:col-span-6 glass-card p-5 flex flex-col justify-between min-h-[340px]">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Sebaran Wilayah Kabupaten Garut</h2>
                <p className="text-xs text-slate-500">Laporan terpetakan dari data pengaduan masuk aktif</p>
              </div>
              <Link href="/gis" className="text-xs font-semibold text-[#0F4C81] hover:underline">
                Buka Peta GIS Interaktif →
              </Link>
            </div>
            <div className="flex-1 min-h-[240px] rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col justify-between">
              {topKecamatanData.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {topKecamatanData.map((kec) => (
                    <div key={kec.name} className="rounded-lg bg-white border border-slate-200 p-3 flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <MapPin className="w-4 h-4 text-[#0F4C81] shrink-0" />
                        <span className="text-xs font-semibold text-slate-800 truncate">{kec.name}</span>
                      </div>
                      <span className="text-xs font-mono font-bold text-[#0F4C81]">{kec.value} laporan</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
                  Belum ada data sebaran kecamatan yang tercatat.
                </div>
              )}
              <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
                <span>Pemetaan koordinat lengkap tersedia di modul Web GIS.</span>
                <Link href="/command-center/pusat-infrastruktur" className="font-semibold text-[#0F4C81] hover:underline">
                  Command Center GIS →
                </Link>
              </div>
            </div>
          </div>

          {/* Top 5 Kecamatan */}
          <div className="lg:col-span-3 glass-card p-5 flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 mb-1">Top 5 Kecamatan</h2>
              <p className="text-xs text-slate-500 mb-4">Volume laporan masuk tertinggi</p>
              {topKecamatanData.length > 0 ? (
                <div className="space-y-4">
                  {topKecamatanData.map((item) => (
                    <div key={item.name} className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-700">{item.name}</span>
                        <span className="font-mono font-bold text-slate-900">{item.value}</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0F4C81] rounded-full"
                          style={{ width: `${(item.value / topKecamatanData[0].value) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 py-8 text-center">Belum ada data kecamatan.</p>
              )}
            </div>
          </div>

          {/* Status Penanganan Laporan */}
          <div className="lg:col-span-3 glass-card p-5 flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 mb-1">Status Penanganan</h2>
              <p className="text-xs text-slate-500 mb-3">Berdasarkan {totalBreakdownCount} laporan tersimpan</p>
              {totalBreakdownCount > 0 ? (
                <div className="h-40 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusBreakdown}
                        cx="50%"
                        cy="50%"
                        innerRadius={42}
                        outerRadius={60}
                        paddingAngle={2}
                        dataKey="value"
                        stroke="none"
                      >
                        {statusBreakdown.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-40 flex items-center justify-center text-xs text-slate-500">
                  Belum ada laporan masuk.
                </div>
              )}
            </div>
            {totalBreakdownCount > 0 && (
              <div className="space-y-2 border-t border-slate-100 pt-3">
                {statusBreakdown.map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-slate-700">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                      {item.name}
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {Math.round((item.value / totalBreakdownCount) * 100)}% <span className="text-slate-400 font-normal">({item.value})</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      </MorphingPanel>

      <AIAssistantWidget />
    </div>
  );
}
