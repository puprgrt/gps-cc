'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Activity, Building2, Camera, CheckCircle2, Filter, Layers3, MapPin, RefreshCw, Search, Satellite, X } from 'lucide-react';

type Asset = { id: string; name: string; asset_type: string; latitude: number; longitude: number; condition: string; address?: string | null; district?: string | null };
type Incident = { id: string; ticket_number: string; title: string; latitude: number | null; longitude: number | null; priority: string; status: string; address: string; district?: string | null };
const MapView = dynamic(() => import('./InfrastructureLeafletMap'), { ssr: false, loading: () => <div className="grid h-[620px] place-items-center text-sm text-[#94A3B8]">Menyiapkan peta satelit…</div> });
const nav = [
  ['/command-center','Ikhtisar'], ['/command-center/pusat-pengaduan','Pengaduan'],
  ['/command-center/pusat-infrastruktur','Infrastruktur'], ['/command-center/operasional-server','Server'],
  ['/command-center/pusat-cctv','CCTV'],
];

export default function InfrastructureCenter() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [showAssets, setShowAssets] = useState(true);
  const [showIncidents, setShowIncidents] = useState(true);
  const [query, setQuery] = useState('');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const load = useCallback(async () => {
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/command-center', { cache: 'no-store' });
      const p = await r.json();
      if (!r.ok || !p.success) throw new Error(p.error || 'Data peta tidak tersedia');
      setAssets((p.data.assets || []).filter((a: Asset) => Number.isFinite(a.latitude) && Number.isFinite(a.longitude)));
      setIncidents((p.data.incidents || []).filter((x: Incident) => Number.isFinite(x.latitude) && Number.isFinite(x.longitude)));
      setUpdatedAt(new Date());
    } catch (e) { setError(e instanceof Error ? e.message : 'Gagal memuat data'); }
    finally { setBusy(false); }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), 30000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, [load]);

  const visibleAssets = useMemo(() => assets.filter(a => !query || [a.name,a.asset_type,a.address,a.district].some(v => (v || '').toLowerCase().includes(query.toLowerCase()))), [assets,query]);
  const visibleIncidents = useMemo(() => incidents.filter(i => !query || [i.ticket_number,i.title,i.address,i.district].some(v => (v || '').toLowerCase().includes(query.toLowerCase()))), [incidents,query]);

  return <div className="command-center-theme min-h-screen bg-[#0B1120] text-[#F8FAFC]">
    <header className="sticky top-0 z-[500] border-b border-[#283548] bg-[#0F172A]/95 backdrop-blur-xl">
      <div className="mx-auto max-w-[2200px] px-4 sm:px-6 2xl:px-10">
        <div className="flex min-h-[76px] items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[#F5B800]/25 bg-[#F5B800]/10 text-[#F5B800]"><Building2 size={21}/></span><div className="min-w-0"><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#F5B800]">GPS-CC · PUPR KABUPATEN GARUT</p><h1 className="truncate text-lg font-extrabold">Pusat Infrastruktur & WebGIS</h1></div></div><button type="button" onClick={() => void load()} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-[#F5B800] px-3 py-2.5 text-xs font-extrabold text-[#0B1120] hover:bg-[#D9A300] disabled:opacity-50"><RefreshCw size={15} className={busy ? 'animate-spin' : ''}/>Perbarui data</button></div>
        <nav aria-label="Navigasi Command Center" className="custom-scrollbar -mb-px flex gap-1 overflow-x-auto">{nav.map(([href,label]) => <Link key={href} href={href} aria-current={href === '/command-center/pusat-infrastruktur' ? 'page' : undefined} className={'relative shrink-0 px-3 py-3 text-[11px] font-bold ' + (href === '/command-center/pusat-infrastruktur' ? 'text-[#F5B800]' : 'text-[#94A3B8] hover:text-white')}>{label}{href === '/command-center/pusat-infrastruktur' && <span className="absolute inset-x-3 bottom-0 h-0.5 bg-[#F5B800]"/>}</Link>)}</nav>
      </div>
    </header>
    <main className="mx-auto max-w-[2200px] space-y-5 px-4 py-5 sm:px-6 sm:py-7 2xl:px-10">
      <section className="relative overflow-hidden rounded-2xl border border-[#283548] bg-gradient-to-br from-[#162033] via-[#162033] to-[#1D3461]/50 p-5 sm:p-7"><div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full border-[32px] border-white/[.025]"/><div className="relative flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#F5B800]">PETA TEMATIK · DEFAULT SATELIT</p><h2 className="mt-2 text-2xl font-extrabold sm:text-3xl">Infrastruktur Kabupaten Garut</h2><p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#94A3B8]">Visualisasi aset dan pengaduan yang memiliki koordinat tervalidasi. Pilih layer, cari lokasi, dan buka detail titik pada peta.</p></div><div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/10 px-3 py-2 text-[10px] text-[#CBD5E1]"><Satellite size={15} className="text-[#F5B800]"/>Esri World Imagery</div></div></section>

      {error && <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">{error}</div>}
      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[{label:'Aset terdaftar',value:assets.length,note:'Koordinat tervalidasi',icon:<Building2 size={18}/>},{label:'Pengaduan berkoordinat',value:incidents.length,note:'Titik laporan valid',icon:<MapPin size={18}/>},{label:'Layer aktif',value:Number(showAssets)+Number(showIncidents),note:'Dapat diaktifkan/nonaktifkan',icon:<Layers3 size={18}/>},{label:'Pembaruan terakhir',value:updatedAt ? updatedAt.toLocaleTimeString('id-ID') : '—',note:busy?'Sinkronisasi…':'Siklus 30 detik',icon:<Activity size={18}/>}].map(item => <article key={item.label} className="rounded-2xl border border-[#283548] bg-[#162033] p-4"><div className="flex items-start justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-wide text-[#94A3B8]">{item.label}</p><p className="mt-2 text-2xl font-extrabold tabular-nums">{item.value}</p><p className="mt-1 text-[10px] text-[#64748B]">{item.note}</p></div><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#F5B800]/10 text-[#F5B800]">{item.icon}</span></div></article>)}
      </section>

      <section className="grid min-w-0 gap-4 2xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 overflow-hidden rounded-2xl border border-[#283548] bg-[#162033]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#283548] p-4"><div><h3 className="text-sm font-bold">Peta operasional interaktif</h3><p className="mt-1 text-[10px] text-[#64748B]">Satelit default · zoom, pan, popup detail, dan layer control</p></div><span className="rounded-lg border border-[#283548] bg-[#0F172A] px-3 py-2 text-[10px] text-[#94A3B8]">{visibleAssets.length} aset · {visibleIncidents.length} tiket</span></div>
          <MapView assets={visibleAssets} incidents={visibleIncidents} showAssets={showAssets} showIncidents={showIncidents}/>
          <div className="flex flex-wrap items-center gap-4 border-t border-[#283548] px-4 py-3 text-[10px] text-[#94A3B8]"><span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-sky-400"/>Aset infrastruktur</span><span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-red-400"/>Tiket kritis</span><span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-emerald-400"/>Tiket normal</span><span className="ml-auto text-[#64748B]">Sumber: Supabase · cc_infrastructure_assets / cc_incidents</span></div>
        </div>
        <aside className="space-y-4">
          <section className="rounded-2xl border border-[#283548] bg-[#162033] p-4"><div className="flex items-center gap-2"><Layers3 size={16} className="text-[#F5B800]"/><h3 className="text-sm font-bold">Kontrol layer</h3></div><div className="mt-4 space-y-3"><label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#283548] bg-[#0F172A] p-3"><span className="flex items-center gap-2 text-xs"><Building2 size={15} className="text-sky-300"/>Aset infrastruktur</span><input type="checkbox" checked={showAssets} onChange={e => setShowAssets(e.target.checked)} className="h-4 w-4 accent-[#F5B800]"/></label><label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#283548] bg-[#0F172A] p-3"><span className="flex items-center gap-2 text-xs"><MapPin size={15} className="text-red-300"/>Pengaduan berkoordinat</span><input type="checkbox" checked={showIncidents} onChange={e => setShowIncidents(e.target.checked)} className="h-4 w-4 accent-[#F5B800]"/></label></div></section>
          <section className="rounded-2xl border border-[#283548] bg-[#162033] p-4"><div className="flex items-center gap-2"><Search size={16} className="text-[#F5B800]"/><h3 className="text-sm font-bold">Pencarian lokasi</h3></div><label className="mt-3 flex items-center gap-2 rounded-xl border border-[#283548] bg-[#0B1120] px-3 py-2.5"><Search size={14} className="text-[#64748B]"/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Nama aset, tiket, kecamatan…" className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-[#64748B]"/>{query && <button onClick={() => setQuery('')} aria-label="Hapus pencarian"><X size={13}/></button>}</label><p className="mt-2 text-[10px] text-[#64748B]">Pencarian menyaring titik yang ditampilkan pada peta.</p></section>
          <section className="rounded-2xl border border-[#283548] bg-[#162033] p-4"><h3 className="text-sm font-bold">Kesiapan data spasial</h3><div className="mt-3 space-y-3 text-[11px]">{[['Koordinat aset',assets.length>0],['Koordinat pengaduan',incidents.length>0],['Layer jalan/jembatan/irigasi',false],['Batas administrasi desa/kecamatan',false]].map(([label,ready]) => <div key={String(label)} className="flex items-center justify-between gap-2"><span className="text-[#94A3B8]">{label}</span><span className={'inline-flex items-center gap-1 ' + (ready?'text-emerald-300':'text-amber-300')}>{ready?<CheckCircle2 size={13}/>:<Filter size={13}/>} {ready?'Tersedia':'Menunggu sumber'}</span></div>)}</div><p className="mt-3 border-t border-[#283548] pt-3 text-[10px] leading-relaxed text-[#64748B]">Peta tidak membuat marker perkiraan. Layer tambahan memerlukan data resmi dan geometri yang tervalidasi.</p></section>
        </aside>
      </section>
      <footer className="flex flex-wrap justify-between gap-2 border-t border-[#283548] py-4 text-[10px] text-[#64748B]"><span>GPS-CC · Pusat Infrastruktur</span><span>{updatedAt ? 'Terakhir diperbarui ' + dateTime(updatedAt.toISOString()) : 'Menunggu data'}</span></footer>
    </main>
  </div>;
}
function dateTime(v: string) { return new Date(v).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }); }
