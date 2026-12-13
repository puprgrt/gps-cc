'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  MapPin,
  Plus,
  Radio,
  Server,
  ShieldCheck,
  Users,
  Wifi,
} from 'lucide-react';
import { BIDANG_LIST_ORDER, BIDANG_META_MAP } from '@/constants/bidangCatalog';
import { UPT_KECAMATAN_LIST } from '@/constants/uptCatalog';
import {
  computeServicePortfolio,
  getLatestHeartbeats,
} from '@/lib/commandCenterAnalytics';
import type {
  FieldOfficerActivityRecord,
  OperationalAlertItem,
  OutageAnalyticsSummary,
  ServiceOutageRecord,
  UnitReadinessItem,
} from '@/lib/operationsMonitoring';
import { AnimatePresence, motion } from 'motion/react';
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
import { CollapsibleSection, StaggerGroup, StaggerItem, useMotionPreferences } from '@/components/motion';
import { ENTRANCE_VARIANTS, TRANSITION_PRESETS } from '@/lib/motion';

interface OperationsPayload {
  outages: ServiceOutageRecord[];
  officerActivities: FieldOfficerActivityRecord[];
  mttrSummary: OutageAnalyticsSummary;
  alerts: OperationalAlertItem[];
  readiness: {
    bidangReadiness: UnitReadinessItem[];
    uptReadiness: UnitReadinessItem[];
  };
}

