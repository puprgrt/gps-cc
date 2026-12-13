'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Layers3,
  MapPin,
  MessageSquare,
  Pause,
  Play,
  Server,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  computeBidangPerformance,
  computeCategoryDistribution,
  computeDailyTrend,
  computeDistrictHotspots,
  computeServicePortfolio,
  getLatestHeartbeats,
  prioritizeEscalations,
} from '@/lib/commandCenterAnalytics';
import { CommandCenterShell } from '@/components/command-center/CommandCenterShell';
import {
  CcEmptyState,
  CcMetricCard,
  CcPanel,
  CcPriorityBadge,
  CcStatusBadge,
  formatClock,
  formatDateTime,
  formatDuration,
  formatNumber,
} from '@/components/command-center/CommandCenterPrimitives';
import { useCommandCenterData } from '@/components/command-center/useCommandCenterData';
import { useSimasetData } from '@/components/command-center/simaset/useSimasetData';
import { SimasetOverviewWidgets } from '@/components/command-center/simaset/SimasetOverviewWidgets';
import type { CommandCenterAssetRecord } from '@/lib/commandCenterAnalytics';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { StaggerGroup, StaggerItem } from '@/components/motion/MotionPrimitives';
import { MorphingPanel } from '@/components/ui/morphing-panel';
import { TRANSITION_PRESETS, resolveTransition } from '@/lib/motion/tokens';

const InfrastructureLeafletMap = dynamic(
  () => import('@/components/command-center/InfrastructureLeafletMap'),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-[460px] place-items-center rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] text-xs text-[var(--cc-text-muted)]">
        Memuat peta geospasial Kabupaten Garut…
      </div>
    ),
  }
);

type ScreenId = 'executive' | 'infrastructure' | 'operations';

const SCREENS: Array<{ id: ScreenId; code: string; label: string; subtitle: string }> = [
  {
    id: 'executive',
    code: '01',
    label: 'Ringkasan Eksekutif',
    subtitle: 'Kinerja pengaduan 7 bidang PUPR, tren harian, dan daftar eskalasi prioritas.',
  },
  {
    id: 'infrastructure',
    code: '02',
    label: 'Wilayah & WebGIS',
    subtitle: 'Sebaran laporan per kecamatan, titik koordinat aset, dan peta satelit operasional.',
  },
  {
    id: 'operations',
    code: '03',
    label: 'Operasional & Layanan',
    subtitle: 'Kesehatan aplikasi web, WhatsApp Gateway Baileys, portofolio 8 layanan, dan audit.',
  },
];

