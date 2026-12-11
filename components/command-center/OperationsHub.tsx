'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  Activity, AlertCircle, AlertTriangle, ArrowUpRight, Building2, Camera,
  CheckCircle2, Clock3, Filter, HardDrive, MessageSquare, RefreshCw,
  Search, Send, Server, ShieldAlert, Signal, Wifi, X,
} from 'lucide-react';

type Incident = {
  id: string; ticket_number: string; title: string; description: string;
  address: string; department: string; priority: string; status: string;
  created_at: string; district?: string | null;
};
type CameraRow = {
  id: string; name: string; provider: string; stream_type?: string | null;
  playback_url?: string | null; address?: string | null; status: string;
  district?: string | null;
};
type Heartbeat = {
  id: number; service_name: string; environment: string; status: string;
  latency_ms?: number | null; cpu_percent?: number | null;
  memory_percent?: number | null; disk_percent?: number | null;
  uptime_seconds?: number | null; observed_at: string;
};
type Message = {
  id: string; sender_name: string; sender_role: string; audience: string;
  message_type: string; body: string; created_at: string;
};
type Payload = {
  incidents: Incident[]; cameras: CameraRow[]; heartbeats: Heartbeat[];
  integrations: { id: string; display_name: string; status: string; provider: string; last_success_at?: string | null }[];
};
type Mode = 'pengaduan' | 'server' | 'cctv';

const nav = [
  { href: '/command-center', label: 'Ikhtisar', short: 'Dashboard' },
  { href: '/command-center/pusat-pengaduan', label: 'Pengaduan & Disposisi', short: 'Pengaduan' },
  { href: '/command-center/pusat-infrastruktur', label: 'Infrastruktur & GIS', short: 'Infrastruktur' },
  { href: '/command-center/operasional-server', label: 'Operasional Server', short: 'Server' },
  { href: '/command-center/pusat-cctv', label: 'CCTV & Pengawasan', short: 'CCTV' },
];
const panel = 'rounded-2xl border border-[#283548] bg-[#162033] shadow-[0_12px_32px_rgba(0,0,0,.14)]';
const muted = 'text-[#94A3B8]';
const fmt = (n: number) => new Intl.NumberFormat('id-ID').format(n);
const dateTime = (v: string) => new Date(v).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

function Status({ value }: { value?: string | null }) {
  const s = (value || 'UNKNOWN').toUpperCase();
  const good = ['ONLINE', 'SELESAI', 'RESOLVED', 'AKTIF'].includes(s);
  const bad = ['OFFLINE', 'KRITIS', 'DARURAT', 'GAGAL'].includes(s);
  const cls = good ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : bad ? 'border-red-500/30 bg-red-500/10 text-red-300' : 'border-amber-500/30 bg-amber-500/10 text-amber-200';
  return <span className={'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ' + cls}><span className={'h-1.5 w-1.5 rounded-full ' + (good ? 'bg-emerald-400' : bad ? 'bg-red-400' : 'bg-amber-400')}/>{s.replaceAll('_',' ')}</span>;
}

