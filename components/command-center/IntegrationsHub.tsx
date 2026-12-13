'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  ExternalLink,
  Globe,
  Mail,
  MessageSquare,
  Network,
  RefreshCw,
  Send,
} from 'lucide-react';
import type {
  ExternalConnectorConfig,
  NotificationDispatchRecord,
} from '@/lib/puprSeedData';
import { CommandCenterShell } from '@/components/command-center/CommandCenterShell';
import {
  CcEmptyState,
  CcMetricCard,
  CcPanel,
  CcStatusBadge,
  formatDateTime,
  formatNumber,
} from '@/components/command-center/CommandCenterPrimitives';
import { useCommandCenterData } from '@/components/command-center/useCommandCenterData';
import { StaggerGroup, StaggerItem, useMotionPreferences } from '@/components/motion';
import { AnimatedDialog } from '@/components/ui/animated-dialog';
import { ENTRANCE_VARIANTS, TRANSITION_PRESETS } from '@/lib/motion';

interface IntegrationsPayload {
  connectors: ExternalConnectorConfig[];
  notifications: NotificationDispatchRecord[];
}

export default function IntegrationsHub() {
  const { isMinimal } = useMotionPreferences();
  const { data: ccData, refreshing, lastUpdated, reload } = useCommandCenterData({
    refreshIntervalMs: 40000,
  });

  const [intgData, setIntgData] = useState<IntegrationsPayload | null>(null);
  const [syncingKey, setSyncingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Notification modal
  const [showNotifModal, setShowNotifModal] = useState(false);
  const [notifChannel, setNotifChannel] = useState<'WHATSAPP' | 'EMAIL'>('WHATSAPP');
  const [notifRecipient, setNotifRecipient] = useState('');
  const [notifSubject, setNotifSubject] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifRef, setNotifRef] = useState('');
  const [sendingNotif, setSendingNotif] = useState(false);

  const loadIntegrations = useCallback(async () => {
    try {
      const res = await fetch('/api/command-center/integrations', { cache: 'no-store' });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        data?: IntegrationsPayload;
      };
      if (res.ok && json.success && json.data) {
        setIntgData(json.data);
      }
    } catch {
      // Ignore silent error
    }
  }, []);

  useEffect(() => {
    void loadIntegrations();
  }, [loadIntegrations]);

  async function handleSyncConnector(key: string) {
    setSyncingKey(key);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await fetch('/api/command-center/integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SYNC_CONNECTOR',
          key,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal menyinkronkan konektor.');
      }
      setNotice(`Konektor ${key} berhasil disinkronkan dengan gateway eksternal.`);
      await loadIntegrations();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyinkronkan data.');
    } finally {
      setSyncingKey(null);
    }
  }

  async function handleDispatchNotification(e: React.FormEvent) {
    e.preventDefault();
    if (!notifRecipient.trim() || !notifSubject.trim() || !notifMessage.trim()) return;
    setSendingNotif(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await fetch('/api/command-center/integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'DISPATCH_NOTIFICATION',
          channel: notifChannel,
          recipient: notifRecipient.trim(),
          subject: notifSubject.trim(),
          message: notifMessage.trim(),
          ticket_or_ref: notifRef.trim() || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal mengirim notifikasi.');
      }
      setShowNotifModal(false);
      setNotifRecipient('');
      setNotifSubject('');
      setNotifMessage('');
      setNotifRef('');
      setNotice(`Notifikasi ${notifChannel} berhasil dikirim ke antrean transmisi.`);
      await loadIntegrations();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim notifikasi.');
    } finally {
      setSendingNotif(false);
    }
  }

  const connectors = intgData?.connectors || [];
  const notifications = intgData?.notifications || [];

  const totalSynced = connectors.reduce((s, c) => s + (c.records_synced || 0), 0);
  const connectedCount = connectors.filter((c) => c.status === 'CONNECTED').length;

  return (
    <CommandCenterShell
      title="Pusat Integrasi Data & Kanal Layanan Publik"
      subtitle="Konektor PUPR-ID, WhatsApp Business Gateway PURI, Satu Data GIS Pemda Garut, interoperabilitas lintas OPD, dan notifikasi terpadu."
      dataSource={ccData.dataSource}
      lastUpdated={lastUpdated}
      refreshing={refreshing}
      onRefresh={() => {
        void reload();
        void loadIntegrations();
      }}
    >
      <div className="space-y-4">
        {/* Top Metric Cards */}
        <StaggerGroup className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StaggerItem>
            <CcMetricCard
              label="Konektor Aktif"
              value={`${connectedCount} / ${connectors.length}`}
              helper="PUPR-ID, WA Gateway, GIS Pemda, Lintas OPD"
              tone="blue"
              icon={<Network size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Rekor Data Tersinkron"
              value={formatNumber(totalSynced)}
              numericValue={totalSynced}
              helper="Pertukaran data berkala dengan portal eksternal"
              tone="green"
              icon={<RefreshCw size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Notifikasi Terkirim"
              value={formatNumber(notifications.length)}
              numericValue={notifications.length}
              helper="Kanal WhatsApp & email broadcast petugas/warga"
              tone="gold"
              icon={<Bell size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Portal Publik Terbuka"
              value="ONLINE"
              helper="Lacak tiket & informasi infrastruktur publik"
              tone="green"
              icon={<Globe size={18} />}
            />
          </StaggerItem>
        </StaggerGroup>

        {/* Public Portal Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-[var(--cc-text)]">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-600 text-white">
              <Globe size={15} />
            </span>
            <div>
              <p className="font-extrabold text-[var(--cc-text)]">
                Portal Informasi & Pelayanan Publik Garut (/publik)
              </p>
              <p className="text-[11px] text-[var(--cc-text-muted)]">
                Akses unauthenticated untuk warga melacak status tiket pengaduan secara transparan dan melihat katalog infrastruktur publik.
              </p>
            </div>
          </div>
          <Link
            href="/publik"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 font-bold text-white transition hover:bg-emerald-700 active:scale-[0.98]"
          >
            Buka Portal Publik <ExternalLink size={12} />
          </Link>
        </div>

        <AnimatePresence>
          {errorMsg && (
            <motion.div
              key="intg-err"
              role="alert"
              variants={isMinimal ? ENTRANCE_VARIANTS.fadeOnly : ENTRANCE_VARIANTS.fadeUp}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={TRANSITION_PRESETS.micro}
              className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-[var(--cc-pupr-red)]"
            >
              {errorMsg}
            </motion.div>
          )}

          {notice && (
            <motion.div
              key="intg-notice"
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

        {/* 4 Strategic Connectors Grid */}
        <CcPanel
          title="4 Konektor Integrasi Data Strategis"
          description="Pertukaran data real-time dengan Kementerian PU, Meta WhatsApp, Geoportal Pemda Garut, dan OPD teknis."
        >
          <div className="grid gap-3 md:grid-cols-2">
            {connectors.map((conn) => {
              const isSyncing = syncingKey === conn.key || syncingKey === conn.id;
              return (
                <motion.div
                  key={conn.id}
                  whileHover={isMinimal ? undefined : { y: -2, borderRadius: 16 }}
                  transition={TRANSITION_PRESETS.hover}
                  className="flex flex-col justify-between rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-4 text-xs transition-shadow hover:shadow-md hover:border-[var(--cc-border-strong)]"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-sm text-[var(--cc-text)]">
                            {conn.name}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] font-semibold text-[var(--cc-text-muted)]">
                          {conn.agency} · {conn.protocol}
                        </p>
                      </div>
                      <CcStatusBadge status={conn.status} />
                    </div>

                    <p className="text-[11px] text-[var(--cc-text-secondary)]">{conn.description}</p>

                    <div className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] p-2 font-mono text-[10px] text-[var(--cc-text-faint)] truncate">
                      {conn.endpoint_url}
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-[var(--cc-border)] pt-2.5 text-[11px] tabular-nums text-[var(--cc-text-muted)]">
                    <span>
                      Tersinkron: <strong>{formatNumber(conn.records_synced)}</strong> data
                      {conn.last_sync_at ? ` · ${formatDateTime(conn.last_sync_at)}` : ''}
                    </span>
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => void handleSyncConnector(conn.key)}
                      data-testid={`cc-sync-conn-${conn.key}`}
                      className="inline-flex items-center gap-1 rounded-md bg-[#0F4C81] px-2.5 py-1 text-[11px] font-extrabold text-white transition hover:bg-[#0B3A63] active:scale-[0.98] disabled:opacity-50"
                    >
                      <RefreshCw size={11} className={isSyncing ? 'animate-spin' : ''} />
                      {isSyncing ? 'Sinkron…' : 'Sinkronkan'}
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </CcPanel>

        {/* Notification Center (WhatsApp & Email) */}
        <CcPanel
          title="Pusat Transmisi Notifikasi WhatsApp & Email"
          description="Disposisi, peringatan SLA, dan pembaruan progres tiket dikirim otomatis atau manual ke nomor pelapor & petugas."
          action={
            <button
              type="button"
              onClick={() => setShowNotifModal(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#F4B400] px-3 py-1.5 text-xs font-extrabold text-[#071326] hover:bg-[#D99F00]"
            >
              <Send size={13} /> Kirim Notifikasi Manual
            </button>
          }
        >
          <div className="custom-scrollbar max-h-[380px] divide-y divide-[var(--cc-border)] overflow-y-auto">
            {notifications.length > 0 ? (
              notifications.map((n) => (
                <div key={n.id} className="py-2.5 text-xs first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          n.channel === 'WHATSAPP'
                            ? 'bg-emerald-500/20 text-[var(--cc-pupr-green)]'
                            : 'bg-sky-500/20 text-[var(--cc-pupr-sky)]'
                        }`}
                      >
                        {n.channel === 'WHATSAPP' ? <MessageSquare size={10} /> : <Mail size={10} />}
                        {n.channel}
                      </span>
                      <span className="font-bold text-[var(--cc-text)]">{n.recipient}</span>
                      {n.ticket_or_ref && (
                        <span className="font-mono text-[10px] text-[#F4B400]">
                          #{n.ticket_or_ref}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-[var(--cc-text-faint)]">
                        {formatDateTime(n.sent_at)}
                      </span>
                      <CcStatusBadge status={n.status} />
                    </div>
                  </div>
                  <p className="mt-1 font-semibold text-[var(--cc-text)]">{n.subject}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--cc-text-muted)]">{n.message}</p>
                </div>
              ))
            ) : (
              <CcEmptyState
                icon={<Bell size={20} />}
                title="Belum ada notifikasi keluar tercatat"
                description="Notifikasi otomatis dipicu ketika tiket pengaduan berganti status atau melewati ambang batas SLA."
              />
            )}
          </div>
        </CcPanel>
      </div>

      {/* Modal Kirim Notifikasi Manual */}
      <AnimatedDialog
        open={showNotifModal}
        onClose={() => setShowNotifModal(false)}
        ariaLabel="Kirim Notifikasi Manual"
        className="max-w-[480px]"
        zIndexClassName="z-[1000]"
      >
        <form
          onSubmit={(e) => void handleDispatchNotification(e)}
          className="my-auto w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--cc-border-strong)] bg-[var(--cc-surface)] p-4 sm:p-5 shadow-2xl text-[var(--cc-text)]"
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-[var(--cc-text)]">
                Kirim Notifikasi Manual
              </h3>
              <p className="text-[11px] text-[var(--cc-text-muted)]">
                Siarkan pesan WhatsApp Business atau email kedinasan ke warga dan petugas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNotifModal(false)}
              aria-label="Tutup modal"
              className="rounded-lg p-1 text-[var(--cc-text-muted)] hover:text-[var(--cc-text)] cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="font-semibold text-[var(--cc-text-muted)]">
                Kanal Transmisi
                <select
                  value={notifChannel}
                  onChange={(e) => setNotifChannel(e.target.value as 'WHATSAPP' | 'EMAIL')}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                >
                  <option value="WHATSAPP">WhatsApp Business</option>
                  <option value="EMAIL">Email Kedinasan</option>
                </select>
              </label>
              <label className="font-semibold text-[var(--cc-text-muted)]">
                Ref Tiket / Aset (Opsional)
                <input
                  value={notifRef}
                  onChange={(e) => setNotifRef(e.target.value)}
                  placeholder="TKT-20261210-024"
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 font-mono text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
            </div>

            <label className="block font-semibold text-[var(--cc-text-muted)]">
              Tujuan (No. HP / Email) *
              <input
                required
                value={notifRecipient}
                onChange={(e) => setNotifRecipient(e.target.value)}
                placeholder={notifChannel === 'WHATSAPP' ? '0812xxxxxxxx' : 'nama@garutkab.go.id'}
                className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
              />
            </label>

            <label className="block font-semibold text-[var(--cc-text-muted)]">
              Subjek Notifikasi *
              <input
                required
                value={notifSubject}
                onChange={(e) => setNotifSubject(e.target.value)}
                placeholder="Contoh: Pembaruan Status Penanganan Tiket Pengaduan"
                className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
              />
            </label>

            <label className="block font-semibold text-[var(--cc-text-muted)]">
              Isi Pesan *
              <textarea
                required
                rows={3}
                value={notifMessage}
                onChange={(e) => setNotifMessage(e.target.value)}
                placeholder="Tulis pesan lengkap yang akan dikirim…"
                className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
              />
            </label>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNotifModal(false)}
              className="rounded-lg border border-[var(--cc-border)] px-3.5 py-2 text-xs font-bold text-[var(--cc-text-muted)] transition hover:bg-[var(--cc-surface-2)]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={sendingNotif}
              className="rounded-lg bg-[#F4B400] px-4 py-2 text-xs font-extrabold text-[#071326] transition hover:bg-[#D99F00] active:scale-[0.98] disabled:opacity-50"
            >
              {sendingNotif ? 'Mengirim…' : 'Kirim Notifikasi'}
            </button>
          </div>
        </form>
      </AnimatedDialog>
    </CommandCenterShell>
  );
}
