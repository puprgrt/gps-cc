'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Send,
  ShieldAlert,
  User,
  X,
} from 'lucide-react';
import { BIDANG_LIST_ORDER, BIDANG_META_MAP } from '@/constants/bidangCatalog';
import { UPT_KECAMATAN_LIST } from '@/constants/uptCatalog';
import {
  filterIncidents,
  normalizeBidangCode,
  normalizeTicketPriority,
  normalizeTicketStatus,
} from '@/lib/commandCenterAnalytics';
import { CommandCenterShell } from '@/components/command-center/CommandCenterShell';
import {
  CcEmptyState,
  CcMetricCard,
  CcPanel,
  CcPriorityBadge,
  CcStatusBadge,
  formatDateTime,
  formatNumber,
} from '@/components/command-center/CommandCenterPrimitives';
import type {
  IncidentAssignmentItem,
  IncidentMessageItem,
} from '@/components/command-center/types';
import { useCommandCenterData } from '@/components/command-center/useCommandCenterData';

const STATUS_OPTIONS = [
  'PENDING',
  'VERIFIKASI',
  'DIDISPOSISIKAN',
  'DIPROSES',
  'SELESAI',
  'DITOLAK',
];

const PRIORITY_OPTIONS = ['KRITIS', 'TINGGI', 'NORMAL', 'RENDAH'];

