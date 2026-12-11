'use client';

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
type ComplaintPayload = { success?: boolean; stats?: ComplaintStats; data?: Complaint[]; error?: string };
type MonitorPayload = {
  bothOnline?: boolean;
  web?: { online?: boolean; uptimeSeconds?: number; rssMb?: number; checkedAt?: string };
  baileys?: { online?: boolean; latencyMs?: number; waConnectionState?: string; error?: string | null };
};
type LoadState = 'loading' | 'ready' | 'partial' | 'error';

const C = {
  blue: '#0F4C81', navy: '#0B3A63', green: '#2E7D32', gold: '#F4B400',
  red: '#DC2626', ink: '#13263A', muted: '#64748B', line: '#E2E8F0',
  canvas: '#F3F6FA',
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
    <section className={`min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,.035)] sm:p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold tracking-tight text-[#13263A] sm:text-base">{title}</h2>
          {description && <p className="mt-1 text-[11px] leading-relaxed text-slate-500 sm:text-xs">{description}</p>}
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
    blue: { stripe: 'bg-[#0F4C81]', icon: 'bg-blue-50 text-[#0F4C81]', tag: 'text-[#0F4C81]' },
    green: { stripe: 'bg-[#2E7D32]', icon: 'bg-green-50 text-[#2E7D32]', tag: 'text-[#2E7D32]' },
    gold: { stripe: 'bg-[#E2A900]', icon: 'bg-amber-50 text-amber-700', tag: 'text-amber-700' },
    red: { stripe: 'bg-[#DC2626]', icon: 'bg-red-50 text-red-600', tag: 'text-red-600' },
  }[tone];
  return (
    <article className="relative min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,.035)] sm:p-5">
      <span className={`absolute inset-y-0 left-0 w-1 ${toneMap.stripe}`} />
      <div className="flex items-start justify-between gap-3 pl-1">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[.13em] text-slate-500 sm:text-[11px]">{label}</p>
          <p className="mt-2 text-3xl font-extrabold leading-none tracking-tight text-[#13263A] sm:text-4xl 2xl:text-5xl">{value}</p>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-500 sm:text-xs">{helper}</p>
        </div>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${toneMap.icon}`}>{icon}</span>
      </div>
    </article>
  );
}

function StatePill({ state, label }: { state: boolean | undefined; label?: string }) {
  const cls = state === undefined
    ? 'border-slate-200 bg-slate-50 text-slate-500'
    : state
      ? 'border-green-200 bg-green-50 text-green-700'
      : 'border-red-200 bg-red-50 text-red-700';
  return <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-bold tracking-wide sm:text-[10px] ${cls}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${state === undefined ? 'bg-slate-400' : state ? 'bg-green-600' : 'bg-red-500'}`} />
    {label || (state === undefined ? 'BELUM DIKETAHUI' : state ? 'ONLINE' : 'OFFLINE')}
  </span>;
}

function ProgressRow({ label, value, total, color }: { label: string; value: number; total: number; color: string }) {
  const width = total > 0 ? Math.min(100, (value / total) * 100) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="text-slate-600">{label}</span>
        <strong className="font-mono text-[#13263A]">{fmt(value)}</strong>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full transition-all" style={{ width: `${width}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

function EmptyState({ icon, title, description, tag }: { icon: React.ReactNode; title: string; description: string; tag?: string }) {
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/80 px-5 py-8 text-center sm:min-h-[340px]">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-[#0F4C81]">{icon}</div>
      <h3 className="text-sm font-bold text-[#13263A] sm:text-base">{title}</h3>
      <p className="mt-2 max-w-lg text-xs leading-relaxed text-slate-500">{description}</p>
      {tag && <span className="mt-4 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[9px] font-bold tracking-wide text-amber-800">{tag}</span>}
    </div>
  );
}

