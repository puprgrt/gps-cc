'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Bot,
  Camera,
  ExternalLink,
  FileSpreadsheet,
  LayoutDashboard,
  Map as MapIcon,
  Maximize2,
  MessageSquare,
  Minimize2,
  Moon,
  Network,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Sun,
  ZapOff,
} from 'lucide-react';
import { formatClock } from '@/components/command-center/CommandCenterPrimitives';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { MotionPageContainer } from '@/components/motion/MotionPrimitives';
import { TRANSITION_PRESETS, resolveTransition } from '@/lib/motion/tokens';

const NAV_ITEMS = [
  { href: '/command-center', label: 'Ikhtisar', icon: LayoutDashboard },
  { href: '/command-center/pusat-pengaduan', label: 'Pengaduan', icon: MessageSquare },
  { href: '/command-center/pusat-infrastruktur', label: 'SIMASET WebGIS', icon: MapIcon },
  { href: '/command-center/kinerja-anggaran', label: 'Kinerja', icon: FileSpreadsheet },
  { href: '/command-center/puri-ai', label: 'PURI AI', icon: Bot },
  { href: '/command-center/pusat-cctv', label: 'CCTV', icon: Camera },
  { href: '/command-center/operasional-server', label: 'Server & NOC', icon: Server },
  { href: '/command-center/integrasi', label: 'Integrasi', icon: Network },
];

const THEME_STORAGE_KEY = 'gpscc_cc_theme';
const FULLSCREEN_STORAGE_KEY = 'gpscc_cc_fullscreen';
const FULLSCREEN_SYNC_EVENT = 'gpscc-cc-fullscreen-change';

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

function getNativeFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as FullscreenDocument;
  return doc.fullscreenElement || doc.webkitFullscreenElement || null;
}

