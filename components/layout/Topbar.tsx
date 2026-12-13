'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, Settings, Menu, Search, LogOut, Sparkles, ZapOff } from 'lucide-react';
import { useSidebar } from '@/hooks/useSidebar';
import { useAuth } from '@/hooks/useAuth';
import { BIDANG_META_MAP } from '@/constants/bidangCatalog';
import type { BidangPUPR } from '@/domain/models';
import { useMotionPreferences } from '@/components/motion/MotionProvider';

export function Topbar() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [time, setTime] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isMounted, setIsMounted] = useState(false);
  const { toggle, toggleCollapse, isCollapsed } = useSidebar();
  const { isMinimal, mode, toggleMode } = useMotionPreferences();

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    } else {
      router.push('/search');
    }
  };

  useEffect(() => {
    const updateTime = () => {
      setTime(
        new Intl.DateTimeFormat('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }).format(new Date())
      );
    };
    updateTime();
    const timer = setTimeout(() => setIsMounted(true), 0);
    const interval = setInterval(updateTime, 1000);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, []);

  const roleLabel =
    user?.role === 'kepala_dinas'
      ? 'Kepala Dinas'
      : user?.role === 'sekretaris_dinas'
        ? 'Sekretaris Dinas'
        : user?.role === 'bidang'
          ? `Bidang ${BIDANG_META_MAP[(user.bidang as BidangPUPR) || 'SEKRETARIAT']?.shortLabel || user.bidang}`
          : user?.role === 'operator'
            ? 'Operator TIK'
            : user?.role === 'admin'
              ? 'Admin / Pimpinan'
              : 'Super Admin';

  return (
    <header className="h-16 flex items-center justify-between px-4 md:px-6 z-40 w-full relative bg-white/95 backdrop-blur border-b border-slate-200 border-t-[3px] border-t-[#0F4C81]">
      {/* Left: Sidebar Toggle & Concise Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={toggleCollapse}
          data-testid="topbar-sidebar-collapse-btn"
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? 'Perluas Sidebar' : 'Ciutkan Sidebar'}
          className="hidden md:flex p-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-[#0F4C81] border border-slate-200 transition-[background-color,color,transform] duration-150 active:scale-95 shrink-0 cursor-pointer"
          title={isCollapsed ? 'Perluas Sidebar' : 'Ciutkan Sidebar'}
        >
          <Menu className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={toggle}
          aria-label="Buka Menu Navigasi"
          className="md:hidden p-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-[#0F4C81] border border-slate-200 transition-[background-color,color,transform] duration-150 active:scale-95 shrink-0 cursor-pointer"
          title="Buka Menu"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-sm md:text-base font-bold text-slate-900 tracking-tight truncate">
                Command Center PUPR Garut
              </h1>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2E7D32]" />
                PURI AI Online
              </span>
            </div>
            <p className="text-[11px] text-slate-500 hidden sm:block truncate">
              Dinas Pekerjaan Umum dan Penataan Ruang Kabupaten Garut
            </p>
          </div>
        </div>
      </div>

      {/* Right: Search, Time, Motion Toggle, Actions & Profile */}
      <div className="flex items-center gap-2.5 shrink-0">
        <form onSubmit={handleSearchSubmit} className="relative hidden lg:flex items-center w-52 xl:w-60" suppressHydrationWarning>
          <Search className="w-3.5 h-3.5 absolute left-3 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari layanan atau pengaduan..."
            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#0F4C81] focus:bg-white transition-colors"
            suppressHydrationWarning
          />
        </form>

        <div className="hidden xl:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700">
          <span>{isMounted ? time : '10:00:00'}</span>
          <span className="text-[10px] font-sans text-slate-500">WIB</span>
        </div>

        <div className="flex items-center gap-1.5 border-l border-slate-200 pl-2.5">
          <button
            type="button"
            onClick={toggleMode}
            data-testid="motion-mode-toggle"
            aria-pressed={isMinimal}
            aria-label={isMinimal ? 'Aktifkan Animasi Standar' : 'Aktifkan Mode Animasi Minimal'}
            title={
              mode === 'minimal'
                ? 'Mode Animasi Minimal Aktif (Klik untuk Standar)'
                : 'Animasi Standar Aktif (Klik untuk Mode Minimal)'
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-[background-color,border-color,color,transform] duration-150 active:scale-95 cursor-pointer ${
              isMinimal
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-600'
            }`}
          >
            {isMinimal ? <ZapOff className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5 text-[#0F4C81]" />}
            <span className="hidden xl:inline">{isMinimal ? 'Minimal' : 'Motion'}</span>
          </button>

          <button
            type="button"
            aria-label="Notifikasi Masuk"
            className="p-2 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 transition-[background-color,transform] duration-150 active:scale-95 relative cursor-pointer"
            title="Notifikasi Masuk"
          >
            <Bell className="w-4 h-4" />
            <span className="w-2 h-2 rounded-full bg-[#F4B400] absolute top-1.5 right-1.5" />
          </button>

          <button
            type="button"
            onClick={() =>
              router.push(
                user?.role === 'kepala_dinas' || user?.role === 'sekretaris_dinas'
                  ? '/pimpinan'
                  : user?.role === 'bidang'
                    ? '/bidang'
                    : '/ai-dashboard'
              )
            }
            aria-label="Pengaturan & AI Center"
            className="p-2 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 transition-[background-color,transform] duration-150 active:scale-95 cursor-pointer"
            title={
              user?.role === 'kepala_dinas' || user?.role === 'sekretaris_dinas'
                ? 'Dashboard Pimpinan'
                : user?.role === 'bidang'
                  ? 'Portal Bidang'
                  : 'Pengaturan & AI Center'
            }
          >
            <Settings className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 pl-1.5">
            <div className="w-8 h-8 rounded-lg bg-[#0F4C81] text-white font-bold text-xs flex items-center justify-center border border-[#0B3A63] shrink-0">
              {user?.name ? user.name.slice(0, 2).toUpperCase() : 'AP'}
            </div>
            <div className="hidden md:flex flex-col leading-tight">
              <span className="text-xs font-semibold text-slate-900 truncate max-w-[130px]">
                {user?.name || 'Admin PUPR'}
              </span>
              <span className="text-[10px] text-slate-500">{roleLabel}</span>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              aria-label="Keluar Sesi"
              title="Keluar Sesi (Logout)"
              className="ml-1 p-2 rounded-lg bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 hover:border-rose-200 transition-[background-color,color,border-color,transform] duration-150 active:scale-95 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
