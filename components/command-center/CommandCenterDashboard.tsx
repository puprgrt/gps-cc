'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertCircle, AlertTriangle, ArrowLeft, ArrowRight, Building2,
  CheckCircle2, Clock3, Database, Layers3, MapPinned, Maximize2, MessageCircle,
  Minimize2, Pause, Play, RefreshCw, Server, ShieldCheck, Wifi,
} from 'lucide-react';

type ScreenId = 'executive' | 'infrastructure' | 'operations';
type Complaint = {
  id?: string; nomorTiket?: string; judul?: string; lokasi?: string;
  kecamatan?: string; kategori?: string; bidangLabel?: string;
  status?: string; prioritas?: string; createdAt?: string;
};
type ComplaintStats = {
  total: number; kritis: number; tinggi: number; normal: number;
  pending: number; diproses: number; selesai: number;
};
type MonitorPayload = {
  bothOnline?: boolean;
  web?: { online?: boolean; uptimeSeconds?: number; rssMb?: number; checkedAt?: string };
  baileys?: { online?: boolean; latencyMs?: number; waConnectionState?: string; error?: string | null };
};
type LoadState = 'loading' | 'ready' | 'partial' | 'error';

const C = {
  blue: '#38BDF8', navy: '#1D3461', green: '#10B981', gold: '#F5B800',
  red: '#EF4444', ink: '#F8FAFC', muted: '#94A3B8', line: '#283548',
  canvas: '#0B1120',
};
const screens: { id: ScreenId; title: string; subtitle: string; short: string }[] = [
  { id: 'executive', title: 'Ringkasan Eksekutif', subtitle: 'Kinerja pengaduan dan isu prioritas untuk pengambilan keputusan pimpinan.', short: 'Eksekutif' },
  { id: 'infrastructure', title: 'Monitoring Infrastruktur', subtitle: 'Sebaran laporan wilayah dan kesiapan informasi geospasial.', short: 'Infrastruktur' },
  { id: 'operations', title: 'Operasional & Layanan', subtitle: 'Ketersediaan sistem, kanal komunikasi, dan layanan publik.', short: 'Operasional' },
];

const fmt = (value?: number | null) => value == null ? '—' : new Intl.NumberFormat('id-ID').format(value);
const clockText = (value?: string) => value ? new Date(value).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '—';
const dateText = (date: Date) => date.toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });

function Panel({ title, description, action, children, className = '' }: {
  title: string; description?: string; action?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={`min-w-0 rounded-2xl border border-[#283548] bg-[#162033] p-4 shadow-[0_2px_10px_rgba(15,23,42,.035)] sm:p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold tracking-tight text-[#F8FAFC] sm:text-base">{title}</h2>
          {description && <p className="mt-1 text-[11px] leading-relaxed text-[#94A3B8] sm:text-xs">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function MetricCard({ label, value, helper, tone, icon }: {
  label: string; value: string; helper: string; tone: 'blue' | 'green' | 'gold' | 'red'; icon: React.ReactNode;
}) {
  const toneMap = {
    blue: { stripe: 'bg-[#1D3461]', icon: 'bg-sky-500/10 text-[#F5B800]', tag: 'text-[#F5B800]' },
    green: { stripe: 'bg-[#2E7D32]', icon: 'bg-emerald-500/10 text-[#10B981]', tag: 'text-[#10B981]' },
    gold: { stripe: 'bg-[#F5B800]', icon: 'bg-amber-500/10 text-amber-300', tag: 'text-amber-300' },
    red: { stripe: 'bg-[#DC2626]', icon: 'bg-red-500/10 text-red-300', tag: 'text-red-300' },
  }[tone];
  return (
    <article className="relative min-w-0 overflow-hidden rounded-2xl border border-[#283548] bg-[#162033] p-4 shadow-[0_2px_10px_rgba(15,23,42,.035)] sm:p-5">
      <span className={`absolute inset-y-0 left-0 w-1 ${toneMap.stripe}`} />
      <div className="flex items-start justify-between gap-3 pl-1">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[.13em] text-[#94A3B8] sm:text-[11px]">{label}</p>
          <p className="mt-2 text-3xl font-extrabold leading-none tracking-tight text-[#F8FAFC] sm:text-4xl 2xl:text-5xl">{value}</p>
          <p className="mt-2 text-[10px] leading-relaxed text-[#94A3B8] sm:text-xs">{helper}</p>
        </div>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${toneMap.icon}`}>{icon}</span>
      </div>
    </article>
  );
}

