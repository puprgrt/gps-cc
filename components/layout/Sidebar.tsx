'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  Home, Files, MessageCircle, BookOpen, Share2, PieChart, Map,
  AlertTriangle, Activity, Users, Settings, Plus, Bot, X,
  Headphones, Target, Video, ClipboardCheck, Building2, Calculator, LogOut
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSidebar } from '@/hooks/useSidebar';
import { useAuth } from '@/hooks/useAuth';

export function Sidebar() {
  const pathname = usePathname();
  const { isOpen, isCollapsed, close, setCollapsed } = useSidebar();
  const { logout } = useAuth();
  const isExpanded = !isCollapsed || isOpen;

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1280) setCollapsed(true);
  }, [pathname, setCollapsed]);

  const menuItems = [
    { icon: Home, label: 'Dashboard', href: '/' },
    { icon: Target, label: 'SPMS Executive', href: '/spms' },
    { icon: ClipboardCheck, label: 'Survei Warga', href: '/spms/survei' },
    { icon: Settings, label: 'Pengaturan SPMS', href: '/spms/pengaturan' },
    { icon: Files, label: 'Pelayanan', href: '/pelayanan' },
    { icon: Activity, label: 'Monitoring', href: '/monitoring' },
    { icon: MessageCircle, label: 'WhatsApp Center', href: '/whatsapp' },
    { icon: Share2, label: 'Social Media', href: '/social' },
    { icon: Video, label: 'PURI Meet', href: '/puri-meet' },
    { icon: Bot, label: 'AI Center', href: '/ai-dashboard' },
    { icon: Headphones, label: 'AI Customer Service', href: '/ai-cs' },
    { icon: BookOpen, label: 'Knowledge Base', href: '/kb' },
    { icon: Map, label: 'GIS & Peta', href: '/gis' },
    { icon: PieChart, label: 'Analytics', href: '/analisis' },
    { icon: Building2, label: 'SIPEKA BG', href: '/sipeka' },
    { icon: Calculator, label: 'Kalkulator BG', href: '/sipeka/kalkulator' },
    { icon: AlertTriangle, label: 'Pengaduan', href: '/pengaduan' },
    { icon: Share2, label: 'Integrasi WhatsApp', href: '/whatsapp/integrasi' },
  ];

  return (
    <>
      {isOpen && <button type="button" aria-label="Tutup menu navigasi" className="fixed inset-0 z-40 bg-[#071A2B]/60 backdrop-blur-sm md:hidden" onClick={close} />}
      <aside className={cn(
        "fixed left-0 top-0 z-50 flex h-screen flex-col overflow-hidden border-r border-white/10 bg-gradient-to-b from-[#123B63] via-[#103452] to-[#0B2945] text-white transition-all duration-300 ease-in-out md:translate-x-0",
        isOpen ? "translate-x-0" : "-translate-x-full",
        isExpanded ? "w-[272px]" : "w-[78px]"
      )}>
        <div className={cn("relative border-b border-white/10 px-5 py-5", !isExpanded && "px-3")}>
          <div className="absolute inset-x-0 top-0 h-[4px] gov-brand-stripe" />
          <div className={cn("flex items-center gap-3", !isExpanded && "justify-center")}>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/20 bg-white p-1.5 shadow-sm">
              <Image src="/favicon.ico" alt="Identitas GPS-CC" width={44} height={44} unoptimized className="h-full w-full object-contain" />
            </div>
            {isExpanded && <div className="min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-[.2em] text-amber-300">PUPR · GARUT</p>
              <h1 className="mt-0.5 text-[13px] font-extrabold leading-tight tracking-wide text-white">GPS-COMMAND CENTER</h1>
              <p className="mt-1 text-[9px] leading-snug text-blue-100/70">Dinas Pekerjaan Umum dan Penataan Ruang</p>
            </div>}
            <button type="button" aria-label="Tutup menu" onClick={close} className="ml-auto text-blue-100 hover:text-white md:hidden"><X className="h-5 w-5" /></button>
          </div>
          {isExpanded && <div className="mt-4 flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.06] px-3 py-2">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            <span className="text-[9px] font-semibold uppercase tracking-[.14em] text-blue-100/80">Kabupaten Garut · Jawa Barat</span>
          </div>}
        </div>

        <div className="custom-scrollbar flex-1 overflow-y-auto px-3 py-4">
          {isExpanded && <p className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[.18em] text-blue-200/50">Menu utama</p>}
          <nav aria-label="Navigasi utama" className="space-y-1">
            {menuItems.map((item) => {
              const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href + '/'));
              return <Link key={item.href} href={item.href} title={!isExpanded ? item.label : undefined}
                aria-current={isActive ? "page" : undefined}
                onClick={() => { if (window.innerWidth < 768) close(); }}
                className={cn("group flex w-full items-center gap-3 rounded-lg text-[12px] font-medium transition-colors",
                  !isExpanded ? "justify-center p-3" : "px-3 py-2.5",
                  isActive ? "border border-amber-300/20 bg-white text-[#123B63] shadow-sm" : "text-blue-50/75 hover:bg-white/10 hover:text-white"
                )}>
                <item.icon className={cn("h-[17px] w-[17px] shrink-0", isActive ? "text-[#176B45]" : "text-blue-100/65 group-hover:text-amber-300")} strokeWidth={isActive ? 2.4 : 1.8} />
                {isExpanded && <span className="whitespace-nowrap">{item.label}</span>}
                {isExpanded && isActive && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#E6A817]" />}
              </Link>;
            })}
          </nav>
        </div>

        {isExpanded && <div className="border-t border-white/10 p-3">
          <p className="mb-2 px-2 text-[9px] font-bold uppercase tracking-[.18em] text-blue-200/50">Akses cepat</p>
          <div className="grid grid-cols-2 gap-2">
            <Link href="/pelayanan" className="flex flex-col items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] p-2.5 text-blue-50 transition hover:bg-white/10">
              <Plus className="h-4 w-4 text-amber-300" /><span className="text-[9px]">Permohonan</span>
            </Link>
            <Link href="/ai-cs" className="flex flex-col items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] p-2.5 text-blue-50 transition hover:bg-white/10">
              <Image src="/puri.png" alt="PURI" width={17} height={17} className="rounded-full object-contain" /><span className="text-[9px]">PURI AI</span>
            </Link>
            <Link href="/pengaduan" className="flex flex-col items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] p-2.5 text-blue-50 transition hover:bg-white/10">
              <AlertTriangle className="h-4 w-4 text-amber-300" /><span className="text-[9px]">Pengaduan</span>
            </Link>
            <Link href="/whatsapp" className="flex flex-col items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] p-2.5 text-blue-50 transition hover:bg-white/10">
              <MessageCircle className="h-4 w-4 text-emerald-300" /><span className="text-[9px]">WhatsApp</span>
            </Link>
          </div>
        </div>}

        <div className={cn("mt-auto border-t border-white/10 bg-black/10 p-3", !isExpanded && "flex justify-center")}>
          <button onClick={() => logout()} title="Keluar sesi" className={cn("flex w-full items-center gap-3 rounded-lg border border-white/10 bg-white/[0.06] text-xs font-semibold text-blue-50 transition hover:border-rose-300/30 hover:bg-rose-500/15 hover:text-white", !isExpanded ? "justify-center p-3" : "px-3 py-2.5")}>
            <LogOut className="h-4 w-4 shrink-0 text-amber-300" />{isExpanded && <span>Keluar dari sistem</span>}
          </button>
          {isExpanded && <p className="mt-3 text-center text-[8px] tracking-wide text-blue-100/40">GPS-CC · PUPR KABUPATEN GARUT</p>}
        </div>
      </aside>
    </>
  );
}
