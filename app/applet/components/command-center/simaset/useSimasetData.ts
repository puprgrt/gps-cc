'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  SimasetAssetRecord,
  SimasetDashboardSummary,
  SimasetInspectionRecord,
  SimasetMaintenanceRecord,
  SimasetWaReportRecord,
  SimasetProximityAlert,
} from '@/domain/simaset';
import { computeSimasetDashboardSummary } from '@/lib/simasetCore';

const SAMPLE_ASSETS: SimasetAssetRecord[] = [
  {
    id: 'ast-1',
    code: 'SDA-001',
    name: 'Bendung Cimanuk Hulu',
    group: 'SDA',
    category: 'Bendung / Bendungan',
    bidang: 'SDA',
    condition: 'GOOD',
    operationalStatus: 'OPERATIONAL',
    geometry: { type: 'Point', coordinates: [107.915, -7.227] },
    technicalData: { kapasitas_tampung_m3: 50000, elevasi_mercu_m: 712 },
    address: 'Kec. Tarogong Kaler, Garut',
    kecamatan: 'Tarogong Kaler',
    desa: 'Cimawate',
    lat: -7.227,
    lng: 107.915,
  },
  {
    id: 'ast-2',
    code: 'BM-002',
    name: 'Ruas Jalan Limbangan - Ciawi',
    group: 'BINA_MARGA',
    category: 'Jalan Kabupaten',
    bidang: 'BINA_MARGA',
    condition: 'MODERATE',
    operationalStatus: 'OPERATIONAL',
    geometry: { type: 'LineString', coordinates: [[107.92, -7.23], [107.93, -7.24]] },
    technicalData: { panjang_ruas_m: 2400, lebar_perkerasan_m: 4.5, jenis_perkerasan: 'Aspal Hotmix' },
    address: 'Kec. Limbangan, Garut',
    kecamatan: 'Limbangan',
    lat: -7.23,
    lng: 107.92,
  },
  {
    id: 'ast-3',
    code: 'AMPL-003',
    name: 'SPAM Ibu Kota Kecamatan Kadungora',
    group: 'AMPL',
    category: 'SPAM / IPA',
    bidang: 'AMPL',
    condition: 'MINOR',
    operationalStatus: 'OPERATIONAL',
    geometry: { type: 'Point', coordinates: [107.905, -7.11] },
    technicalData: { kapasitas_lps: 20, jumlah_sambungan_rumah: 450 },
    address: 'Kec. Kadungora, Garut',
    kecamatan: 'Kadungora',
    lat: -7.11,
    lng: 107.905,
  },
  {
    id: 'ast-4',
    code: 'GED-004',
    name: 'Gedung Kantor Dinas PUPR Kabupaten Garut',
    group: 'GEDUNG_NEGARA',
    category: 'Gedung Kantor',
    bidang: 'BANGUNAN_GEDUNG',
    condition: 'GOOD',
    operationalStatus: 'OPERATIONAL',
    geometry: { type: 'Polygon', coordinates: [[[107.901, -7.221], [107.903, -7.221], [107.903, -7.223], [107.901, -7.223], [107.901, -7.221]]] },
    technicalData: { luas_bangunan_m2: 1200, jumlah_lantai: 2 },
    address: 'Jl. Pembangunan No. 181, Tarogong Kidul',
    kecamatan: 'Tarogong Kidul',
    lat: -7.222,
    lng: 107.902,
  },
  {
    id: 'ast-5',
    code: 'SDA-005',
    name: 'Saluran Irigasi Primer Copong',
    group: 'SDA',
    category: 'Saluran Irigasi',
    bidang: 'SDA',
    condition: 'CRITICAL',
    operationalStatus: 'UNDER_REPAIR',
    geometry: { type: 'LineString', coordinates: [[107.94, -7.21], [107.95, -7.22]] },
    technicalData: { panjang_saluran_m: 3200, debit_desain_lps: 800 },
    address: 'Kec. Garut Kota',
    kecamatan: 'Garut Kota',
    lat: -7.215,
    lng: 107.945,
  },
];

export interface SimasetStatePayload {
  assets: SimasetAssetRecord[];
  inspections: SimasetInspectionRecord[];
  maintenance: SimasetMaintenanceRecord[];
  waReports: SimasetWaReportRecord[];
  summary: SimasetDashboardSummary;
  proximityAlerts: SimasetProximityAlert[];
}

export function useSimasetData(options?: { refreshIntervalMs?: number }) {
  const refreshIntervalMs = options?.refreshIntervalMs ?? 60000;

  const [assets, setAssets] = useState<SimasetAssetRecord[]>(SAMPLE_ASSETS);
  const [inspections, setInspections] = useState<SimasetInspectionRecord[]>([]);
  const [maintenance, setMaintenance] = useState<SimasetMaintenanceRecord[]>([]);
  const [waReports, setWaReports] = useState<SimasetWaReportRecord[]>([]);
  const [proximityAlerts, setProximityAlerts] = useState<SimasetProximityAlert[]>([
    { id: 'al-1', assetId: 'ast-5', assetName: 'Saluran Irigasi Primer Copong', distanceMeters: 45, message: 'Laporan kerusakan berat via WhatsApp memerlukan verifikasi lapangan segera.' }
  ]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const summary = computeSimasetDashboardSummary({
    assets,
    inspections,
    maintenance,
    waReports,
  });

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      // In production/local mode, use sample or stored data
      setLoading(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data SIMASET');
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void reload(), 0);
    const interval = setInterval(() => void reload(), refreshIntervalMs);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [reload, refreshIntervalMs]);

  const addAsset = (newAsset: SimasetAssetRecord) => {
    setAssets((prev) => [newAsset, ...prev]);
  };

  const updateAsset = (updated: SimasetAssetRecord) => {
    setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
  };

  const deleteAsset = (id: string) => {
    setAssets((prev) => prev.filter((a) => a.id !== id));
  };

  return {
    data: {
      assets,
      inspections,
      maintenance,
      waReports,
      summary,
      proximityAlerts,
    },
    loading,
    error,
    reload,
    addAsset,
    updateAsset,
    deleteAsset,
  };
}
