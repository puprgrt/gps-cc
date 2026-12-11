'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Cpu,
  HardDrive,
  Radio,
  Server,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import {
  computeServicePortfolio,
  getLatestHeartbeats,
} from '@/lib/commandCenterAnalytics';
import { CommandCenterShell } from '@/components/command-center/CommandCenterShell';
import {
  CcEmptyState,
  CcMetricCard,
  CcPanel,
  CcStatusBadge,
  formatClock,
  formatDateTime,
  formatDuration,
  formatNumber,
} from '@/components/command-center/CommandCenterPrimitives';
import { useCommandCenterData } from '@/components/command-center/useCommandCenterData';

export default function ServerOperationsHub() {
  const { data, monitor, error, monitorError, refreshing, lastUpdated, reload, setError } =
    useCommandCenterData({ includeMonitor: true, refreshIntervalMs: 15000 });

  const [recording, setRecording] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const latestHeartbeats = useMemo(
    () => getLatestHeartbeats(data.heartbeats),
    [data.heartbeats]
  );
  const portfolio = useMemo(() => computeServicePortfolio(data.incidents), [data.incidents]);

  const webOnline = Boolean(monitor?.web?.online);
  const waOnline = Boolean(monitor?.baileys?.online);
  const rssMb = monitor?.web?.rssMb ?? 0;
  const heapUsedMb = monitor?.web?.heapUsedMb ?? 0;

  async function handleRecordSnapshot() {
    setRecording(true);
    setNotice(null);
    setError(null);
    try {
      const memPercent =
        rssMb > 0 ? Math.min(99, Math.max(1, Math.round((heapUsedMb / rssMb) * 100))) : undefined;
      const res = await fetch('/api/command-center', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'RECORD_HEARTBEAT',
          service_name: 'gps-cc-web',
          status: webOnline ? 'ONLINE' : 'DEGRADED',
          latency_ms: monitor?.baileys?.latencyMs ?? 12,
          memory_percent: memPercent,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal merekam snapshot telemetri.');
      }
      setNotice('Snapshot telemetri runtime berhasil direkam ke jejak operasional.');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal merekam snapshot server.');
    } finally {
      setRecording(false);
    }
  }

  return (
    <CommandCenterShell
      title="Operasional Server, WhatsApp Gateway & Layanan PUPR"
      subtitle="Probe real-time aplikasi web Next.js, socket WhatsApp Gateway Baileys PURI, konektor integrasi, dan portofolio 8 layanan Dinas PUPR."
      dataSource={data.dataSource}
      lastUpdated={lastUpdated}
      refreshing={refreshing}
      onRefresh={() => void reload()}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <CcMetricCard
            label="Aplikasi Web GPS-CC"
            value={webOnline ? 'ONLINE' : 'OFFLINE'}
            helper={
              monitor?.web
                ? `Uptime ${formatDuration(monitor.web.uptimeSeconds)} · ${monitor.web.nodeVersion}`
                : 'Memeriksa probe server…'
            }
            tone={webOnline ? 'green' : 'red'}
            icon={<Server size={18} />}
          />
          <CcMetricCard
            label="WhatsApp Gateway PURI"
            value={waOnline ? 'ONLINE' : 'OFFLINE'}
            helper={
              monitor?.baileys
                ? `State ${monitor.baileys.waConnectionState} · ${monitor.baileys.latencyMs} ms`
                : monitorError || 'Gateway belum terhubung'
            }
            tone={waOnline ? 'green' : 'gold'}
            icon={<Wifi size={18} />}
          />
          <CcMetricCard
            label="Memori Runtime Web"
            value={`${rssMb} MB`}
            helper={`Heap aktif ${heapUsedMb} MB pada proses Next.js`}
            tone="blue"
            icon={<Cpu size={18} />}
          />
          <CcMetricCard
            label="Snapshot Telemetri"
            value={formatNumber(data.heartbeats.length)}
            helper={`${formatNumber(data.integrations.length)} integrasi terdaftar`}
            tone="gold"
            icon={<HardDrive size={18} />}
          />
        </div>

        {(error || monitorError) && (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-[var(--cc-pupr-amber)]"
          >
            {error || monitorError}
          </div>
        )}

        {notice && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-[var(--cc-pupr-green)]">
            {notice}
          </div>
        )}

        <div className="grid gap-4 xl:grid-cols-12">
          {/* Live Runtime Probes */}
          <CcPanel
            title="Probe Kesehatan Layanan Aktual"
            description="Pembacaan langsung tanpa nilai simulasi dari runtime aplikasi dan gateway WhatsApp."
            className="xl:col-span-7"
            action={
              <button
                type="button"
                onClick={() => void handleRecordSnapshot()}
                disabled={recording}
                data-testid="cc-record-heartbeat-btn"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4B400] px-3 py-1.5 text-xs font-extrabold text-[#071326] transition hover:bg-[#D99F00] disabled:opacity-50"
              >
                <Activity size={13} />
                <span>{recording ? 'Merekam…' : 'Rekam Snapshot Server'}</span>
              </button>
            }
          >
            <div className="space-y-3">
              <div className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-[var(--cc-text)]">
                      GPS-CC Web Application (Port {monitor?.web?.port ?? 3000})
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-[var(--cc-text-muted)]">
                      {monitor?.web
                        ? `Node ${monitor.web.nodeVersion} · RSS ${monitor.web.rssMb} MB · Heap ${monitor.web.heapUsedMb} MB · Diperiksa ${formatClock(monitor.web.checkedAt)}`
                        : 'Probe web belum tersedia.'}
                    </p>
                  </div>
                  <CcStatusBadge status={webOnline ? 'ONLINE' : 'OFFLINE'} />
                </div>
              </div>

              <div className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-[var(--cc-text)]">
                      WhatsApp Gateway Baileys (PURI)
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-[var(--cc-text-muted)]">
                      {monitor?.baileys
                        ? `Socket: ${monitor.baileys.waConnectionState} · Latensi: ${monitor.baileys.latencyMs} ms · Pesan masuk: ${formatNumber(monitor.baileys.inboundMessagesCount ?? 0)}`
                        : 'Gateway WhatsApp tidak aktif / belum dikonfigurasi.'}
                    </p>
                    {monitor?.baileys?.error && (
                      <p className="mt-1 text-xs text-[var(--cc-pupr-amber)]">
                        {monitor.baileys.error}
                      </p>
                    )}
                  </div>
                  <CcStatusBadge status={waOnline ? 'ONLINE' : 'OFFLINE'} />
                </div>
              </div>

              {latestHeartbeats.length > 0 && (
                <div className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-4">
                  <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[var(--cc-text-muted)]">
                    Riwayat Snapshot Tersimpan
                  </p>
                  <div className="divide-y divide-[var(--cc-border)]">
                    {latestHeartbeats.map((hb) => (
                      <div
                        key={hb.service_name}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0"
                      >
                        <div>
                          <p className="font-bold text-[var(--cc-text)]">{hb.service_name}</p>
                          <p className="font-mono text-[11px] text-[var(--cc-text-muted)]">
                            {formatDateTime(hb.observed_at)} · Memori {hb.memory_percent ?? '—'}% ·
                            Latensi {hb.latency_ms ?? '—'} ms
                          </p>
                        </div>
                        <CcStatusBadge status={hb.status} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </CcPanel>

          {/* Integrations & 8 Layanan */}
          <div className="space-y-4 xl:col-span-5">
            <CcPanel
              title="Status Konektor & Integrasi"
              description="Sinkronisasi SIMBG, WhatsApp PURI, dan layanan eksternal."
            >
              {data.integrations.length > 0 ? (
                <div className="divide-y divide-[var(--cc-border)]">
                  {data.integrations.map((intg) => (
                    <div
                      key={intg.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[var(--cc-text)]">
                          {intg.display_name}
                        </p>
                        <p className="truncate font-mono text-[11px] text-[var(--cc-text-faint)]">
                          {intg.provider} · {intg.integration_key}
                        </p>
                      </div>
                      <CcStatusBadge status={intg.status} />
                    </div>
                  ))}
                </div>
              ) : (
                <CcEmptyState
                  icon={<Radio size={20} />}
                  title="Belum ada konektor integrasi eksternal"
                  description="Status konektor muncul otomatis setelah integrasi SIMBG atau gateway eksternal didaftarkan."
                />
              )}
            </CcPanel>

            <CcPanel
              title="Portofolio 8 Layanan Publik PUPR"
              description="Klasifikasi laporan masuk pada 8 layanan strategis Dinas PUPR."
            >
              <div className="grid grid-cols-2 gap-2.5">
                {portfolio.map((svc) => (
                  <div
                    key={svc.key}
                    className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3"
                  >
                    <p className="text-[11px] font-bold text-[var(--cc-text-muted)]">{svc.label}</p>
                    <p className="mt-1 font-mono text-xl font-extrabold text-[var(--cc-text)] tabular-nums">
                      {formatNumber(svc.matchedTickets)}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-[var(--cc-text-faint)]">
                      {svc.bidang.replaceAll('_', ' ')}
                    </p>
                  </div>
                ))}
              </div>
            </CcPanel>
          </div>
        </div>

        {/* Audit Events */}
        <CcPanel
          title="Jejak Audit Operasional"
          description="Rekaman perubahan status, disposisi, registrasi aset, kamera, dan snapshot server."
        >
          {data.auditEvents.length > 0 ? (
            <div className="divide-y divide-[var(--cc-border)]">
              {data.auditEvents.slice(0, 12).map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs first:pt-0 last:pb-0"
                >
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={14} className="shrink-0 text-[#F4B400]" />
                    <span className="font-bold text-[var(--cc-text)]">{ev.action}</span>
                    <span className="text-[var(--cc-text-faint)]">·</span>
                    <span className="text-[var(--cc-text-muted)]">
                      {ev.actor_name || 'Sistem'}
                    </span>
                    {ev.entity_id && (
                      <span className="font-mono text-[11px] text-[var(--cc-text-faint)]">
                        #{ev.entity_id}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-[var(--cc-text-faint)]">
                    {formatDateTime(ev.created_at)} · {ev.entity_type}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <CcEmptyState
              icon={<CheckCircle2 size={20} />}
              title="Belum ada aktivitas audit tercatat"
              description="Setiap aksi operator di Command Center tercatat otomatis pada jejak audit ini."
            />
          )}
        </CcPanel>
      </div>
    </CommandCenterShell>
  );
}
