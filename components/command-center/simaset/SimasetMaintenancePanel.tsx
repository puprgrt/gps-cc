'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import type {
  SimasetAssetRecord,
  SimasetMaintenanceRecord,
  SimasetWaReportRecord,
} from '@/domain/simaset';
import { analyzeMaintenanceNeeds, type MaintenanceNeedRecommendation } from '@/lib/simasetLifecycle';

interface SimasetMaintenancePanelProps {
  maintenance?: SimasetMaintenanceRecord[];
  assets?: SimasetAssetRecord[];
  waReports?: SimasetWaReportRecord[];
  actorRole?: string;
  preselectedAssetId?: string | null;
  onRefresh: () => Promise<void>;
  onSelectAsset: (assetId: string) => void;
}

export function SimasetMaintenancePanel({
  maintenance = [],
  assets = [],
  waReports = [],
  preselectedAssetId,
  onRefresh,
  onSelectAsset,
}: SimasetMaintenancePanelProps) {
  const [showForm, setShowForm] = useState(Boolean(preselectedAssetId));
  const [assetId, setAssetId] = useState(preselectedAssetId || assets[0]?.id || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [maintenanceType, setMaintenanceType] = useState('BERKALA');
  const [programCode, setProgramCode] = useState('');
  const [programName, setProgramName] = useState('');
  const [budget, setBudget] = useState('');
  const [saving, setSaving] = useState(false);

  const needsAnalysis = useMemo(
    () => analyzeMaintenanceNeeds(assets, maintenance, waReports),
    [assets, maintenance, waReports]
  );

  const totalEstimatedNeedRupiah = useMemo(
    () => needsAnalysis.reduce((sum, n) => sum + n.estimatedCostRupiah, 0),
    [needsAnalysis]
  );

  const handlePrefillFromNeed = (need: MaintenanceNeedRecommendation) => {
    setAssetId(need.asset_id);
    setTitle(`${need.recommendedType}: ${need.asset_name}`);
    setDescription(need.rationale);
    setMaintenanceType(need.recommendedType);
    setProgramName(need.programName);
    setBudget(String(need.estimatedCostRupiah));
    setShowForm(true);
  };

  const handleCreate = async () => {
    const targetId = assetId || preselectedAssetId || assets[0]?.id;
    if (!targetId || !title.trim()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/command-center/assets/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          asset_id: targetId,
          title: title.trim(),
          description: description.trim() || undefined,
          maintenance_type: maintenanceType,
          program_code: programCode.trim() || undefined,
          program_name: programName.trim() || undefined,
          budget_rupiah: Number(budget) || 0,
        }),
      });
      if (res.ok) {
        setTitle('');
        setDescription('');
        setBudget('');
        setProgramCode('');
        setProgramName('');
        setShowForm(false);
        await onRefresh();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    await fetch('/api/command-center/assets/maintenance', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    await onRefresh();
  };

  return (
    <div className="space-y-4">
      {/* Analisis Kebutuhan Pemeliharaan Berdasarkan Kondisi */}
      <div className="rounded-xl p-5 space-y-3 bg-[var(--cc-surface)] border border-[var(--cc-border)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-[#F4B400]" />
            <div>
              <h3 className="text-sm font-bold text-[var(--cc-text)]">
                Analisis Kebutuhan Pemeliharaan &amp; Rehabilitasi Berbasis Kondisi
              </h3>
              <p className="text-[11px] text-[var(--cc-text-muted)]">
                Skoring otomatis berdasarkan tingkat kerusakan, dimensi aset, dan frekuensi laporan WhatsApp.
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wide text-[var(--cc-text-faint)]">
              Estimasi Kebutuhan Anggaran ({needsAnalysis.length} Aset)
            </p>
            <p className="font-mono text-sm font-extrabold text-[#F4B400] tabular-nums">
              Rp {totalEstimatedNeedRupiah.toLocaleString('id-ID')}
            </p>
          </div>
        </div>

        {needsAnalysis.length === 0 ? (
          <p className="text-xs text-[var(--cc-text-muted)]">
            Semua aset berstatus Kondisi Baik dan tidak memiliki laporan kerusakan terbuka.
          </p>
        ) : (
          <div className="grid gap-2.5 lg:grid-cols-2">
            {needsAnalysis.map((need) => (
              <div
                key={need.asset_id}
                className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3.5 text-xs flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectAsset(need.asset_id)}
                      className="font-mono text-[11px] font-bold text-[#F4B400] hover:underline cursor-pointer"
                    >
                      {need.asset_code}
                    </button>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-extrabold ${
                        need.recommendedType === 'DARURAT'
                          ? 'bg-red-500/20 text-red-300'
                          : need.recommendedType === 'REHABILITASI'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-sky-500/20 text-sky-300'
                      }`}
                    >
                      {need.recommendedType} · Prioritas {need.priorityRankScore}/100
                    </span>
                  </div>
                  <p className="font-bold text-[var(--cc-text)]">{need.asset_name}</p>
                  <p className="text-[11px] text-[var(--cc-text-muted)]">{need.rationale}</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--cc-border)] pt-2">
                  <div>
                    <p className="text-[10px] text-[var(--cc-text-faint)]">{need.programName}</p>
                    <p className="font-mono font-bold text-[var(--cc-text)] tabular-nums">
                      Est. Rp {need.estimatedCostRupiah.toLocaleString('id-ID')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePrefillFromNeed(need)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0F4C81] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#0B3A63] cursor-pointer whitespace-nowrap"
                  >
                    <AlertTriangle className="w-3 h-3 text-[#F4B400]" /> Buat Agenda Anggaran
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Jadwal Pemeliharaan & Perbaikan Aset PUPR */}
      <div className="rounded-xl p-6 space-y-4 bg-[var(--cc-surface)] border border-[var(--cc-border)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wrench className="w-5 h-5 text-amber-400" />
            <h3 className="text-sm font-bold text-[var(--cc-text)]">
              Jadwal Pemeliharaan &amp; Rehabilitasi Terhubung Program
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--cc-text-muted)] bg-[var(--cc-surface-2)] px-2.5 py-1 rounded-md">
              {maintenance.length} Agenda
            </span>
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0F4C81] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0B3A63] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Jadwalkan
            </button>
          </div>
        </div>

        {showForm && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3.5 text-xs">
            <select
              value={assetId || preselectedAssetId || assets[0]?.id || ''}
              onChange={(e) => setAssetId(e.target.value)}
              className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-2 text-[var(--cc-text)]"
            >
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.asset_code} · {a.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Judul pekerjaan pemeliharaan"
              className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-2 text-[var(--cc-text)]"
            />
            <select
              value={maintenanceType}
              onChange={(e) => setMaintenanceType(e.target.value)}
              className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-2 text-[var(--cc-text)]"
            >
              <option value="RUTIN">Pemeliharaan Rutin</option>
              <option value="BERKALA">Pemeliharaan Berkala</option>
              <option value="REHABILITASI">Rehabilitasi</option>
              <option value="DARURAT">Tanggap Darurat</option>
            </select>
            <input
              type="text"
              value={programCode}
              onChange={(e) => setProgramCode(e.target.value)}
              placeholder="Kode Program (mis. 1.03.10.2.01)"
              className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-2 text-[var(--cc-text)]"
            />
            <input
              type="text"
              value={programName}
              onChange={(e) => setProgramName(e.target.value)}
              placeholder="Nama Program Anggaran"
              className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-2 text-[var(--cc-text)]"
            />
            <input
              type="number"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="Estimasi anggaran (Rp)"
              className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-2 text-[var(--cc-text)]"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Keterangan lingkup perbaikan…"
              className="sm:col-span-2 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-2 text-[var(--cc-text)]"
            />
            <button
              type="button"
              disabled={saving || !title.trim()}
              onClick={() => void handleCreate()}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#F4B400] px-3 py-2 font-bold text-[#071326] disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Simpan Agenda
            </button>
          </div>
        )}

        {maintenance.length === 0 ? (
          <div className="text-center py-10 text-[var(--cc-text-muted)] text-xs space-y-2">
            <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-400" />
            <p>Semua aset beroperasi optimal. Belum ada agenda perbaikan darurat yang tertunda.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {maintenance.map((m) => (
              <div
                key={m.id}
                className="p-4 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] font-bold text-[#F4B400]">
                      {m.asset_code || m.asset_id}
                    </span>
                    <span className="rounded bg-[var(--cc-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--cc-text-muted)]">
                      {m.maintenance_type || 'BERKALA'}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-[var(--cc-text)]">{m.title}</p>
                  {m.description && (
                    <p className="text-xs text-[var(--cc-text-secondary)]">{m.description}</p>
                  )}
                  <p className="text-[11px] text-[var(--cc-text-muted)] tabular-nums">
                    Status: <strong>{m.status}</strong>
                    {m.budget_rupiah ? ` · Rp ${Number(m.budget_rupiah).toLocaleString('id-ID')}` : ''}
                    {m.program_name ? ` · ${m.program_name}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {m.status !== 'SELESAI' && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(m.id, 'SELESAI')}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Tandai Selesai
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectAsset(m.asset_id)}
                    className="text-xs font-bold text-[#F4B400] underline shrink-0 cursor-pointer"
                  >
                    Detail Aset
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
