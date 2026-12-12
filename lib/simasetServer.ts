import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  SimasetAssetRecord,
  SimasetDocumentRecord,
  SimasetInspectionRecord,
  SimasetMaintenanceRecord,
  SimasetWaReportRecord,
} from '@/domain/simaset';
import type { CommandCenterActor } from '@/lib/commandCenterServer';

const STORE_PATH = path.join(process.cwd(), 'server/data/cc_simaset_store.json');

export interface SimasetLocalStore {
  assets: SimasetAssetRecord[];
  references: unknown[];
  components: unknown[];
  geometry_history: unknown[];
  inspections: SimasetInspectionRecord[];
  documents: SimasetDocumentRecord[];
  maintenance: SimasetMaintenanceRecord[];
  responsibilities: Array<{
    phone_number: string;
    officer_name: string;
    role_label: string;
    bidang?: string | null;
    upt_code?: string | null;
    can_update_condition: boolean;
    is_active: boolean;
  }>;
  wa_reports: SimasetWaReportRecord[];
}

const EMPTY_STORE: SimasetLocalStore = {
  assets: [],
  references: [],
  components: [],
  geometry_history: [],
  inspections: [],
  documents: [],
  maintenance: [],
  responsibilities: [],
  wa_reports: [],
};

export function readSimasetLocalStore(): SimasetLocalStore {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<SimasetLocalStore>;
      return {
        assets: parsed.assets || [],
        references: parsed.references || [],
        components: parsed.components || [],
        geometry_history: parsed.geometry_history || [],
        inspections: parsed.inspections || [],
        documents: parsed.documents || [],
        maintenance: parsed.maintenance || [],
        responsibilities: parsed.responsibilities || [],
        wa_reports: parsed.wa_reports || [],
      };
    }
  } catch (err) {
    console.warn('[simasetServer] Gagal membaca cc_simaset_store.json:', err);
  }
  return { ...EMPTY_STORE };
}

export function writeSimasetLocalStore(store: SimasetLocalStore): void {
  try {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    console.warn('[simasetServer] Gagal menyimpan cc_simaset_store.json:', err);
  }
}

export async function readSimasetOverview(_actor: CommandCenterActor | null) {
  const store = readSimasetLocalStore();
  return {
    assets: store.assets,
    inspections: store.inspections,
    maintenance: store.maintenance,
    waReports: store.wa_reports,
    responsibilities: store.responsibilities,
  };
}

export async function saveSimasetDocument(
  input: {
    asset_id: string;
    doc_category: string;
    file_name: string;
    mime_type: string;
    buffer: Buffer;
    caption?: string;
    wa_message_id?: string;
  },
  _actor: CommandCenterActor
): Promise<SimasetDocumentRecord> {
  const now = new Date().toISOString();
  const doc: SimasetDocumentRecord = {
    id: crypto.randomUUID(),
    asset_id: input.asset_id,
    doc_category: input.doc_category,
    file_name: input.file_name,
    mime_type: input.mime_type,
    url: `/wa-media/${encodeURIComponent(input.file_name)}`,
    caption: input.caption || null,
    wa_message_id: input.wa_message_id || null,
    created_at: now,
  };
  const store = readSimasetLocalStore();
  store.documents.unshift(doc);
  writeSimasetLocalStore(store);
  return doc;
}

export async function createAssetInspection(
  input: {
    asset_id: string;
    overall_condition: SimasetInspectionRecord['overall_condition'];
    notes?: string;
    recommendation?: string;
    urgency?: string;
    inspection_latitude?: number | null;
    inspection_longitude?: number | null;
    inspection_location_text?: string | null;
    source_channel: string;
    wa_report_id?: string | null;
    media_urls?: string[];
    auto_validate?: boolean;
  },
  actor: CommandCenterActor
): Promise<SimasetInspectionRecord> {
  const now = new Date().toISOString();
  const store = readSimasetLocalStore();
  const asset = store.assets.find((a) => a.id === input.asset_id);
  const record: SimasetInspectionRecord = {
    id: crypto.randomUUID(),
    asset_id: input.asset_id,
    asset_code: asset?.asset_code,
    asset_name: asset?.name,
    inspector_name: actor.name,
    overall_condition: input.overall_condition,
    notes: input.notes || null,
    recommendation: input.recommendation || null,
    urgency: input.urgency || 'NORMAL',
    inspection_latitude: input.inspection_latitude ?? null,
    inspection_longitude: input.inspection_longitude ?? null,
    inspection_location_text: input.inspection_location_text ?? null,
    source_channel: input.source_channel,
    wa_report_id: input.wa_report_id || null,
    media_urls: input.media_urls || [],
    validation_status: input.auto_validate ? 'VALIDATED' : 'PENDING_VALIDATION',
    inspected_at: now,
    created_at: now,
  };
  store.inspections.unshift(record);
  if (input.auto_validate && asset) {
    asset.condition = input.overall_condition;
    asset.is_uninspected = false;
    asset.last_inspected_at = now;
    asset.updated_at = now;
  }
  writeSimasetLocalStore(store);
  return record;
}
