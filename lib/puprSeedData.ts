import type {
  SimasetAssetRecord,
  SimasetDocumentRecord,
  SimasetInspectionRecord,
  SimasetMaintenanceRecord,
  SimasetWaReportRecord,
} from '@/domain/simaset';
import type { CommandCenterCameraRecord } from '@/lib/commandCenterAnalytics';
import type { FieldOfficerActivityRecord, ServiceOutageRecord } from '@/lib/operationsMonitoring';
import type {
  AnnualActivityPlan,
  ContractDocumentRecord,
  MonthlySCurvePoint,
  WorkPackageRecord,
} from '@/lib/performanceBudget';

export interface ExternalConnectorConfig {
  id: string;
  key: 'PUPR_ID' | 'WHATSAPP_BUSINESS' | 'GIS_PEMDA' | 'LINTAS_OPD';
  name: string;
  agency: string;
  protocol: string;
  endpoint_url: string;
  status: 'CONNECTED' | 'SYNCING' | 'WARNING' | 'DISCONNECTED';
  last_sync_at: string;
  records_synced: number;
  auto_sync: boolean;
  description: string;
}

export interface NotificationDispatchRecord {
  id: string;
  channel: 'WHATSAPP' | 'EMAIL';
  recipient: string;
  subject: string;
  message: string;
  ticket_or_ref?: string | null;
  status: 'TERKIRIM' | 'ANTRIAN' | 'GAGAL';
  sent_at: string;
}

export const SEED_SIMASET_ASSETS: SimasetAssetRecord[] = [];
export const SEED_SIMASET_INSPECTIONS: SimasetInspectionRecord[] = [];
export const SEED_SIMASET_MAINTENANCE: SimasetMaintenanceRecord[] = [];
export const SEED_SIMASET_DOCUMENTS: SimasetDocumentRecord[] = [];
export const SEED_SIMASET_WA_REPORTS: SimasetWaReportRecord[] = [];
export const SEED_CAMERAS: CommandCenterCameraRecord[] = [];
export const SEED_OUTAGES: ServiceOutageRecord[] = [];
export const SEED_OFFICER_ACTIVITIES: FieldOfficerActivityRecord[] = [];
export const SEED_ANNUAL_PLANS: AnnualActivityPlan[] = [];
export const SEED_WORK_PACKAGES: WorkPackageRecord[] = [];
export const SEED_MONTHLY_SCURVE: MonthlySCurvePoint[] = [];
export const SEED_CONTRACT_DOCS: ContractDocumentRecord[] = [];
export const SEED_EXTERNAL_CONNECTORS: ExternalConnectorConfig[] = [];
export const SEED_NOTIFICATIONS: NotificationDispatchRecord[] = [];
