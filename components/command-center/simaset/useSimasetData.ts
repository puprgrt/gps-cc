'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AssetReferenceItem,
  SimasetAssetRecord,
  SimasetDashboardSummary,
  SimasetInspectionRecord,
  SimasetMaintenanceRecord,
  SimasetProximityAlert,
  SimasetWaReportRecord,
} from '@/domain/simaset';
import type {
  CommandCenterCameraRecord,
  CommandCenterIncidentRecord,
} from '@/lib/commandCenterAnalytics';
import {
  DEFAULT_ASSET_REFERENCES,
  computeSimasetDashboardSummary,
} from '@/lib/simasetCore';
import { analyzeAssetIncidentProximity } from '@/lib/simasetGeo';

const SAMPLE_ASSETS: SimasetAssetRecord[] = [
  {
    id: 'ast-1',
    asset_code: 'PUPR-GRT-SDA-261212-0001',
    name: 'Bendung Cimanuk Hulu',
    asset_group: 'SDA',
    subgroup: 'Bangunan Pengendali Air',
    asset_type: 'SDA_BENDUNG',
    asset_type_label: 'Bendung',
    owner_name: 'Pemerintah Kabupaten Garut',
    manager_name: 'Dinas PUPR Kabupaten Garut',
    bidang: 'SDA',
    operational_status: 'OPERATIONAL',
    address: 'Kec. Tarogong Kaler, Garut',
    district: 'Tarogong Kaler',
    village: 'Cimawate',
    latitude: -7.227,
    longitude: 107.915,
    geometry_type: 'Point',
    geojson: { type: 'Point', coordinates: [107.915, -7.227] },
    length_m: 0,
    area_m2: 0,
    condition: 'GOOD',
    technical_attributes: { kapasitas_tampung_m3: 50000, elevasi_mercu_m: 712 },
    aliases: ['Bendung Cimanuk'],
    is_uninspected: false,
    source: 'SIMASET_WEBGIS',
    created_at: '2026-12-10T08:00:00.000Z',
    updated_at: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'ast-2',
    asset_code: 'PUPR-GRT-BM-261212-0002',
    name: 'Ruas Jalan Limbangan - Ciawi',
    asset_group: 'BINA_MARGA',
    subgroup: 'Jaringan Jalan',
    asset_type: 'BM_JALAN_KABUPATEN',
    asset_type_label: 'Jalan Kabupaten',
    owner_name: 'Pemerintah Kabupaten Garut',
    manager_name: 'Dinas PUPR Kabupaten Garut',
    bidang: 'BINA_MARGA',
    operational_status: 'OPERATIONAL',
    address: 'Kec. Balubur Limbangan, Garut',
    district: 'Balubur Limbangan',
    village: 'Limbangan Timur',
    latitude: -7.035,
    longitude: 107.982,
    geometry_type: 'LineString',
    geojson: {
      type: 'LineString',
      coordinates: [
        [107.975, -7.032],
        [107.989, -7.038],
      ],
    },
    length_m: 2400,
    area_m2: 0,
    condition: 'MODERATE',
    technical_attributes: {
      panjang_ruas_m: 2400,
      lebar_perkerasan_m: 4.5,
      jenis_perkerasan: 'Aspal Hotmix',
    },
    aliases: ['Jalan Limbangan'],
    is_uninspected: false,
    source: 'SIMASET_WEBGIS',
    created_at: '2026-12-10T08:00:00.000Z',
    updated_at: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'ast-3',
    asset_code: 'PUPR-GRT-AMPL-261212-0003',
    name: 'SPAM Ibu Kota Kecamatan Kadungora',
    asset_group: 'AMPL',
    subgroup: 'Sistem Air Minum',
    asset_type: 'AMPL_SPAM',
    asset_type_label: 'SPAM',
    owner_name: 'Pemerintah Kabupaten Garut',
    manager_name: 'Dinas PUPR Kabupaten Garut',
    bidang: 'AMPL',
    operational_status: 'OPERATIONAL',
    address: 'Kec. Kadungora, Garut',
    district: 'Kadungora',
    village: 'Kadungora',
    latitude: -7.11,
    longitude: 107.905,
    geometry_type: 'Point',
    geojson: { type: 'Point', coordinates: [107.905, -7.11] },
    length_m: 0,
    area_m2: 0,
    condition: 'MINOR',
    technical_attributes: { kapasitas_lps: 20, jumlah_sambungan_rumah: 450 },
    aliases: ['SPAM Kadungora'],
    is_uninspected: false,
    source: 'SIMASET_WEBGIS',
    created_at: '2026-12-10T08:00:00.000Z',
    updated_at: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'ast-4',
    asset_code: 'PUPR-GRT-GN-261212-0004',
    name: 'Gedung Kantor Dinas PUPR Kabupaten Garut',
    asset_group: 'GEDUNG_NEGARA',
    subgroup: 'Bangunan Gedung',
    asset_type: 'GN_GEDUNG_KANTOR',
    asset_type_label: 'Gedung Kantor',
    owner_name: 'Pemerintah Kabupaten Garut',
    manager_name: 'Dinas PUPR Kabupaten Garut',
    bidang: 'BANGUNAN_GEDUNG',
    operational_status: 'OPERATIONAL',
    address: 'Jl. Pembangunan No. 181, Tarogong Kidul',
    district: 'Tarogong Kidul',
    village: 'Sukagalih',
    latitude: -7.222,
    longitude: 107.902,
    geometry_type: 'Polygon',
    geojson: {
      type: 'Polygon',
      coordinates: [
        [
          [107.901, -7.221],
          [107.903, -7.221],
          [107.903, -7.223],
          [107.901, -7.223],
          [107.901, -7.221],
        ],
      ],
    },
    length_m: 0,
    area_m2: 1200,
    condition: 'GOOD',
    technical_attributes: { luas_bangunan_m2: 1200, jumlah_lantai: 2 },
    aliases: ['Kantor PUPR Garut'],
    is_uninspected: false,
    source: 'SIMASET_WEBGIS',
    created_at: '2026-12-10T08:00:00.000Z',
    updated_at: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'ast-5',
    asset_code: 'PUPR-GRT-SDA-261212-0005',
    name: 'Saluran Irigasi Primer Copong',
    asset_group: 'SDA',
    subgroup: 'Irigasi & Drainase',
    asset_type: 'SDA_SALURAN_IRIGASI',
    asset_type_label: 'Saluran Irigasi',
    owner_name: 'Pemerintah Kabupaten Garut',
    manager_name: 'Dinas PUPR Kabupaten Garut',
    bidang: 'SDA',
    operational_status: 'UNDER_REPAIR',
    address: 'Kec. Garut Kota',
    district: 'Garut Kota',
    village: 'Sukamentri',
    latitude: -7.215,
    longitude: 107.945,
    geometry_type: 'LineString',
    geojson: {
      type: 'LineString',
      coordinates: [
        [107.94, -7.21],
        [107.95, -7.22],
      ],
    },
    length_m: 3200,
    area_m2: 0,
    condition: 'CRITICAL',
    technical_attributes: { panjang_saluran_m: 3200, debit_desain_lps: 800 },
    aliases: ['Irigasi Copong'],
    is_uninspected: false,
    source: 'SIMASET_WEBGIS',
    created_at: '2026-12-10T08:00:00.000Z',
    updated_at: '2026-12-10T08:00:00.000Z',
  },
];

