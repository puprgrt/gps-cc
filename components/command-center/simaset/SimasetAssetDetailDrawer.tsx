'use client';

import React from 'react';
import { X, Building2, MapPin, Wrench, Edit3, Navigation } from 'lucide-react';
import type { AssetReferenceItem, SimasetAssetRecord } from '@/domain/simaset';

interface SimasetAssetDetailDrawerProps {
  assetId: string | null;
  actorRole?: string;
  canManage?: boolean;
  references?: AssetReferenceItem[];
  onClose: () => void;
  onFocusMap?: (asset: SimasetAssetRecord) => void;
  onEditAsset?: (asset: SimasetAssetRecord) => void;
  onCreateMaintenance?: (asset: SimasetAssetRecord) => void;
  onRefreshParent?: () => Promise<void>;
}

export function SimasetAssetDetailDrawer({
  assetId,
  canManage = false,
  onClose,
  onFocusMap,
  onEditAsset,
  onCreateMaintenance,
}: SimasetAssetDetailDrawerProps) {
  if (!assetId) return null;

  const placeholderAsset: SimasetAssetRecord = {
    id: assetId,
    asset_code: assetId,
    name: 'Aset Infrastruktur PUPR',
    asset_group: 'SDA',
    subgroup: 'Infrastruktur',
    asset_type: 'SDA_BENDUNG',
    owner_name: 'Pemerintah Kabupaten Garut',
    manager_name: 'Dinas PUPR Kabupaten Garut',
    bidang: 'SDA',
    operational_status: 'OPERATIONAL',
    district: 'Tarogong Kaler',
    latitude: -7.227,
    longitude: 107.915,
    geometry_type: 'Point',
    geojson: { type: 'Point', coordinates: [107.915, -7.227] },
    condition: 'GOOD',
    technical_attributes: {},
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white shadow-2xl p-6 flex flex-col justify-between border-l border-slate-200">
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#0F4C81]" />
            <h3 className="text-sm font-bold text-slate-900">Detail Aset SIMASET ({assetId})</h3>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="space-y-3 text-xs text-slate-700">
          <p className="font-semibold text-slate-900">Infrastruktur Terdaftar Dinas PUPR</p>
          <p className="flex items-center gap-1.5 text-slate-500">
            <MapPin className="w-4 h-4 text-slate-400" /> Kabupaten Garut, Jawa Barat
          </p>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <p className="font-bold text-slate-800">Status Operasional: Beroperasi Normal</p>
            <p className="text-slate-600">Terintegrasi dengan peta WebGIS SIMASET</p>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 pt-4 border-t">
        {onFocusMap && (
          <button
            type="button"
            onClick={() => onFocusMap(placeholderAsset)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-3 py-2 text-xs font-bold text-white hover:bg-[#0B3A63]"
          >
            <Navigation className="w-3.5 h-3.5" /> Fokus Peta
          </button>
        )}
        {canManage && onEditAsset && (
          <button
            type="button"
            onClick={() => onEditAsset(placeholderAsset)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Edit3 className="w-3.5 h-3.5" /> Edit
          </button>
        )}
        {onCreateMaintenance && (
          <button
            type="button"
            onClick={() => onCreateMaintenance(placeholderAsset)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-700"
          >
            <Wrench className="w-3.5 h-3.5" /> Pemeliharaan
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
        >
          Tutup
        </button>
      </div>
    </div>
  );
}
