'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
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
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSidebar } from '@/hooks/useSidebar';
import { useAuth } from '@/hooks/useAuth';
import { BIDANG_META_MAP } from '@/constants/bidangCatalog';
import type { BidangPUPR } from '@/domain/models';
import {
  SIDEBAR_GROUPS,
  resolveActiveSidebarGroup,
  resolveSidebarGroupForHref,
  type SidebarGroupId,
} from '@/lib/motion/sidebarGroups';
import { TRANSITION_PRESETS, resolveTransition } from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { CollapsibleSection } from '@/components/motion/MotionPrimitives';

export function Sidebar() {
  const pathname = usePathname() || '/';
  const { isOpen, isCollapsed, close, setCollapsed, toggleCollapse } = useSidebar();
  const { user, logout } = useAuth();
  const { isMinimal } = useMotionPreferences();

  const [toggledGroups, setToggledGroups] = useState<Partial<Record<SidebarGroupId, boolean>>>({});

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      setCollapsed(true);
    }
  }, [pathname, setCollapsed]);

  const userBidang = user?.bidang as BidangPUPR | undefined;
  const bidangLabel =
    userBidang && BIDANG_META_MAP[userBidang] ? BIDANG_META_MAP[userBidang].shortLabel : 'Bidang';

  const userRole = user?.role;
  const userKecamatan = user?.kecamatan;

  const menuItems = useMemo(() => {
    const allMenuItems = [
      { icon: Home, label: 'Dashboard Utama', href: '/', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang'] },
      { icon: Activity, label: 'Command Center Terpadu', href: '/command-center', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang', 'upt'] },
      { icon: Map, label: 'SIMASET WebGIS', href: '/command-center/pusat-infrastruktur', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang', 'upt'] },
      { icon: FileSpreadsheet, label: 'Kinerja & Anggaran', href: '/command-center/kinerja-anggaran', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang'] },
      { icon: Bot, label: 'PURI AI PUPR', href: '/command-center/puri-ai', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang', 'upt'] },
      { icon: Network, label: 'Integrasi Data', href: '/command-center/integrasi', roles: ['super_admin', 'admin', 'operator'] },
      { icon: Globe, label: 'Portal Publik Warga', href: '/publik', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang', 'upt'] },
      { icon: Crown, label: userRole === 'kepala_dinas' ? 'Dashboard Kadis' : userRole === 'sekretaris_dinas' ? 'Dashboard Sekdis' : 'Dashboard Pimpinan', href: '/pimpinan', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas'] },
      { icon: Layers, label: userRole === 'bidang' ? `Portal ${bidangLabel}` : 'Portal 7 Bidang', href: '/bidang', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang'] },
      { icon: MapPin, label: userRole === 'upt' ? `Portal UPT ${userKecamatan || ''}`.trim() : 'Portal UPT Kecamatan', href: '/upt', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'upt'] },
      { icon: ClipboardCheck, label: 'Pelaporan Lapangan UPT', href: '/upt/pelaporan', roles: ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'upt'] },
      { icon: MessageCircle, label: userRole === 'bidang' ? 'Ruang Chat WA' : 'Ruang Chat Bidang', href: '/bidang/chat', roles: ['bidang', 'super_admin', 'admin', 'operator'] },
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

    const activeRole = userRole || 'super_admin';
    if (activeRole === 'upt') {
      return allMenuItems.filter((item) => item.roles.includes('upt'));
    }
    if (activeRole === 'bidang') {
      return allMenuItems
        .filter((item) => item.roles.includes('bidang'))
        .sort((a, b) => {
          const priority = (href: string) => (href === '/bidang' ? 0 : href === '/bidang/chat' ? 1 : 2);
          return priority(a.href) - priority(b.href);
        });
    }
    if (activeRole === 'kepala_dinas' || activeRole === 'sekretaris_dinas') {
      return allMenuItems
        .filter((item) => item.roles.includes(activeRole))
        .sort((a, b) => (a.href === '/pimpinan' ? -1 : b.href === '/pimpinan' ? 1 : 0));
    }
    return allMenuItems;
  }, [userRole, userKecamatan, bidangLabel]);

  const activeGroupId = useMemo(() => resolveActiveSidebarGroup(pathname), [pathname]);

  const isGroupExpanded = (groupId: SidebarGroupId, defaultOpen: boolean) => {
    const manual = toggledGroups[groupId];
    if (typeof manual === 'boolean') return manual;
    if (activeGroupId === groupId) return true;
    return defaultOpen;
  };

  const toggleGroup = (groupId: SidebarGroupId, defaultOpen: boolean) => {
    const currentlyExpanded = isGroupExpanded(groupId, defaultOpen);
    setToggledGroups((prev) => ({ ...prev, [groupId]: !currentlyExpanded }));
  };

  const groupedMenu = useMemo(() => {
    return SIDEBAR_GROUPS.map((group) => ({
      ...group,
      items: menuItems.filter((item) => resolveSidebarGroupForHref(item.href) === group.id),
    })).filter((group) => group.items.length > 0);
  }, [menuItems]);

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={resolveTransition(TRANSITION_PRESETS.modal, isMinimal)}
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs z-40 md:hidden"
            onClick={close}
          />
        )}
      </AnimatePresence>

      <aside
        data-collapsed={isCollapsed ? 'true' : 'false'}
        aria-label="Navigasi Utama"
        className={cn(
          'h-screen fixed left-0 top-0 bg-white border-r border-slate-200 z-50 flex flex-col transition-[width,transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:translate-x-0 overflow-hidden shadow-sm',
          isOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full',
          isCollapsed ? 'w-[76px]' : 'w-[252px]'
        )}
      >
        {/* PUPR & Kab. Garut Top Identity Bar */}
        <div className="h-1 w-full bg-gradient-to-r from-[#0F4C81] via-[#F4B400] to-[#2E7D32] shrink-0" />

        {/* Logo Area */}
        <div
          className={cn(
            'px-4 py-4 border-b border-slate-200 flex items-center gap-3 transition-[padding] duration-200',
            isCollapsed && 'justify-center px-3'
          )}
        >
          <motion.div
            whileHover={isMinimal ? undefined : { scale: 1.04 }}
            transition={resolveTransition(TRANSITION_PRESETS.micro, isMinimal)}
            className="w-10 h-10 shrink-0 rounded-lg overflow-hidden border border-slate-200 bg-slate-50 p-1 flex items-center justify-center"
          >
            <img src="/favicon.ico" alt="Logo PUPR Kab. Garut" className="w-full h-full object-contain" />
          </motion.div>

          <AnimatePresence initial={false}>
            {!isCollapsed && (
              <motion.div
                initial={isMinimal ? { opacity: 1 } : { opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={isMinimal ? { opacity: 0 } : { opacity: 0, x: -6 }}
                transition={resolveTransition(TRANSITION_PRESETS.hover, isMinimal)}
                className="flex flex-col min-w-0"
              >
                <span className="text-xs font-extrabold text-[#0F4C81] tracking-wide leading-tight truncate">
                  DINAS PUPR GARUT
                </span>
                <span className="text-[11px] text-slate-500 font-medium leading-tight mt-0.5 truncate">
                  Smart Command Center
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          <button
            type="button"
            onClick={close}
            className="md:hidden text-slate-400 hover:text-slate-700 shrink-0 ml-auto cursor-pointer p-1 rounded-md hover:bg-slate-100 transition-colors"
            aria-label="Tutup Menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Menu Items */}
        <div className="flex-1 overflow-y-auto py-3 px-2.5 custom-scrollbar">
          <nav className="space-y-3" aria-label="Menu Modul GPS-CC">
            {groupedMenu.map((group) => {
              const expanded = isCollapsed ? true : isGroupExpanded(group.id, group.defaultOpen);
              return (
                <div key={group.id} className="space-y-1">
                  {!isCollapsed ? (
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id, group.defaultOpen)}
                      aria-expanded={expanded}
                      data-testid={`sidebar-group-${group.id}`}
                      className="w-full flex items-center justify-between px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                    >
                      <span className="truncate">{group.label}</span>
                      <motion.span
                        animate={{ rotate: expanded ? 0 : -90 }}
                        transition={resolveTransition(TRANSITION_PRESETS.micro, isMinimal)}
                        className="inline-flex shrink-0"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </motion.span>
                    </button>
                  ) : (
                    <div className="mx-3 my-1 border-t border-slate-100 first:hidden" />
                  )}

                  <CollapsibleSection open={expanded}>
                    <div className="space-y-0.5">
                      {group.items.map((item) => {
                        const isActive = pathname === item.href;
                        return (
                          <Link
                            href={item.href}
                            key={item.href}
                            title={isCollapsed ? item.label : undefined}
                            aria-current={isActive ? 'page' : undefined}
                            onClick={() => {
                              if (typeof window !== 'undefined' && window.innerWidth < 768) {
                                close();
                              }
                            }}
                            className={cn(
                              'group relative w-full flex items-center gap-3 rounded-lg text-[13px] transition-colors duration-150',
                              isCollapsed ? 'justify-center p-2.5' : 'px-3 py-2',
                              isActive
                                ? 'text-white font-semibold'
                                : 'text-slate-600 hover:bg-slate-100/90 hover:text-[#0F4C81]'
                            )}
                          >
                            {isActive && (
                              <motion.span
                                layoutId={isMinimal ? undefined : 'sidebar-active-pill'}
                                transition={resolveTransition(TRANSITION_PRESETS.morph, isMinimal)}
                                className="absolute inset-0 rounded-lg bg-[#0F4C81] shadow-xs"
                                aria-hidden="true"
                              />
                            )}
                            <motion.span
                              whileHover={isMinimal ? undefined : { scale: 1.08 }}
                              transition={resolveTransition(TRANSITION_PRESETS.micro, isMinimal)}
                              className="relative z-10 inline-flex shrink-0"
                            >
                              <item.icon
                                className={cn(
                                  'w-4 h-4 shrink-0 transition-colors duration-150',
                                  isActive
                                    ? 'text-[#F4B400]'
                                    : 'text-slate-500 group-hover:text-[#0F4C81]'
                                )}
                                strokeWidth={isActive ? 2.25 : 1.9}
                              />
                            </motion.span>
                            {!isCollapsed && (
                              <span className="relative z-10 truncate">{item.label}</span>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  </CollapsibleSection>
                </div>
              );
            })}
          </nav>
        </div>

        {/* Footer Collapse Toggle + Logout */}
        <div
          className={cn(
            'p-3 border-t border-slate-200 bg-slate-50/70 space-y-2',
            isCollapsed ? 'flex flex-col items-center' : ''
          )}
        >
          <button
            type="button"
            onClick={toggleCollapse}
            data-testid="sidebar-collapse-footer-btn"
            aria-label={isCollapsed ? 'Perluas Sidebar' : 'Ciutkan Sidebar'}
            title={isCollapsed ? 'Perluas Sidebar' : 'Ciutkan Sidebar'}
            className={cn(
              'hidden md:flex items-center gap-2 w-full rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 transition-colors font-medium text-xs cursor-pointer',
              isCollapsed ? 'justify-center p-2' : 'px-3 py-1.5 justify-between'
            )}
          >
            {!isCollapsed && <span className="truncate">Ciutkan Menu</span>}
            {isCollapsed ? (
              <ChevronRight className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronLeft className="w-4 h-4 shrink-0" />
            )}
          </button>

          <button
            type="button"
            onClick={() => logout()}
            title="Keluar Sesi (Logout)"
            className={cn(
              'flex items-center gap-2.5 w-full rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-slate-200 hover:border-rose-200 transition-colors font-semibold text-xs cursor-pointer active:scale-[0.98]',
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
