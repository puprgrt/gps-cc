'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  ENTRANCE_VARIANTS,
  TRANSITION_PRESETS,
  getMinimalVariants,
  resolveTransition,
} from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { StaggerGroup, StaggerItem } from '@/components/motion/MotionPrimitives';
import { MorphingPanel } from '@/components/ui/morphing-panel';
import { AnimatedDialog } from '@/components/ui/animated-dialog';
import {
  AlertTriangle,
  Camera,
  ClipboardList,
  Clock,
  ExternalLink,
  GitBranch,
  Layers,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Send,
  ShieldCheck,
  TrendingUp,
  User,
  Users,
  X,
} from 'lucide-react';
import { BIDANG_LIST_ORDER, BIDANG_META_MAP } from '@/constants/bidangCatalog';
import { UPT_KECAMATAN_LIST } from '@/constants/uptCatalog';
import {
  filterIncidents,
  normalizeBidangCode,
  normalizeTicketPriority,
  normalizeTicketStatus,
  type CommandCenterIncidentRecord,
} from '@/lib/commandCenterAnalytics';
import {
  canApproveCompletion,
  evaluateTicketSla,
  getNextDispositionTier,
  type CompletionProofRecord,
  type DispositionTier,
  type HierarchicalDispositionStep,
  type OfficialApprovalRecord,
} from '@/lib/commandCenterWorkflow';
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

const InfrastructureLeafletMap = dynamic(
  () => import('@/components/command-center/InfrastructureLeafletMap'),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-[500px] place-items-center rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] text-xs text-[var(--cc-text-muted)]">
        Memuat Peta Sebaran Pengaduan Garut…
      </div>
    ),
  }
);

const STATUS_OPTIONS = [
  'PENDING',
  'VERIFIKASI',
  'DIDISPOSISIKAN',
  'DIPROSES',
  'MENUNGGU_PERSETUJUAN',
  'SELESAI',
  'DITOLAK',
];

const PRIORITY_OPTIONS = ['KRITIS', 'TINGGI', 'NORMAL', 'RENDAH'];

const DISPOSITION_TIERS: Array<{ value: DispositionTier; label: string }> = [
  { value: 'PIMPINAN', label: 'Pimpinan (Kadis)' },
  { value: 'SEKRETARIAT', label: 'Sekretariat Dinas' },
  { value: 'BIDANG', label: 'Kepala Bidang Teknis' },
  { value: 'UPT', label: 'UPT Wilayah Kecamatan' },
  { value: 'TIM_LAPANGAN', label: 'Tim Reaksi Cepat Lapangan' },
];

const COMPLETION_PHOTO_PRESETS = [
  { label: 'Foto Perbaikan Lapangan Garut', url: '/simaset-uploads/proof-completion-garut.svg' },
  { label: 'Foto Pengaspalan Ruas Jalan', url: '/simaset-uploads/after-jalan-cikajang.svg' },
  { label: 'Foto Normalisasi Irigasi/Bendung', url: '/simaset-uploads/after-bendung-copong.svg' },
];