function Header({ mode, refreshing, onRefresh, updatedAt }: { mode: Mode; refreshing: boolean; onRefresh: () => void; updatedAt: Date | null }) {
  const current = mode === 'pengaduan' ? nav[1] : mode === 'server' ? nav[3] : nav[4];
  return <header className="sticky top-0 z-[500] border-b border-[#283548] bg-[#0F172A]/95 shadow-lg backdrop-blur-xl">
    <div className="mx-auto max-w-[2200px] px-4 sm:px-6 2xl:px-10">
      <div className="flex min-h-[76px] items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[#F5B800]/25 bg-[#F5B800]/10 text-[#F5B800]"><Building2 size={22}/></div>
          <div className="min-w-0"><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#F5B800]">GPS-CC · DINAS PUPR KABUPATEN GARUT</p><h1 className="truncate text-base font-extrabold tracking-tight text-[#F8FAFC] sm:text-lg">{current.label}</h1></div>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden text-right md:block"><p className="text-[10px] font-semibold text-[#94A3B8]">PEMBARUAN DATA</p><p className="font-mono text-xs text-[#F8FAFC]">{updatedAt ? updatedAt.toLocaleTimeString('id-ID') : 'Menunggu data'}</p></div>
          <button type="button" onClick={onRefresh} disabled={refreshing} className="inline-flex items-center gap-2 rounded-xl border border-[#283548] bg-[#162033] px-3 py-2.5 text-xs font-bold text-[#F8FAFC] transition hover:border-[#F5B800]/60 hover:text-[#F5B800] disabled:opacity-50"><RefreshCw size={15} className={refreshing ? 'animate-spin' : ''}/><span className="hidden sm:inline">Perbarui</span></button>
        </div>
      </div>
      <nav aria-label="Navigasi Command Center" className="custom-scrollbar -mb-px flex gap-1 overflow-x-auto">
        {nav.map(item => <Link key={item.href} href={item.href} aria-current={item.href === current.href ? 'page' : undefined} className={'relative shrink-0 px-3 py-3 text-[11px] font-bold transition sm:px-4 ' + (item.href === current.href ? 'text-[#F5B800]' : 'text-[#94A3B8] hover:text-[#F8FAFC]')}>
          {item.label}{item.href === current.href && <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-[#F5B800]"/>}
        </Link>)}
      </nav>
    </div>
  </header>;
}

function Metric({ label, value, note, icon, tone = 'gold' }: { label: string; value: string | number; note: string; icon: ReactNode; tone?: 'gold' | 'blue' | 'green' | 'red' }) {
  const styles = { gold: 'bg-[#F5B800]/10 text-[#F5B800]', blue: 'bg-sky-400/10 text-sky-300', green: 'bg-emerald-400/10 text-emerald-300', red: 'bg-red-400/10 text-red-300' };
  return <article className={panel + ' p-4 sm:p-5'}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#94A3B8]">{label}</p><p className="mt-2 text-3xl font-extrabold tracking-tight text-[#F8FAFC] tabular-nums">{value}</p><p className="mt-1 text-[10px] leading-relaxed text-[#64748B]">{note}</p></div><span className={'grid h-10 w-10 shrink-0 place-items-center rounded-xl ' + styles[tone]}>{icon}</span></div></article>;
}

export default function OperationsHub({ mode }: { mode: Mode }) {
  const [data, setData] = useState<Payload>({ incidents: [], cameras: [], heartbeats: [], integrations: [] });
  const [selected, setSelected] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [audience, setAudience] = useState('INTERNAL');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [cameraQuery, setCameraQuery] = useState('');
  const [dispositionDepartment, setDispositionDepartment] = useState('');
  const [dispositionUpt, setDispositionUpt] = useState('');
  const [dispositionDueAt, setDispositionDueAt] = useState('');
  const [dispositionInstruction, setDispositionInstruction] = useState('');
  const [dispatching, setDispatching] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const r = await fetch('/api/command-center', { cache: 'no-store' });
      const p = await r.json();
      if (!r.ok || !p.success) throw new Error(p.error || 'Gagal memuat data');
      setData(p.data);
      setSelected(old => old || p.data.incidents?.[0]?.id || '');
      setError('');
      setUpdatedAt(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat data');
    } finally { setRefreshing(false); }
  }, []);

  const loadMessages = useCallback(async (id: string) => {
    if (!id) return;
    try {
      const r = await fetch('/api/command-center/' + id + '/messages', { cache: 'no-store' });
      const p = await r.json();
      if (!r.ok || !p.success) throw new Error(p.error || 'Percakapan tidak tersedia');
      setMessages(p.data.messages || []);
    } catch (e) { setError(e instanceof Error ? e.message : 'Gagal memuat chat'); }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), 20000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, [load]);

  useEffect(() => {
    if (mode === 'pengaduan' && selected) {
      const initial = window.setTimeout(() => void loadMessages(selected), 0);
      const timer = window.setInterval(() => void loadMessages(selected), 7000);
      return () => { window.clearTimeout(initial); window.clearInterval(timer); };
    }
    return undefined;
  }, [mode, selected, loadMessages]);

  const filteredIncidents = useMemo(() => data.incidents.filter(item => {
    const q = search.toLowerCase();
    const matchesText = !q || [item.ticket_number, item.title, item.address, item.department, item.district].some(v => (v || '').toLowerCase().includes(q));
    const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
    const matchesPriority = priorityFilter === 'ALL' || item.priority === priorityFilter;
    return matchesText && matchesStatus && matchesPriority;
  }), [data.incidents, search, statusFilter, priorityFilter]);

  const selectedIncident = data.incidents.find(item => item.id === selected);
  const latestHeartbeats = useMemo(() => {
    const grouped = new Map<string, Heartbeat>();
    data.heartbeats.forEach(item => {
      const current = grouped.get(item.service_name);
      if (!current || new Date(item.observed_at).getTime() > new Date(current.observed_at).getTime()) grouped.set(item.service_name, item);
    });
    return [...grouped.values()].sort((a, b) => a.service_name.localeCompare(b.service_name));
  }, [data.heartbeats]);
  const cameras = useMemo(() => data.cameras.filter(c => !cameraQuery || [c.name, c.address, c.district, c.provider].some(v => (v || '').toLowerCase().includes(cameraQuery.toLowerCase()))), [data.cameras, cameraQuery]);

  async function createDisposition() {
    if (!selected || !dispositionDepartment.trim() || !dispositionInstruction.trim()) return;
    setDispatching(true);
    try {
      const r = await fetch('/api/command-center', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          incident_id: selected,
          department: dispositionDepartment.trim().toUpperCase(),
          upt_code: dispositionUpt.trim() || null,
          due_at: dispositionDueAt ? new Date(dispositionDueAt).toISOString() : null,
          instruction: dispositionInstruction.trim(),
        }),
      });
      const p = await r.json();
      if (!r.ok || !p.success) throw new Error(p.error || 'Disposisi gagal dibuat');
      setDispositionInstruction('');
      setDispositionUpt('');
      setDispositionDueAt('');
      await Promise.all([load(), loadMessages(selected)]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Disposisi gagal dibuat');
    } finally { setDispatching(false); }
  }

  async function send() {
    if (!draft.trim() || !selected) return;
    setBusy(true);
    try {
      const r = await fetch('/api/command-center/' + selected + '/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: draft, audience }) });
      const p = await r.json();
      if (!r.ok || !p.success) throw new Error(p.error || 'Pesan gagal dikirim');
      setDraft('');
      await loadMessages(selected);
    } catch (e) { setError(e instanceof Error ? e.message : 'Pesan gagal dikirim'); }
    finally { setBusy(false); }
  }

  const activeTickets = data.incidents.filter(x => !['SELESAI', 'DITOLAK'].includes(x.status)).length;
  const criticalTickets = data.incidents.filter(x => ['KRITIS', 'DARURAT'].includes(x.priority)).length;
  const onlineServices = latestHeartbeats.filter(x => x.status === 'ONLINE').length;
  const onlineCameras = data.cameras.filter(x => x.status === 'ONLINE' || x.status === 'AKTIF').length;
  const pageTitle = mode === 'pengaduan' ? 'Pusat Pengaduan & Ruang Koordinasi' : mode === 'server' ? 'Pusat Operasional Server' : 'Pusat CCTV & Pengawasan';
  const pageDescription = mode === 'pengaduan' ? 'Kelola antrean laporan, tindak lanjut, disposisi, dan komunikasi per tiket.' : mode === 'server' ? 'Pantau ketersediaan layanan, resource host, latensi, dan waktu aktif.' : 'Pantau inventaris kamera, lokasi, status koneksi, dan tayangan yang tersedia.';

  return <div className="command-center-theme min-h-screen bg-[#0B1120] text-[#F8FAFC]">
    <Header mode={mode} refreshing={refreshing} onRefresh={() => void load()} updatedAt={updatedAt}/>
    <main className="mx-auto max-w-[2200px] space-y-5 px-4 py-5 sm:px-6 sm:py-7 2xl:px-10">
      <section className="relative overflow-hidden rounded-2xl border border-[#283548] bg-gradient-to-br from-[#162033] via-[#162033] to-[#1D3461]/50 p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full border-[32px] border-white/[.025]"/>
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl"><p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#F5B800]">PUSAT KENDALI OPERASIONAL</p><h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{pageTitle}</h2><p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">{pageDescription}</p></div>
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/10 px-3 py-2 text-[10px] font-semibold text-[#CBD5E1]"><span className="h-2 w-2 rounded-full bg-emerald-400"/>Sinkronisasi berkala · data aktual</div>
        </div>
      </section>

      {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200"><AlertCircle size={16} className="mt-0.5 shrink-0"/><span>{error}</span><button type="button" aria-label="Tutup pesan" onClick={() => setError('')} className="ml-auto"><X size={15}/></button></div>}

      {mode === 'pengaduan' && <>
        <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Metric label="Total tiket" value={fmt(data.incidents.length)} note="Tiket pada cakupan akses akun" icon={<MessageSquare size={19}/>} tone="blue"/>
          <Metric label="Belum selesai" value={fmt(activeTickets)} note="Perlu dipantau dan ditindaklanjuti" icon={<Clock3 size={19}/>} tone="gold"/>
          <Metric label="Prioritas kritis" value={fmt(criticalTickets)} note="Prioritas kritis/darurat" icon={<AlertTriangle size={19}/>} tone="red"/>
          <Metric label="Selesai" value={fmt(data.incidents.filter(x => x.status === 'SELESAI').length)} note="Status selesai pada tiket" icon={<CheckCircle2 size={19}/>} tone="green"/>
        </section>
        <section className="grid min-w-0 gap-4 xl:grid-cols-[minmax(340px,.86fr)_minmax(0,1.4fr)]">
          <div className={panel + ' min-w-0 overflow-hidden'}>
            <div className="border-b border-[#283548] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3"><div><h3 className="font-bold">Antrean pengaduan</h3><p className={'mt-1 text-[11px] ' + muted}>{fmt(filteredIncidents.length)} dari {fmt(data.incidents.length)} tiket</p></div><span className="rounded-lg bg-[#F5B800]/10 px-2.5 py-1 text-[10px] font-bold text-[#F5B800]">LIVE VIEW</span></div>
              <label className="mt-4 flex items-center gap-2 rounded-xl border border-[#283548] bg-[#0B1120] px-3 py-2.5 focus-within:border-[#F5B800]"><Search size={15} className="text-[#64748B]"/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari nomor, judul, lokasi, bidang…" className="min-w-0 flex-1 bg-transparent text-xs text-[#F8FAFC] outline-none placeholder:text-[#64748B]"/>{search && <button onClick={() => setSearch('')} aria-label="Hapus pencarian"><X size={14}/></button>}</label>
              <div className="mt-2 grid grid-cols-2 gap-2"><label className="flex items-center gap-2 rounded-lg border border-[#283548] bg-[#0B1120] px-2.5 py-2"><Filter size={13} className="text-[#64748B]"/><select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="w-full bg-transparent text-[10px] text-[#CBD5E1] outline-none"><option value="ALL">Semua status</option>{[...new Set(data.incidents.map(x => x.status))].filter(Boolean).map(x => <option key={x} value={x}>{x}</option>)}</select></label><select value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)} className="rounded-lg border border-[#283548] bg-[#0B1120] px-2.5 py-2 text-[10px] text-[#CBD5E1] outline-none"><option value="ALL">Semua prioritas</option>{[...new Set(data.incidents.map(x => x.priority))].filter(Boolean).map(x => <option key={x} value={x}>{x}</option>)}</select></div>
            </div>
            <div className="max-h-[740px] min-h-[400px] overflow-y-auto">
              {filteredIncidents.map(item => <button key={item.id} type="button" onClick={() => setSelected(item.id)} aria-pressed={selected === item.id} className={'block w-full border-b border-[#283548] p-4 text-left transition hover:bg-[#1E293B] ' + (selected === item.id ? 'border-l-2 border-l-[#F5B800] bg-[#1E293B]' : '')}>
                <div className="flex items-center justify-between gap-2"><span className="font-mono text-[10px] font-bold text-[#F5B800]">{item.ticket_number}</span><Status value={item.status}/></div>
                <p className="mt-2 line-clamp-2 text-sm font-bold text-[#F8FAFC]">{item.title}</p>
                <p className="mt-1 truncate text-[11px] text-[#94A3B8]">{item.address || item.district || 'Lokasi belum tercatat'} · {item.department || 'Belum ditugaskan'}</p>
                <div className="mt-3 flex items-center justify-between gap-2"><span className={'rounded-md px-2 py-1 text-[9px] font-extrabold ' + (item.priority === 'KRITIS' ? 'bg-red-500/15 text-red-300' : item.priority === 'TINGGI' ? 'bg-amber-500/15 text-amber-200' : 'bg-slate-500/15 text-slate-300')}>{item.priority || 'NORMAL'}</span><span className="text-[9px] text-[#64748B]">{dateTime(item.created_at)}</span></div>
              </button>)}
              {!filteredIncidents.length && <div className="grid min-h-[280px] place-items-center p-6 text-center"><div><Search className="mx-auto mb-3 text-[#64748B]" size={26}/><p className="text-sm font-bold">Tidak ada tiket yang cocok</p><p className="mt-1 text-xs text-[#64748B]">Ubah kata kunci atau filter pencarian.</p></div></div>}
            </div>
          </div>
          <section className={panel + ' flex min-h-[650px] min-w-0 flex-col overflow-hidden'}>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#283548] p-4 sm:p-5"><div className="min-w-0"><p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#F5B800]">RUANG KOORDINASI TIKET</p><h3 className="mt-1 truncate font-bold">{selectedIncident?.ticket_number || 'Pilih tiket pengaduan'}</h3><p className="mt-1 line-clamp-2 text-xs text-[#94A3B8]">{selectedIncident?.title || 'Percakapan dan arahan akan ditampilkan setelah tiket dipilih.'}</p></div>{selectedIncident && <Status value={selectedIncident.status}/>}</div>
            {selectedIncident && <div className="grid grid-cols-2 gap-2 border-b border-[#283548] bg-[#0F172A]/60 p-3 sm:grid-cols-4"><div><p className="text-[9px] text-[#64748B]">PRIORITAS</p><p className="mt-1 text-[11px] font-bold">{selectedIncident.priority}</p></div><div><p className="text-[9px] text-[#64748B]">BIDANG</p><p className="mt-1 truncate text-[11px] font-bold">{selectedIncident.department || '—'}</p></div><div><p className="text-[9px] text-[#64748B]">KECAMATAN</p><p className="mt-1 truncate text-[11px] font-bold">{selectedIncident.district || '—'}</p></div><div><p className="text-[9px] text-[#64748B]">DIBUAT</p><p className="mt-1 text-[11px] font-bold">{new Date(selectedIncident.created_at).toLocaleDateString('id-ID')}</p></div></div>}
            <div className="custom-scrollbar flex-1 space-y-3 overflow-y-auto bg-[#0B1120]/40 p-4">
              {messages.map(message => <article key={message.id} className={'max-w-[92%] rounded-2xl border p-3 sm:max-w-[80%] ' + (message.message_type === 'DISPOSITION' ? 'border-[#F5B800]/30 bg-[#F5B800]/[.08]' : message.sender_role === 'pelapor' ? 'border-[#38BDF8]/25 bg-[#38BDF8]/[.07]' : 'border-[#283548] bg-[#1E293B]')}>
                <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-[10px] text-[#F8FAFC]">{message.sender_name} <span className="font-normal text-[#94A3B8]">· {message.sender_role}</span></strong><span className="text-[9px] text-[#64748B]">{message.audience === 'REPORTER' ? 'PELAPOR' : 'INTERNAL'} · {new Date(message.created_at).toLocaleString('id-ID')}</span></div>
                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#E2E8F0]">{message.body}</p>
                {message.message_type === 'DISPOSITION' && <span className="mt-2 inline-flex rounded-md bg-[#F5B800]/10 px-2 py-1 text-[9px] font-bold text-[#F5B800]">ARAHAN / DISPOSISI</span>}
              </article>)}
              {selected && !messages.length && <div className="grid min-h-[220px] place-items-center text-center"><div><MessageSquare className="mx-auto mb-3 text-[#64748B]" size={28}/><p className="text-sm font-semibold">Belum ada percakapan</p><p className="mt-1 text-xs text-[#64748B]">Mulai koordinasi dengan tim penanganan.</p></div></div>}
              {!selected && <div className="grid min-h-[220px] place-items-center text-center text-xs text-[#64748B]">Pilih salah satu tiket di antrean.</div>}
            </div>
            <div className="border-t border-[#283548] bg-[#0F172A]/70 p-4">
              <details className="mb-3 overflow-hidden rounded-xl border border-[#F5B800]/25 bg-[#F5B800]/[.045]">
                <summary className="cursor-pointer list-none px-3 py-3 text-xs font-extrabold text-[#F5B800]">+ Buat disposisi resmi ke Bidang / UPT</summary>
                <div className="grid gap-2 border-t border-[#F5B800]/15 p-3 sm:grid-cols-2">
                  <label className="text-[10px] font-semibold text-[#94A3B8]">Bidang tujuan *
                    <input value={dispositionDepartment} onChange={e => setDispositionDepartment(e.target.value)} placeholder="Contoh: BINA MARGA" maxLength={120} className="mt-1 w-full rounded-lg border border-[#283548] bg-[#0B1120] px-3 py-2 text-xs text-[#F8FAFC] outline-none focus:border-[#F5B800]"/>
                  </label>
                  <label className="text-[10px] font-semibold text-[#94A3B8]">Kode UPT (opsional)
                    <input value={dispositionUpt} onChange={e => setDispositionUpt(e.target.value)} placeholder="Kode UPT / wilayah" maxLength={80} className="mt-1 w-full rounded-lg border border-[#283548] bg-[#0B1120] px-3 py-2 text-xs text-[#F8FAFC] outline-none focus:border-[#F5B800]"/>
                  </label>
                  <label className="text-[10px] font-semibold text-[#94A3B8] sm:col-span-2">Batas waktu (opsional)
                    <input type="datetime-local" value={dispositionDueAt} onChange={e => setDispositionDueAt(e.target.value)} className="mt-1 w-full rounded-lg border border-[#283548] bg-[#0B1120] px-3 py-2 text-xs text-[#F8FAFC] outline-none focus:border-[#F5B800]"/>
                  </label>
                  <label className="text-[10px] font-semibold text-[#94A3B8] sm:col-span-2">Instruksi / arahan tindak lanjut *
                    <textarea value={dispositionInstruction} onChange={e => setDispositionInstruction(e.target.value)} rows={3} maxLength={5000} placeholder="Tuliskan instruksi, output yang diminta, dan tindak lanjut lapangan…" className="mt-1 w-full rounded-lg border border-[#283548] bg-[#0B1120] p-3 text-xs text-[#F8FAFC] outline-none focus:border-[#F5B800]"/>
                  </label>
                  <div className="flex items-center justify-between gap-2 sm:col-span-2"><span className="text-[9px] text-[#64748B]">Disposisi tersimpan sebagai penugasan dan catatan audit.</span><button type="button" disabled={dispatching || !selected || !dispositionDepartment.trim() || !dispositionInstruction.trim()} onClick={() => void createDisposition()} className="rounded-lg bg-[#F5B800] px-3 py-2 text-[10px] font-extrabold text-[#0B1120] hover:bg-[#D9A300] disabled:opacity-40">{dispatching ? 'Menyimpan…' : 'Simpan disposisi'}</button></div>
                </div>
              </details>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><label htmlFor="message-audience" className="text-[10px] font-bold uppercase tracking-wide text-[#94A3B8]">Tujuan pesan</label><select id="message-audience" value={audience} onChange={e => setAudience(e.target.value)} className="rounded-lg border border-[#283548] bg-[#0B1120] px-3 py-2 text-[10px] text-[#F8FAFC]"><option value="INTERNAL">Tim internal / Bidang / UPT</option><option value="REPORTER">Pelapor (catatan tersimpan, notifikasi belum aktif)</option></select></div>
              {audience === 'REPORTER' && <p className="mb-2 rounded-lg border border-amber-500/20 bg-amber-500/10 p-2 text-[10px] text-amber-200">Pesan ber-audiens pelapor disimpan sebagai catatan. Kanal notifikasi pelapor belum terhubung.</p>}
              <textarea value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void send(); }} rows={3} maxLength={5000} placeholder="Tulis arahan, disposisi, atau pembaruan tindak lanjut… (Ctrl + Enter untuk kirim)" className="w-full resize-y rounded-xl border border-[#283548] bg-[#0B1120] p-3 text-xs leading-relaxed text-[#F8FAFC] outline-none transition placeholder:text-[#64748B] focus:border-[#F5B800]"/>
              <div className="mt-2 flex items-center justify-between gap-2"><span className="text-[9px] text-[#64748B]">{draft.length}/5000 karakter</span><button type="button" disabled={busy || !selected || !draft.trim()} onClick={() => void send()} className="inline-flex items-center gap-2 rounded-xl bg-[#F5B800] px-4 py-2.5 text-xs font-extrabold text-[#0B1120] transition hover:bg-[#D9A300] disabled:cursor-not-allowed disabled:opacity-40"><Send size={14}/>{busy ? 'Mengirim…' : 'Kirim pesan'}</button></div>
            </div>
          </section>
        </section>
      </>}

      {mode === 'server' && <>
        <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Metric label="Layanan terdaftar" value={fmt(latestHeartbeats.length)} note="Service unik pada heartbeat" icon={<Server size={19}/>} tone="blue"/>
          <Metric label="Online" value={fmt(onlineServices)} note="Heartbeat terbaru per service" icon={<Wifi size={19}/>} tone="green"/>
          <Metric label="Perlu perhatian" value={fmt(latestHeartbeats.filter(x => x.status !== 'ONLINE').length)} note="Offline atau status selain online" icon={<AlertTriangle size={19}/>} tone="red"/>
          <Metric label="Integrasi terdaftar" value={fmt(data.integrations.length)} note="Konfigurasi integrasi di database" icon={<Activity size={19}/>} tone="gold"/>
        </section>
        {!latestHeartbeats.length ? <section className={panel + ' grid min-h-[360px] place-items-center p-8 text-center'}><div className="max-w-lg"><ShieldAlert className="mx-auto mb-4 text-amber-300" size={38}/><h3 className="text-lg font-bold">Belum ada heartbeat server</h3><p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">Panel monitoring siap menerima telemetri, tetapi belum ada agent yang mengirim CPU, memori, disk, uptime, dan latensi. Status server tidak akan diasumsikan online tanpa heartbeat.</p></div></section> :
          <section className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">{latestHeartbeats.map(h => <article key={h.service_name} className={panel + ' p-5'}>
            <div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-400/10 text-sky-300"><Server size={19}/></span><div className="min-w-0"><h3 className="truncate text-sm font-bold">{h.service_name}</h3><p className="mt-1 text-[10px] text-[#64748B]">{h.environment || 'Environment tidak dicantumkan'}</p></div></div><Status value={h.status}/></div>
            <div className="mt-5 grid grid-cols-2 gap-3">{[
              {label:'CPU',value:h.cpu_percent,unit:'%'},
              {label:'Memori',value:h.memory_percent,unit:'%'},
              {label:'Disk',value:h.disk_percent,unit:'%'},
              {label:'Latensi',value:h.latency_ms,unit:'ms'},
            ].map(({label,value,unit}) => <div key={label} className="rounded-xl border border-[#283548] bg-[#0F172A] p-3"><p className="text-[9px] font-bold uppercase tracking-wide text-[#64748B]">{label}</p><p className="mt-1 text-xl font-extrabold tabular-nums">{value == null ? '—' : value}{value == null ? '' : ' ' + unit}</p>{typeof value === 'number' && unit === '%' && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#283548]"><div className={'h-full rounded-full ' + (value >= 90 ? 'bg-red-400' : value >= 75 ? 'bg-amber-400' : 'bg-emerald-400')} style={{width: Math.min(100,Math.max(0,value)) + '%'}}/></div>}</div>)}</div>
            <div className="mt-4 flex items-center justify-between border-t border-[#283548] pt-3 text-[10px] text-[#64748B]"><span>Uptime {h.uptime_seconds == null ? '—' : Math.floor(h.uptime_seconds / 86400) + ' hari'}</span><span>{dateTime(h.observed_at)}</span></div>
          </article>)}</section>}
        {!!data.integrations.length && <section className={panel + ' p-5'}><h3 className="font-bold">Status integrasi</h3><div className="mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-3">{data.integrations.map(i => <div key={i.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#283548] bg-[#0F172A] p-3"><div><p className="text-xs font-bold">{i.display_name}</p><p className="mt-1 text-[10px] text-[#64748B]">{i.provider}</p></div><Status value={i.status}/></div>)}</div></section>}
      </>}

      {mode === 'cctv' && <>
        <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Metric label="Kamera terdaftar" value={fmt(data.cameras.length)} note="Inventaris kamera di database" icon={<Camera size={19}/>} tone="blue"/>
          <Metric label="Online" value={fmt(onlineCameras)} note="Status kamera dari sumber data" icon={<Signal size={19}/>} tone="green"/>
          <Metric label="Belum online" value={fmt(data.cameras.length - onlineCameras)} note="Offline atau belum diketahui" icon={<AlertCircle size={19}/>} tone="red"/>
          <Metric label="Provider" value={fmt(new Set(data.cameras.map(c => c.provider)).size)} note="Sumber/provider terdaftar" icon={<Wifi size={19}/>} tone="gold"/>
        </section>
        <section className={panel + ' overflow-hidden'}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#283548] p-4 sm:p-5"><div><h3 className="font-bold">Inventaris kamera</h3><p className="mt-1 text-[11px] text-[#64748B]">{cameras.length} dari {data.cameras.length} kamera</p></div><label className="flex min-w-[220px] items-center gap-2 rounded-xl border border-[#283548] bg-[#0B1120] px-3 py-2.5"><Search size={14} className="text-[#64748B]"/><input value={cameraQuery} onChange={e => setCameraQuery(e.target.value)} placeholder="Cari kamera/lokasi/provider" className="w-full bg-transparent text-xs outline-none placeholder:text-[#64748B]"/></label></div>
          {!cameras.length ? <div className="grid min-h-[360px] place-items-center p-8 text-center"><div className="max-w-lg"><Camera className="mx-auto mb-4 text-[#64748B]" size={38}/><h3 className="text-lg font-bold">{data.cameras.length ? 'Kamera tidak ditemukan' : 'Belum ada sumber kamera terhubung'}</h3><p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">{data.cameras.length ? 'Ubah kata kunci pencarian.' : 'Integrasi CCTV Dishub memerlukan endpoint resmi, autentikasi, izin akses, serta format stream yang didukung. Tidak ada tayangan yang dibuat-buat.'}</p></div></div> :
            <div className="grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">{cameras.map(c => <article key={c.id} className="overflow-hidden rounded-xl border border-[#283548] bg-[#0F172A]">
              <div className="relative flex aspect-video items-center justify-center bg-[#080E18]">{c.playback_url && c.stream_type === 'HLS' ? <video controls muted playsInline preload="none" className="h-full w-full object-contain" src={c.playback_url}/> : <div className="px-5 text-center"><Camera className="mx-auto text-[#64748B]" size={30}/><p className="mt-3 text-xs font-semibold text-[#CBD5E1]">{c.stream_type === 'RTSP' ? 'RTSP memerlukan media gateway' : 'Tayangan belum tersedia'}</p><p className="mt-1 text-[10px] text-[#64748B]">Stream tidak tersedia untuk browser</p></div>}<div className="absolute left-3 top-3"><Status value={c.status}/></div></div>
              <div className="p-4"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="truncate text-sm font-bold">{c.name}</h3><p className="mt-1 truncate text-[10px] text-[#94A3B8]">{c.address || c.district || 'Lokasi belum dicantumkan'}</p></div><span className="shrink-0 rounded-md bg-[#1E293B] px-2 py-1 text-[9px] font-bold text-[#94A3B8]">{c.stream_type || 'STREAM —'}</span></div><div className="mt-3 flex items-center justify-between border-t border-[#283548] pt-3 text-[10px] text-[#64748B]"><span>{c.provider}</span>{c.playback_url && <a href={c.playback_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#F5B800] hover:underline">Buka sumber <ArrowUpRight size={12}/></a>}</div></div>
            </article>)}</div>}
        </section>
      </>}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#283548] py-4 text-[10px] text-[#64748B]"><span>GPS-CC · Command Center Terpadu · PUPR Kabupaten Garut</span><span>Data diperbarui berkala · status mengikuti sumber aktual</span></footer>
    </main>
  </div>;
}
