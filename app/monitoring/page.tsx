'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Server,
  MessageCircle,
  Clock,
  Cpu,
  Terminal,
  ExternalLink,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface ServerMonitorPayload {
  bothOnline: boolean;
  web: {
    online: boolean;
    port: number;
    uptimeSeconds: number;
    nodeVersion: string;
    rssMb: number;
    heapUsedMb: number;
    checkedAt: string;
  };
  baileys: {
    online: boolean;
    url: string;
    latencyMs: number;
    error: string | null;
    waConnectionState: string;
    userInfo: { id?: string; name?: string; phone?: string } | null;
    baileysVersion: string;
    inboundMessagesCount: number;
    contactsSyncedCount: number;
    recentLogs: Array<{
      id?: string;
      timestamp?: string;
      event?: string;
      details?: string;
      level?: string;
    }>;
  };
}

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h}j ${m}m ${s}d`;
}

export default function MonitoringPage() {
  const [status, setStatus] = useState<ServerMonitorPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/monitoring/status', { cache: 'no-store' });
      const parsed = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        data?: ServerMonitorPayload;
        error?: string;
      };
      if (res.ok && parsed.success && parsed.data) {
        setStatus(parsed.data);
        setError(null);
      } else {
        setError(parsed.error || 'Gagal memuat status monitoring server.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Koneksi ke endpoint monitoring gagal.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      void fetchStatus();
    }, 5000);
    return () => clearInterval(timer);
  }, [fetchStatus, autoRefresh]);

  const bothOnline = Boolean(status?.bothOnline);

  return (
    <div className="flex flex-col gap-5 pb-10 w-full max-w-[1440px] mx-auto">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
            <Activity className="w-5 h-5 text-[#0F4C81]" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                Monitoring Server GPS-CC &amp; Gateway WhatsApp
              </h1>
              {status && (
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full border',
                    bothOnline
                      ? 'bg-emerald-50 text-[#2E7D32] border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  )}
                >
                  {bothOnline ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-rose-600" />
                  )}
                  {bothOnline ? 'Kedua Server Aktif (2/2)' : 'Perlu Perhatian (1/2)'}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Pantauan real-time Next.js Command Center (Port 3000) dan Baileys WhatsApp Server (Port 3001).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="rounded border-slate-300 text-[#0F4C81]"
            />
            <span>Auto-Refresh (5 detik)</span>
          </label>
          <button
            type="button"
            onClick={() => void fetchStatus()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F4C81] hover:bg-[#0B3A63] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
          {error}
        </div>
      )}

      {/* Two Server Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card 1: Next.js Web App */}
        <div className="glass-card p-5 space-y-4 border-t-4 border-t-[#0F4C81]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center">
                <Server className="w-4 h-4 text-[#0F4C81]" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">1. Next.js Web Command Center</h2>
                <p className="text-[11px] text-slate-500">Portal Web GPS-CC (Port {status?.web.port || 3000})</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-[#2E7D32] border border-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5" /> AKTIF
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[10px] text-slate-500 flex items-center gap-1">
                <Clock className="w-3 h-3" /> Uptime
              </span>
              <p className="font-mono font-bold text-slate-900 mt-0.5">
                {status ? formatUptime(status.web.uptimeSeconds) : '-'}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[10px] text-slate-500 flex items-center gap-1">
                <Cpu className="w-3 h-3" /> Memori RSS
              </span>
              <p className="font-mono font-bold text-slate-900 mt-0.5">
                {status ? `${status.web.rssMb} MB` : '-'}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[10px] text-slate-500">Runtime</span>
              <p className="font-mono font-bold text-slate-900 mt-0.5">
                {status?.web.nodeVersion || '-'}
              </p>
            </div>
          </div>
        </div>

        {/* Card 2: Baileys WhatsApp Server */}
        <div
          className={cn(
            'glass-card p-5 space-y-4 border-t-4',
            status?.baileys.online ? 'border-t-[#2E7D32]' : 'border-t-rose-500'
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                <MessageCircle className="w-4 h-4 text-[#2E7D32]" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">2. Baileys WhatsApp Server</h2>
                <p className="text-[11px] text-slate-500 font-mono">{status?.baileys.url || 'http://localhost:3001'}</p>
              </div>
            </div>
            <span
              className={cn(
                'inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full border',
                status?.baileys.online
                  ? 'bg-emerald-50 text-[#2E7D32] border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              )}
            >
              {status?.baileys.online ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <XCircle className="w-3.5 h-3.5" />
              )}
              {status?.baileys.online ? 'AKTIF' : 'OFFLINE'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[10px] text-slate-500">Status Socket WA</span>
              <p className="font-mono font-bold text-slate-900 mt-0.5 uppercase">
                {status?.baileys.waConnectionState || '-'}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[10px] text-slate-500">Latensi API</span>
              <p className="font-mono font-bold text-slate-900 mt-0.5">
                {status ? `${status.baileys.latencyMs} ms` : '-'}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[10px] text-slate-500">Akun Bot WA</span>
              <p className="font-mono font-bold text-slate-900 mt-0.5 truncate">
                {status?.baileys.userInfo?.phone
                  ? `+${status.baileys.userInfo.phone}`
                  : status?.baileys.waConnectionState === 'qr_ready'
                    ? 'Siap Scan QR'
                    : 'Belum Login'}
              </p>
            </div>
          </div>

          {status?.baileys.error && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
              {status.baileys.error}
            </p>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-500">
              {status?.baileys.baileysVersion || ''} • Kontak tersinkron: {status?.baileys.contactsSyncedCount ?? 0}
            </span>
            <Link
              href="/whatsapp"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F4C81] hover:underline"
            >
              <span>Kelola Koneksi &amp; QR WA</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Desktop Monitor Info + Recent Baileys Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 glass-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[#0F4C81]" />
            <span>GUI Monitor Desktop PC (Auto-Start)</span>
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Saat PC menyala atau login Windows, skrip <code className="font-mono text-[#0F4C81]">start-all.bat</code> otomatis memunculkan aplikasi{' '}
            <strong>GPS-CC Server Monitor (Desktop GUI + System Tray)</strong> yang menampilkan status kedua server (Port 3000 &amp; 3001), PID, status koneksi WhatsApp, tombol Start/Restart/Stop, dan log langsung.
          </p>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-mono text-slate-700 space-y-1">
            <div>Launcher : start-all.bat / start-monitor.bat</div>
            <div>GUI App  : scripts\gps-cc-monitor.ps1</div>
            <div>Log File : logs\baileys-server.log &amp; logs\nextjs-server.log</div>
          </div>
        </div>

        <div className="lg:col-span-7 glass-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Log Aktivitas Terakhir Baileys Server ({status?.baileys.recentLogs.length ?? 0})
          </h3>
          {!status?.baileys.recentLogs.length ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              Belum ada log dari Baileys Server.
            </p>
          ) : (
            <div className="max-h-[260px] overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
              {status.baileys.recentLogs.map((log, idx) => (
                <div
                  key={log.id || `${log.timestamp}-${idx}`}
                  className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-[#0F4C81]">{log.event || 'LOG'}</span>
                    <p className="text-slate-700 mt-0.5 break-words">{log.details}</p>
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono shrink-0">
                    {log.timestamp ? new Date(log.timestamp).toLocaleTimeString('id-ID') : '-'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