function readStoredFullscreen(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(FULLSCREEN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeStoredFullscreen(active: boolean) {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.sessionStorage.setItem(FULLSCREEN_STORAGE_KEY, '1');
    } else {
      window.sessionStorage.removeItem(FULLSCREEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failure
  }
  window.dispatchEvent(new Event(FULLSCREEN_SYNC_EVENT));
}

function getFullscreenSnapshot(): boolean {
  return Boolean(getNativeFullscreenElement()) || readStoredFullscreen();
}

function getFullscreenServerSnapshot(): boolean {
  return false;
}

function subscribeFullscreen(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  document.addEventListener('fullscreenchange', handler);
  document.addEventListener('webkitfullscreenchange', handler);
  window.addEventListener(FULLSCREEN_SYNC_EVENT, handler);
  return () => {
    document.removeEventListener('fullscreenchange', handler);
    document.removeEventListener('webkitfullscreenchange', handler);
    window.removeEventListener(FULLSCREEN_SYNC_EVENT, handler);
  };
}

export function CommandCenterShell({
  title,
  subtitle,
  dataSource = 'local',
  lastUpdated,
  refreshing = false,
  onRefresh,
  headerActions,
  children,
}: {
  title: string;
  subtitle?: string;
  dataSource?: 'supabase' | 'hybrid' | 'local';
  lastUpdated?: Date | null;
  refreshing?: boolean;
  onRefresh?: () => void;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || '/command-center';
  const { isMinimal, toggleMode } = useMotionPreferences();

  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const isFullscreen = useSyncExternalStore(
    subscribeFullscreen,
    getFullscreenSnapshot,
    getFullscreenServerSnapshot
  );
  const [clockText, setClockText] = useState('--:--:--');

  useEffect(() => {
    const hydrateTimer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
        if (saved === 'light' || saved === 'dark') {
          setTheme(saved);
        }
      } catch {
        // Ignore storage failure
      }
      setClockText(formatClock(new Date()));
    }, 0);

    const ticker = window.setInterval(() => {
      setClockText(formatClock(new Date()));
    }, 1000);

    return () => {
      window.clearTimeout(hydrateTimer);
      window.clearInterval(ticker);
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      if (!getNativeFullscreenElement() && readStoredFullscreen()) {
        writeStoredFullscreen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        writeStoredFullscreen(false);
        const doc = document as FullscreenDocument;
        if (getNativeFullscreenElement()) {
          if (doc.exitFullscreen) {
            void doc.exitFullscreen().catch(() => {});
          } else if (doc.webkitExitFullscreen) {
            void Promise.resolve(doc.webkitExitFullscreen()).catch(() => {});
          }
        }
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const exitFullscreenState = async () => {
    writeStoredFullscreen(false);
    try {
      const doc = document as FullscreenDocument;
      if (getNativeFullscreenElement()) {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      }
    } catch {
      // Abaikan jika browser menolak exitFullscreen
    }
  };

  const toggleFullscreen = async () => {
    const next = !isFullscreen;
    writeStoredFullscreen(next);
    try {
      const doc = document as FullscreenDocument;
      if (next && !getNativeFullscreenElement()) {
        // Gunakan document.documentElement agar elemen fullscreen tidak ter-unmount saat berpindah tab/route Next.js
        const el = document.documentElement as FullscreenElement;
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
      } else if (!next && getNativeFullscreenElement()) {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      }
    } catch {
      // Kiosk fallback class (.cc-kiosk-active) tetap aktif walau API Fullscreen browser/iframe diblokir
    }
  };

  const sourceLabel =
    dataSource === 'supabase'
      ? 'SUPABASE LIVE'
      : dataSource === 'hybrid'
        ? 'HYBRID SYNC'
        : 'SINKRON LOKAL';

  return (
    <div
      data-cc-theme={theme}
      data-fullscreen={isFullscreen ? 'true' : 'false'}
      className={`command-center-theme min-h-screen w-full transition-colors duration-300 ${
        isFullscreen ? 'cc-kiosk-active' : ''
      }`}
    >
      {/* Top PUPR Header Bar */}
      <header className="sticky top-0 z-40 border-b border-[var(--cc-border)] bg-[var(--cc-header)] text-white shadow-md">
        <div className="h-[3px] w-full bg-gradient-to-r from-[#0F4C81] via-[#F4B400] to-[#0F4C81]" />

        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:px-5 xl:flex-nowrap">
          {/* Zone 1: Brand & Source */}
          <div className="flex min-w-0 items-center gap-2.5 xl:max-w-[360px] 2xl:max-w-[440px]">
            <Link
              href="/"
              onClick={() => {
                if (isFullscreen) {
                  void exitFullscreenState();
                }
              }}
              title="Kembali ke Portal Utama"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/15 bg-white/10 text-white transition hover:border-[#F4B400] hover:text-[#F4B400] active:scale-95"
            >
              <ArrowLeft size={15} />
            </Link>
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#F4B400] font-black text-[#071326] shadow-sm">
              <ShieldCheck size={17} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-extrabold tracking-wide text-white sm:text-sm">
                  PUPR COMMAND CENTER
                </span>
                <span className="hidden shrink-0 whitespace-nowrap rounded border border-[#F4B400]/45 bg-[#F4B400]/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#F4B400] sm:inline-block">
                  {sourceLabel}
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-300">{title}</p>
            </div>
          </div>

          {/* Zone 2: Primary Command Center Navigation */}
          <nav
            aria-label="Navigasi Command Center"
            className="order-3 flex w-full items-center gap-1 overflow-x-auto pb-0.5 xl:order-none xl:w-auto xl:pb-0"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/command-center'
                  ? pathname === '/command-center'
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
                    active ? 'text-white' : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={isMinimal ? undefined : 'cc-shell-nav-pill'}
                      transition={resolveTransition(TRANSITION_PRESETS.morph, isMinimal)}
                      className="absolute inset-0 rounded-lg bg-[#0F4C81] ring-1 ring-[#F4B400]/75"
                      aria-hidden="true"
                    />
                  )}
                  <Icon
                    size={14}
                    className={`relative z-10 ${active ? 'text-[#F4B400]' : 'text-slate-300'}`}
                  />
                  <span className="relative z-10">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: Clock & Display Controls */}
          <div className="flex shrink-0 items-center gap-1.5">
            {headerActions}
            <Link
              href="/publik"
              target="_blank"
              rel="noopener noreferrer"
              title="Buka Portal Publik Warga"
              className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-[#F4B400]/40 bg-[#F4B400]/10 px-2.5 py-1.5 text-xs font-bold text-[#F4B400] transition hover:bg-[#F4B400]/20"
            >
              <ExternalLink size={12} />
              <span>Portal Publik</span>
            </Link>

            <div className="hidden items-center gap-1.5 rounded-lg border border-white/15 bg-black/25 px-2.5 py-1.5 font-mono text-xs font-bold text-[#F4B400] tabular-nums sm:flex">
              <span>{clockText}</span>
              <span className="text-[10px] text-slate-300">WIB</span>
            </div>

            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                title="Muat ulang data terkini"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-60"
              >
                <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
                <span className="hidden sm:inline">Sync</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleMode}
              data-testid="cc-motion-mode-btn"
              aria-pressed={isMinimal}
              title={isMinimal ? 'Animasi Minimal Aktif' : 'Animasi Standar Aktif'}
              aria-label={isMinimal ? 'Aktifkan Animasi Standar' : 'Aktifkan Mode Animasi Minimal'}
              className={`grid h-8 w-8 place-items-center rounded-lg border transition active:scale-95 ${
                isMinimal
                  ? 'border-[#F4B400] bg-[#F4B400]/20 text-[#F4B400]'
                  : 'border-white/15 bg-white/10 text-white hover:border-[#F4B400] hover:text-[#F4B400]'
              }`}
            >
              {isMinimal ? <ZapOff size={14} /> : <Sparkles size={14} />}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              data-testid="cc-theme-btn"
              title={theme === 'dark' ? 'Ubah ke Tema Terang PUPR' : 'Ubah ke Tema Gelap NOC'}
              aria-label={theme === 'dark' ? 'Tema Terang' : 'Tema Gelap'}
              className="grid h-8 w-8 place-items-center rounded-lg border border-white/15 bg-white/10 text-white transition hover:border-[#F4B400] hover:text-[#F4B400] active:scale-95"
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            </button>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              data-testid="cc-fullscreen-btn"
              title={isFullscreen ? 'Keluar Layar Penuh (Esc)' : 'Tampilan Layar Penuh'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4B400] px-2.5 py-1.5 text-xs font-extrabold text-[#071326] transition hover:bg-[#D99F00] active:scale-95"
            >
              {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              <span className="hidden md:inline">{isFullscreen ? 'Keluar' : 'Layar Penuh'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1680px] px-3 py-4 sm:px-5 sm:py-5">
        {subtitle && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[var(--cc-text-muted)]">{subtitle}</p>
            {lastUpdated && (
              <p className="font-mono text-[11px] text-[var(--cc-text-faint)]">
                Pembaruan terakhir: {formatClock(lastUpdated)} WIB
              </p>
            )}
          </div>
        )}
        <MotionPageContainer key={pathname} variant="fadeOnly">
          {children}
        </MotionPageContainer>
      </main>

      {/* Footer */}
      <footer className="mx-auto max-w-[1680px] border-t border-[var(--cc-border)] px-3 py-3 text-[11px] text-[var(--cc-text-faint)] sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            Dinas Pekerjaan Umum dan Penataan Ruang Kabupaten Garut · Sistem Informasi Pengaduan &
            Operasional Infrastruktur
          </span>
          <span className="font-mono">
            Mode {theme === 'dark' ? 'NOC Dark' : 'PUPR Day Light'}
            {isFullscreen ? ' · Layar Penuh Aktif (Tekan Esc untuk keluar)' : ''}
          </span>
        </div>
      </footer>
    </div>
  );
}
