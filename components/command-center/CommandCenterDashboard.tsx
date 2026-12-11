'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertTriangle, ArrowLeft, ArrowRight, Building2, CheckCircle2,
  Clock3, Expand, Gauge, Layers3, MapPinned, Maximize2, MessageCircle,
  Minimize2, Pause, Play, RefreshCw, Server, ShieldCheck, Signal, WifiOff,
} from 'lucide-react';

type ScreenId = 'executive' | 'infrastructure' | 'operations';
type Complaint = {
  id?: string;
  nomorTiket?: string;
  judul?: string;
  lokasi?: string;
  kecamatan?: string;
  kategori?: string;
  bidangLabel?: string;
  status?: string;
  prioritas?: string;
  createdAt?: string;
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
type LoadState = 'loading' | 'ready' | 'error';

const screens: { id: ScreenId; title: string; subtitle: string }[] = [
  { id: 'executive', title: 'Executive Overview', subtitle: 'Ringkasan kinerja, pengaduan, dan prioritas pimpinan' },
  { id: 'infrastructure', title: 'Infrastructure Monitoring', subtitle: 'Sebaran laporan dan kesiapan data spasial infrastruktur' },
  { id: 'operations', title: 'Operations & Service', subtitle: 'Kesehatan sistem, WhatsApp, dan layanan publik' },
];

const number = (value?: number) => new Intl.NumberFormat('id-ID').format(value ?? 0);
const time = (value?: string) => value ? new Date(value).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '—';

function Panel({ title, eyebrow, children, className = '' }: { title: string; eyebrow?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-2xl border border-white/10 bg-[#10243A]/90 p-4 shadow-[0_12px_36px_rgba(0,0,0,.18)] sm:p-5 ${className}`}>
      {eyebrow && <p className="mb-1 text-[10px] font-bold uppercase tracking-[.2em] text-cyan-300/75">{eyebrow}</p>}
      <h2 className="mb-4 text-sm font-bold tracking-wide text-slate-100 sm:text-base">{title}</h2>
      {children}
    </section>
  );
}

function Metric({ label, value, detail, tone = 'blue' }: { label: string; value: string; detail: string; tone?: 'blue' | 'green' | 'amber' | 'red' }) {
  const tones = {
    blue: 'border-sky-400/30 from-sky-500/15 to-sky-900/5 text-sky-300',
    green: 'border-emerald-400/30 from-emerald-500/15 to-emerald-900/5 text-emerald-300',
    amber: 'border-amber-400/30 from-amber-500/15 to-amber-900/5 text-amber-300',
    red: 'border-rose-400/30 from-rose-500/15 to-rose-900/5 text-rose-300',
  };
  return (
    <div className={`rounded-2xl border bg-gradient-to-br p-4 sm:p-5 ${tones[tone]}`}>
      <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-slate-400 sm:text-xs">{label}</p>
      <p className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl 2xl:text-5xl">{value}</p>
      <p className="mt-1 text-[10px] text-slate-400 sm:text-xs">{detail}</p>
    </div>
  );
}

function StatusLine({ label, online, detail }: { label: string; online: boolean | undefined; detail: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/5 py-3 last:border-0">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-100">{label}</p>
        <p className="mt-0.5 truncate text-xs text-slate-400">{detail}</p>
      </div>
      <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold ${online === undefined ? 'border-slate-500/30 bg-slate-500/10 text-slate-300' : online ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300' : 'border-rose-400/30 bg-rose-400/10 text-rose-300'}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${online === undefined ? 'bg-slate-400' : online ? 'bg-emerald-400' : 'bg-rose-400'}`} />
        {online === undefined ? 'BELUM DIKETAHUI' : online ? 'ONLINE' : 'OFFLINE'}
      </span>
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
    if (complaintResult.status === 'fulfilled' && complaintResult.value.ok) {
      const payload = await complaintResult.value.json() as ComplaintPayload;
      if (payload.success && payload.stats) {
        setStats(payload.stats);
        setComplaints(Array.isArray(payload.data) ? payload.data : []);
        gotAnyData = true;
      } else {
        setError(payload.error || 'Data pengaduan tidak dapat dibaca.');
      }
    } else {
      setError('Tidak dapat mengambil data pengaduan dari server.');
    }
    if (monitorResult.status === 'fulfilled' && monitorResult.value.ok) {
      const payload = await monitorResult.value.json() as { success?: boolean; data?: MonitorPayload; error?: string };
      if (payload.success && payload.data) {
        setMonitor(payload.data);
        setMonitorError(null);
        gotAnyData = true;
      } else {
        setMonitorError(payload.error || 'Status monitoring tidak tersedia.');
      }
    } else {
      setMonitorError('Endpoint monitoring tidak dapat dijangkau.');
    }
    setLoadState(gotAnyData ? 'ready' : 'error');
    setLastUpdated(new Date());
  }, []);

  useEffect(() => {
    void loadData();
    const dataTimer = window.setInterval(() => void loadData(), 30000);
    const clockTimer = window.setInterval(() => setClock(new Date()), 1000);
    return () => {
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
    } catch {
      setError('Browser menolak mode fullscreen. Coba izinkan fullscreen melalui tombol browser.');
    }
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

  const refreshLabel = lastUpdated ? time(lastUpdated.toISOString()) : '—';

  return (
    <div className="command-center min-h-screen w-full overflow-x-hidden bg-[#071525] text-slate-100">
      <div className="pointer-events-none fixed inset-0 opacity-30" aria-hidden="true" style={{ backgroundImage: 'radial-gradient(circle at 15% 0%, rgba(14,116,180,.22), transparent 32%), radial-gradient(circle at 90% 90%, rgba(14,165,132,.12), transparent 28%)' }} />
      <div className="relative mx-auto flex min-h-screen w-full max-w-[2400px] flex-col px-3 py-3 sm:px-5 sm:py-4 2xl:px-8 2xl:py-6">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4 2xl:mb-6 2xl:pb-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-300/20 bg-sky-400/10 text-sky-300 sm:h-13 sm:w-13">
              <Building2 className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[.22em] text-sky-300 sm:text-xs">Dinas Pekerjaan Umum dan Penataan Ruang</p>
              <h1 className="truncate text-lg font-extrabold tracking-tight text-white sm:text-2xl 2xl:text-3xl">PUPR COMMAND CENTER</h1>
              <p className="text-[10px] text-slate-400 sm:text-xs">Kabupaten Garut · GPS-CC Integrated Monitoring</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="hidden text-right sm:block">
              <p className="font-mono text-lg font-bold tabular-nums text-white 2xl:text-2xl">{clock.toLocaleTimeString('id-ID')}</p>
              <p className="text-[10px] text-slate-400">{clock.toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}</p>
            </div>
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-2 text-[10px] font-bold ${loadState === 'ready' ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300' : loadState === 'error' ? 'border-rose-400/25 bg-rose-400/10 text-rose-300' : 'border-amber-400/25 bg-amber-400/10 text-amber-200'}`}>
              <Signal className="h-3.5 w-3.5" /> {loadState === 'ready' ? 'DATA TERHUBUNG' : loadState === 'error' ? 'GANGGUAN DATA' : 'MENGHUBUNGKAN'}
            </span>
            <button type="button" onClick={() => void loadData()} aria-label="Segarkan data" className="rounded-lg border border-white/10 bg-white/5 p-2.5 text-slate-300 transition hover:bg-white/10 hover:text-white"><RefreshCw className="h-4 w-4" /></button>
            <button type="button" onClick={() => void toggleFullscreen()} className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-sky-400">
              {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              <span className="hidden sm:inline">{fullscreen ? 'Keluar Fullscreen' : 'Fullscreen'}</span>
            </button>
          </div>
        </header>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-cyan-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> {activeScreen.title}</div>
            <p className="mt-1 text-xs text-slate-400 sm:text-sm">{activeScreen.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="mr-1 font-mono text-xs text-slate-400">{String(activeIndex + 1).padStart(2, '0')} / 03</span>
            <button type="button" onClick={() => setRotation((value) => !value)} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold hover:bg-white/10">
              {rotation ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}{rotation ? 'Jeda rotasi' : 'Mulai rotasi'}
            </button>
            <button type="button" onClick={() => goTo(-1)} aria-label="Layar sebelumnya" className="rounded-lg border border-white/10 bg-white/5 p-2 hover:bg-white/10"><ArrowLeft className="h-4 w-4" /></button>
            <button type="button" onClick={() => goTo(1)} aria-label="Layar berikutnya" className="rounded-lg border border-white/10 bg-white/5 p-2 hover:bg-white/10"><ArrowRight className="h-4 w-4" /></button>
          </div>
        </div>

        {error && <div role="status" className="mb-3 rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-2 text-xs text-rose-200">{error}</div>}

        {screen === 'executive' && (
          <div className="flex-1 space-y-4 2xl:space-y-5">
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 2xl:gap-5">
              <Metric label="Total Pengaduan" value={number(stats?.total)} detail="Tiket terdaftar pada sistem" />
              <Metric label="Menunggu Verifikasi" value={number(stats?.pending)} detail="Memerlukan tindak lanjut" tone="amber" />
              <Metric label="Sedang Diproses" value={number(stats?.diproses)} detail="Dalam penanganan bidang" />
              <Metric label="Selesai Ditangani" value={number(stats?.selesai)} detail="Status selesai pada tiket" tone="green" />
            </div>
            <div className="grid flex-1 gap-4 xl:grid-cols-5 2xl:gap-5">
              <Panel title="Komposisi Status Pengaduan" eyebrow="Kinerja penanganan" className="xl:col-span-3">
                {[
                  { label: 'Menunggu verifikasi', value: stats?.pending || 0, color: 'bg-amber-400' },
                  { label: 'Sedang diproses', value: stats?.diproses || 0, color: 'bg-sky-400' },
                  { label: 'Selesai', value: stats?.selesai || 0, color: 'bg-emerald-400' },
                  { label: 'Prioritas kritis', value: stats?.kritis || 0, color: 'bg-rose-400' },
                  { label: 'Prioritas tinggi', value: stats?.tinggi || 0, color: 'bg-orange-400' },
                ].map((item) => (
                  <div key={item.label} className="mb-4 last:mb-0">
                    <div className="mb-1.5 flex justify-between text-xs"><span className="text-slate-300">{item.label}</span><strong className="font-mono text-white">{number(item.value)}</strong></div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/5"><div className={`h-full rounded-full ${item.color}`} style={{ width: `${stats?.total ? Math.min(100, item.value / stats.total * 100) : 0}%` }} /></div>
                  </div>
                ))}
              </Panel>
              <Panel title="Laporan Terbaru" eyebrow="Aktivitas pengaduan" className="xl:col-span-2">
                <div className="space-y-2">
                  {complaints.slice(0, 5).map((item, index) => (
                    <div key={item.id || item.nomorTiket || index} className="rounded-xl border border-white/5 bg-white/[.025] p-3">
                      <div className="flex items-center justify-between gap-2"><span className="font-mono text-[10px] text-cyan-300">{item.nomorTiket || 'Tiket'}</span><span className="text-[10px] text-slate-500">{time(item.createdAt)}</span></div>
                      <p className="mt-1 line-clamp-1 text-xs font-semibold text-slate-100">{item.judul || 'Pengaduan masyarakat'}</p>
                      <p className="mt-1 truncate text-[10px] text-slate-400">{item.lokasi || item.kecamatan || 'Lokasi belum tersedia'} · {item.status || '—'}</p>
                    </div>
                  ))}
                  {!complaints.length && <p className="py-8 text-center text-xs text-slate-500">Belum ada data pengaduan.</p>}
                </div>
              </Panel>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Panel title="Prioritas Perhatian" eyebrow="Eskalasi">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-rose-400/20 bg-rose-400/5 p-4"><p className="text-[10px] uppercase tracking-wider text-rose-200">Kritis</p><p className="mt-1 text-3xl font-extrabold text-white">{number(stats?.kritis)}</p></div>
                  <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4"><p className="text-[10px] uppercase tracking-wider text-amber-200">Tinggi</p><p className="mt-1 text-3xl font-extrabold text-white">{number(stats?.tinggi)}</p></div>
                </div>
              </Panel>
              <Panel title="Progres Proyek Infrastruktur" eyebrow="Data kegiatan">
                <div className="flex min-h-24 items-center gap-3 rounded-xl border border-dashed border-amber-300/25 bg-amber-300/[.04] p-4">
                  <Building2 className="h-7 w-7 shrink-0 text-amber-300" />
                  <div><p className="text-sm font-semibold text-slate-200">Sumber data proyek belum teridentifikasi</p><p className="mt-1 text-xs leading-relaxed text-slate-400">Repository saat ini belum menyediakan endpoint atau tabel proyek yang dapat dipakai untuk menghitung progres. Angka progres tidak ditampilkan agar tidak menyesatkan.</p></div>
                </div>
              </Panel>
            </div>
          </div>
        )}

        {screen === 'infrastructure' && (
          <div className="grid flex-1 gap-4 xl:grid-cols-5 2xl:gap-5">
            <Panel title="Peta Infrastruktur Kabupaten Garut" eyebrow="GIS & sebaran spasial" className="xl:col-span-3">
              <div className="flex min-h-[300px] flex-col items-center justify-center rounded-xl border border-dashed border-sky-300/20 bg-[#091A2B] p-6 text-center sm:min-h-[440px] 2xl:min-h-[620px]">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-sky-300/20 bg-sky-300/10 text-sky-300"><MapPinned className="h-8 w-8" /></div>
                <h3 className="text-base font-bold text-white">Peta GIS belum tersedia</h3>
                <p className="mt-2 max-w-lg text-xs leading-relaxed text-slate-400">Halaman GIS pada repository masih berupa placeholder dan data tiket belum menyediakan koordinat lintang/bujur yang tervalidasi. Peta tidak akan menempatkan titik perkiraan atau lokasi buatan.</p>
                <span className="mt-4 rounded-full border border-amber-300/20 bg-amber-300/10 px-3 py-1.5 text-[10px] font-bold text-amber-200">MENUNGGU SUMBER DATA SPASIAL</span>
              </div>
            </Panel>
            <div className="space-y-4 xl:col-span-2">
              <Panel title="Sebaran Laporan Berdasarkan Wilayah" eyebrow="Data lokasi tiket">
                <div className="space-y-3">
                  {locations.map(([name, count]) => (
                    <div key={name} className="flex items-center justify-between gap-3 border-b border-white/5 pb-2 last:border-0">
                      <span className="min-w-0 truncate text-xs text-slate-300">{name}</span><span className="rounded-lg bg-sky-400/10 px-2.5 py-1 font-mono text-xs font-bold text-sky-200">{count}</span>
                    </div>
                  ))}
                  {!locations.length && <p className="text-xs text-slate-500">Belum ada lokasi laporan.</p>}
                </div>
              </Panel>
              <Panel title="Kategori Laporan" eyebrow="Klasifikasi tiket">
                <div className="space-y-3">
                  {categoryCounts.map(([name, count]) => (
                    <div key={name} className="flex items-center justify-between gap-3"><span className="truncate text-xs text-slate-300">{name}</span><span className="font-mono text-xs font-bold text-white">{count}</span></div>
                  ))}
                  {!categoryCounts.length && <p className="text-xs text-slate-500">Belum ada kategori laporan.</p>}
                </div>
              </Panel>
              <div className="rounded-xl border border-white/10 bg-white/[.03] p-4">
                <p className="flex items-center gap-2 text-xs font-bold text-slate-200"><Layers3 className="h-4 w-4 text-sky-300" />Kelengkapan data spasial</p>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">Koordinat, layer jalan/jembatan/irigasi, batas administrasi, dan geometri proyek belum dapat diverifikasi dari sumber data yang ditemukan.</p>
              </div>
            </div>
          </div>
        )}

        {screen === 'operations' && (
          <div className="grid flex-1 gap-4 xl:grid-cols-5 2xl:gap-5">
            <div className="space-y-4 xl:col-span-3">
              <Panel title="Kesehatan Infrastruktur Sistem" eyebrow="System health">
                <StatusLine label="GPS-CC Web Application" online={monitor?.web?.online} detail={monitor?.web ? `Uptime ${Math.floor((monitor.web.uptimeSeconds || 0) / 3600)} jam · Memori RSS ${monitor.web.rssMb ?? '—'} MB` : monitorError || 'Menunggu respons endpoint monitoring'} />
                <StatusLine label="Gateway WhatsApp Baileys" online={monitor?.baileys?.online} detail={monitor?.baileys ? `Status socket: ${monitor.baileys.waConnectionState || 'unknown'} · Latensi ${monitor.baileys.latencyMs ?? '—'} ms` : 'Status gateway belum tersedia'} />
                <StatusLine label="PURI AI / AI Orchestrator" online={undefined} detail="Endpoint health khusus belum tersedia untuk ditampilkan." />
                <StatusLine label="GIS / Data Spasial" online={undefined} detail="Belum ada sumber GIS tervalidasi pada repository." />
              </Panel>
              <Panel title="Layanan Publik PUPR" eyebrow="KRK · PKKPR · Peil Banjir · Irigasi · RUMIJA · Siteplan · PBG · SLF">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {['KRK', 'PKKPR', 'Peil Banjir', 'Irigasi', 'RUMIJA', 'Siteplan', 'PBG', 'SLF'].map((service) => {
                    const count = complaints.filter((item) => (item.kategori || '').toLowerCase().includes(service.toLowerCase())).length;
                    return <div key={service} className="rounded-xl border border-white/5 bg-white/[.025] p-3"><p className="text-[10px] font-bold text-slate-300">{service}</p><p className="mt-1 text-2xl font-extrabold text-white">{number(count)}</p><p className="text-[9px] text-slate-500">Tiket pada sampel terbaru</p></div>;
                  })}
                </div>
                <p className="mt-3 text-[10px] leading-relaxed text-slate-500">Angka di atas menghitung tiket pengaduan yang cocok dengan nama kategori pada 12 laporan terbaru, bukan jumlah permohonan layanan atau capaian SLA.</p>
              </Panel>
            </div>
            <div className="space-y-4 xl:col-span-2">
              <Panel title="Status Operasional" eyebrow="Ringkasan konektivitas">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/5 bg-white/[.025] p-4"><Server className="h-5 w-5 text-sky-300" /><p className="mt-3 text-2xl font-extrabold text-white">{monitor?.web?.online ? 'AKTIF' : monitor?.web ? 'OFFLINE' : '—'}</p><p className="text-[10px] text-slate-400">Web GPS-CC</p></div>
                  <div className="rounded-xl border border-white/5 bg-white/[.025] p-4"><MessageCircle className="h-5 w-5 text-emerald-300" /><p className="mt-3 text-2xl font-extrabold text-white">{monitor?.baileys?.online ? 'AKTIF' : monitor?.baileys ? 'OFFLINE' : '—'}</p><p className="text-[10px] text-slate-400">WhatsApp Gateway</p></div>
                </div>
                {monitorError && <p className="mt-3 rounded-lg border border-rose-300/20 bg-rose-300/5 p-3 text-xs text-rose-200">{monitorError}</p>}
              </Panel>
              <Panel title="Sumber & Pembaruan Data" eyebrow="Data governance">
                <div className="space-y-3 text-xs">
                  <div className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" /><span className="text-slate-300">Pengaduan: endpoint GPS-CC /api/pengaduan.</span></div>
                  <div className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" /><span className="text-slate-300">Monitoring server dan WhatsApp: /api/monitoring/status.</span></div>
                  <div className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" /><span className="text-slate-300">Proyek, GIS, PURI AI, dan SLA layanan menunggu endpoint/data resmi.</span></div>
                </div>
                <p className="mt-4 border-t border-white/5 pt-3 text-[10px] text-slate-500">Pembaruan terakhir: {refreshLabel} · Polling dashboard 30 detik</p>
              </Panel>
            </div>
          </div>
        )}

        <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[9px] text-slate-500 sm:text-[10px]">
          <span>GPS-CC · Dinas PUPR Kabupaten Garut</span>
          <span>Data diperbarui {lastUpdated ? lastUpdated.toLocaleTimeString('id-ID') : '—'} · Rotasi {rotation ? 'aktif' : 'dijeda'}</span>
        </footer>
      </div>
    </div>
  );
}
