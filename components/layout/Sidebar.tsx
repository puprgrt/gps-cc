'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  AlertTriangle,
  Map,
  Files,
  BookOpen,
  MessageCircle,
  Share2,
  PieChart,
  Activity,
  Settings,
  Bot,
  X,
  Headphones,
  Target,
  Video,
  ClipboardCheck,
  Building2,
  MapPin,
  Calculator,
  LogOut,
  Layers,
  Crown,
  FileSpreadsheet,
  Globe,
  Network,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSidebar } from '@/hooks/useSidebar';
import { useAuth } from '@/hooks/useAuth';
import { BIDANG_META_MAP } from '@/constants/bidangCatalog';
import type { BidangPUPR } from '@/domain/models';

export function Sidebar() {
  const pathname = usePathname();
  const { isOpen, isCollapsed, close, setCollapsed } = useSidebar();
  const { user, logout } = useAuth();

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      setCollapsed(true);
    }
  }, [pathname, setCollapsed]);

  const userBidang = user?.bidang as BidangPUPR | undefined;
  const bidangLabel = userBidang && BIDANG_META_MAP[userBidang] ? BIDANG_META_MAP[userBidang].shortLabel : 'Bidang';

  const allMenuItems = [
    { icon: Home, label: 'Dashboard Utama', href: '/', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang'] },
    { icon: Activity, label: 'Command Center Terpadu', href: '/command-center', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang', 'upt'] },
    { icon: Map, label: 'SIMASET WebGIS', href: '/command-center/pusat-infrastruktur', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang', 'upt'] },
    { icon: FileSpreadsheet, label: 'Kinerja & Anggaran', href: '/command-center/kinerja-anggaran', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang'] },
    { icon: Bot, label: 'PURI AI PUPR', href: '/command-center/puri-ai', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang', 'upt'] },
    { icon: Network, label: 'Integrasi Data', href: '/command-center/integrasi', roles: ['super_admin', 'admin', 'operator'] },
    { icon: Globe, label: 'Portal Publik Warga', href: '/publik', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang', 'upt'] },
    { icon: Crown, label: user?.role === 'kepala_dinas' ? 'Dashboard Kadis' : user?.role === 'sekretaris_dinas' ? 'Dashboard Sekdis' : 'Dashboard Pimpinan', href: '/pimpinan', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas'] },
    { icon: Layers, label: user?.role === 'bidang' ? `Portal ${bidangLabel}` : 'Portal 7 Bidang', href: '/bidang', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang'] },
    { icon: MapPin, label: user?.role === 'upt' ? `Portal UPT ${user.kecamatan || ''}`.trim() : 'Portal UPT Kecamatan', href: '/upt', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'upt'] },
    { icon: ClipboardCheck, label: 'Pelaporan Lapangan UPT', href: '/upt/pelaporan', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'upt'] },
    { icon: MessageCircle, label: user?.role === 'bidang' ? 'Ruang Chat WA' : 'Ruang Chat Bidang', href: '/bidang/chat', roles: ['bidang', 'super_admin', 'admin', 'operator'] },
    { icon: AlertTriangle, label: 'Pengaduan Warga', href: '/pengaduan', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang'] },
    { icon: MessageCircle, label: 'WhatsApp Center', href: '/whatsapp', roles: ['super_admin', 'admin', 'operator'] },
    { icon: Headphones, label: 'AI Customer Service', href: '/ai-cs', roles: ['super_admin', 'admin', 'operator', 'bidang'] },
    { icon: Target, label: 'SPMS Executive', href: '/spms', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator'] },
    { icon: Building2, label: 'SIPEKA BG', href: '/sipeka', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang'] },
    { icon: Calculator, label: 'Kalkulator BG', href: '/sipeka/kalkulator', roles: ['super_admin', 'admin', 'operator', 'bidang'] },
    { icon: Share2, label: 'Social Media', href: '/social', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator'] },
    { icon: Video, label: 'PURI Meet', href: '/puri-meet', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang'] },
    { icon: Bot, label: 'AI Center', href: '/ai-dashboard', roles: ['super_admin', 'admin'] },
    { icon: BookOpen, label: 'Knowledge Base', href: '/kb', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang'] },
    { icon: Share2, label: 'Integrasi WhatsApp', href: '/whatsapp/integrasi', roles: ['super_admin', 'admin'] },
    { icon: ClipboardCheck, label: 'Survei Warga', href: '/spms/survei', roles: ['super_admin', 'admin', 'operator'] },
    { icon: Settings, label: 'Pengaturan SPMS', href: '/spms/pengaturan', roles: ['super_admin', 'admin'] },
    { icon: Files, label: 'Pelayanan', href: '/pelayanan', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang'] },
    { icon: Activity, label: 'Monitoring', href: '/monitoring', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator'] },
    { icon: Map, label: 'GIS & Peta', href: '/gis', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang'] },
    { icon: PieChart, label: 'Analytics', href: '/analisis', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator'] },
  ];

  const activeRole = user?.role || 'super_admin';
  const menuItems = activeRole === 'upt'
    ? allMenuItems.filter((item) => item.roles.includes('upt'))
    : activeRole === 'bidang'
    ? allMenuItems
        .filter((item) => item.roles.includes('bidang'))
        .sort((a, b) => {
          const priority = (href: string) => (href === '/bidang' ? 0 : href === '/bidang/chat' ? 1 : 2);
          return priority(a.href) - priority(b.href);
        })
    : activeRole === 'kepala_dinas' || activeRole === 'sekretaris_dinas'
      ? allMenuItems.filter((item) => item.roles.includes(activeRole)).sort((a, b) => (a.href === '/pimpinan' ? -1 : b.href === '/pimpinan' ? 1 : 0))
      : allMenuItems;

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs z-40 md:hidden"
          onClick={close}
        />
      )}

      <aside
        className={cn(
          'h-screen fixed left-0 top-0 bg-white border-r border-slate-200 z-50 flex flex-col transition-all duration-300 ease-in-out md:translate-x-0 overflow-hidden shadow-sm',
          isOpen ? 'translate-x-0' : '-translate-x-full',
          isCollapsed ? 'w-[76px]' : 'w-[252px]'
        )}
      >
        {/* PUPR & Kab. Garut Top Identity Bar */}
        <div className="h-1 w-full bg-gradient-to-r from-[#0F4C81] via-[#F4B400] to-[#2E7D32] shrink-0" />

        {/* Logo Area */}
        <div className={cn('px-4 py-4 border-b border-slate-200 flex items-center gap-3', isCollapsed && 'justify-center px-3')}>
          <div className="w-10 h-10 shrink-0 rounded-lg overflow-hidden border border-slate-200 bg-slate-50 p-1 flex items-center justify-center">
            <img src="/favicon.ico" alt="Logo PUPR Kab. Garut" className="w-full h-full object-contain" />
          </div>
          {!isCollapsed && (
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-extrabold text-[#0F4C81] tracking-wide leading-tight truncate">
                DINAS PUPR GARUT
              </span>
              <span className="text-[11px] text-slate-500 font-medium leading-tight mt-0.5 truncate">
                Smart Command Center
              </span>
            </div>
          )}
          <button
            onClick={close}
            className="md:hidden text-slate-400 hover:text-slate-700 shrink-0 ml-auto cursor-pointer"
            aria-label="Tutup Menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Menu Items */}
        <div className="flex-1 overflow-y-auto py-3 px-2.5 custom-scrollbar">
          <nav className="space-y-0.5">
            {menuItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  href={item.href}
                  key={item.href}
                  title={isCollapsed ? item.label : undefined}
                  onClick={() => {
                    if (window.innerWidth < 768) close();
                  }}
                  className={cn(
                    'w-full flex items-center gap-3 rounded-lg text-[13px] transition-colors',
                    isCollapsed ? 'justify-center p-2.5' : 'px-3 py-2',
                    isActive
                      ? 'bg-[#0F4C81] text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F4C81]'
                  )}
                >
                  <item.icon
                    className={cn('w-4 h-4 shrink-0', isActive ? 'text-[#F4B400]' : 'text-slate-500')}
                    strokeWidth={isActive ? 2.25 : 1.9}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Footer Logout */}
        <div className={cn('p-3 border-t border-slate-200 bg-slate-50/70', isCollapsed ? 'flex justify-center' : '')}>
          <button
            onClick={() => logout()}
            title="Keluar Sesi (Logout)"
            className={cn(
              'flex items-center gap-2.5 w-full rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-slate-200 hover:border-rose-200 transition-colors font-semibold text-xs cursor-pointer',
              isCollapsed ? 'justify-center p-2.5' : 'px-3.5 py-2'
            )}
          >
            <LogOut className="w-4 h-4 shrink-0 text-rose-600" />
            {!isCollapsed && <span className="whitespace-nowrap">Keluar Sistem</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
