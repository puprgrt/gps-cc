'use client';

import React, { useState } from 'react';
import { CheckCircle2, Loader2, Plus, Wrench } from 'lucide-react';
import type { SimasetAssetRecord, SimasetMaintenanceRecord } from '@/domain/simaset';

interface SimasetMaintenancePanelProps {
  maintenance?: SimasetMaintenanceRecord[];
  assets?: SimasetAssetRecord[];
  actorRole?: string;
  preselectedAssetId?: string | null;
  onRefresh: () => Promise<void>;
  onSelectAsset: (assetId: string) => void;
}

export function SimasetMaintenancePanel({
  maintenance = [],
  assets = [],
  preselectedAssetId,
  onRefresh,
  onSelectAsset,
}: SimasetMaintenancePanelProps) {
  const [showForm, setShowForm] = useState(Boolean(preselectedAssetId));
  const [assetId, setAssetId] = useState(preselectedAssetId || assets[0]?.id || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [budget, setBudget] = useState('');
  const [saving, setSaving] = useState(false);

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
          budget_rupiah: Number(budget) || 0,
        }),
      });
      if (res.ok) {
        setTitle('');
        setDescription('');
        setBudget('');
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
    <div className="rounded-xl p-6 space-y-4 bg-[var(--cc-surface)] border border-[var(--cc-border)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wrench className="w-5 h-5 text-amber-400" />
          <h3 className="text-sm font-bold text-[var(--cc-text)]">
            Jadwal Pemeliharaan &amp; Perbaikan Aset PUPR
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
      <p className="text-xs text-[var(--cc-text-muted)]">
        Monitor kegiatan pemeliharaan berkala, perbaikan darurat, dan progres anggaran penanganan infrastruktur.
      </p>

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
                <p className="text-xs font-bold text-[var(--cc-text)]">{m.title}</p>
                {m.description && (
                  <p className="text-xs text-[var(--cc-text-secondary)]">{m.description}</p>
                )}
                <p className="text-[11px] text-[var(--cc-text-muted)]">
                  Status: {m.status}
                  {m.budget_rupiah ? ` · Rp ${Number(m.budget_rupiah).toLocaleString('id-ID')}` : ''}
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
  );
}