export default function CommandCenterDashboard() {
  const router = useRouter();
  const { data, monitor, error, monitorError, refreshing, lastUpdated, reload } =
    useCommandCenterData({ includeMonitor: true, refreshIntervalMs: 30000 });
  const { data: simasetData, reload: reloadSimaset } = useSimasetData({
    refreshIntervalMs: 45000,
  });

  const [screen, setScreen] = useState<ScreenId>('executive');
  const [rotation, setRotation] = useState(true);
  const { isMinimal } = useMotionPreferences();

  useEffect(() => {
    if (!rotation) return;
    const timer = window.setInterval(() => {
      setScreen((prev) => {
        const idx = SCREENS.findIndex((s) => s.id === prev);
        return SCREENS[(idx + 1) % SCREENS.length].id;
      });
    }, 30000);
    return () => window.clearInterval(timer);
  }, [rotation]);

  const activeIndex = SCREENS.findIndex((s) => s.id === screen);
  const activeScreen = SCREENS[activeIndex] || SCREENS[0];

  const bidangPerf = useMemo(
    () => computeBidangPerformance(data.incidents),
    [data.incidents]
  );
  const dailyTrend = useMemo(() => computeDailyTrend(data.incidents, 10), [data.incidents]);
  const hotspots = useMemo(() => computeDistrictHotspots(data.incidents, 8), [data.incidents]);
  const categories = useMemo(
    () => computeCategoryDistribution(data.incidents, 6),
    [data.incidents]
  );
  const escalations = useMemo(() => prioritizeEscalations(data.incidents, 8), [data.incidents]);
  const portfolio = useMemo(() => computeServicePortfolio(data.incidents), [data.incidents]);
  const latestHeartbeats = useMemo(
    () => getLatestHeartbeats(data.heartbeats),
    [data.heartbeats]
  );

  const webOnline = monitor?.web?.online;
  const waOnline = monitor?.baileys?.online;
  const stats = data.stats;

  const simasetMapAssets: CommandCenterAssetRecord[] = useMemo(
    () =>
      simasetData.assets.map((a) => ({
        id: a.id,
        asset_code: a.asset_code,
        asset_group: a.asset_group,
        subgroup: a.subgroup,
        asset_type: a.asset_type,
        name: a.name,
        description: a.description,
        bidang: a.bidang,
        address: a.address,
        district: a.district,
        village: a.village,
        latitude: a.latitude,
        longitude: a.longitude,
        geometry_type: a.geometry_type,
        geojson: a.geojson,
        length_m: a.length_m,
        area_m2: a.area_m2,
        condition: a.condition,
        is_uninspected: a.is_uninspected,
        source: a.source || 'SIMASET',
        observed_at: a.observed_at || a.updated_at,
        updated_at: a.updated_at,
      })),
    [simasetData.assets]
  );

  const shiftSlide = (delta: -1 | 1) => {
    setRotation(false);
    setScreen(SCREENS[(activeIndex + delta + SCREENS.length) % SCREENS.length].id);
  };

  return (
    <CommandCenterShell
      title={`Layar ${activeScreen.code} · ${activeScreen.label}`}
      subtitle={activeScreen.subtitle}
      dataSource={data.dataSource}
      lastUpdated={lastUpdated}
      refreshing={refreshing}
      onRefresh={() => {
        void reload();
        void reloadSimaset();
      }}
    >
      {/* Responsive Slide Switcher Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface)] px-3 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {SCREENS.map((item) => {
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setRotation(false);
                  setScreen(item.id);
                }}
                aria-current={active ? 'step' : undefined}
                className={`relative inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'text-white'
                    : 'text-[var(--cc-text-muted)] hover:bg-[var(--cc-surface-2)] hover:text-[var(--cc-text)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={isMinimal ? undefined : 'cc-dashboard-screen-pill'}
                    transition={resolveTransition(TRANSITION_PRESETS.morph, isMinimal)}
                    className="absolute inset-0 rounded-lg bg-[#0F4C81]"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`relative z-10 font-mono text-[10px] ${
                    active ? 'text-[#F4B400]' : 'text-[var(--cc-text-faint)]'
                  }`}
                >
                  {item.code}
                </span>
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRotation((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-1.5 text-xs font-semibold text-[var(--cc-text-secondary)] transition hover:border-[#F4B400]/50 active:scale-95 cursor-pointer"
          >
            {rotation ? <Pause size={13} /> : <Play size={13} />}
            <span>{rotation ? 'Rotasi 30s Aktif' : 'Rotasi Dijeda'}</span>
          </button>
          <button
            type="button"
            onClick={() => shiftSlide(-1)}
            aria-label="Slide sebelumnya"
            className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] text-[var(--cc-text-muted)] hover:text-[var(--cc-text)] active:scale-95 cursor-pointer"
          >
            <ArrowLeft size={14} />
          </button>
          <button
            type="button"
            onClick={() => shiftSlide(1)}
            aria-label="Slide berikutnya"
            className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] text-[var(--cc-text-muted)] hover:text-[var(--cc-text)] active:scale-95 cursor-pointer"
          >
            <ArrowRight size={14} />
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {error && (
          <motion.div
            role="alert"
            initial={isMinimal ? { opacity: 0 } : { opacity: 0, y: -4 }}
            animate={isMinimal ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={resolveTransition(TRANSITION_PRESETS.dropdown, isMinimal)}
            className="mb-4 flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-[var(--cc-pupr-amber)]"
          >
            <AlertTriangle size={15} className="shrink-0" />
            <span>{error}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <MorphingPanel activeKey={screen} variant="fadeOnly">
      {screen === 'executive' && (
        <div className="space-y-4">
          {/* Row 1: 4 Executive KPI Cards */}
          <StaggerGroup className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StaggerItem>
              <CcMetricCard
                label="Total Pengaduan"
                value={formatNumber(stats.total)}
                helper={`${formatNumber(stats.kritis)} kritis · ${formatNumber(stats.tinggi)} tinggi`}
                tone="blue"
                icon={<MessageSquare size={18} />}
              />
            </StaggerItem>
            <StaggerItem>
              <CcMetricCard
                label="Menunggu Verifikasi"
                value={formatNumber(stats.pending)}
                helper="Antrean verifikasi & triase awal"
                tone="gold"
                icon={<Clock3 size={18} />}
              />
            </StaggerItem>
            <StaggerItem>
              <CcMetricCard
                label="Dalam Penanganan"
                value={formatNumber(stats.active)}
                helper={`${formatNumber(stats.didisposisikan)} disposisi · ${formatNumber(stats.diproses)} proses`}
                tone="red"
                icon={<Activity size={18} />}
              />
            </StaggerItem>
            <StaggerItem>
              <CcMetricCard
                label="Selesai Ditangani"
                value={formatNumber(stats.resolved)}
                helper={`Tingkat penyelesaian ${stats.completionRatePct}%`}
                tone="green"
                icon={<CheckCircle2 size={18} />}
              />
            </StaggerItem>
          </StaggerGroup>

          {/* Row 2: 7-Bidang Performance Chart + Daily Trend Area Chart */}
          <div className="grid gap-4 xl:grid-cols-12">
            <CcPanel
              title="Kinerja Penanganan per Bidang PUPR"
              description="Distribusi status laporan di 7 unit teknis Dinas PUPR Kabupaten Garut."
              className="xl:col-span-7"
              action={
                <Link
                  href="/command-center/pusat-pengaduan"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#F4B400] hover:underline"
                >
                  Buka Antrean <ArrowUpRight size={13} />
                </Link>
              }
            >
              <div className="h-[290px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={bidangPerf}
                    margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
                  >
                    <CartesianGrid stroke="var(--cc-chart-grid)" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="shortLabel"
                      tick={{ fill: 'var(--cc-chart-tick)', fontSize: 11 }}
                      axisLine={{ stroke: 'var(--cc-border)' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: 'var(--cc-chart-tick)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--cc-surface)',
                        borderColor: 'var(--cc-border-strong)',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: 'var(--cc-text)',
                      }}
                    />
                    <Bar dataKey="pending" name="Menunggu" stackId="a" fill="#F4B400" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="active" name="Diproses" stackId="a" fill="#38BDF8" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="resolved" name="Selesai" stackId="a" fill="#10B981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CcPanel>

            <CcPanel
              title="Tren Laporan Harian"
              description="Volume tiket masuk dan penyelesaian berdasarkan tanggal pelaporan aktual."
              className="xl:col-span-5"
            >
              {dailyTrend.length > 0 ? (
                <div className="h-[290px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={dailyTrend}
                      margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
                    >
                      <CartesianGrid stroke="var(--cc-chart-grid)" strokeDasharray="3 3" />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: 'var(--cc-chart-tick)', fontSize: 11 }}
                        axisLine={{ stroke: 'var(--cc-border)' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: 'var(--cc-chart-tick)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--cc-surface)',
                          borderColor: 'var(--cc-border-strong)',
                          borderRadius: '10px',
                          fontSize: '12px',
                          color: 'var(--cc-text)',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="masuk"
                        name="Masuk"
                        stroke="#F4B400"
                        fill="#F4B400"
                        fillOpacity={0.18}
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="selesai"
                        name="Selesai"
                        stroke="#10B981"
                        fill="#10B981"
                        fillOpacity={0.2}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <CcEmptyState
                  icon={<Activity size={20} />}
                  title="Belum ada histori tren harian"
                  description="Grafik tren otomatis terisi setelah tiket pengaduan masuk tercatat."
                />
              )}
            </CcPanel>
          </div>

          {/* Row 3: Priority Escalations + Wilayah & Kategori Summary */}
          <div className="grid gap-4 xl:grid-cols-12">
            <CcPanel
              title="Eskalasi Prioritas Pimpinan"
              description="Tiket aktif diurutkan berdasarkan urgensi tertinggi untuk tindak lanjut cepat."
              className="xl:col-span-7"
              action={
                <Link
                  href="/pimpinan"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[var(--cc-pupr-sky)] hover:underline"
                >
                  Portal Pimpinan <ArrowUpRight size={13} />
                </Link>
              }
            >
              {escalations.length > 0 ? (
                <div className="divide-y divide-[var(--cc-border)]">
                  {escalations.slice(0, 6).map((item) => (
                    <Link
                      key={item.id}
                      href={`/command-center/pusat-pengaduan?ticket=${encodeURIComponent(item.id)}`}
                      className="flex flex-wrap items-start justify-between gap-3 py-3 transition first:pt-0 last:pb-0 hover:bg-[var(--cc-surface-2)]/70"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#F4B400]">
                            {item.ticket_number}
                          </span>
                          <span className="text-[var(--cc-text-faint)]">·</span>
                          <span className="text-[var(--cc-text-muted)]">
                            {item.district || 'Kab. Garut'}
                          </span>
                          <span className="text-[var(--cc-text-faint)]">·</span>
                          <span className="text-[var(--cc-text-muted)]">{item.department}</span>
                        </div>
                        <p className="mt-1 line-clamp-1 text-sm font-semibold text-[var(--cc-text)]">
                          {item.title}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <CcPriorityBadge priority={item.priority} />
                        <CcStatusBadge status={item.status} />
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <CcEmptyState
                  icon={<CheckCircle2 size={20} />}
                  title="Tidak ada eskalasi aktif"
                  description="Seluruh tiket prioritas telah selesai ditangani."
                />
              )}
            </CcPanel>

            <CcPanel
              title="Sebaran Wilayah & Kategori Utama"
              description="Kecamatan dengan beban laporan aktif terbesar dan kategori permasalahan."
              className="xl:col-span-5"
            >
              <div className="space-y-4">
                <div className="space-y-2.5">
                  {hotspots.slice(0, 5).map((h) => {
                    const maxTotal = Math.max(...hotspots.map((x) => x.total), 1);
                    const pct = Math.round((h.total / maxTotal) * 100);
                    return (
                      <div key={h.district} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[var(--cc-text)]">{h.district}</span>
                          <span className="font-mono text-[var(--cc-text-muted)] tabular-nums">
                            {formatNumber(h.total)} tiket ({formatNumber(h.open)} aktif)
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--cc-surface-2)]">
                          <div
                            className="h-full rounded-full bg-[#0F4C81]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {categories.length > 0 && (
                  <div className="border-t border-[var(--cc-border)] pt-3">
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--cc-text-muted)]">
                      Kategori Laporan
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {categories.map((cat) => (
                        <div
                          key={cat.category}
                          className="flex items-center justify-between rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs"
                        >
                          <span className="truncate text-[var(--cc-text-secondary)]">
                            {cat.category}
                          </span>
                          <span className="ml-2 font-mono font-bold text-[var(--cc-text)]">
                            {formatNumber(cat.count)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </CcPanel>
          </div>
          {/* Row 4: Integrated Real-DB SIMASET Summary */}
          <SimasetOverviewWidgets
            summary={simasetData.summary}
            proximityAlerts={simasetData.proximityAlerts}
            onSelectAssetId={() => router.push('/command-center/pusat-infrastruktur')}
          />
        </div>
      )}

      {screen === 'infrastructure' && (
        <div className="grid gap-4 xl:grid-cols-12">
          <CcPanel
            title="Peta Operasional Infrastruktur & Pengaduan"
            description="Menampilkan aset infrastruktur SIMASET (Point/Line/Polygon), tiket berkoordinat, kedekatan laporan, dan titik kamera."
            className="xl:col-span-8"
            action={
              <Link
                href="/command-center/pusat-infrastruktur"
                className="inline-flex items-center gap-1 rounded-lg bg-[#0F4C81] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0B3A63]"
              >
                Kelola WebGIS SIMASET <ArrowUpRight size={13} />
              </Link>
            }
          >
            <InfrastructureLeafletMap
              assets={simasetMapAssets.length > 0 ? simasetMapAssets : data.assets}
              incidents={data.incidents}
              cameras={data.cameras}
              proximityAlerts={simasetData.proximityAlerts}
              heightClass="h-[460px]"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--cc-text-muted)]">
              <span>
                {formatNumber(simasetData.summary.totalAssets || data.assets.length)} aset SIMASET ·{' '}
                {formatNumber(stats.geotaggedCount)} tiket berkoordinat ·{' '}
                {formatNumber(data.cameras.length)} kamera
              </span>
              {stats.geotaggedCount === 0 && data.assets.length === 0 && (
                <span className="text-[var(--cc-pupr-amber)]">
                  Peta siap menerima koordinat resmi melalui modul WebGIS &amp; Aset.
                </span>
              )}
            </div>
          </CcPanel>

          <div className="space-y-4 xl:col-span-4">
            <CcPanel
              title="Hotspot Kecamatan Garut"
              description="Peringkat wilayah berdasarkan jumlah laporan aktif dan kritis."
            >
              <div className="divide-y divide-[var(--cc-border)]">
                {hotspots.map((item) => (
                  <div
                    key={item.district}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--cc-text)]">{item.district}</p>
                      <p className="text-[11px] text-[var(--cc-text-faint)]">
                        {formatNumber(item.resolved)} selesai · {formatNumber(item.critical)} kritis
                      </p>
                    </div>
                    <span className="font-mono text-sm font-extrabold text-[#F4B400] tabular-nums">
                      {formatNumber(item.total)}
                    </span>
                  </div>
                ))}
              </div>
            </CcPanel>

            <CcPanel
              title="Kesiapan Layer Spasial"
              description="Status ketersediaan data geospasial aktual."
            >
              <div className="space-y-2.5 text-xs">
                {[
                  { label: 'Titik Aset Infrastruktur', ready: data.assets.length > 0 },
                  { label: 'Koordinat Pengaduan Warga', ready: stats.geotaggedCount > 0 },
                  {
                    label: 'Titik Kamera CCTV Berkoordinat',
                    ready: data.cameras.some(
                      (c) => typeof c.latitude === 'number' && typeof c.longitude === 'number'
                    ),
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2"
                  >
                    <span className="text-[var(--cc-text-secondary)]">{row.label}</span>
                    <span
                      className={`inline-flex items-center gap-1 font-bold ${
                        row.ready ? 'text-[var(--cc-pupr-green)]' : 'text-[var(--cc-pupr-amber)]'
                      }`}
                    >
                      {row.ready ? <CheckCircle2 size={13} /> : <MapPin size={13} />}
                      {row.ready ? 'Tersedia' : 'Menunggu Data'}
                    </span>
                  </div>
                ))}
              </div>
            </CcPanel>
          </div>
        </div>
      )}

      {screen === 'operations' && (
        <div className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-12">
            <CcPanel
              title="Kesehatan Sistem & Kanal Layanan"
              description="Probe aktual aplikasi web GPS-CC dan WhatsApp Gateway Baileys."
              className="xl:col-span-7"
              action={
                <Link
                  href="/command-center/operasional-server"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#F4B400] hover:underline"
                >
                  Detail Server <ArrowUpRight size={13} />
                </Link>
              }
            >
              <div className="divide-y divide-[var(--cc-border)]">
                <div className="flex items-center justify-between gap-3 py-3 first:pt-0">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#0F4C81]/20 text-[var(--cc-pupr-sky)]">
                      <Server size={17} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--cc-text)]">
                        GPS-CC Web Application (Next.js)
                      </p>
                      <p className="truncate text-xs text-[var(--cc-text-muted)]">
                        {monitor?.web
                          ? `Uptime ${formatDuration(monitor.web.uptimeSeconds)} · RSS ${monitor.web.rssMb} MB · ${monitor.web.nodeVersion}`
                          : monitorError || 'Memeriksa probe aplikasi web…'}
                      </p>
                    </div>
                  </div>
                  <CcStatusBadge status={webOnline ? 'ONLINE' : 'OFFLINE'} />
                </div>

                <div className="flex items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-500/15 text-[var(--cc-pupr-green)]">
                      <Wifi size={17} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--cc-text)]">
                        WhatsApp Gateway Baileys (PURI)
                      </p>
                      <p className="truncate text-xs text-[var(--cc-text-muted)]">
                        {monitor?.baileys
                          ? `Socket ${monitor.baileys.waConnectionState} · Latensi ${monitor.baileys.latencyMs} ms`
                          : 'Belum terhubung'}
                      </p>
                    </div>
                  </div>
                  <CcStatusBadge status={waOnline ? 'ONLINE' : 'OFFLINE'} />
                </div>

                {latestHeartbeats.map((hb) => (
                  <div key={hb.service_name} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#F4B400]/15 text-[#F4B400]">
                        <Activity size={17} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--cc-text)]">{hb.service_name}</p>
                        <p className="truncate text-xs text-[var(--cc-text-muted)]">
                          Snapshot {formatDateTime(hb.observed_at)} · Memori{' '}
                          {hb.memory_percent ?? '—'}%
                        </p>
                      </div>
                    </div>
                    <CcStatusBadge status={hb.status} />
                  </div>
                ))}
              </div>
            </CcPanel>

            <CcPanel
              title="Portofolio 8 Layanan Publik PUPR"
              description="Volume laporan pengaduan yang teridentifikasi sesuai klaster layanan Dinas PUPR."
              className="xl:col-span-5"
            >
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-2">
                {portfolio.map((svc) => (
                  <div
                    key={svc.key}
                    className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3"
                  >
                    <p className="text-[11px] font-bold text-[var(--cc-text-muted)]">{svc.label}</p>
                    <p className="mt-1 font-mono text-xl font-extrabold text-[var(--cc-text)] tabular-nums">
                      {formatNumber(svc.matchedTickets)}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-[var(--cc-text-faint)]">
                      {svc.bidang.replaceAll('_', ' ')}
                    </p>
                  </div>
                ))}
              </div>
            </CcPanel>
          </div>

          <CcPanel
            title="Jejak Audit Operasional Terbaru"
            description="Catatan perubahan status, disposisi, registrasi aset, dan aktivitas Command Center."
          >
            {data.auditEvents.length > 0 ? (
              <div className="divide-y divide-[var(--cc-border)]">
                {data.auditEvents.slice(0, 6).map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-2">
                      <ShieldCheck size={14} className="text-[#F4B400]" />
                      <span className="font-bold text-[var(--cc-text)]">{ev.action}</span>
                      <span className="text-[var(--cc-text-faint)]">·</span>
                      <span className="text-[var(--cc-text-muted)]">
                        {ev.actor_name || 'Sistem'}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--cc-text-faint)]">
                      {formatClock(ev.created_at)} · {ev.entity_type}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <CcEmptyState
                icon={<Layers3 size={20} />}
                title="Belum ada log audit tercatat"
                description="Log audit otomatis terekam saat operator membuat disposisi, mengubah status tiket, atau mendaftarkan aset."
              />
            )}
          </CcPanel>
        </div>
      )}
      </MorphingPanel>
    </CommandCenterShell>
  );
}
