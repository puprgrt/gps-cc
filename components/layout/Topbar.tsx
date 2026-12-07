'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, Settings, Menu, Search, LogOut, Clock3 } from 'lucide-react';
import { useSidebar } from '@/hooks/useSidebar';
import { useAuth } from '@/hooks/useAuth';
import { Badge } from '@/components/ui/badge';

export function Topbar() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [time, setTime] = useState('');
  const [date, setDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const { toggle, toggleCollapse } = useSidebar();

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(searchQuery.trim() ? `/search?q=${encodeURIComponent(searchQuery.trim())}` : '/search');
  };

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setTime(new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Jakarta' }).format(now));
      setDate(new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(now));
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="relative z-40 flex min-h-[68px] w-full items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 shadow-[0_1px_3px_rgba(15,23,42,.035)] backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button onClick={toggleCollapse} className="hidden rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-600 transition hover:bg-slate-100 md:flex" title="Tutup/buka menu"><Menu className="h-4 w-4" /></button>
        <button onClick={toggle} className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-600 transition hover:bg-slate-100 md:hidden" title="Buka menu"><Menu className="h-4 w-4" /></button>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[9px] font-extrabold uppercase tracking-[.16em] text-[#176B45]">Pemerintah Kabupaten Garut</span>
            <span className="hidden h-1 w-1 rounded-full bg-[#E6A817] sm:block" />
            <span className="hidden text-[9px] font-bold uppercase tracking-[.14em] text-[#123B63] sm:inline">Dinas PUPR</span>
          </div>
          <h1 className="truncate text-sm font-bold tracking-tight text-slate-900 sm:text-base">Garut Public Service Command Center</h1>
          <p className="hidden truncate text-[10px] text-slate-500 sm:block">Pelayanan infrastruktur · pemantauan · pengaduan masyarakat</p>
        </div>
        <form onSubmit={handleSearchSubmit} className="relative ml-3 hidden w-64 items-center lg:flex 2xl:w-80">
          <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
          <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Cari layanan atau pengaduan..." className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#527B9D] focus:bg-white focus:ring-2 focus:ring-blue-900/10" />
        </form>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-4">
        <div className="hidden items-center gap-2 border-r border-slate-200 pr-4 md:flex">
          <Clock3 className="h-4 w-4 text-[#176B45]" />
          <div className="text-right leading-tight">
            <p className="font-mono text-xs font-bold tabular-nums text-slate-800">{time || '—'} <span className="font-sans text-[9px] font-medium text-slate-400">WIB</span></p>
            <p className="mt-0.5 text-[9px] capitalize text-slate-500">{date || 'Waktu Indonesia Barat'}</p>
          </div>
        </div>
        <div className="hidden items-center gap-2 rounded-lg border border-emerald-100 bg-emerald-50 px-2.5 py-2 md:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          <div><p className="text-[9px] font-bold text-emerald-800">PURI AI</p><p className="text-[8px] text-emerald-700/70">Asisten layanan</p></div>
          <Badge variant="success" className="ml-1 text-[8px]">AI</Badge>
        </div>
        <button onClick={() => router.push('/ai-dashboard')} className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50" title="AI Center"><Settings className="h-4 w-4" /></button>
        <div className="flex items-center gap-2 border-l border-slate-200 pl-2 sm:pl-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D5E3DA] bg-[#EAF2ED] text-[10px] font-bold text-[#176B45]">{user?.name ? user.name.slice(0, 2).toUpperCase() : 'AP'}</div>
          <div className="hidden max-w-[120px] lg:block"><p className="truncate text-[10px] font-bold text-slate-800">{user?.name || 'Admin PUPR'}</p><p className="text-[9px] text-slate-500">{user?.role === 'operator' ? 'Operator TIK' : 'Administrator'}</p></div>
          <button onClick={() => logout()} title="Keluar sesi" className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"><LogOut className="h-4 w-4" /></button>
        </div>
      </div>
    </header>
  );
}
