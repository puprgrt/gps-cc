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

  const [assets, setAssets] = useState<SimasetAssetRecord[]>([]);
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
  const [loading, setLoading] = useState(true);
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

  const proximityAlerts = useMemo(
    () => analyzeAssetIncidentProximity(assets, incidents, 500),
    [assets, incidents]
  );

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
          if (Array.isArray(json.data.assets)) {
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