export default function ComplaintCoordinationHub() {
  const searchParams = useSearchParams();
  const initialTicketParam = searchParams.get('ticket') || '';

  const { data, error, refreshing, lastUpdated, reload, setError } = useCommandCenterData({
    refreshIntervalMs: 25000,
  });

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [selectedId, setSelectedId] = useState<string>(initialTicketParam);

  // Thread state
  const [messages, setMessages] = useState<IncidentMessageItem[]>([]);
  const [assignments, setAssignments] = useState<IncidentAssignmentItem[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);

  // Status update form
  const [editStatus, setEditStatus] = useState('PENDING');
  const [editPriority, setEditPriority] = useState('NORMAL');
  const [editNote, setEditNote] = useState('');
  const [notifyCitizen, setNotifyCitizen] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);

  // Disposition form
  const [dispDept, setDispDept] = useState('BINA_MARGA');
  const [dispUpt, setDispUpt] = useState('');
  const [dispInstruction, setDispInstruction] = useState('');
  const [dispDueAt, setDispDueAt] = useState('');
  const [savingDisposition, setSavingDisposition] = useState(false);

  // Chat composer
  const [chatMessage, setChatMessage] = useState('');
  const [chatAudience, setChatAudience] = useState<'INTERNAL' | 'REPORTER'>('INTERNAL');
  const [sendingChat, setSendingChat] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Create ticket modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPelapor, setNewPelapor] = useState('');
  const [newKontak, setNewKontak] = useState('');
  const [newJudul, setNewJudul] = useState('');
  const [newKategori, setNewKategori] = useState('Infrastruktur Jalan');
  const [newBidang, setNewBidang] = useState('BINA_MARGA');
  const [newPrioritas, setNewPrioritas] = useState('NORMAL');
  const [newKecamatan, setNewKecamatan] = useState('');
  const [newLokasi, setNewLokasi] = useState('');
  const [newDeskripsi, setNewDeskripsi] = useState('');
  const [newLat, setNewLat] = useState('');
  const [newLng, setNewLng] = useState('');
  const [creatingTicket, setCreatingTicket] = useState(false);

  const filteredIncidents = useMemo(
    () =>
      filterIncidents(data.incidents, {
        search,
        status: statusFilter,
        priority: priorityFilter,
        department: departmentFilter,
      }),
    [data.incidents, search, statusFilter, priorityFilter, departmentFilter]
  );

  const selectedTicket = useMemo(() => {
    if (selectedId) {
      const match = data.incidents.find(
        (item) => item.id === selectedId || item.ticket_number === selectedId
      );
      if (match) return match;
    }
    return filteredIncidents[0] || data.incidents[0] || null;
  }, [data.incidents, filteredIncidents, selectedId]);

  const activeTicketId = selectedTicket?.id || '';

  const loadThread = useCallback(async (ticketId: string) => {
    if (!ticketId) {
      setMessages([]);
      setAssignments([]);
      return;
    }
    setLoadingThread(true);
    try {
      const res = await fetch(`/api/command-center/${encodeURIComponent(ticketId)}/messages`, {
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        data?: {
          messages?: IncidentMessageItem[];
          assignments?: IncidentAssignmentItem[];
        };
      };
      if (res.ok && json.success && json.data) {
        setMessages(json.data.messages || []);
        setAssignments(json.data.assignments || []);
      }
    } finally {
      setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedTicket) return;
    const syncTimer = window.setTimeout(() => {
      setEditStatus(normalizeTicketStatus(selectedTicket.status));
      setEditPriority(normalizeTicketPriority(selectedTicket.priority));
      setDispDept(normalizeBidangCode(selectedTicket.department));
      setDispUpt(selectedTicket.upt_code || '');
      void loadThread(selectedTicket.id);
    }, 0);
    return () => window.clearTimeout(syncTimer);
  }, [selectedTicket, loadThread]);

  async function handleUpdateStatus(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTicketId) return;
    setSavingStatus(true);
    setActionNotice(null);
    setError(null);
    try {
      const res = await fetch('/api/command-center', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_STATUS',
          incident_id: activeTicketId,
          status: editStatus,
          priority: editPriority,
          note: editNote.trim() || undefined,
          notifyCitizen,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal memperbarui status tiket.');
      }
      setEditNote('');
      setActionNotice('Status dan prioritas tiket berhasil diperbarui.');
      await Promise.all([reload(), loadThread(activeTicketId)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status tiket.');
    } finally {
      setSavingStatus(false);
    }
  }

  async function handleCreateDisposition(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTicketId || !dispInstruction.trim()) return;
    setSavingDisposition(true);
    setActionNotice(null);
    setError(null);
    try {
      const res = await fetch('/api/command-center', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'DISPOSITION',
          incident_id: activeTicketId,
          department: dispDept,
          upt_code: dispUpt || null,
          instruction: dispInstruction.trim(),
          due_at: dispDueAt || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal mengirim disposisi.');
      }
      setDispInstruction('');
      setActionNotice(`Disposisi dikirim ke bidang ${dispDept}.`);
      await Promise.all([reload(), loadThread(activeTicketId)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan disposisi.');
    } finally {
      setSavingDisposition(false);
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTicketId || !chatMessage.trim()) return;
    setSendingChat(true);
    setActionNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/command-center/${encodeURIComponent(activeTicketId)}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: chatMessage.trim(),
          audience: chatAudience,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal mengirim pesan koordinasi.');
      }
      setChatMessage('');
      await loadThread(activeTicketId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pesan.');
    } finally {
      setSendingChat(false);
    }
  }

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!newPelapor.trim() || !newJudul.trim() || !newLokasi.trim()) return;
    setCreatingTicket(true);
    setError(null);
    setActionNotice(null);
    try {
      const res = await fetch('/api/command-center', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_INCIDENT',
          pelapor: newPelapor.trim(),
          nomorKontak: newKontak.trim(),
          judul: newJudul.trim(),
          kategori: newKategori.trim(),
          bidang: newBidang,
          prioritas: newPrioritas,
          kecamatan: newKecamatan,
          lokasi: newLokasi.trim(),
          deskripsi: newDeskripsi.trim() || newJudul.trim(),
          latitude: newLat || undefined,
          longitude: newLng || undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        data?: { id?: string; ticket_number?: string };
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal membuat tiket manual.');
      }
      setShowCreateModal(false);
      setNewPelapor('');
      setNewKontak('');
      setNewJudul('');
      setNewLokasi('');
      setNewDeskripsi('');
      setNewLat('');
      setNewLng('');
      if (json.data?.id) {
        setSelectedId(json.data.id);
      }
      setActionNotice(`Tiket baru ${json.data?.ticket_number || ''} berhasil dibuat.`);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat tiket.');
    } finally {
      setCreatingTicket(false);
    }
  }

  const canManage = data.actor?.canManage ?? true;

  return (
    <CommandCenterShell
      title="Pusat Pengaduan, Disposisi & Koordinasi Terpadu"
      subtitle="Antrean tiket real-time dari WhatsApp PURI, input operator, progres status, disposisi 7 bidang & 42 UPT, serta ruang koordinasi lintas tim."
      dataSource={data.dataSource}
      lastUpdated={lastUpdated}
      refreshing={refreshing}
      onRefresh={() => void reload()}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <CcMetricCard
            label="Total Pengaduan"
            value={formatNumber(data.stats.total)}
            helper={`${formatNumber(filteredIncidents.length)} sesuai filter aktif`}
            tone="blue"
            icon={<ClipboardList size={18} />}
          />
          <CcMetricCard
            label="Antrean Awal"
            value={formatNumber(data.stats.pending)}
            helper="Menunggu verifikasi & triase"
            tone="gold"
            icon={<ShieldAlert size={18} />}
          />
          <CcMetricCard
            label="Dalam Penanganan"
            value={formatNumber(data.stats.active)}
            helper={`${formatNumber(data.stats.didisposisikan)} disposisi · ${formatNumber(data.stats.diproses)} proses`}
            tone="red"
            icon={<MessageSquare size={18} />}
          />
          <CcMetricCard
            label="Selesai Ditangani"
            value={formatNumber(data.stats.resolved)}
            helper={`Tingkat penyelesaian ${data.stats.completionRatePct}%`}
            tone="green"
            icon={<CheckCircle2 size={18} />}
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-[var(--cc-pupr-red)]"
          >
            {error}
          </div>
        )}

        {actionNotice && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-[var(--cc-pupr-green)]">
            {actionNotice}
          </div>
        )}

        <div className="grid gap-4 xl:grid-cols-12">
          {/* Left Queue Panel */}
          <CcPanel
            title="Antrean Tiket Pengaduan"
            description={`${formatNumber(filteredIncidents.length)} dari ${formatNumber(data.incidents.length)} tiket`}
            className="xl:col-span-5"
            action={
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                data-testid="cc-create-ticket-btn"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4B400] px-3 py-1.5 text-xs font-extrabold text-[#071326] transition hover:bg-[#D99F00]"
              >
                <Plus size={14} /> Tiket Manual
              </button>
            }
          >
            <div className="space-y-2.5">
              <label className="flex items-center gap-2 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2">
                <Search size={14} className="text-[var(--cc-text-faint)]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nomor tiket, pelapor, kecamatan, lokasi…"
                  className="min-w-0 flex-1 bg-transparent text-xs text-[var(--cc-text)] outline-none placeholder:text-[var(--cc-text-faint)]"
                />
                {search && (
                  <button type="button" onClick={() => setSearch('')} aria-label="Hapus pencarian">
                    <X size={13} />
                  </button>
                )}
              </label>

              <div className="grid grid-cols-3 gap-2">
                <select
                  aria-label="Filter status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="MENUNGGU">Menunggu</option>
                  <option value="AKTIF">Aktif</option>
                  <option value="PENDING">PENDING</option>
                  <option value="VERIFIKASI">VERIFIKASI</option>
                  <option value="DIDISPOSISIKAN">DIDISPOSISIKAN</option>
                  <option value="DIPROSES">DIPROSES</option>
                  <option value="SELESAI">SELESAI</option>
                  <option value="DITOLAK">DITOLAK</option>
                </select>

                <select
                  aria-label="Filter prioritas"
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value)}
                  className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                >
                  <option value="ALL">Semua Prioritas</option>
                  {PRIORITY_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter bidang"
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                >
                  <option value="ALL">Semua Bidang</option>
                  {BIDANG_LIST_ORDER.map((b) => (
                    <option key={b} value={b}>
                      {BIDANG_META_MAP[b].shortLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="custom-scrollbar mt-3 max-h-[680px] divide-y divide-[var(--cc-border)] overflow-y-auto rounded-xl border border-[var(--cc-border)]">
              {filteredIncidents.length > 0 ? (
                filteredIncidents.map((item) => {
                  const active = selectedTicket?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`block w-full px-3.5 py-3 text-left transition ${
                        active
                          ? 'border-l-4 border-l-[#F4B400] bg-[#0F4C81]/20'
                          : 'hover:bg-[var(--cc-surface-2)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-extrabold text-[#F4B400]">
                          {item.ticket_number}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <CcPriorityBadge priority={item.priority} />
                          <CcStatusBadge status={item.status} />
                        </div>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs font-bold text-[var(--cc-text)]">
                        {item.title}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--cc-text-muted)]">
                        <span>{item.reporter_name}</span>
                        <span>·</span>
                        <span>{item.district || 'Garut'}</span>
                        <span>·</span>
                        <span>{item.department}</span>
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="p-5">
                  <CcEmptyState
                    icon={<ClipboardList size={20} />}
                    title="Tidak ada tiket pada filter ini"
                    description="Ubah kata kunci atau filter status/bidang, atau catat tiket manual baru."
                  />
                </div>
              )}
            </div>
          </CcPanel>

          {/* Right Detail, Status, Disposition & Chat Column */}
          <div className="space-y-4 xl:col-span-7">
            {selectedTicket ? (
              <>
                <CcPanel
                  title={`${selectedTicket.ticket_number} · ${selectedTicket.title}`}
                  description={selectedTicket.description || 'Laporan pengaduan operasional PUPR'}
                  action={
                    <div className="flex items-center gap-1.5">
                      <CcPriorityBadge priority={selectedTicket.priority} />
                      <CcStatusBadge status={selectedTicket.status} />
                    </div>
                  }
                >
                  <div className="grid gap-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3.5 text-xs sm:grid-cols-2">
                    <div className="flex items-start gap-2">
                      <User size={14} className="mt-0.5 shrink-0 text-[#F4B400]" />
                      <div>
                        <p className="text-[11px] text-[var(--cc-text-faint)]">Pelapor</p>
                        <p className="font-bold text-[var(--cc-text)]">
                          {selectedTicket.reporter_name}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Phone size={14} className="mt-0.5 shrink-0 text-[#F4B400]" />
                      <div>
                        <p className="text-[11px] text-[var(--cc-text-faint)]">Kontak & Sumber</p>
                        <p className="font-mono font-semibold text-[var(--cc-text)]">
                          {selectedTicket.reporter_phone || '—'} · {selectedTicket.source || 'SISTEM'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <MapPin size={14} className="mt-0.5 shrink-0 text-[#F4B400]" />
                      <div>
                        <p className="text-[11px] text-[var(--cc-text-faint)]">Lokasi & Kecamatan</p>
                        <p className="font-semibold text-[var(--cc-text)]">
                          {selectedTicket.address}
                          {selectedTicket.district ? ` (${selectedTicket.district})` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] text-[var(--cc-text-faint)]">Bidang & Waktu</p>
                        <p className="font-semibold text-[var(--cc-text)]">
                          {selectedTicket.department} · {formatDateTime(selectedTicket.created_at)}
                        </p>
                      </div>
                      {typeof selectedTicket.latitude === 'number' &&
                        typeof selectedTicket.longitude === 'number' && (
                          <Link
                            href="/command-center/pusat-infrastruktur"
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2 py-1 text-[11px] font-bold text-[var(--cc-pupr-sky)] hover:border-[#F4B400]"
                          >
                            WebGIS <ExternalLink size={11} />
                          </Link>
                        )}
                    </div>
                  </div>
                </CcPanel>

                <div className="grid gap-4 lg:grid-cols-2">
                  {/* Status Progression */}
                  <CcPanel
                    title="Progres Status & Prioritas"
                    description="Perbarui status penanganan dan eskalasi prioritas secara kanonik."
                  >
                    <form onSubmit={(e) => void handleUpdateStatus(e)} className="space-y-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                          Status Penanganan
                          <select
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                          >
                            {STATUS_OPTIONS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                          Prioritas
                          <select
                            value={editPriority}
                            onChange={(e) => setEditPriority(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                          >
                            {PRIORITY_OPTIONS.map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <label className="block text-xs font-semibold text-[var(--cc-text-muted)]">
                        Catatan Petugas
                        <input
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          placeholder="Catatan progres lapangan / alasan perubahan…"
                          className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                        />
                      </label>

                      {selectedTicket.reporter_phone && (
                        <label className="flex items-center gap-2 text-xs text-[var(--cc-text-secondary)]">
                          <input
                            type="checkbox"
                            checked={notifyCitizen}
                            onChange={(e) => setNotifyCitizen(e.target.checked)}
                            className="h-3.5 w-3.5 accent-[#F4B400]"
                          />
                          Kirim notifikasi pembaruan ke WhatsApp pelapor
                        </label>
                      )}

                      <button
                        type="submit"
                        disabled={savingStatus}
                        data-testid="cc-save-status-btn"
                        className="w-full rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#0B3A63] disabled:opacity-50"
                      >
                        {savingStatus ? 'Menyimpan Progres…' : 'Simpan Perubahan Status'}
                      </button>
                    </form>
                  </CcPanel>

                  {/* 7 Bidang / 42 UPT Disposition */}
                  <CcPanel
                    title="Disposisi Bidang & UPT"
                    description="Teruskan arahan resmi ke unit teknis PUPR atau UPT wilayah."
                  >
                    <form onSubmit={(e) => void handleCreateDisposition(e)} className="space-y-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                          Bidang Tujuan
                          <select
                            value={dispDept}
                            onChange={(e) => setDispDept(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                          >
                            {BIDANG_LIST_ORDER.map((b) => (
                              <option key={b} value={b}>
                                {BIDANG_META_MAP[b].shortLabel}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                          UPT Wilayah
                          <select
                            value={dispUpt}
                            onChange={(e) => setDispUpt(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                          >
                            <option value="">Lintas Kecamatan</option>
                            {UPT_KECAMATAN_LIST.map((u) => (
                              <option key={u.uptId} value={u.uptId}>
                                {u.kecamatan}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <label className="block text-xs font-semibold text-[var(--cc-text-muted)]">
                        Target Selesai (Opsional)
                        <input
                          type="date"
                          value={dispDueAt}
                          onChange={(e) => setDispDueAt(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                        />
                      </label>

                      <label className="block text-xs font-semibold text-[var(--cc-text-muted)]">
                        Arahan Disposisi *
                        <textarea
                          required
                          rows={2}
                          value={dispInstruction}
                          onChange={(e) => setDispInstruction(e.target.value)}
                          placeholder="Tulis arahan tindak lanjut untuk bidang / UPT…"
                          className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                        />
                      </label>

                      <button
                        type="submit"
                        disabled={savingDisposition || !canManage}
                        data-testid="cc-submit-disposition-btn"
                        className="w-full rounded-lg bg-[#F4B400] px-4 py-2 text-xs font-extrabold text-[#071326] transition hover:bg-[#D99F00] disabled:opacity-50"
                      >
                        {savingDisposition ? 'Mengirim Disposisi…' : 'Kirim Disposisi Resmi'}
                      </button>
                    </form>
                  </CcPanel>
                </div>

                {/* Real-time Coordination Chat & Assignment Trail */}
                <CcPanel
                  title="Ruang Koordinasi & Riwayat Disposisi"
                  description="Komunikasi real-time antar pimpinan, operator Command Center, bidang teknis, dan UPT."
                >
                  {assignments.length > 0 && (
                    <div className="mb-3 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--cc-text-faint)]">
                        Riwayat Disposisi ({assignments.length})
                      </p>
                      <div className="space-y-1.5">
                        {assignments.slice(0, 4).map((a) => (
                          <div
                            key={a.id}
                            className="rounded-lg border border-[#F4B400]/30 bg-[#F4B400]/10 px-3 py-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-[#F4B400]">
                                {a.department}
                                {a.upt_code ? ` · UPT ${a.upt_code}` : ''}
                              </span>
                              <span className="font-mono text-[10px] text-[var(--cc-text-muted)]">
                                {formatDateTime(a.created_at)}
                              </span>
                            </div>
                            <p className="mt-1 text-[var(--cc-text)]">{a.instruction}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="custom-scrollbar max-h-[260px] space-y-2 overflow-y-auto rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3">
                    {loadingThread ? (
                      <p className="py-6 text-center text-xs text-[var(--cc-text-muted)]">
                        Memuat riwayat percakapan…
                      </p>
                    ) : messages.length > 0 ? (
                      messages.map((msg) => (
                        <div
                          key={msg.id}
                          className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] p-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-[var(--cc-text)]">
                                {msg.sender_name}
                              </span>
                              <span className="rounded bg-[#0F4C81]/25 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[var(--cc-pupr-sky)]">
                                {msg.sender_role}
                              </span>
                              <span className="rounded bg-[var(--cc-surface-2)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--cc-text-faint)]">
                                {msg.audience}
                              </span>
                            </div>
                            <span className="font-mono text-[10px] text-[var(--cc-text-faint)]">
                              {formatDateTime(msg.created_at)}
                            </span>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap text-[var(--cc-text-secondary)]">
                            {msg.body}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="py-6 text-center text-xs text-[var(--cc-text-faint)]">
                        Belum ada pesan koordinasi pada tiket ini.
                      </p>
                    )}
                  </div>

                  <form onSubmit={(e) => void handleSendMessage(e)} className="mt-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--cc-text-muted)]">
                        Kirim Pesan Koordinasi
                      </span>
                      <select
                        aria-label="Audiens pesan"
                        value={chatAudience}
                        onChange={(e) =>
                          setChatAudience(e.target.value === 'REPORTER' ? 'REPORTER' : 'INTERNAL')
                        }
                        className="rounded-md border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2 py-1 text-[11px] font-bold text-[var(--cc-text)] outline-none"
                      >
                        <option value="INTERNAL">INTERNAL TIM PUPR</option>
                        <option value="REPORTER">PELAPOR + TIM</option>
                      </select>
                    </div>
                    <div className="flex gap-2">
                      <textarea
                        rows={2}
                        value={chatMessage}
                        onChange={(e) => setChatMessage(e.target.value)}
                        placeholder="Tulis catatan koordinasi atau instruksi lapangan…"
                        className="min-w-0 flex-1 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                      />
                      <button
                        type="submit"
                        disabled={sendingChat || !chatMessage.trim()}
                        data-testid="cc-send-chat-btn"
                        className="inline-flex shrink-0 items-center gap-1.5 self-end rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#0B3A63] disabled:opacity-50"
                      >
                        <Send size={13} /> Kirim
                      </button>
                    </div>
                  </form>
                </CcPanel>
              </>
            ) : (
              <CcPanel title="Detail Tiket">
                <CcEmptyState
                  icon={<ClipboardList size={22} />}
                  title="Belum ada tiket dipilih"
                  description="Pilih salah satu laporan di panel antrean sebelah kiri atau buat tiket manual baru."
                />
              </CcPanel>
            )}
          </div>
        </div>
      </div>

      {/* Create Ticket Modal */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Buat Tiket Pengaduan Manual"
          className="fixed inset-0 z-[1000] grid place-items-center bg-black/70 p-3 sm:p-4 backdrop-blur-sm overflow-y-auto"
        >
          <form
            onSubmit={(e) => void handleCreateTicket(e)}
            className="my-auto w-full max-w-[540px] max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--cc-border-strong)] bg-[var(--cc-surface)] p-4 sm:p-5 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[var(--cc-text)]">
                Catat Tiket Pengaduan Manual
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Tutup form tiket"
                className="text-[var(--cc-text-muted)] hover:text-[var(--cc-text)]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Nama Pelapor *
                <input
                  required
                  value={newPelapor}
                  onChange={(e) => setNewPelapor(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                No. Telepon / WA
                <input
                  value={newKontak}
                  onChange={(e) => setNewKontak(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)] sm:col-span-2">
                Judul Laporan *
                <input
                  required
                  value={newJudul}
                  onChange={(e) => setNewJudul(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Bidang Tujuan
                <select
                  value={newBidang}
                  onChange={(e) => setNewBidang(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                >
                  {BIDANG_LIST_ORDER.map((b) => (
                    <option key={b} value={b}>
                      {BIDANG_META_MAP[b].shortLabel}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Prioritas
                <select
                  value={newPrioritas}
                  onChange={(e) => setNewPrioritas(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                >
                  {PRIORITY_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Kecamatan
                <select
                  value={newKecamatan}
                  onChange={(e) => setNewKecamatan(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                >
                  <option value="">-- Pilih Kecamatan --</option>
                  {UPT_KECAMATAN_LIST.map((u) => (
                    <option key={u.uptId} value={u.kecamatan}>
                      {u.kecamatan}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Kategori
                <input
                  value={newKategori}
                  onChange={(e) => setNewKategori(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)] sm:col-span-2">
                Alamat / Lokasi Kejadian *
                <input
                  required
                  value={newLokasi}
                  onChange={(e) => setNewLokasi(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Latitude (Opsional)
                <input
                  type="number"
                  step="any"
                  value={newLat}
                  onChange={(e) => setNewLat(e.target.value)}
                  placeholder="-7.214"
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 font-mono text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Longitude (Opsional)
                <input
                  type="number"
                  step="any"
                  value={newLng}
                  onChange={(e) => setNewLng(e.target.value)}
                  placeholder="107.906"
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 font-mono text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)] sm:col-span-2">
                Deskripsi Lapangan
                <textarea
                  rows={2}
                  value={newDeskripsi}
                  onChange={(e) => setNewDeskripsi(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg border border-[var(--cc-border)] px-3.5 py-2 text-xs font-bold text-[var(--cc-text-muted)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={creatingTicket}
                className="rounded-lg bg-[#F4B400] px-4 py-2 text-xs font-extrabold text-[#071326] hover:bg-[#D99F00] disabled:opacity-50"
              >
                {creatingTicket ? 'Menyimpan…' : 'Simpan Tiket'}
              </button>
            </div>
          </form>
        </div>
      )}
    </CommandCenterShell>
  );
}
