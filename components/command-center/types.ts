import type {
  CommandCenterAssetRecord,
  CommandCenterCameraRecord,
  CommandCenterHeartbeatRecord,
  CommandCenterIncidentRecord,
  CommandCenterStats,
} from '@/lib/commandCenterAnalytics';
import type { RepeatComplaintCluster } from '@/lib/commandCenterWorkflow';

export interface CommandCenterIntegration {
  id: string;
  provider: string;
  integration_key: string;
  display_name: string;
  status: string;
  endpoint_url?: string | null;
  last_success_at?: string | null;
  last_error?: string | null;
  updated_at?: string | null;
}

export interface CommandCenterAuditEvent {
  id: number | string;
  actor_user_id?: string | null;
  actor_name?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  before_data?: Record<string, unknown> | null;
  after_data?: Record<string, unknown> | null;
  created_at: string;
}

export interface CommandCenterActorMeta {
  id: string;
  name: string;
  role: string;
  bidang: string;
  kecamatan: string;
  canManage: boolean;
}

export interface CommandCenterOverviewPayload {
  dataSource: 'supabase' | 'hybrid' | 'local';
  incidents: CommandCenterIncidentRecord[];
  assets: CommandCenterAssetRecord[];
  cameras: CommandCenterCameraRecord[];
  heartbeats: CommandCenterHeartbeatRecord[];
  integrations: CommandCenterIntegration[];
  auditEvents: CommandCenterAuditEvent[];
  stats: CommandCenterStats;
  repeatClusters?: RepeatComplaintCluster[];
  actor?: CommandCenterActorMeta;
}

export interface IncidentMessageItem {
  id: string;
  incident_id: string;
  sender_user_id?: string | null;
  sender_name: string;
  sender_role: string;
  audience: 'INTERNAL' | 'REPORTER' | 'ALL';
  message_type: 'MESSAGE' | 'DISPOSITION' | 'STATUS' | 'SYSTEM';
  body: string;
  created_at: string;
}

export interface IncidentAssignmentItem {
  id: string;
  incident_id: string;
  assigned_by?: string | null;
  assigned_to?: string | null;
  department: string;
  upt_code?: string | null;
  instruction: string;
  due_at?: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface MonitorStatusPayload {
  bothOnline: boolean;
  web: {
    online: boolean;
    port: number;
    uptimeSeconds: number;
    nodeVersion: string;
    rssMb: number;
    heapUsedMb: number;
    checkedAt: string;
  };
  baileys: {
    online: boolean;
    url: string;
    latencyMs: number;
    error: string | null;
    waConnectionState: string;
    userInfo?: { id?: string; name?: string; phone?: string } | null;
    baileysVersion?: string;
    inboundMessagesCount?: number;
    contactsSyncedCount?: number;
    recentLogs?: Array<{
      id?: string;
      timestamp?: string;
      event?: string;
      details?: string;
      level?: string;
    }>;
  };
}