function StatePill({ state, label }: { state: boolean | undefined; label?: string }) {
  const cls = state === undefined
    ? 'border-[#283548] bg-[#1E293B] text-[#94A3B8]'
    : state
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
      : 'border-red-500/30 bg-red-500/10 text-red-300';
  return <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-bold tracking-wide sm:text-[10px] ${cls}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${state === undefined ? 'bg-slate-400' : state ? 'bg-green-600' : 'bg-red-500/100'}`} />
    {label || (state === undefined ? 'BELUM DIKETAHUI' : state ? 'ONLINE' : 'OFFLINE')}
  </span>;
}

function ProgressRow({ label, value, total, color }: { label: string; value: number; total: number; color: string }) {
  const width = total > 0 ? Math.min(100, (value / total) * 100) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="text-[#94A3B8]">{label}</span>
        <strong className="font-mono text-[#F8FAFC]">{fmt(value)}</strong>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[#283548]">
        <div className="h-full rounded-full transition-all" style={{ width: `${width}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

function EmptyState({ icon, title, description, tag }: { icon: React.ReactNode; title: string; description: string; tag?: string }) {
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-[#1E293B]/80 px-5 py-8 text-center sm:min-h-[340px]">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/10 text-[#F5B800]">{icon}</div>
      <h3 className="text-sm font-bold text-[#F8FAFC] sm:text-base">{title}</h3>
      <p className="mt-2 max-w-lg text-xs leading-relaxed text-[#94A3B8]">{description}</p>
      {tag && <span className="mt-4 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[9px] font-bold tracking-wide text-amber-300">{tag}</span>}
    </div>
  );
}

export default function CommandCenterDashboard() {
  const pathname = usePathname();
  const [screen, setScreen] = useState<ScreenId>('executive');
  const [rotation, setRotation] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [clock, setClock] = useState(new Date());
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [stats, setStats] = useState<ComplaintStats | null>(null);
  const [monitor, setMonitor] = useState<MonitorPayload | null>(null);
  const [monitorError, setMonitorError] = useState<string | null>(null);

  const activeIndex = screens.findIndex((item) => item.id === screen);
  const activeScreen = screens[activeIndex];

  const loadData = useCallback(async () => {
    const [complaintResult, monitorResult] = await Promise.allSettled([
      fetch('/api/command-center', { cache: 'no-store' }),
      fetch('/api/monitoring/status', { cache: 'no-store' }),
    ]);
    let gotAnyData = false;
    const errors: string[] = [];
    if (complaintResult.status === 'fulfilled' && complaintResult.value.ok) {
      try {
        const payload = await complaintResult.value.json() as {
          success?: boolean;
          data?: { incidents?: Array<Record<string, unknown>> };
          error?: string;
        };
        if (payload.success && Array.isArray(payload.data?.incidents)) {
          const rows = payload.data.incidents;
          const normalized: Complaint[] = rows.map((row) => ({
            id: String(row.id || ''),
            nomorTiket: String(row.ticket_number || ''),
            judul: String(row.title || ''),
            lokasi: String(row.address || ''),
            kecamatan: String(row.district || ''),
            kategori: String(row.category || 'UMUM'),
            bidangLabel: String(row.department || ''),
            status: String(row.status || ''),
            prioritas: String(row.priority || ''),
            createdAt: String(row.created_at || ''),
          }));
          setComplaints(normalized.slice(0, 12));
          setStats({
            total: rows.length,
            kritis: rows.filter((row) => row.priority === 'KRITIS').length,
            tinggi: rows.filter((row) => row.priority === 'TINGGI').length,
            normal: rows.filter((row) => ['NORMAL', 'RENDAH'].includes(String(row.priority))).length,
            pending: rows.filter((row) => ['PENDING', 'VERIFIKASI'].includes(String(row.status))).length,
            diproses: rows.filter((row) => ['DIDISPOSISIKAN', 'DIPROSES'].includes(String(row.status))).length,
            selesai: rows.filter((row) => row.status === 'SELESAI').length,
          });
          gotAnyData = true;
        } else errors.push(payload.error || 'Data pengaduan tidak dapat dibaca.');
      } catch { errors.push('Respons data Command Center tidak valid.'); }
    } else errors.push('Endpoint data Command Center tidak dapat dijangkau.');
    if (monitorResult.status === 'fulfilled' && monitorResult.value.ok) {
      try {
        const payload = await monitorResult.value.json() as { success?: boolean; data?: MonitorPayload; error?: string };
        if (payload.success && payload.data) {
          setMonitor(payload.data);
          setMonitorError(null);
          gotAnyData = true;
        } else setMonitorError(payload.error || 'Status monitoring tidak tersedia.');
      } catch { setMonitorError('Respons monitoring tidak valid.'); }
    } else setMonitorError('Endpoint monitoring tidak dapat dijangkau.');
    setError(errors.length ? errors.join(' ') : null);
    setLoadState(!gotAnyData ? 'error' : errors.length ? 'partial' : 'ready');
    setLastUpdated(new Date());
  }, []);

  useEffect(() => {
    // Defer the initial request to the task queue so this effect only schedules
    // external work; loadData updates React state after the request completes.
    const initialTimer = window.setTimeout(() => void loadData(), 0);
    const dataTimer = window.setInterval(() => void loadData(), 30000);
    const clockTimer = window.setInterval(() => setClock(new Date()), 1000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(dataTimer);
      window.clearInterval(clockTimer);
    };
  }, [loadData]);

  useEffect(() => {
    if (!rotation) return;
    const timer = window.setInterval(() => {
      setScreen((current) => {
        const index = screens.findIndex((item) => item.id === current);
        return screens[(index + 1) % screens.length].id;
      });
    }, 30000);
    return () => window.clearInterval(timer);
  }, [rotation]);

  useEffect(() => {
    const onFullscreenChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const goTo = (direction: -1 | 1) => {
    setRotation(false);
    setScreen(screens[(activeIndex + direction + screens.length) % screens.length].id);
  };
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { setError('Browser menolak mode fullscreen. Aktifkan izin fullscreen melalui browser.'); }
  };

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    complaints.forEach((item) => {
      const key = item.kategori || 'Lainnya';
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 7);
  }, [complaints]);
  const locations = useMemo(() => {
    const counts = new Map<string, number>();
    complaints.forEach((item) => {
      const key = item.kecamatan || item.lokasi || 'Lokasi belum dicantumkan';
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [complaints]);

  const webOnline = monitor?.web?.online;
  const waOnline = monitor?.baileys?.online;
  const connectedCount = [webOnline, waOnline].filter((value) => value === true).length;
  const statusLabel = loadState === 'loading' ? 'MENGHUBUNGKAN' : loadState === 'error' ? 'DATA TERGANGGU' : loadState === 'partial' ? 'DATA SEBAGIAN TERSEDIA' : 'DATA DIPERBARUI';
  const updatedAt = lastUpdated ? lastUpdated.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';

  return (
    <main className="command-center-theme min-h-screen w-full overflow-x-hidden bg-[#0B1120] text-[#F8FAFC]">
      <div className="mx-auto flex min-h-screen w-full max-w-[2400px] flex-col">
        <header className="relative overflow-hidden bg-[#0F172A] px-4 py-4 text-white sm:px-6 2xl:px-10 2xl:py-5">
          <div className="pointer-events-none absolute -right-20 -top-32 h-72 w-72 rounded-full border-[36px] border-white/[.035]" />
          <div className="pointer-events-none absolute -bottom-36 right-[22%] h-64 w-64 rounded-full border-[30px] border-[#F4B400]/10" />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#162033]/10 sm:h-14 sm:w-14">
                <Building2 className="h-6 w-6 text-[#F4B400] sm:h-7 sm:w-7" />
              </div>
              <div className="min-w-0">
                <p className="text-[9px] font-bold uppercase tracking-[.2em] text-blue-100/80 sm:text-[10px]">Dinas Pekerjaan Umum dan Penataan Ruang</p>
                <h1 className="mt-0.5 truncate text-lg font-extrabold tracking-[.04em] text-white sm:text-2xl 2xl:text-3xl">PUPR COMMAND CENTER</h1>
                <p className="mt-0.5 text-[10px] text-blue-100/75 sm:text-xs">Kabupaten Garut <span className="mx-1.5 text-white/30">|</span> GPS-CC Integrated Monitoring</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="hidden border-r border-white/15 pr-4 text-right sm:block">
                <p className="font-mono text-xl font-bold tabular-nums text-white 2xl:text-2xl">{clock.toLocaleTimeString('id-ID')}</p>
                <p className="text-[10px] text-blue-100/70">{dateText(clock)}</p>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#162033]/10 px-3 py-2 text-[9px] font-bold tracking-wide text-blue-50 sm:text-[10px]">
                <span className={`h-1.5 w-1.5 rounded-full ${loadState === 'error' ? 'bg-red-400' : loadState === 'loading' || loadState === 'partial' ? 'bg-amber-300' : 'bg-emerald-400'}`} />
                {statusLabel}
              </span>
              <button type="button" onClick={() => void loadData()} aria-label="Segarkan data" title="Segarkan data" className="rounded-lg border border-white/15 bg-[#162033]/10 p-2.5 text-white transition hover:bg-[#162033]/20"><RefreshCw className="h-4 w-4" /></button>
              <button type="button" onClick={() => void toggleFullscreen()} className="inline-flex items-center gap-2 rounded-lg bg-[#F4B400] px-3 py-2.5 text-xs font-bold text-[#0B1120] transition hover:bg-[#D9A300]">
                {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                <span className="hidden sm:inline">{fullscreen ? 'Keluar fullscreen' : 'Mode fullscreen'}</span>
              </button>
            </div>
          </div>
          <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[9px] text-blue-100/70 sm:text-[10px]">
            <span className="inline-flex items-center gap-1.5"><Activity className="h-3.5 w-3.5 text-[#F4B400]" /> MONITORING TERPADU PEMBANGUNAN & LAYANAN</span>
            <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" /> Pembaruan terakhir {updatedAt} WIB</span>
          </div>
        </header>

        <div className="border-b border-[#283548] bg-[#162033] px-4 py-3 sm:px-6 2xl:px-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="Menu utama Command Center" className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {screens.map((item, index) => (
                  <button key={item.id} type="button" onClick={() => { setRotation(false); setScreen(item.id); }}
                    aria-current={screen === item.id ? 'page' : undefined}
                    className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[10px] font-bold transition sm:px-3.5 sm:text-xs ${screen === item.id ? 'bg-[#1D3461] text-white shadow-sm' : 'text-[#94A3B8] hover:bg-[#283548] hover:text-white'}`}>
                    <span className={`flex h-5 w-5 items-center justify-center rounded-md text-[9px] ${screen === item.id ? 'bg-white/15 text-white' : 'bg-[#283548] text-[#94A3B8]'}`}>0{index + 1}</span>
                    {item.short}
                  </button>
                ))}
              </div>
              <span aria-hidden="true" className="mx-1 hidden h-7 w-px bg-[#3A4960] lg:block" />
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { href: '/command-center/pusat-pengaduan', label: 'Pusat Pengaduan & Chat' },
                  { href: '/command-center/pusat-infrastruktur', label: 'Pusat Infrastruktur' },
                  { href: '/command-center/operasional-server', label: 'Operasional Server' },
                  { href: '/command-center/pusat-cctv', label: 'Pusat CCTV' },
                ].map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined}
                      className={`rounded-lg border px-3 py-2 text-[10px] font-semibold transition sm:text-[11px] ${active ? 'border-[#F5B800]/60 bg-[#F5B800]/10 text-[#F5B800]' : 'border-transparent text-[#94A3B8] hover:border-[#3A4960] hover:bg-[#1E293B] hover:text-white'}`}>
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </nav>
            <div className="flex shrink-0 items-center gap-2">
              <span className="hidden font-mono text-[10px] text-[#94A3B8] sm:inline">{String(activeIndex + 1).padStart(2, '0')} / 03</span>
              <button type="button" onClick={() => setRotation((value) => !value)} aria-label={rotation ? 'Jeda rotasi layar' : 'Mulai rotasi layar'} className="inline-flex items-center gap-1.5 rounded-lg border border-[#3A4960] px-3 py-2 text-[10px] font-bold text-[#F8FAFC] transition hover:bg-[#1E293B] sm:text-xs">
                {rotation ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}{rotation ? 'Jeda rotasi' : 'Putar otomatis'}
              </button>
              <button type="button" onClick={() => goTo(-1)} aria-label="Layar sebelumnya" title="Layar sebelumnya" className="rounded-lg border border-[#3A4960] p-2 text-[#94A3B8] hover:bg-[#1E293B] hover:text-white"><ArrowLeft className="h-3.5 w-3.5" /></button>
              <button type="button" onClick={() => goTo(1)} aria-label="Layar berikutnya" title="Layar berikutnya" className="rounded-lg border border-[#3A4960] p-2 text-[#94A3B8] hover:bg-[#1E293B] hover:text-white"><ArrowRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        </div>
        <div className="flex-1 px-4 py-5 sm:px-6 sm:py-6 2xl:px-10 2xl:py-8">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[9px] font-extrabold uppercase tracking-[.2em] text-[#F5B800] sm:text-[10px]">Pusat kendali · {String(activeIndex + 1).padStart(2, '0')}</p>
              <h2 className="mt-1 text-xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-2xl 2xl:text-3xl">{activeScreen.title}</h2>
              <p className="mt-1 max-w-3xl text-xs text-[#94A3B8] sm:text-sm">{activeScreen.subtitle}</p>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-[#283548] bg-[#162033] px-3 py-2 text-[10px] text-[#94A3B8]">
              <span className="h-2 w-2 rounded-full bg-[#2E7D32]" /> Siklus data 30 detik
            </div>
          </div>

          {error && <div role="status" className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-900"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}

          {screen === 'executive' && (
            <div className="space-y-4 2xl:space-y-5">
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 2xl:gap-5">
                <MetricCard label="Total pengaduan" value={fmt(stats?.total)} helper="Tiket terdaftar pada sistem" tone="blue" icon={<MessageCircle className="h-5 w-5" />} />
                <MetricCard label="Menunggu verifikasi" value={fmt(stats?.pending)} helper="Memerlukan tindak lanjut" tone="gold" icon={<Clock3 className="h-5 w-5" />} />
                <MetricCard label="Sedang diproses" value={fmt(stats?.diproses)} helper="Dalam penanganan bidang" tone="blue" icon={<Activity className="h-5 w-5" />} />
                <MetricCard label="Selesai ditangani" value={fmt(stats?.selesai)} helper="Status selesai pada tiket" tone="green" icon={<CheckCircle2 className="h-5 w-5" />} />
              </div>
              <div className="grid gap-4 xl:grid-cols-5 2xl:gap-5">
                <Panel title="Status penanganan pengaduan" description="Komposisi tiket berdasarkan status dan prioritas yang tercatat." className="xl:col-span-3">
                  <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_190px] md:items-center">
                    <div className="space-y-4">
                      <ProgressRow label="Menunggu verifikasi" value={stats?.pending || 0} total={stats?.total || 0} color={C.gold} />
                      <ProgressRow label="Sedang diproses" value={stats?.diproses || 0} total={stats?.total || 0} color={C.blue} />
                      <ProgressRow label="Selesai" value={stats?.selesai || 0} total={stats?.total || 0} color={C.green} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3"><p className="text-[9px] font-bold uppercase tracking-wide text-red-600">Prioritas kritis</p><p className="mt-1 text-2xl font-extrabold text-[#F8FAFC]">{fmt(stats?.kritis)}</p></div>
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3"><p className="text-[9px] font-bold uppercase tracking-wide text-amber-700">Prioritas tinggi</p><p className="mt-1 text-2xl font-extrabold text-[#F8FAFC]">{fmt(stats?.tinggi)}</p></div>
                      <div className="col-span-2 rounded-xl bg-[#1E293B] p-3"><p className="text-[9px] font-bold uppercase tracking-wide text-[#94A3B8]">Prioritas normal</p><p className="mt-1 text-xl font-extrabold text-[#F8FAFC]">{fmt(stats?.normal)}</p></div>
                    </div>
                  </div>
                </Panel>
                <Panel title="Pengaduan terbaru" description="Lima tiket terbaru dari endpoint pengaduan." className="xl:col-span-2">
                  <div className="divide-y divide-[#283548]">
                    {complaints.slice(0, 5).map((item, index) => (
                      <div key={item.id || item.nomorTiket || index} className="py-2.5 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2"><span className="font-mono text-[10px] font-bold text-[#F5B800]">{item.nomorTiket || 'Tiket'}</span><span className="text-[9px] text-[#64748B]">{clockText(item.createdAt)}</span></div>
                        <p className="mt-1 line-clamp-1 text-xs font-semibold text-[#F8FAFC]">{item.judul || 'Pengaduan masyarakat'}</p>
                        <p className="mt-1 truncate text-[10px] text-[#94A3B8]">{item.lokasi || item.kecamatan || 'Lokasi belum tersedia'} <span className="mx-1 text-slate-300">·</span>{item.status || 'Status belum tersedia'}</p>
                      </div>
                    ))}
                    {!complaints.length && <p className="py-8 text-center text-xs text-[#64748B]">Belum ada data pengaduan.</p>}
                  </div>
                </Panel>
              </div>
              <div className="grid gap-4 md:grid-cols-2 2xl:gap-5">
                <Panel title="Isu prioritas pimpinan" description="Jumlah tiket berdasarkan tingkat prioritas yang tersedia.">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-center gap-3 rounded-xl border border-red-100 bg-red-500/10/70 p-4"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#162033] text-red-600"><AlertTriangle className="h-5 w-5" /></span><div><p className="text-[9px] font-bold uppercase tracking-wide text-red-300">Kritis</p><p className="text-2xl font-extrabold text-[#F8FAFC]">{fmt(stats?.kritis)}</p></div></div>
                    <div className="flex items-center gap-3 rounded-xl border border-amber-100 bg-amber-500/10/70 p-4"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#162033] text-amber-700"><AlertCircle className="h-5 w-5" /></span><div><p className="text-[9px] font-bold uppercase tracking-wide text-amber-300">Tinggi</p><p className="text-2xl font-extrabold text-[#F8FAFC]">{fmt(stats?.tinggi)}</p></div></div>
                  </div>
                </Panel>
                <Panel title="Progres proyek infrastruktur" description="Integrasi data kegiatan dan realisasi fisik/keuangan.">
                  <div className="flex min-h-[104px] items-center gap-3 rounded-xl border border-dashed border-amber-500/30 bg-amber-500/10/60 p-4">
                    <Database className="h-7 w-7 shrink-0 text-amber-700" />
                    <div><p className="text-xs font-bold text-[#F8FAFC]">Sumber data proyek belum terhubung</p><p className="mt-1 text-[10px] leading-relaxed text-[#94A3B8]">Belum ditemukan endpoint atau tabel proyek tervalidasi. Progres fisik dan keuangan tidak ditampilkan sampai sumber resmi tersedia.</p></div>
                  </div>
                </Panel>
              </div>
            </div>
          )}

          {screen === 'infrastructure' && (
            <div className="grid gap-4 xl:grid-cols-5 2xl:gap-5">
              <Panel title="Peta infrastruktur Kabupaten Garut" description="Peta tematik jalan, jembatan, irigasi, dan lokasi pengaduan." className="xl:col-span-3">
                <EmptyState icon={<MapPinned className="h-7 w-7" />} title="Peta GIS menunggu integrasi data spasial" description="Halaman GIS pada repository masih berupa placeholder dan data tiket belum menyediakan koordinat lintang/bujur yang tervalidasi. Tidak ada titik lokasi perkiraan atau data geometri yang dibuat-buat." tag="MENUNGGU SUMBER DATA SPASIAL RESMI" />
              </Panel>
              <div className="space-y-4 xl:col-span-2">
                <Panel title="Sebaran laporan per wilayah" description="Dikelompokkan dari kecamatan atau lokasi yang tertulis pada tiket.">
                  <div className="space-y-3">
                    {locations.map(([name, count]) => (
                      <div key={name} className="flex items-center justify-between gap-3 border-b border-[#283548] pb-2 last:border-0 last:pb-0">
                        <span className="min-w-0 truncate text-xs text-[#94A3B8]">{name}</span><span className="rounded-lg bg-sky-500/10 px-2.5 py-1 font-mono text-xs font-bold text-[#F5B800]">{count}</span>
                      </div>
                    ))}
                    {!locations.length && <p className="text-xs text-[#64748B]">Belum ada informasi lokasi pada laporan terbaru.</p>}
                  </div>
                </Panel>
                <Panel title="Kategori laporan" description="Distribusi kategori pada sampel laporan terbaru.">
                  <div className="space-y-3">
                    {categoryCounts.map(([name, count]) => (
                      <div key={name} className="flex items-center justify-between gap-3"><span className="truncate text-xs text-[#94A3B8]">{name}</span><span className="font-mono text-xs font-bold text-[#F8FAFC]">{count}</span></div>
                    ))}
                    {!categoryCounts.length && <p className="text-xs text-[#64748B]">Belum ada kategori laporan.</p>}
                  </div>
                </Panel>
                <Panel title="Kesiapan data geospasial" description="Daftar kebutuhan sebelum peta operasional dapat diaktifkan.">
                  <div className="space-y-2.5 text-[11px] text-[#94A3B8]">
                    {['Koordinat laporan tervalidasi', 'Batas administrasi kecamatan/desa', 'Layer jalan, jembatan, dan irigasi', 'Geometri dan progres lokasi proyek'].map((item) => <div key={item} className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-amber-500/100" />{item}</div>)}
                  </div>
                </Panel>
              </div>
            </div>
          )}

          {screen === 'operations' && (
            <div className="grid gap-4 xl:grid-cols-5 2xl:gap-5">
              <div className="space-y-4 xl:col-span-3">
                <Panel title="Kesehatan sistem dan konektivitas" description="Status yang dikembalikan endpoint monitoring GPS-CC.">
                  <div className="divide-y divide-slate-100">
                    <div className="flex items-center justify-between gap-3 py-3 first:pt-0">
                      <div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-[#F5B800]"><Server className="h-4 w-4" /></span><div className="min-w-0"><p className="text-xs font-bold text-[#F8FAFC]">GPS-CC Web Application</p><p className="mt-0.5 truncate text-[10px] text-[#94A3B8]">{monitor?.web ? `Uptime ${Math.floor((monitor.web.uptimeSeconds || 0) / 3600)} jam · RSS ${monitor.web.rssMb ?? '—'} MB` : monitorError || 'Menunggu respons endpoint monitoring'}</p></div></div>
                      <StatePill state={webOnline} />
                    </div>
                    <div className="flex items-center justify-between gap-3 py-3">
                      <div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-[#10B981]"><MessageCircle className="h-4 w-4" /></span><div className="min-w-0"><p className="text-xs font-bold text-[#F8FAFC]">WhatsApp Gateway Baileys</p><p className="mt-0.5 truncate text-[10px] text-[#94A3B8]">{monitor?.baileys ? `Socket ${monitor.baileys.waConnectionState || 'unknown'} · Latensi ${monitor.baileys.latencyMs ?? '—'} ms` : 'Status gateway belum tersedia'}</p></div></div>
                      <StatePill state={waOnline} />
                    </div>
                    <div className="flex items-center justify-between gap-3 py-3">
                      <div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#283548] text-[#94A3B8]"><Activity className="h-4 w-4" /></span><div><p className="text-xs font-bold text-[#F8FAFC]">PURI AI / AI Orchestrator</p><p className="mt-0.5 text-[10px] text-[#94A3B8]">Endpoint health khusus belum tersedia.</p></div></div>
                      <StatePill state={undefined} />
                    </div>
                    <div className="flex items-center justify-between gap-3 py-3 last:pb-0">
                      <div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#283548] text-[#94A3B8]"><Layers3 className="h-4 w-4" /></span><div><p className="text-xs font-bold text-[#F8FAFC]">GIS / Data Spasial</p><p className="mt-0.5 text-[10px] text-[#94A3B8]">Sumber GIS tervalidasi belum teridentifikasi.</p></div></div>
                      <StatePill state={undefined} />
                    </div>
                  </div>
                </Panel>
                <Panel title="Portofolio layanan publik PUPR" description="Tiket yang cocok dengan kategori layanan pada 12 pengaduan terbaru; bukan volume permohonan layanan.">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {['KRK', 'PKKPR', 'Peil Banjir', 'Irigasi', 'RUMIJA', 'Siteplan', 'PBG', 'SLF'].map((service) => {
                      const count = complaints.filter((item) => (item.kategori || '').toLowerCase().includes(service.toLowerCase())).length;
                      return <div key={service} className="rounded-xl border border-[#283548] bg-[#1E293B] p-3"><p className="text-[10px] font-bold text-[#94A3B8]">{service}</p><p className="mt-1 text-2xl font-extrabold text-[#F8FAFC]">{fmt(count)}</p><p className="text-[9px] text-[#64748B]">Tiket sampel</p></div>;
                    })}
                  </div>
                  <p className="mt-3 border-t border-[#283548] pt-3 text-[10px] leading-relaxed text-[#64748B]">Data permohonan, waktu layanan, SLA, dan status berkas per layanan memerlukan endpoint layanan masing-masing.</p>
                </Panel>
              </div>
              <div className="space-y-4 xl:col-span-2">
                <Panel title="Ringkasan konektivitas" description="Komponen yang saat ini memiliki status terukur.">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-sky-500/30 bg-sky-500/10/70 p-4"><Wifi className="h-5 w-5 text-[#F5B800]" /><p className="mt-3 text-2xl font-extrabold text-[#F8FAFC]">{webOnline === undefined ? '—' : webOnline ? 'AKTIF' : 'OFFLINE'}</p><p className="text-[10px] text-[#94A3B8]">Web GPS-CC</p></div>
                    <div className="rounded-xl border border-green-100 bg-emerald-500/10/70 p-4"><MessageCircle className="h-5 w-5 text-[#10B981]" /><p className="mt-3 text-2xl font-extrabold text-[#F8FAFC]">{waOnline === undefined ? '—' : waOnline ? 'AKTIF' : 'OFFLINE'}</p><p className="text-[10px] text-[#94A3B8]">WhatsApp Gateway</p></div>
                  </div>
                  <div className="mt-3 flex items-center justify-between rounded-lg bg-[#1E293B] px-3 py-2.5"><span className="text-[10px] text-[#94A3B8]">Komponen terpantau aktif</span><strong className="text-xs text-[#F8FAFC]">{connectedCount} / 2</strong></div>
                  {monitorError && <p className="mt-3 rounded-lg border border-red-100 bg-red-500/10 p-3 text-[10px] text-red-300">{monitorError}</p>}
                </Panel>
                <Panel title="Sumber dan tata kelola data" description="Transparansi asal data dan batas cakupan dashboard.">
                  <div className="space-y-3 text-[11px]">
                    <div className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" /><span className="text-[#94A3B8]">Pengaduan: endpoint GPS-CC <code className="rounded bg-[#283548] px-1">/api/pengaduan</code>.</span></div>
                    <div className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" /><span className="text-[#94A3B8]">Monitoring: <code className="rounded bg-[#283548] px-1">/api/monitoring/status</code>.</span></div>
                    <div className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" /><span className="text-[#94A3B8]">Proyek, GIS, PURI AI, dan SLA menunggu integrasi sumber resmi.</span></div>
                  </div>
                  <div className="mt-4 flex items-center gap-2 border-t border-[#283548] pt-3 text-[10px] text-[#64748B]"><ShieldCheck className="h-3.5 w-3.5" /> Data ditampilkan sesuai sumber yang tersedia.</div>
                </Panel>
              </div>
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#283548] bg-[#162033] px-4 py-3 text-[9px] text-[#64748B] sm:px-6 sm:text-[10px] 2xl:px-10">
          <span className="font-semibold tracking-wide text-[#94A3B8]">GPS-CC <span className="mx-1 text-slate-300">/</span> DINAS PUPR KABUPATEN GARUT</span>
          <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-[#2E7D32]" />{rotation ? 'Rotasi otomatis aktif' : 'Rotasi otomatis dijeda'} <span className="text-slate-300">·</span> Refresh 30 detik</span>
        </footer>
      </div>
    </main>
  );
}