export default function CommandCenterDashboard() {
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
      fetch('/api/pengaduan?limit=12', { cache: 'no-store' }),
      fetch('/api/monitoring/status', { cache: 'no-store' }),
    ]);
    let gotAnyData = false;
    const errors: string[] = [];
    if (complaintResult.status === 'fulfilled' && complaintResult.value.ok) {
      try {
        const payload = await complaintResult.value.json() as ComplaintPayload;
        if (payload.success && payload.stats) {
          setStats(payload.stats);
          setComplaints(Array.isArray(payload.data) ? payload.data : []);
          gotAnyData = true;
        } else errors.push(payload.error || 'Data pengaduan tidak dapat dibaca.');
      } catch { errors.push('Respons data pengaduan tidak valid.'); }
    } else errors.push('Endpoint pengaduan tidak dapat dijangkau.');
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
    void loadData();
    const dataTimer = window.setInterval(() => void loadData(), 30000);
    const clockTimer = window.setInterval(() => setClock(new Date()), 1000);
    return () => { window.clearInterval(dataTimer); window.clearInterval(clockTimer); };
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
    <main className="min-h-screen w-full overflow-x-hidden bg-[#F3F6FA] text-[#13263A]">
      <div className="mx-auto flex min-h-screen w-full max-w-[2400px] flex-col">
        <header className="relative overflow-hidden bg-[#0B3A63] px-4 py-4 text-white sm:px-6 2xl:px-10 2xl:py-5">
          <div className="pointer-events-none absolute -right-20 -top-32 h-72 w-72 rounded-full border-[36px] border-white/[.035]" />
          <div className="pointer-events-none absolute -bottom-36 right-[22%] h-64 w-64 rounded-full border-[30px] border-[#F4B400]/10" />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 sm:h-14 sm:w-14">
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
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-2 text-[9px] font-bold tracking-wide text-blue-50 sm:text-[10px]">
                <span className={`h-1.5 w-1.5 rounded-full ${loadState === 'error' ? 'bg-red-400' : loadState === 'loading' || loadState === 'partial' ? 'bg-amber-300' : 'bg-emerald-400'}`} />
                {statusLabel}
              </span>
              <button type="button" onClick={() => void loadData()} aria-label="Segarkan data" title="Segarkan data" className="rounded-lg border border-white/15 bg-white/10 p-2.5 text-white transition hover:bg-white/20"><RefreshCw className="h-4 w-4" /></button>
              <button type="button" onClick={() => void toggleFullscreen()} className="inline-flex items-center gap-2 rounded-lg bg-[#F4B400] px-3 py-2.5 text-xs font-bold text-[#13263A] transition hover:bg-amber-300">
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

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6 2xl:px-10">
          <nav aria-label="Navigasi layar Command Center" className="flex min-w-0 flex-1 flex-wrap gap-1.5">
            {screens.map((item, index) => (
              <button key={item.id} type="button" onClick={() => { setRotation(false); setScreen(item.id); }}
                aria-current={screen === item.id ? 'page' : undefined}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[10px] font-bold transition sm:px-4 sm:text-xs ${screen === item.id ? 'bg-[#0F4C81] text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100 hover:text-[#0B3A63]'}`}>
                <span className={`flex h-5 w-5 items-center justify-center rounded-md text-[9px] ${screen === item.id ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-500'}`}>0{index + 1}</span>
                {item.short}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <span className="hidden font-mono text-[10px] text-slate-400 sm:inline">{String(activeIndex + 1).padStart(2, '0')} / 03</span>
            <button type="button" onClick={() => setRotation((value) => !value)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-[10px] font-bold text-slate-600 transition hover:bg-slate-50 sm:text-xs">
              {rotation ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}{rotation ? 'Jeda rotasi' : 'Putar otomatis'}
            </button>
            <button type="button" onClick={() => goTo(-1)} aria-label="Layar sebelumnya" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"><ArrowLeft className="h-3.5 w-3.5" /></button>
            <button type="button" onClick={() => goTo(1)} aria-label="Layar berikutnya" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"><ArrowRight className="h-3.5 w-3.5" /></button>
          </div>
        </div>

        <div className="flex-1 px-4 py-5 sm:px-6 sm:py-6 2xl:px-10 2xl:py-8">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[9px] font-extrabold uppercase tracking-[.2em] text-[#0F4C81] sm:text-[10px]">Pusat kendali · {String(activeIndex + 1).padStart(2, '0')}</p>
              <h2 className="mt-1 text-xl font-extrabold tracking-tight text-[#13263A] sm:text-2xl 2xl:text-3xl">{activeScreen.title}</h2>
              <p className="mt-1 max-w-3xl text-xs text-slate-500 sm:text-sm">{activeScreen.subtitle}</p>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10px] text-slate-500">
              <span className="h-2 w-2 rounded-full bg-[#2E7D32]" /> Siklus data 30 detik
            </div>
          </div>

          {error && <div role="status" className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}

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
                      <div className="rounded-xl border border-red-100 bg-red-50 p-3"><p className="text-[9px] font-bold uppercase tracking-wide text-red-600">Prioritas kritis</p><p className="mt-1 text-2xl font-extrabold text-[#13263A]">{fmt(stats?.kritis)}</p></div>
                      <div className="rounded-xl border border-amber-100 bg-amber-50 p-3"><p className="text-[9px] font-bold uppercase tracking-wide text-amber-700">Prioritas tinggi</p><p className="mt-1 text-2xl font-extrabold text-[#13263A]">{fmt(stats?.tinggi)}</p></div>
                      <div className="col-span-2 rounded-xl bg-slate-50 p-3"><p className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Prioritas normal</p><p className="mt-1 text-xl font-extrabold text-[#13263A]">{fmt(stats?.normal)}</p></div>
                    </div>
                  </div>
                </Panel>
                <Panel title="Pengaduan terbaru" description="Lima tiket terbaru dari endpoint pengaduan." className="xl:col-span-2">
                  <div className="divide-y divide-slate-100">
                    {complaints.slice(0, 5).map((item, index) => (
                      <div key={item.id || item.nomorTiket || index} className="py-2.5 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2"><span className="font-mono text-[10px] font-bold text-[#0F4C81]">{item.nomorTiket || 'Tiket'}</span><span className="text-[9px] text-slate-400">{clockText(item.createdAt)}</span></div>
                        <p className="mt-1 line-clamp-1 text-xs font-semibold text-[#13263A]">{item.judul || 'Pengaduan masyarakat'}</p>
                        <p className="mt-1 truncate text-[10px] text-slate-500">{item.lokasi || item.kecamatan || 'Lokasi belum tersedia'} <span className="mx-1 text-slate-300">·</span>{item.status || 'Status belum tersedia'}</p>
                      </div>
                    ))}
                    {!complaints.length && <p className="py-8 text-center text-xs text-slate-400">Belum ada data pengaduan.</p>}
                  </div>
                </Panel>
              </div>
              <div className="grid gap-4 md:grid-cols-2 2xl:gap-5">
                <Panel title="Isu prioritas pimpinan" description="Jumlah tiket berdasarkan tingkat prioritas yang tersedia.">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-center gap-3 rounded-xl border border-red-100 bg-red-50/70 p-4"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-red-600"><AlertTriangle className="h-5 w-5" /></span><div><p className="text-[9px] font-bold uppercase tracking-wide text-red-700">Kritis</p><p className="text-2xl font-extrabold text-[#13263A]">{fmt(stats?.kritis)}</p></div></div>
                    <div className="flex items-center gap-3 rounded-xl border border-amber-100 bg-amber-50/70 p-4"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-amber-700"><AlertCircle className="h-5 w-5" /></span><div><p className="text-[9px] font-bold uppercase tracking-wide text-amber-800">Tinggi</p><p className="text-2xl font-extrabold text-[#13263A]">{fmt(stats?.tinggi)}</p></div></div>
                  </div>
                </Panel>
                <Panel title="Progres proyek infrastruktur" description="Integrasi data kegiatan dan realisasi fisik/keuangan.">
                  <div className="flex min-h-[104px] items-center gap-3 rounded-xl border border-dashed border-amber-200 bg-amber-50/60 p-4">
                    <Database className="h-7 w-7 shrink-0 text-amber-700" />
                    <div><p className="text-xs font-bold text-[#13263A]">Sumber data proyek belum terhubung</p><p className="mt-1 text-[10px] leading-relaxed text-slate-500">Belum ditemukan endpoint atau tabel proyek tervalidasi. Progres fisik dan keuangan tidak ditampilkan sampai sumber resmi tersedia.</p></div>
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
                      <div key={name} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 last:border-0 last:pb-0">
                        <span className="min-w-0 truncate text-xs text-slate-600">{name}</span><span className="rounded-lg bg-blue-50 px-2.5 py-1 font-mono text-xs font-bold text-[#0F4C81]">{count}</span>
                      </div>
                    ))}
                    {!locations.length && <p className="text-xs text-slate-400">Belum ada informasi lokasi pada laporan terbaru.</p>}
                  </div>
                </Panel>
                <Panel title="Kategori laporan" description="Distribusi kategori pada sampel laporan terbaru.">
                  <div className="space-y-3">
                    {categoryCounts.map(([name, count]) => (
                      <div key={name} className="flex items-center justify-between gap-3"><span className="truncate text-xs text-slate-600">{name}</span><span className="font-mono text-xs font-bold text-[#13263A]">{count}</span></div>
                    ))}
                    {!categoryCounts.length && <p className="text-xs text-slate-400">Belum ada kategori laporan.</p>}
                  </div>
                </Panel>
                <Panel title="Kesiapan data geospasial" description="Daftar kebutuhan sebelum peta operasional dapat diaktifkan.">
                  <div className="space-y-2.5 text-[11px] text-slate-600">
                    {['Koordinat laporan tervalidasi', 'Batas administrasi kecamatan/desa', 'Layer jalan, jembatan, dan irigasi', 'Geometri dan progres lokasi proyek'].map((item) => <div key={item} className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />{item}</div>)}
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
                      <div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#0F4C81]"><Server className="h-4 w-4" /></span><div className="min-w-0"><p className="text-xs font-bold text-[#13263A]">GPS-CC Web Application</p><p className="mt-0.5 truncate text-[10px] text-slate-500">{monitor?.web ? `Uptime ${Math.floor((monitor.web.uptimeSeconds || 0) / 3600)} jam · RSS ${monitor.web.rssMb ?? '—'} MB` : monitorError || 'Menunggu respons endpoint monitoring'}</p></div></div>
                      <StatePill state={webOnline} />
                    </div>
                    <div className="flex items-center justify-between gap-3 py-3">
                      <div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-green-50 text-[#2E7D32]"><MessageCircle className="h-4 w-4" /></span><div className="min-w-0"><p className="text-xs font-bold text-[#13263A]">WhatsApp Gateway Baileys</p><p className="mt-0.5 truncate text-[10px] text-slate-500">{monitor?.baileys ? `Socket ${monitor.baileys.waConnectionState || 'unknown'} · Latensi ${monitor.baileys.latencyMs ?? '—'} ms` : 'Status gateway belum tersedia'}</p></div></div>
                      <StatePill state={waOnline} />
                    </div>
                    <div className="flex items-center justify-between gap-3 py-3">
                      <div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><Activity className="h-4 w-4" /></span><div><p className="text-xs font-bold text-[#13263A]">PURI AI / AI Orchestrator</p><p className="mt-0.5 text-[10px] text-slate-500">Endpoint health khusus belum tersedia.</p></div></div>
                      <StatePill state={undefined} />
                    </div>
                    <div className="flex items-center justify-between gap-3 py-3 last:pb-0">
                      <div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><Layers3 className="h-4 w-4" /></span><div><p className="text-xs font-bold text-[#13263A]">GIS / Data Spasial</p><p className="mt-0.5 text-[10px] text-slate-500">Sumber GIS tervalidasi belum teridentifikasi.</p></div></div>
                      <StatePill state={undefined} />
                    </div>
                  </div>
                </Panel>
                <Panel title="Portofolio layanan publik PUPR" description="Tiket yang cocok dengan kategori layanan pada 12 pengaduan terbaru; bukan volume permohonan layanan.">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {['KRK', 'PKKPR', 'Peil Banjir', 'Irigasi', 'RUMIJA', 'Siteplan', 'PBG', 'SLF'].map((service) => {
                      const count = complaints.filter((item) => (item.kategori || '').toLowerCase().includes(service.toLowerCase())).length;
                      return <div key={service} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"><p className="text-[10px] font-bold text-slate-600">{service}</p><p className="mt-1 text-2xl font-extrabold text-[#13263A]">{fmt(count)}</p><p className="text-[9px] text-slate-400">Tiket sampel</p></div>;
                    })}
                  </div>
                  <p className="mt-3 border-t border-slate-100 pt-3 text-[10px] leading-relaxed text-slate-400">Data permohonan, waktu layanan, SLA, dan status berkas per layanan memerlukan endpoint layanan masing-masing.</p>
                </Panel>
              </div>
              <div className="space-y-4 xl:col-span-2">
                <Panel title="Ringkasan konektivitas" description="Komponen yang saat ini memiliki status terukur.">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4"><Wifi className="h-5 w-5 text-[#0F4C81]" /><p className="mt-3 text-2xl font-extrabold text-[#13263A]">{webOnline === undefined ? '—' : webOnline ? 'AKTIF' : 'OFFLINE'}</p><p className="text-[10px] text-slate-500">Web GPS-CC</p></div>
                    <div className="rounded-xl border border-green-100 bg-green-50/70 p-4"><MessageCircle className="h-5 w-5 text-[#2E7D32]" /><p className="mt-3 text-2xl font-extrabold text-[#13263A]">{waOnline === undefined ? '—' : waOnline ? 'AKTIF' : 'OFFLINE'}</p><p className="text-[10px] text-slate-500">WhatsApp Gateway</p></div>
                  </div>
                  <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5"><span className="text-[10px] text-slate-500">Komponen terpantau aktif</span><strong className="text-xs text-[#13263A]">{connectedCount} / 2</strong></div>
                  {monitorError && <p className="mt-3 rounded-lg border border-red-100 bg-red-50 p-3 text-[10px] text-red-700">{monitorError}</p>}
                </Panel>
                <Panel title="Sumber dan tata kelola data" description="Transparansi asal data dan batas cakupan dashboard.">
                  <div className="space-y-3 text-[11px]">
                    <div className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" /><span className="text-slate-600">Pengaduan: endpoint GPS-CC <code className="rounded bg-slate-100 px-1">/api/pengaduan</code>.</span></div>
                    <div className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" /><span className="text-slate-600">Monitoring: <code className="rounded bg-slate-100 px-1">/api/monitoring/status</code>.</span></div>
                    <div className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" /><span className="text-slate-600">Proyek, GIS, PURI AI, dan SLA menunggu integrasi sumber resmi.</span></div>
                  </div>
                  <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-[10px] text-slate-400"><ShieldCheck className="h-3.5 w-3.5" /> Data ditampilkan sesuai sumber yang tersedia.</div>
                </Panel>
              </div>
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-3 text-[9px] text-slate-400 sm:px-6 sm:text-[10px] 2xl:px-10">
          <span className="font-semibold tracking-wide text-slate-500">GPS-CC <span className="mx-1 text-slate-300">/</span> DINAS PUPR KABUPATEN GARUT</span>
          <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-[#2E7D32]" />{rotation ? 'Rotasi otomatis aktif' : 'Rotasi otomatis dijeda'} <span className="text-slate-300">·</span> Refresh 30 detik</span>
        </footer>
      </div>
    </main>
  );
}