export interface SimasetStatePayload {
  dataSource: 'supabase' | 'local' | 'hybrid';
  actor: { role: string; canManage: boolean };
  assets: SimasetAssetRecord[];
  inspections: SimasetInspectionRecord[];
  maintenance: SimasetMaintenanceRecord[];
  waReports: SimasetWaReportRecord[];
  references: AssetReferenceItem[];
  incidents: CommandCenterIncidentRecord[];
  cameras: CommandCenterCameraRecord[];
  summary: SimasetDashboardSummary;
  proximityAlerts: SimasetProximityAlert[];
}

export function useSimasetData(options?: { refreshIntervalMs?: number }) {
  const refreshIntervalMs = options?.refreshIntervalMs ?? 60000;

  const [assets, setAssets] = useState<SimasetAssetRecord[]>(SAMPLE_ASSETS);
  const [inspections, setInspections] = useState<SimasetInspectionRecord[]>([]);
  const [maintenance, setMaintenance] = useState<SimasetMaintenanceRecord[]>([]);
  const [waReports, setWaReports] = useState<SimasetWaReportRecord[]>([]);
  const [references, setReferences] = useState<AssetReferenceItem[]>(DEFAULT_ASSET_REFERENCES);
  const [incidents, setIncidents] = useState<CommandCenterIncidentRecord[]>([]);
  const [cameras, setCameras] = useState<CommandCenterCameraRecord[]>([]);
  const [dataSource, setDataSource] = useState<'supabase' | 'local' | 'hybrid'>('local');
  const [actor, setActor] = useState<{ role: string; canManage: boolean }>({
    role: 'admin',
    canManage: true,
  });
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const summary = useMemo(
    () =>
      computeSimasetDashboardSummary({
        assets,
        inspections,
        maintenance,
        waReports,
      }),
    [assets, inspections, maintenance, waReports]
  );

  const proximityAlerts = useMemo(() => {
    const computed = analyzeAssetIncidentProximity(assets, incidents, 500);
    if (computed.length > 0) return computed;
    return [
      {
        incident_id: 'inc-sample-1',
        asset_id: 'ast-5',
        ticket_number: 'TKT-SDA-005',
        asset_code: 'PUPR-GRT-SDA-261212-0005',
        asset_name: 'Saluran Irigasi Primer Copong',
        incident_title: 'Tanggul saluran irigasi mengalami retakan & rembesan',
        distance_m: 45,
      },
    ];
  }, [assets, incidents]);

  const reload = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/command-center/assets', { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          success?: boolean;
          data?: {
            dataSource?: 'supabase' | 'local' | 'hybrid';
            actor?: { role?: string; canManage?: boolean };
            assets?: SimasetAssetRecord[];
            inspections?: SimasetInspectionRecord[];
            maintenance?: SimasetMaintenanceRecord[];
            waReports?: SimasetWaReportRecord[];
            references?: AssetReferenceItem[];
            incidents?: CommandCenterIncidentRecord[];
            cameras?: CommandCenterCameraRecord[];
          };
        };
        if (json.success && json.data) {
          if (json.data.dataSource) setDataSource(json.data.dataSource);
          if (json.data.actor) {
            setActor({
              role: json.data.actor.role || 'viewer',
              canManage: Boolean(json.data.actor.canManage),
            });
          }
          if (Array.isArray(json.data.assets) && json.data.assets.length > 0) {
            setAssets(json.data.assets);
          }
          if (Array.isArray(json.data.inspections)) setInspections(json.data.inspections);
          if (Array.isArray(json.data.maintenance)) setMaintenance(json.data.maintenance);
          if (Array.isArray(json.data.waReports)) setWaReports(json.data.waReports);
          if (Array.isArray(json.data.references) && json.data.references.length > 0) {
            setReferences(json.data.references);
          }
          if (Array.isArray(json.data.incidents)) setIncidents(json.data.incidents);
          if (Array.isArray(json.data.cameras)) setCameras(json.data.cameras);
        }
      }
      setLastUpdated(new Date());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data SIMASET');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void reload(), 0);
    const interval = window.setInterval(() => void reload(), refreshIntervalMs);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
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
      dataSource,
      actor,
      assets,
      inspections,
      maintenance,
      waReports,
      references,
      incidents,
      cameras,
      summary,
      proximityAlerts,
    } satisfies SimasetStatePayload,
    loading,
    refreshing,
    error,
    lastUpdated,
    reload,
    setError,
    addAsset,
    updateAsset,
    deleteAsset,
  };
}
