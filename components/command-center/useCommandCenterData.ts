'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  CommandCenterOverviewPayload,
  MonitorStatusPayload,
} from '@/components/command-center/types';

const INITIAL_OVERVIEW: CommandCenterOverviewPayload = {
  dataSource: 'local',
  incidents: [],
  assets: [],
  cameras: [],
  heartbeats: [],
  integrations: [],
  auditEvents: [],
  stats: {
    total: 0,
    pending: 0,
    verifikasi: 0,
    didisposisikan: 0,
    diproses: 0,
    active: 0,
    resolved: 0,
    rejected: 0,
    kritis: 0,
    tinggi: 0,
    normal: 0,
    rendah: 0,
    completionRatePct: 0,
    geotaggedCount: 0,
  },
};

export function useCommandCenterData(options?: {
  includeMonitor?: boolean;
  refreshIntervalMs?: number;
}) {
  const includeMonitor = options?.includeMonitor ?? false;
  const refreshIntervalMs = options?.refreshIntervalMs ?? 30000;

  const [data, setData] = useState<CommandCenterOverviewPayload>(INITIAL_OVERVIEW);
  const [monitor, setMonitor] = useState<MonitorStatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [monitorError, setMonitorError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const reload = useCallback(async () => {
    setRefreshing(true);
    const errors: string[] = [];

    const tasks: [
      Promise<Response>,
      Promise<Response> | null,
    ] = [
      fetch('/api/command-center', { cache: 'no-store' }),
      includeMonitor ? fetch('/api/monitoring/status', { cache: 'no-store' }) : null,
    ];

    try {
      const [ccRes, monRes] = await Promise.allSettled([
        tasks[0],
        tasks[1] ?? Promise.resolve(null),
      ]);

      if (ccRes.status === 'fulfilled' && ccRes.value) {
        const json = (await ccRes.value.json().catch(() => ({}))) as {
          success?: boolean;
          data?: CommandCenterOverviewPayload;
          error?: string;
        };
        if (ccRes.value.ok && json.success && json.data) {
          setData(json.data);
        } else {
          errors.push(json.error || 'Data Command Center belum tersedia.');
        }
      } else {
        errors.push('Endpoint /api/command-center tidak dapat dijangkau.');
      }

      if (includeMonitor) {
        if (monRes.status === 'fulfilled' && monRes.value) {
          const json = (await monRes.value.json().catch(() => ({}))) as {
            success?: boolean;
            data?: MonitorStatusPayload;
            error?: string;
          };
          if (monRes.value.ok && json.success && json.data) {
            setMonitor(json.data);
            setMonitorError(null);
          } else {
            setMonitorError(json.error || 'Status monitoring server belum tersedia.');
          }
        } else {
          setMonitorError('Endpoint monitoring tidak dapat dijangkau.');
        }
      }

      setError(errors.length > 0 ? errors.join(' ') : null);
      setLastUpdated(new Date());
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [includeMonitor]);

  useEffect(() => {
    const init = window.setTimeout(() => void reload(), 0);
    const interval = window.setInterval(() => void reload(), refreshIntervalMs);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(interval);
    };
  }, [reload, refreshIntervalMs]);

  return {
    data,
    monitor,
    loading,
    refreshing,
    error,
    monitorError,
    lastUpdated,
    reload,
    setError,
  };
}