export default function ComplaintCoordinationHub() {
  const { isMinimal } = useMotionPreferences();
  const searchParams = useSearchParams();
  const initialTicketParam = searchParams.get('ticket') || '';

  const { data, error, refreshing, lastUpdated, reload, setError } = useCommandCenterData({
    refreshIntervalMs: 25000,
  });

  const alertVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.fadeUp)
    : ENTRANCE_VARIANTS.fadeUp;
  const bubbleVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.messageBubble)
    : ENTRANCE_VARIANTS.messageBubble;

  const [viewMode, setViewMode] = useState<'queue' | 'map'>('queue');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [selectedId, setSelectedId] = useState<string>(initialTicketParam);
  const [flyTarget, setFlyTarget] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);

  // Thread state
  const [messages, setMessages] = useState<IncidentMessageItem[]>([]);
  const [assignments, setAssignments] = useState<IncidentAssignmentItem[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);

  // SLA escalation state
  const [runningEscalation, setRunningEscalation] = useState(false);

  // Status update form
  const [editStatus, setEditStatus] = useState('PENDING');
  const [editPriority, setEditPriority] = useState('NORMAL');
  const [editNote, setEditNote] = useState('');
  const [notifyCitizen, setNotifyCitizen] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);

  // Hierarchical Disposition form
  const [dispTier, setDispTier] = useState<DispositionTier>('BIDANG');
  const [dispDept, setDispDept] = useState('BINA_MARGA');
  const [dispUpt, setDispUpt] = useState('');
  const [dispTeam, setDispTeam] = useState('');
  const [dispOfficer, setDispOfficer] = useState('');
  const [dispInstruction, setDispInstruction] = useState('');
  const [dispDueAt, setDispDueAt] = useState('');
  const [savingDisposition, setSavingDisposition] = useState(false);

  // Completion proof & Official approval
  const [proofPhotoUrl, setProofPhotoUrl] = useState(COMPLETION_PHOTO_PRESETS[0].url);
  const [proofLat, setProofLat] = useState('-7.2145');
  const [proofLng, setProofLng] = useState('107.9062');
  const [proofNotes, setProofNotes] = useState('');
  const [submittingProof, setSubmittingProof] = useState(false);

  const [approvalNotes, setApprovalNotes] = useState('');
  const [approvalNotify, setApprovalNotify] = useState(true);
  const [submittingApproval, setSubmittingApproval] = useState(false);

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

  const slaMap = useMemo(() => {
    const m = new Map<string, ReturnType<typeof evaluateTicketSla>>();
    const now = new Date();
    for (const item of data.incidents) {
      m.set(item.id, evaluateTicketSla(item, now));
    }
    return m;
  }, [data.incidents]);

  const overdueCount = useMemo(
    () => Array.from(slaMap.values()).filter((s) => s.isOverdue).length,
    [slaMap]
  );

  const waitingApprovalCount = useMemo(
    () =>
      data.incidents.filter((i) => normalizeTicketStatus(i.status) === 'MENUNGGU_PERSETUJUAN').length,
    [data.incidents]
  );

  const repeatClusters = useMemo(() => data.repeatClusters || [], [data.repeatClusters]);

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
  const selectedSla = selectedTicket ? slaMap.get(selectedTicket.id) || evaluateTicketSla(selectedTicket) : null;

  const selectedPayload = (selectedTicket?.legacy_payload || {}) as Record<string, unknown>;
  const dispositionChain = Array.isArray(selectedPayload.disposition_chain)
    ? (selectedPayload.disposition_chain as HierarchicalDispositionStep[])
    : [];
  const completionProof = (selectedPayload.completion_proof || null) as CompletionProofRecord | null;
  const officialApproval = (selectedPayload.official_approval || null) as OfficialApprovalRecord | null;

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
      const chain = Array.isArray(selectedTicket.legacy_payload?.disposition_chain)
        ? (selectedTicket.legacy_payload?.disposition_chain as HierarchicalDispositionStep[])
        : [];
      const lastTier = chain[chain.length - 1]?.tier || null;
      setDispTier(getNextDispositionTier(lastTier, data.actor?.role));
      setDispTeam(selectedTicket.assigned_team || '');
      setDispOfficer(selectedTicket.assigned_officer || '');
      if (typeof selectedTicket.latitude === 'number' && typeof selectedTicket.longitude === 'number') {
        setProofLat(String(selectedTicket.latitude));
        setProofLng(String(selectedTicket.longitude));
      }
      void loadThread(selectedTicket.id);
    }, 0);
    return () => window.clearTimeout(syncTimer);
  }, [selectedTicket, data.actor?.role, loadThread]);

  async function handleRunSlaEscalation() {
    setRunningEscalation(true);
    setActionNotice(null);
    setError(null);
    try {
      const res = await fetch('/api/command-center', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'RUN_SLA_ESCALATION' }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        data?: {
          checkedCount: number;
          escalatedTickets: Array<{ ticket_number: string; escalationLevel: number }>;
        };
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal menjalankan eskalasi SLA.');
      }
      const esc = json.data?.escalatedTickets || [];
      if (esc.length > 0) {
        setActionNotice(
          `Eskalasi SLA otomatis dijalankan: ${esc.length} tiket dinaikkan prioritasnya (${esc
            .map((e) => e.ticket_number)
            .join(', ')}).`
        );
      } else {
        setActionNotice(
          `Pemeriksaan SLA selesai pada ${json.data?.checkedCount || 0} tiket. Tidak ada eskalasi baru yang diperlukan.`
        );
      }
      await reload();
      if (activeTicketId) await loadThread(activeTicketId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan eskalasi SLA.');
    } finally {
      setRunningEscalation(false);
    }
  }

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
          tier: dispTier,
          department: dispDept,
          upt_code: dispUpt || null,
          assigned_team: dispTeam.trim() || null,
          assigned_officer: dispOfficer.trim() || null,
          instruction: dispInstruction.trim(),
          due_at: dispDueAt || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal mengirim disposisi.');
      }
      setDispInstruction('');
      setActionNotice(
        `Disposisi jenjang ${dispTier} dikirim ke bidang ${dispDept}${
          dispTeam.trim() ? ` · ${dispTeam.trim()}` : ''
        }.`
      );
      await Promise.all([reload(), loadThread(activeTicketId)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan disposisi.');
    } finally {
      setSavingDisposition(false);
    }
  }

  async function handleSubmitProof(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTicketId) return;
    setSubmittingProof(true);
    setActionNotice(null);
    setError(null);
    try {
      const res = await fetch('/api/command-center', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SUBMIT_COMPLETION_PROOF',
          incident_id: activeTicketId,
          photo_url: proofPhotoUrl.trim(),
          latitude: Number(proofLat),
          longitude: Number(proofLng),
          location_label: selectedTicket?.address || undefined,
          notes: proofNotes.trim() || undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal mengirim bukti penyelesaian.');
      }
      setProofNotes('');
      setActionNotice('Bukti foto & koordinat GPS terkirim — status tiket kini MENUNGGU_PERSETUJUAN.');
      await Promise.all([reload(), loadThread(activeTicketId)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim bukti penyelesaian.');
    } finally {
      setSubmittingProof(false);
    }
  }

  async function handleOfficialApproval(decision: 'DISETUJUI' | 'REVISI') {
    if (!activeTicketId) return;
    setSubmittingApproval(true);
    setActionNotice(null);
    setError(null);
    try {
      const res = await fetch('/api/command-center', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'APPROVE_COMPLETION',
          incident_id: activeTicketId,
          decision,
          notes: approvalNotes.trim() || undefined,
          notifyCitizen: approvalNotify,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal memproses persetujuan penyelesaian.');
      }
      setApprovalNotes('');
      setActionNotice(
        decision === 'DISETUJUI'
          ? 'Penyelesaian pekerjaan disetujui resmi — tiket berstatus SELESAI.'
          : 'Tiket dikembalikan ke status DIPROSES untuk revisi lapangan.'
      );
      await Promise.all([reload(), loadThread(activeTicketId)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses persetujuan.');
    } finally {
      setSubmittingApproval(false);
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

  function handleSelectIncidentFromMap(inc: CommandCenterIncidentRecord) {
    setSelectedId(inc.id);
    setViewMode('queue');
  }

  const canManage = data.actor?.canManage ?? true;
  const canApprove = canApproveCompletion(data.actor?.role || 'admin');

  return (
    <CommandCenterShell
      title="Pusat Kendali Pengaduan, Disposisi & SLA"
      subtitle="Kendali pekerjaan berjenjang (Pimpinan → Sekretariat → Bidang → UPT → Tim Lapangan), SLA otomatis, bukti penyelesaian, dan peta pengaduan berulang."
      dataSource={data.dataSource}
      lastUpdated={lastUpdated}
      refreshing={refreshing}
      onRefresh={() => void reload()}
    >
      <div className="space-y-4">
        <StaggerGroup className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StaggerItem>
            <CcMetricCard
              label="Total Pengaduan"
              value={formatNumber(data.stats.total)}
              helper={`${formatNumber(filteredIncidents.length)} sesuai filter aktif`}
              tone="blue"
              icon={<ClipboardList size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Terlambat SLA"
              value={formatNumber(overdueCount)}
              helper={`${formatNumber(data.stats.pending)} menunggu · ${formatNumber(waitingApprovalCount)} tunggu persetujuan`}
              tone={overdueCount > 0 ? 'red' : 'gold'}
              icon={<Clock size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Dalam Penanganan"
              value={formatNumber(data.stats.active)}
              helper={`${formatNumber(data.stats.didisposisikan)} disposisi · ${formatNumber(data.stats.diproses)} proses`}
              tone="gold"
              icon={<MessageSquare size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Klaster Berulang"
              value={formatNumber(repeatClusters.length)}
              helper={`Selesai ${data.stats.completionRatePct}% (${formatNumber(data.stats.resolved)} tiket)`}
              tone="green"
              icon={<TrendingUp size={18} />}
            />
          </StaggerItem>
        </StaggerGroup>

        {/* View Switch + SLA Auto Escalation Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface)] px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode('queue')}
              data-testid="cc-view-queue-btn"
              className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'queue'
                  ? 'text-white'
                  : 'text-[var(--cc-text-muted)] hover:text-[var(--cc-text)]'
              }`}
            >
              {viewMode === 'queue' && (
                <motion.span
                  layoutId={isMinimal ? undefined : 'cc-complaints-view-pill'}
                  transition={resolveTransition(TRANSITION_PRESETS.morph, isMinimal)}
                  className="absolute inset-0 rounded-lg bg-[#0F4C81]"
                />
              )}
              <ClipboardList size={14} className="relative z-10" />
              <span className="relative z-10">Antrean &amp; Kendali Pekerjaan</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              data-testid="cc-view-map-btn"
              className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'map'
                  ? 'text-white'
                  : 'text-[var(--cc-text-muted)] hover:text-[var(--cc-text)]'
              }`}
            >
              {viewMode === 'map' && (
                <motion.span
                  layoutId={isMinimal ? undefined : 'cc-complaints-view-pill'}
                  transition={resolveTransition(TRANSITION_PRESETS.morph, isMinimal)}
                  className="absolute inset-0 rounded-lg bg-[#0F4C81]"
                />
              )}
              <Layers size={14} className="relative z-10" />
              <span className="relative z-10">
                Peta Sebaran &amp; Pengaduan Berulang ({repeatClusters.length})
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRunSlaEscalation()}
              disabled={runningEscalation}
              data-testid="cc-run-sla-escalation-btn"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-extrabold text-[#F4B400] transition hover:bg-amber-500/25 active:scale-95 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <AlertTriangle size={13} />
              <span>{runningEscalation ? 'Memeriksa SLA…' : 'Cek & Eskalasi SLA Otomatis'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              data-testid="cc-create-ticket-btn"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4B400] px-3 py-1.5 text-xs font-extrabold text-[#071326] transition hover:bg-[#D99F00] active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus size={14} /> Tiket Manual
            </button>
          </div>
        </div>

        <AnimatePresence>
          {error && (
            <motion.div
              key={error}
              role="alert"
              variants={alertVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-[var(--cc-pupr-red)]"
            >
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {actionNotice && (
            <motion.div
              key={actionNotice}
              variants={alertVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-[var(--cc-pupr-green)]"
            >
              {actionNotice}
            </motion.div>
          )}
        </AnimatePresence>

        <MorphingPanel activeKey={viewMode} variant="fadeOnly">
        {viewMode === 'map' ? (
          <div className="grid gap-4 xl:grid-cols-12">
            <CcPanel
              title="Peta Sebaran Pengaduan Kabupaten Garut"
              description="Titik laporan warga diklasifikasikan berdasarkan prioritas penanganan (Merah: Kritis, Kuning: Tinggi, Hijau: Normal/Rendah)."
              className="xl:col-span-7"
            >
              <div className="overflow-hidden rounded-xl border border-[var(--cc-border)]">
                <InfrastructureLeafletMap
                  assets={[]}
                  incidents={filteredIncidents}
                  cameras={[]}
                  showAssets={false}
                  showIncidents={true}
                  showCameras={false}
                  heightClass="h-[500px]"
                  flyTarget={flyTarget}
                  onSelectIncident={handleSelectIncidentFromMap}
                />
              </div>
              <div className="mt-3 grid max-h-[200px] gap-2 overflow-y-auto sm:grid-cols-2 custom-scrollbar">
                {filteredIncidents.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => {
                      if (typeof inc.latitude === 'number' && typeof inc.longitude === 'number') {
                        setFlyTarget({ lat: inc.latitude, lng: inc.longitude, zoom: 15 });
                      }
                    }}
                    className="flex items-start justify-between gap-2 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-2.5 text-left text-xs hover:border-[#F4B400]"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-bold text-[#F4B400]">{inc.ticket_number}</p>
                      <p className="truncate font-bold text-[var(--cc-text)]">{inc.title}</p>
                      <p className="truncate text-[11px] text-[var(--cc-text-muted)]">
                        {inc.district || 'Garut'} · {inc.address}
                      </p>
                    </div>
                    <CcPriorityBadge priority={inc.priority} />
                  </button>
                ))}
              </div>
            </CcPanel>

            <CcPanel
              title="Analisis Pengaduan Berulang (Repeat Clusters)"
              description="Deteksi lokasi kecamatan & jenis kerusakan yang menerima ≥ 2 laporan berulang."
              className="xl:col-span-5"
            >
              {repeatClusters.length > 0 ? (
                <div className="space-y-2.5">
                  {repeatClusters.map((cl) => (
                    <div
                      key={cl.clusterKey}
                      className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-extrabold text-[var(--cc-text)]">
                            {cl.damageSignature}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--cc-text-muted)]">
                            Kecamatan {cl.district} · Bidang {cl.category}
                          </p>
                        </div>
                        <span className="rounded-md border border-red-500/40 bg-red-500/15 px-2 py-0.5 font-mono text-[11px] font-extrabold text-[var(--cc-pupr-red)] tabular-nums">
                          {cl.occurrences}x Laporan
                        </span>
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-[var(--cc-text-secondary)] tabular-nums">
                        <span>Aktif: <strong>{cl.openCount}</strong></span>
                        <span>Prioritas Tinggi/Kritis: <strong>{cl.criticalCount}</strong></span>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {cl.ticketNumbers.map((tNum) => (
                          <button
                            key={tNum}
                            type="button"
                            onClick={() => {
                              setSelectedId(tNum);
                              setViewMode('queue');
                            }}
                            className="rounded-md border border-[var(--cc-border-strong)] bg-[var(--cc-surface)] px-2 py-0.5 font-mono text-[10px] font-bold text-[#F4B400] hover:border-[#F4B400]"
                          >
                            {tNum}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <CcEmptyState
                  icon={<TrendingUp size={20} />}
                  title="Belum ada klaster pengaduan berulang"
                  description="Sistem otomatis mengelompokkan laporan berulang pada kecamatan dan tipe kerusakan yang sama."
                />
              )}
            </CcPanel>
          </div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-12">
            {/* Left Queue Panel */}
            <CcPanel
              title="Antrean Tiket Pengaduan"
              description={`${formatNumber(filteredIncidents.length)} dari ${formatNumber(data.incidents.length)} tiket`}
              className="xl:col-span-5"
            >
              <div className="space-y-2.5">
                <label className="flex items-center gap-2 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2">
                  <Search size={14} className="text-[var(--cc-text-faint)]" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nomor tiket, pelapor, kecamatan, tim…"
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
                    <option value="MENUNGGU_PERSETUJUAN">MENUNGGU_PERSETUJUAN</option>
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

              <div className="custom-scrollbar mt-3 max-h-[780px] divide-y divide-[var(--cc-border)] overflow-y-auto rounded-xl border border-[var(--cc-border)]">
                {filteredIncidents.length > 0 ? (
                  filteredIncidents.map((item) => {
                    const active = selectedTicket?.id === item.id;
                    const itemSla = slaMap.get(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        className={`block w-full px-3.5 py-3 text-left transition ${
                          active
                            ? 'bg-[#0F4C81]/25 ring-1 ring-inset ring-[#F4B400]/70'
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
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] text-[var(--cc-text-muted)]">
                          <span className="truncate">
                            {item.reporter_name} · {item.district || 'Garut'} · {item.department}
                          </span>
                          {itemSla && (
                            <span
                              className={`font-mono text-[10px] font-bold tabular-nums ${
                                itemSla.isOverdue
                                  ? 'text-[var(--cc-pupr-red)]'
                                  : itemSla.escalationLevel === 1
                                    ? 'text-[var(--cc-pupr-amber)]'
                                    : 'text-[var(--cc-text-faint)]'
                              }`}
                            >
                              {itemSla.isOverdue
                                ? `SLA +${itemSla.overdueHours}j`
                                : itemSla.remainingHours > 0
                                  ? `SLA ${itemSla.remainingHours}j`
                                  : 'Selesai'}
                            </span>
                          )}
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

            {/* Right Detail, SLA, Hierarchical Disposition, Completion Proof & Chat Column */}
            <div className="xl:col-span-7">
              <MorphingPanel activeKey={selectedTicket?.id || 'none'} variant="fadeOnly" className="space-y-4">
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
                          <p className="text-[11px] text-[var(--cc-text-faint)]">Tim & Petugas Ditugaskan</p>
                          <p className="font-semibold text-[var(--cc-text)]">
                            {selectedTicket.assigned_team || selectedTicket.department}
                            {selectedTicket.assigned_officer ? ` · ${selectedTicket.assigned_officer}` : ''}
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

                    {/* SLA Banner */}
                    {selectedSla && (
                      <div
                        className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                          selectedSla.isOverdue
                            ? 'border-red-500/40 bg-red-500/10 text-[var(--cc-pupr-red)]'
                            : selectedSla.escalationLevel === 1
                              ? 'border-amber-500/40 bg-amber-500/10 text-[var(--cc-pupr-amber)]'
                              : 'border-emerald-500/35 bg-emerald-500/10 text-[var(--cc-pupr-green)]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Clock size={14} className="shrink-0" />
                          <div>
                            <span className="font-extrabold">{selectedSla.escalationLabel}</span>
                            <span className="ml-2 text-[11px] opacity-90">
                              Target SLA {selectedSla.slaTargetHours} jam (Batas: {formatDateTime(selectedSla.dueAt)})
                            </span>
                          </div>
                        </div>
                        <span className="font-mono text-xs font-extrabold tabular-nums">
                          {selectedSla.isOverdue
                            ? `Terlambat ${selectedSla.overdueHours} jam (Lv.${selectedSla.escalationLevel})`
                            : selectedSla.remainingHours > 0
                              ? `Sisa ${selectedSla.remainingHours} jam`
                              : 'Tuntas'}
                        </span>
                      </div>
                    )}
                  </CcPanel>

                  <div className="grid gap-4 lg:grid-cols-2">
                    {/* Status Progression */}
                    <CcPanel
                      title="Progres Status & Prioritas"
                      description="Perbarui status penanganan dan eskalasi prioritas."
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

                    {/* Hierarchical Disposition & Field Assignment */}
                    <CcPanel
                      title="Disposisi Berjenjang & Penugasan Tim"
                      description="Alur Pimpinan → Sekretariat → Bidang → UPT → Tim Lapangan."
                    >
                      <form onSubmit={(e) => void handleCreateDisposition(e)} className="space-y-2.5">
                        <div className="grid grid-cols-2 gap-2">
                          <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                            Jenjang Disposisi
                            <select
                              value={dispTier}
                              onChange={(e) => setDispTier(e.target.value as DispositionTier)}
                              className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                            >
                              {DISPOSITION_TIERS.map((t) => (
                                <option key={t.value} value={t.value}>
                                  {t.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                            Bidang Tujuan
                            <select
                              value={dispDept}
                              onChange={(e) => setDispDept(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                            >
                              {BIDANG_LIST_ORDER.map((b) => (
                                <option key={b} value={b}>
                                  {BIDANG_META_MAP[b].shortLabel}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                            UPT Wilayah
                            <select
                              value={dispUpt}
                              onChange={(e) => setDispUpt(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                            >
                              <option value="">Lintas Kecamatan</option>
                              {UPT_KECAMATAN_LIST.map((u) => (
                                <option key={u.uptId} value={u.uptId}>
                                  {u.kecamatan}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                            Target Selesai
                            <input
                              type="date"
                              value={dispDueAt}
                              onChange={(e) => setDispDueAt(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                            Tim Lapangan
                            <input
                              value={dispTeam}
                              onChange={(e) => setDispTeam(e.target.value)}
                              placeholder="Mis. Tim URC Jalan Selatan"
                              className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                            />
                          </label>
                          <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                            Petugas Penanggung Jawab
                            <input
                              value={dispOfficer}
                              onChange={(e) => setDispOfficer(e.target.value)}
                              placeholder="Nama petugas lapangan"
                              className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                            />
                          </label>
                        </div>

                        <label className="block text-xs font-semibold text-[var(--cc-text-muted)]">
                          Arahan Disposisi *
                          <textarea
                            required
                            rows={2}
                            value={dispInstruction}
                            onChange={(e) => setDispInstruction(e.target.value)}
                            placeholder="Tulis arahan tindak lanjut untuk bidang / UPT / tim…"
                            className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                          />
                        </label>

                        <button
                          type="submit"
                          disabled={savingDisposition || !canManage}
                          data-testid="cc-submit-disposition-btn"
                          className="w-full rounded-lg bg-[#F4B400] px-4 py-2 text-xs font-extrabold text-[#071326] transition hover:bg-[#D99F00] disabled:opacity-50"
                        >
                          {savingDisposition ? 'Mengirim Disposisi…' : 'Kirim Disposisi Berjenjang'}
                        </button>
                      </form>
                    </CcPanel>
                  </div>

                  {/* Completion Proof & Official Approval Gate */}
                  <CcPanel
                    title="Bukti Penyelesaian Lapangan & Persetujuan Pejabat Berwenang"
                    description="Petugas wajib mengunggah foto dan lokasi GPS penyelesaian sebelum pejabat berwenang menyetujui penutupan tiket."
                  >
                    <div className="grid gap-4 lg:grid-cols-2">
                      {/* Submit Completion Proof */}
                      <form onSubmit={(e) => void handleSubmitProof(e)} className="space-y-2.5 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--cc-text)]">
                            <Camera size={14} className="text-[#F4B400]" /> Unggah Bukti Penyelesaian
                          </span>
                        </div>

                        <label className="block text-[11px] font-semibold text-[var(--cc-text-muted)]">
                          Pilih Preset / URL Foto Lapangan *
                          <select
                            value={COMPLETION_PHOTO_PRESETS.some((p) => p.url === proofPhotoUrl) ? proofPhotoUrl : 'custom'}
                            onChange={(e) => {
                              if (e.target.value !== 'custom') setProofPhotoUrl(e.target.value);
                            }}
                            className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                          >
                            {COMPLETION_PHOTO_PRESETS.map((p) => (
                              <option key={p.url} value={p.url}>
                                {p.label}
                              </option>
                            ))}
                            <option value="custom">URL Foto Kustom</option>
                          </select>
                        </label>

                        <input
                          required
                          value={proofPhotoUrl}
                          onChange={(e) => setProofPhotoUrl(e.target.value)}
                          placeholder="/simaset-uploads/proof-completion-garut.svg"
                          className="w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--cc-text)] outline-none"
                        />

                        <div className="grid grid-cols-2 gap-2">
                          <label className="text-[11px] font-semibold text-[var(--cc-text-muted)]">
                            Latitude GPS *
                            <input
                              type="number"
                              step="any"
                              required
                              value={proofLat}
                              onChange={(e) => setProofLat(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--cc-text)] outline-none"
                            />
                          </label>
                          <label className="text-[11px] font-semibold text-[var(--cc-text-muted)]">
                            Longitude GPS *
                            <input
                              type="number"
                              step="any"
                              required
                              value={proofLng}
                              onChange={(e) => setProofLng(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--cc-text)] outline-none"
                            />
                          </label>
                        </div>

                        <label className="block text-[11px] font-semibold text-[var(--cc-text-muted)]">
                          Catatan Hasil Pekerjaan
                          <input
                            value={proofNotes}
                            onChange={(e) => setProofNotes(e.target.value)}
                            placeholder="Ringkasan pekerjaan selesai di lapangan…"
                            className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                          />
                        </label>

                        <button
                          type="submit"
                          disabled={submittingProof}
                          data-testid="cc-submit-proof-btn"
                          className="w-full rounded-lg bg-[#0F4C81] px-3 py-2 text-xs font-extrabold text-white transition hover:bg-[#0B3A63] disabled:opacity-50"
                        >
                          {submittingProof ? 'Mengirim Bukti…' : 'Kirim Bukti & Minta Persetujuan'}
                        </button>
                      </form>

                      {/* Official Approval Gate */}
                      <div className="flex flex-col justify-between space-y-2.5 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3.5 text-xs">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-extrabold text-[var(--cc-text)]">
                              <ShieldCheck size={14} className="text-[#F4B400]" /> Verifikasi Pejabat Berwenang
                            </span>
                            {officialApproval && <CcStatusBadge status={officialApproval.status} />}
                          </div>

                          {completionProof ? (
                            <div className="space-y-2 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] p-2.5">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={completionProof.photo_url}
                                alt="Bukti penyelesaian lapangan"
                                className="h-28 w-full rounded-md object-cover border border-[var(--cc-border)]"
                              />
                              <p className="font-mono text-[10px] text-[var(--cc-text-muted)]">
                                GPS: {completionProof.latitude.toFixed(5)}, {completionProof.longitude.toFixed(5)} · Oleh {completionProof.submitted_by}
                              </p>
                              {completionProof.notes && (
                                <p className="text-[11px] text-[var(--cc-text-secondary)]">{completionProof.notes}</p>
                              )}
                            </div>
                          ) : (
                            <p className="rounded-lg border border-dashed border-[var(--cc-border)] p-3 text-[11px] text-[var(--cc-text-faint)]">
                              Belum ada foto bukti penyelesaian yang diunggah untuk tiket ini.
                            </p>
                          )}

                          {officialApproval?.approved_by && (
                            <p className="text-[11px] text-[var(--cc-pupr-green)]">
                              Diputuskan oleh {officialApproval.approved_by} ({officialApproval.approved_role}) pada{' '}
                              {formatDateTime(officialApproval.approved_at)}
                            </p>
                          )}
                        </div>

                        <div className="space-y-2 border-t border-[var(--cc-border)] pt-2.5">
                          <input
                            value={approvalNotes}
                            onChange={(e) => setApprovalNotes(e.target.value)}
                            placeholder="Catatan keputusan pejabat (opsional)…"
                            className="w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                          />
                          <label className="flex items-center gap-2 text-[11px] text-[var(--cc-text-secondary)]">
                            <input
                              type="checkbox"
                              checked={approvalNotify}
                              onChange={(e) => setApprovalNotify(e.target.checked)}
                              className="h-3.5 w-3.5 accent-[#F4B400]"
                            />
                            Kirim notifikasi persetujuan ke pelapor
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={!canApprove || submittingApproval}
                              onClick={() => void handleOfficialApproval('DISETUJUI')}
                              data-testid="cc-approve-completion-btn"
                              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white transition hover:bg-emerald-700 disabled:opacity-45"
                            >
                              Setujui Selesai
                            </button>
                            <button
                              type="button"
                              disabled={!canApprove || submittingApproval}
                              onClick={() => void handleOfficialApproval('REVISI')}
                              className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-2 text-xs font-extrabold text-[var(--cc-pupr-red)] transition hover:bg-red-500/25 disabled:opacity-45"
                            >
                              Minta Revisi
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </CcPanel>

                  {/* Disposition Trail & 2-Way Coordination Chat */}
                  <CcPanel
                    title="Jejak Disposisi Berjenjang & Ruang Chat Tiket"
                    description="Chat internal lintas tim PUPR dan komunikasi dua arah langsung dengan pelapor."
                  >
                    {(dispositionChain.length > 0 || assignments.length > 0) && (
                      <div className="mb-3 space-y-2">
                        <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--cc-text-faint)]">
                          <GitBranch size={12} className="text-[#F4B400]" /> Rantai Disposisi & Penugasan
                        </p>
                        <div className="space-y-1.5">
                          {dispositionChain.map((step) => (
                            <motion.div
                              key={step.id}
                              variants={bubbleVariants}
                              initial="hidden"
                              animate="visible"
                              className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 font-extrabold text-[var(--cc-pupr-sky)]">
                                  <Users size={12} /> [{step.tier}] {step.from_name} → {step.to_department}
                                  {step.to_upt_code ? ` / ${step.to_upt_code}` : ''}
                                  {step.assigned_team ? ` · ${step.assigned_team}` : ''}
                                </span>
                                <span className="font-mono text-[10px] text-[var(--cc-text-muted)]">
                                  {formatDateTime(step.created_at)}
                                </span>
                              </div>
                              <p className="mt-1 text-[var(--cc-text)]">{step.instruction}</p>
                            </motion.div>
                          ))}
                          {dispositionChain.length === 0 &&
                            assignments.slice(0, 4).map((a) => (
                              <motion.div
                                key={a.id}
                                variants={bubbleVariants}
                                initial="hidden"
                                animate="visible"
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
                              </motion.div>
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
                          <motion.div
                            key={msg.id}
                            variants={bubbleVariants}
                            initial="hidden"
                            animate="visible"
                            className={`rounded-lg border p-2.5 text-xs ${
                              msg.audience === 'REPORTER'
                                ? 'border-emerald-500/35 bg-emerald-500/10'
                                : 'border-[var(--cc-border)] bg-[var(--cc-surface)]'
                            }`}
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
                                  {msg.audience === 'REPORTER' ? '2-ARAH PELAPOR' : 'INTERNAL'}
                                </span>
                              </div>
                              <span className="font-mono text-[10px] text-[var(--cc-text-faint)]">
                                {formatDateTime(msg.created_at)}
                              </span>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap text-[var(--cc-text-secondary)]">
                              {msg.body}
                            </p>
                          </motion.div>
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
                          Kirim Pesan Koordinasi / Balasan Pelapor
                        </span>
                        <select
                          aria-label="Audiens pesan"
                          value={chatAudience}
                          onChange={(e) =>
                            setChatAudience(e.target.value === 'REPORTER' ? 'REPORTER' : 'INTERNAL')
                          }
                          className="rounded-md border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2 py-1 text-[11px] font-bold text-[var(--cc-text)] outline-none"
                        >
                          <option value="INTERNAL">CHAT INTERNAL TIM PUPR</option>
                          <option value="REPORTER">CHAT DUA ARAH PELAPOR (WA/PORTAL)</option>
                        </select>
                      </div>
                      <div className="flex gap-2">
                        <textarea
                          rows={2}
                          value={chatMessage}
                          onChange={(e) => setChatMessage(e.target.value)}
                          placeholder={
                            chatAudience === 'REPORTER'
                              ? 'Tulis balasan langsung kepada pelapor warga…'
                              : 'Tulis catatan koordinasi internal atau instruksi tim…'
                          }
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
              </MorphingPanel>
            </div>
          </div>
        )}
        </MorphingPanel>
      </div>

      {/* Create Ticket Modal */}
      <AnimatedDialog
        open={showCreateModal}
        onClose={creatingTicket ? undefined : () => setShowCreateModal(false)}
        closeOnBackdrop={!creatingTicket}
        closeOnEscape={!creatingTicket}
        ariaLabel="Buat Tiket Pengaduan Manual"
        panelClassName="my-auto w-full max-w-[540px]"
      >
          <form
            onSubmit={(e) => void handleCreateTicket(e)}
            className="w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--cc-border-strong)] bg-[var(--cc-surface)] p-4 sm:p-5 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[var(--cc-text)]">
                Catat Tiket Pengaduan Manual
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                disabled={creatingTicket}
                aria-label="Tutup form tiket"
                className="text-[var(--cc-text-muted)] hover:text-[var(--cc-text)] cursor-pointer"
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
                disabled={creatingTicket}
                className="rounded-lg border border-[var(--cc-border)] px-3.5 py-2 text-xs font-bold text-[var(--cc-text-muted)] cursor-pointer transition-transform active:scale-95"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={creatingTicket}
                className="rounded-lg bg-[#F4B400] px-4 py-2 text-xs font-extrabold text-[#071326] hover:bg-[#D99F00] disabled:opacity-50 cursor-pointer transition-transform active:scale-95"
              >
                {creatingTicket ? 'Menyimpan…' : 'Simpan Tiket'}
              </button>
            </div>
          </form>
      </AnimatedDialog>
    </CommandCenterShell>
  );
}