export default function ServerOperationsHub() {
  const { isMinimal } = useMotionPreferences();
  const { data, monitor, error, monitorError, refreshing, lastUpdated, reload, setError } =
    useCommandCenterData({ includeMonitor: true, refreshIntervalMs: 15000 });

  const [ops, setOps] = useState<OperationsPayload | null>(null);
  const [recording, setRecording] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Outage form
  const [showOutageForm, setShowOutageForm] = useState(false);
  const [outageService, setOutageService] = useState('WhatsApp Gateway PURI');
  const [outageSeverity, setOutageSeverity] = useState<'WARNING' | 'CRITICAL'>('WARNING');
  const [outageSummary, setOutageSummary] = useState('');
  const [savingOutage, setSavingOutage] = useState(false);

  // Field officer check-in form
  const [officerName, setOfficerName] = useState('');
  const [officerBidang, setOfficerBidang] = useState('BINA_MARGA');
  const [officerDistrict, setOfficerDistrict] = useState('Tarogong Kidul');
  const [officerActivityType, setOfficerActivityType] =
    useState<FieldOfficerActivityRecord['activity_type']>('PENANGANAN_TIKET');
  const [officerStatus, setOfficerStatus] =
    useState<FieldOfficerActivityRecord['status']>('BERTUGAS');
  const [officerRef, setOfficerRef] = useState('');
  const [savingOfficer, setSavingOfficer] = useState(false);

  const loadOperations = useCallback(async () => {
    try {
      const res = await fetch('/api/command-center/operations', { cache: 'no-store' });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        data?: OperationsPayload;
      };
      if (res.ok && json.success && json.data) {
        setOps(json.data);
      }
    } catch {
      // Ignore silent refresh error
    }
  }, []);

  useEffect(() => {
    void loadOperations();
  }, [loadOperations]);

  const latestHeartbeats = useMemo(
    () => getLatestHeartbeats(data.heartbeats),
    [data.heartbeats]
  );
  const portfolio = useMemo(() => computeServicePortfolio(data.incidents), [data.incidents]);

  const webOnline = Boolean(monitor?.web?.online);
  const waOnline = Boolean(monitor?.baileys?.online);
  const rssMb = monitor?.web?.rssMb ?? 0;
  const heapUsedMb = monitor?.web?.heapUsedMb ?? 0;

  async function handleRefreshAll() {
    await Promise.all([reload(), loadOperations()]);
  }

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
      await handleRefreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal merekam snapshot server.');
    } finally {
      setRecording(false);
    }
  }

  async function handleRecordOutage(e: React.FormEvent) {
    e.preventDefault();
    if (!outageService.trim() || !outageSummary.trim()) return;
    setSavingOutage(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/command-center/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'RECORD_OUTAGE',
          service_name: outageService.trim(),
          severity: outageSeverity,
          summary: outageSummary.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal mencatat gangguan layanan.');
      }
      setOutageSummary('');
      setShowOutageForm(false);
      setNotice(`Insiden gangguan layanan ${outageService} tercatat dan memicu peringatan.`);
      await loadOperations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat gangguan.');
    } finally {
      setSavingOutage(false);
    }
  }

  async function handleResolveOutage(outageId: string) {
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/command-center/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'RESOLVE_OUTAGE',
          outage_id: outageId,
          root_cause: 'Pemulihan & sinkronisasi ulang oleh operator Command Center.',
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal menandai gangguan pulih.');
      }
      setNotice('Gangguan layanan ditandai pulih (MTTR & ketersediaan diperbarui).');
      await loadOperations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memulihkan status gangguan.');
    }
  }

  async function handleLogOfficerActivity(e: React.FormEvent) {
    e.preventDefault();
    if (!officerName.trim() || !officerDistrict.trim()) return;
    setSavingOfficer(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/command-center/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'LOG_OFFICER_ACTIVITY',
          officer_name: officerName.trim(),
          unit_label: `Tim ${BIDANG_META_MAP[officerBidang as keyof typeof BIDANG_META_MAP]?.shortLabel || officerBidang} · ${officerDistrict}`,
          bidang: officerBidang,
          district: officerDistrict,
          activity_type: officerActivityType,
          status: officerStatus,
          ticket_or_asset_ref: officerRef.trim() || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal mencatat aktivitas petugas lapangan.');
      }
      setOfficerName('');
      setOfficerRef('');
      setNotice('Check-in aktivitas petugas lapangan berhasil direkam.');
      await loadOperations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat aktivitas petugas.');
    } finally {
      setSavingOfficer(false);
    }
  }

  const alerts = ops?.alerts || [];
  const outages = ops?.outages || [];
  const officerActivities = ops?.officerActivities || [];
  const mttrSummary = ops?.mttrSummary || {
    activeOutages: 0,
    resolvedOutages: 0,
    mttrMinutes: 0,
    availabilityPct: 100,
  };
  const bidangReadiness = ops?.readiness?.bidangReadiness || [];
  const uptReadiness = ops?.readiness?.uptReadiness || [];

  return (
    <CommandCenterShell
      title="Pusat Operasional, Monitoring Jaringan & Kesiapan Unit"
      subtitle="Pemantauan jaringan & WhatsApp, peringatan layanan terputus, MTTR pemulihan gangguan, aktivitas petugas lapangan, dan kesiapan Bidang/UPT."
      dataSource={data.dataSource}
      lastUpdated={lastUpdated}
      refreshing={refreshing}
      onRefresh={() => void handleRefreshAll()}
    >
      <div className="space-y-4">
        <StaggerGroup className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StaggerItem>
            <CcMetricCard
              label="Aplikasi Web GPS-CC"
              value={webOnline ? 'ONLINE' : 'OFFLINE'}
              helper={
                monitor?.web
                  ? `Uptime ${formatDuration(monitor.web.uptimeSeconds)} · ${rssMb} MB RSS`
                  : 'Memeriksa probe server…'
              }
              tone={webOnline ? 'green' : 'red'}
              icon={<Server size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Koneksi WhatsApp PURI"
              value={waOnline ? 'ONLINE' : 'TERPUTUS'}
              helper={
                monitor?.baileys
                  ? `State ${monitor.baileys.waConnectionState} · ${monitor.baileys.latencyMs} ms`
                  : monitorError || 'Gateway belum terhubung'
              }
              tone={waOnline ? 'green' : 'gold'}
              icon={<Wifi size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Ketersediaan & MTTR"
              value={`${mttrSummary.availabilityPct}%`}
              helper={`Rata-rata pemulihan ${mttrSummary.mttrMinutes} menit (${mttrSummary.activeOutages} aktif)`}
              tone={mttrSummary.activeOutages > 0 ? 'red' : 'blue'}
              icon={<Clock size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Petugas Lapangan Aktif"
              value={formatNumber(officerActivities.filter((a) => a.status !== 'SELESAI').length)}
              numericValue={officerActivities.filter((a) => a.status !== 'SELESAI').length}
              helper={`${formatNumber(alerts.length)} peringatan layanan aktif`}
              tone="gold"
              icon={<Users size={18} />}
            />
          </StaggerItem>
        </StaggerGroup>

        <AnimatePresence>
          {(error || monitorError) && (
            <motion.div
              key="ops-err"
              role="alert"
              variants={isMinimal ? ENTRANCE_VARIANTS.fadeOnly : ENTRANCE_VARIANTS.fadeUp}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={TRANSITION_PRESETS.micro}
              className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-[var(--cc-pupr-amber)]"
            >
              {error || monitorError}
            </motion.div>
          )}

          {notice && (
            <motion.div
              key="ops-notice"
              variants={isMinimal ? ENTRANCE_VARIANTS.fadeOnly : ENTRANCE_VARIANTS.fadeUp}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={TRANSITION_PRESETS.micro}
              className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-[var(--cc-pupr-green)]"
            >
              {notice}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Automatic Disconnection Alerts */}
        {alerts.length > 0 && (
          <CcPanel
            title="Peringatan Otomatis Layanan Terputus"
            description="Deteksi otomatis konektivitas WhatsApp, jaringan CCTV, dan gangguan layanan infrastruktur."
          >
            <div className="grid gap-2.5 md:grid-cols-2">
              {alerts.map((al) => (
                <div
                  key={al.id}
                  className={`flex items-start gap-3 rounded-xl border p-3 text-xs ${
                    al.severity === 'CRITICAL'
                      ? 'border-red-500/40 bg-red-500/10 text-[var(--cc-pupr-red)]'
                      : 'border-amber-500/40 bg-amber-500/10 text-[var(--cc-pupr-amber)]'
                  }`}
                >
                  <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold">{al.service}</span>
                      <span className="rounded-md border border-current/30 px-1.5 py-0.5 font-mono text-[10px] font-bold">
                        {al.code}
                      </span>
                    </div>
                    <p className="mt-1 opacity-90">{al.message}</p>
                  </div>
                </div>
              ))}
            </div>
          </CcPanel>
        )}

        <div className="grid gap-4 xl:grid-cols-12">
          {/* Live Runtime Probes & Outage/MTTR History */}
          <div className="space-y-4 xl:col-span-7">
            <CcPanel
              title="Probe Kesehatan Jaringan, Server & WhatsApp"
              description="Pembacaan langsung status runtime web, memori, dan koneksi socket WhatsApp Gateway."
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
                <div className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-[var(--cc-text)]">
                        GPS-CC Web Core (Port {monitor?.web?.port ?? 3000})
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-[var(--cc-text-muted)]">
                        {monitor?.web
                          ? `Node ${monitor.web.nodeVersion} · RSS ${monitor.web.rssMb} MB · Heap ${monitor.web.heapUsedMb} MB · Cek ${formatClock(monitor.web.checkedAt)}`
                          : 'Probe web belum tersedia.'}
                      </p>
                    </div>
                    <CcStatusBadge status={webOnline ? 'ONLINE' : 'OFFLINE'} />
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3.5">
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
                    </div>
                    <CcStatusBadge status={waOnline ? 'ONLINE' : 'OFFLINE'} />
                  </div>
                </div>

                {latestHeartbeats.length > 0 && (
                  <div className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3.5">
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--cc-text-muted)]">
                      Riwayat Snapshot Telemetri Tersimpan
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

            {/* Outage History & Recovery Time (MTTR) */}
            <CcPanel
              title="Riwayat Gangguan & Waktu Pemulihan (MTTR)"
              description={`Ketersediaan 30 hari: ${mttrSummary.availabilityPct}% · Rata-rata pemulihan: ${mttrSummary.mttrMinutes} menit`}
              action={
                <button
                  type="button"
                  onClick={() => setShowOutageForm((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-1.5 text-xs font-bold text-[#F4B400] hover:border-[#F4B400]"
                >
                  <Plus size={13} /> Catat Gangguan
                </button>
              }
            >
              <CollapsibleSection open={showOutageForm}>
                <form
                  onSubmit={(e) => void handleRecordOutage(e)}
                  className="mb-3 space-y-2.5 rounded-xl border border-[#F4B400]/40 bg-[var(--cc-surface-2)] p-3 text-xs"
                >
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="font-semibold text-[var(--cc-text-muted)]">
                      Nama Layanan / Perangkat
                      <input
                        required
                        value={outageService}
                        onChange={(e) => setOutageService(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                      />
                    </label>
                    <label className="font-semibold text-[var(--cc-text-muted)]">
                      Tingkat Keparahan
                      <select
                        value={outageSeverity}
                        onChange={(e) =>
                          setOutageSeverity(e.target.value === 'CRITICAL' ? 'CRITICAL' : 'WARNING')
                        }
                        className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                      >
                        <option value="WARNING">WARNING</option>
                        <option value="CRITICAL">CRITICAL</option>
                      </select>
                    </label>
                  </div>
                  <label className="block font-semibold text-[var(--cc-text-muted)]">
                    Deskripsi Gangguan *
                    <input
                      required
                      value={outageSummary}
                      onChange={(e) => setOutageSummary(e.target.value)}
                      placeholder="Contoh: Koneksi repeater CCTV Tarogong putus…"
                      className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                    />
                  </label>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowOutageForm(false)}
                      className="rounded-lg border border-[var(--cc-border)] px-3 py-1.5 text-xs font-bold text-[var(--cc-text-muted)]"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={savingOutage}
                      className="rounded-lg bg-[#F4B400] px-3 py-1.5 text-xs font-extrabold text-[#071326] transition hover:bg-[#D99F00] active:scale-[0.98]"
                    >
                      {savingOutage ? 'Menyimpan…' : 'Simpan Gangguan'}
                    </button>
                  </div>
                </form>
              </CollapsibleSection>

              {outages.length > 0 ? (
                <div className="divide-y divide-[var(--cc-border)]">
                  {outages.map((o) => (
                    <div
                      key={o.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-[var(--cc-text)]">{o.service_name}</span>
                          <CcStatusBadge status={o.status === 'ACTIVE' ? 'OFFLINE' : 'ONLINE'} />
                          {typeof o.recovery_minutes === 'number' && (
                            <span className="rounded-md border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F4B400] tabular-nums">
                              Pulih {o.recovery_minutes} mnt
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[var(--cc-text-secondary)]">{o.summary}</p>
                        <p className="mt-0.5 font-mono text-[10px] text-[var(--cc-text-faint)]">
                          Mulai: {formatDateTime(o.started_at)}
                          {o.resolved_at ? ` · Pulih: ${formatDateTime(o.resolved_at)}` : ''}
                        </p>
                      </div>
                      {o.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => void handleResolveOutage(o.id)}
                          className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-700"
                        >
                          Tandai Pulih
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <CcEmptyState
                  icon={<CheckCircle2 size={20} />}
                  title="Tidak ada riwayat gangguan"
                  description="Semua layanan operasional berjalan normal tanpa catatan gangguan."
                />
              )}
            </CcPanel>
          </div>

          {/* Right Column: Field Officer Activity & Connectors */}
          <div className="space-y-4 xl:col-span-5">
            <CcPanel
              title="Aktivitas Petugas Lapangan"
              description="Monitoring posisi, tim lapangan, dan check-in progres penugasan."
            >
              <form
                onSubmit={(e) => void handleLogOfficerActivity(e)}
                className="mb-3 space-y-2 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3 text-xs"
              >
                <p className="font-extrabold text-[#F4B400]">Check-in Aktivitas Petugas</p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    value={officerName}
                    onChange={(e) => setOfficerName(e.target.value)}
                    placeholder="Nama Petugas *"
                    className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                  />
                  <select
                    value={officerBidang}
                    onChange={(e) => setOfficerBidang(e.target.value)}
                    className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                  >
                    {BIDANG_LIST_ORDER.map((b) => (
                      <option key={b} value={b}>
                        {BIDANG_META_MAP[b].shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={officerDistrict}
                    onChange={(e) => setOfficerDistrict(e.target.value)}
                    className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                  >
                    {UPT_KECAMATAN_LIST.map((u) => (
                      <option key={u.uptId} value={u.kecamatan}>
                        {u.kecamatan}
                      </option>
                    ))}
                  </select>
                  <select
                    value={officerActivityType}
                    onChange={(e) =>
                      setOfficerActivityType(e.target.value as FieldOfficerActivityRecord['activity_type'])
                    }
                    className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                  >
                    <option value="PENANGANAN_TIKET">Penanganan Tiket</option>
                    <option value="INSPEKSI_ASET">Inspeksi Aset</option>
                    <option value="SURVEI_LOKASI">Survei Lokasi</option>
                    <option value="PATROLI_RUTIN">Patroli Rutin</option>
                  </select>
                  <select
                    value={officerStatus}
                    onChange={(e) =>
                      setOfficerStatus(e.target.value as FieldOfficerActivityRecord['status'])
                    }
                    className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                  >
                    <option value="BERTUGAS">BERTUGAS</option>
                    <option value="PERJALANAN">PERJALANAN</option>
                    <option value="SIAGA">SIAGA</option>
                    <option value="SELESAI">SELESAI</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    value={officerRef}
                    onChange={(e) => setOfficerRef(e.target.value)}
                    placeholder="Ref Tiket / Kode Aset (opsional)"
                    className="min-w-0 flex-1 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--cc-text)] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingOfficer}
                    data-testid="cc-log-officer-btn"
                    className="rounded-lg bg-[#0F4C81] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#0B3A63] disabled:opacity-50"
                  >
                    {savingOfficer ? 'Menyimpan…' : 'Catat'}
                  </button>
                </div>
              </form>

              <div className="custom-scrollbar max-h-[300px] divide-y divide-[var(--cc-border)] overflow-y-auto">
                {officerActivities.map((act) => (
                  <div key={act.id} className="py-2.5 text-xs first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-[var(--cc-text)]">{act.officer_name}</span>
                      <CcStatusBadge status={act.status} />
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--cc-text-muted)]">
                      {act.unit_label} · <MapPin size={10} className="inline" /> {act.district}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[var(--cc-text-faint)]">
                      <span>
                        {act.activity_type}
                        {act.ticket_or_asset_ref ? ` · ${act.ticket_or_asset_ref}` : ''}
                      </span>
                      <span>{formatDateTime(act.reported_at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </CcPanel>

            <CcPanel
              title="Status Konektor & Portofolio Layanan"
              description="Sinkronisasi SIMBG, WhatsApp PURI, dan volume 8 layanan strategis."
            >
              {data.integrations.length > 0 ? (
                <div className="divide-y divide-[var(--cc-border)]">
                  {data.integrations.map((intg) => (
                    <div
                      key={intg.id}
                      className="flex items-center justify-between gap-3 py-2 text-xs first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[var(--cc-text)]">{intg.display_name}</p>
                        <p className="truncate font-mono text-[10px] text-[var(--cc-text-faint)]">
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
                  title="Belum ada konektor"
                  description="Status konektor muncul setelah registrasi integrasi."
                />
              )}

              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[var(--cc-border)] pt-3">
                {portfolio.slice(0, 6).map((svc) => (
                  <div
                    key={svc.key}
                    className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-2.5"
                  >
                    <p className="truncate text-[10px] font-bold text-[var(--cc-text-muted)]">{svc.label}</p>
                    <p className="mt-0.5 font-mono text-base font-extrabold text-[var(--cc-text)] tabular-nums">
                      {formatNumber(svc.matchedTickets)}
                    </p>
                  </div>
                ))}
              </div>
            </CcPanel>
          </div>
        </div>

        {/* Bidang & UPT Operational Readiness Dashboard */}
        <CcPanel
          title="Dashboard Kesiapan Operasional Bidang & UPT"
          description="Skor kesiapan dihitung dari rasio penyelesaian SLA, beban tiket aktif, dan ketersediaan petugas lapangan."
        >
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[var(--cc-text-muted)]">
                Kesiapan Bidang Teknis PUPR
              </p>
              <div className="space-y-2">
                {bidangReadiness.map((b) => (
                  <div
                    key={b.unitId}
                    className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-[var(--cc-text)]">{b.label}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-extrabold text-[#F4B400] tabular-nums">
                          {b.readinessScore}/100
                        </span>
                        <CcStatusBadge status={b.readinessLevel} />
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-[var(--cc-surface)]">
                      <motion.div
                        initial={isMinimal ? { width: `${b.readinessScore}%` } : { width: 0 }}
                        animate={{ width: `${b.readinessScore}%` }}
                        transition={isMinimal ? { duration: 0 } : TRANSITION_PRESETS.morph}
                        className={`h-full ${
                          b.readinessScore >= 82
                            ? 'bg-emerald-500'
                            : b.readinessScore >= 65
                              ? 'bg-[#F4B400]'
                              : 'bg-red-500'
                        }`}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[var(--cc-text-muted)] tabular-nums">
                      <span>Tiket Aktif: <strong>{b.activeTickets}</strong></span>
                      <span>Petugas Siaga: <strong>{b.activeOfficers}</strong></span>
                      <span>Kepatuhan SLA: <strong>{b.slaCompliancePct}%</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[var(--cc-text-muted)]">
                Kesiapan UPT Wilayah Kecamatan
              </p>
              <div className="space-y-2">
                {uptReadiness.map((u) => (
                  <div
                    key={u.unitId}
                    className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-extrabold text-[var(--cc-text)]">{u.label}</span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono font-extrabold text-[var(--cc-pupr-sky)] tabular-nums">
                          {u.readinessScore}/100
                        </span>
                        <CcStatusBadge status={u.readinessLevel} />
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[var(--cc-text-muted)] tabular-nums">
                      <span>Tiket Wilayah: <strong>{u.activeTickets}</strong></span>
                      <span>Petugas: <strong>{u.activeOfficers}</strong></span>
                      <span>SLA: <strong>{u.slaCompliancePct}%</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </CcPanel>

        {/* Audit Events */}
        <CcPanel
          title="Jejak Audit Operasional"
          description="Rekaman perubahan status, eskalasi SLA, disposisi, gangguan layanan, dan aktivitas lapangan."
        >
          {data.auditEvents.length > 0 ? (
            <div className="divide-y divide-[var(--cc-border)]">
              {data.auditEvents.slice(0, 10).map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0"
                >
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={14} className="shrink-0 text-[#F4B400]" />
                    <span className="font-bold text-[var(--cc-text)]">{ev.action}</span>
                    <span className="text-[var(--cc-text-faint)]">·</span>
                    <span className="text-[var(--cc-text-muted)]">{ev.actor_name || 'Sistem'}</span>
                  </div>
                  <span className="font-mono text-[11px] text-[var(--cc-text-faint)]">
                    {formatDateTime(ev.created_at)} · {ev.entity_type}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <CcEmptyState
              icon={<Cpu size={20} />}
              title="Belum ada aktivitas audit tercatat"
              description="Setiap aksi operator di Command Center tercatat otomatis pada jejak audit ini."
            />
          )}
        </CcPanel>
      </div>
    </CommandCenterShell>
  );
}
