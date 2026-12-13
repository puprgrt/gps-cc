export type AssetGroup = 'SDA' | 'BINA_MARGA' | 'AMPL' | 'GEDUNG_NEGARA';

export type AssetCondition = 'GOOD' | 'MINOR' | 'MODERATE' | 'HEAVY' | 'CRITICAL' | 'UNKNOWN';

export type AssetOperationalStatus =
  | 'OPERATIONAL'
  | 'PARTIAL'
  | 'NON_OPERATIONAL'
  | 'UNDER_REPAIR'
  | 'DECOMMISSIONED';

export type AssetGeometryType =
  | 'Point'
  | 'LineString'
  | 'Polygon'
  | 'MultiPoint'
  | 'MultiLineString'
  | 'MultiPolygon';

export interface GeoJsonGeometry {
  type: AssetGeometryType | string;
  coordinates: unknown;
}

export interface TechnicalFieldSpec {
  key: string;
  label: string;
  unit?: string;
  fieldType: 'text' | 'number' | 'select' | 'textarea' | 'date';
  options?: string[];
  placeholder?: string;
}

export interface AssetReferenceItem {
  id: string;
  asset_group: AssetGroup;
  subgroup: string;
  asset_type_code: string;
  asset_type_label: string;
  default_bidang: string;
  allowed_geometries: AssetGeometryType[];
  technical_schema: TechnicalFieldSpec[];
  is_active: boolean;
  sort_order: number;
}

export interface YearlyConditionRecord {
  year: number;
  condition: AssetCondition;
  condition_score: number; // 0-100 (100 = sangat baik)
  damage_pct: number; // 0-100
  notes?: string | null;
  inspector_name?: string | null;
  recorded_at: string;
}

export interface SimasetAssetRecord {
  id: string;
  permanent_id?: string; // Identitas permanen aset lintas tahun & lintas modul
  asset_code: string;
  name: string;
  asset_group: AssetGroup;
  subgroup: string;
  asset_type: string;
  asset_type_label?: string;
  description?: string | null;
  owner_name: string;
  manager_name: string;
  bidang: string;
  upt_code?: string | null;
  operational_status: AssetOperationalStatus;
  built_year?: number;
  funding_source?: string | null;
  register_number?: string | null;
  address?: string | null;
  district?: string | null;
  village?: string | null;
  latitude: number;
  longitude: number;
  geometry_type: AssetGeometryType | string;
  geojson: GeoJsonGeometry;
  length_m?: number;
  area_m2?: number;
  condition: AssetCondition;
  damage_score?: number; // 0-100 (semakin tinggi semakin rusak)
  damage_level_label?: string | null;
  inspection_interval_days?: number;
  next_inspection_due?: string | null;
  program_code?: string | null;
  program_name?: string | null;
  budget_year?: number | null;
  budget_pagu_rupiah?: number | null;
  is_public_publishable?: boolean;
  yearly_conditions?: YearlyConditionRecord[];
  technical_attributes: Record<string, unknown>;
  aliases?: string[];
  qr_token?: string;
  source?: string;
  is_uninspected?: boolean;
  last_inspected_at?: string | null;
  last_validated_at?: string | null;
  last_validated_by?: string | null;
  observed_at?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface SimasetInspectionRecord {
  id: string;
  asset_id: string;
  asset_code?: string;
  asset_name?: string;
  inspector_name: string;
  inspector_phone?: string | null;
  overall_condition: AssetCondition;
  damage_score?: number; // 0-100
  damage_pct?: number; // 0-100
  inspection_period?: string | null; // e.g. 'TRIWULAN_1_2026', 'BERKALA'
  next_scheduled_at?: string | null;
  notes?: string | null;
  recommendation?: string | null;
  urgency?: string;
  inspection_latitude?: number | null;
  inspection_longitude?: number | null;
  inspection_location_text?: string | null;
  source_channel: string;
  wa_report_id?: string | null;
  media_urls?: string[];
  validation_status: 'PENDING_VALIDATION' | 'VALIDATED' | 'REJECTED';
  inspected_at: string;
  created_at: string;
}

export interface SimasetMaintenanceRecord {
  id: string;
  asset_id: string;
  asset_code?: string;
  asset_name?: string;
  title: string;
  description?: string | null;
  maintenance_type?: 'RUTIN' | 'BERKALA' | 'REHABILITASI' | 'DARURAT' | string;
  status: 'TERJADWAL' | 'DALAM_PENGERJAAN' | 'SELESAI' | 'DIBATALKAN' | string;
  program_code?: string | null;
  program_name?: string | null;
  budget_code?: string | null;
  budget_rupiah?: number;
  contractor?: string | null;
  before_photo_url?: string | null;
  after_photo_url?: string | null;
  scheduled_at?: string | null;
  completed_at?: string | null;
  created_at: string;
}

export interface SimasetDocumentRecord {
  id: string;
  asset_id: string;
  maintenance_id?: string | null;
  work_phase?: 'SEBELUM' | 'PROSES' | 'SESUDAH' | 'DOKUMEN' | string | null;
  doc_category: string;
  file_name: string;
  mime_type: string;
  url: string;
  caption?: string | null;
  wa_message_id?: string | null;
  created_at: string;
}

export interface SimasetWaExtraction {
  asset_code?: string | null;
  asset_group?: AssetGroup | string | null;
  asset_name?: string | null;
  district?: string | null;
  village?: string | null;
  location_text?: string | null;
  condition_claim?: string | null;
  damage_description: string;
  follow_up_recommendation?: string | null;
  urgency?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface SimasetWaReportRecord {
  id: string;
  wa_message_id: string;
  conversation_id?: string | null;
  sender_jid?: string | null;
  sender_phone: string;
  sender_name: string;
  is_authorized_sender?: boolean;
  authorization_source?: string | null;
  raw_text: string;
  media_url?: string | null;
  media_type?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  reported_at: string;
  ai_extraction: SimasetWaExtraction;
  ai_confidence?: number;
  ai_model?: string;
  ai_latency_ms?: number;
  matching_tier?: string | null;
  matching_certainty?: 'CERTAIN' | 'AMBIGUOUS' | 'UNMATCHED' | string;
  matching_candidates: Array<{ asset_id: string; asset_code: string; name: string; score: number }>;
  matched_asset_id?: string | null;
  matched_asset_code?: string | null;
  matched_asset_name?: string | null;
  inspection_id?: string | null;
  verification_status: 'PENDING_VERIFICATION' | 'AUTO_LINKED' | 'VERIFIED' | 'CONFIRMED' | 'REJECTED';
  verified_by?: string | null;
  verified_by_name?: string | null;
  verified_at?: string | null;
  verification_note?: string | null;
  reply_sent_at?: string | null;
  reply_message?: string | null;
  created_at: string;
}

export interface SimasetDashboardSummary {
  totalAssets: number;
  byGroup: Record<AssetGroup, number>;
  byCondition: Record<AssetCondition, number>;
  byDistrict: Array<{
    district: string;
    total: number;
    critical: number;
    heavy: number;
    uninspected: number;
  }>;
  uninspectedCount: number;
  criticalCount: number;
  heavyCount: number;
  waReportsTotal: number;
  waVerificationQueueCount: number;
  maintenanceActiveCount: number;
  maintenanceCompletedCount: number;
  pendingInspectionsCount: number;
  damageTrend: Array<{
    period: string;
    label: string;
    criticalOrHeavy: number;
    moderateOrMinor: number;
    good: number;
    waReports: number;
  }>;
  priorityHandling: Array<{
    asset_id: string;
    asset_code: string;
    name: string;
    asset_group: AssetGroup;
    district: string;
    condition: AssetCondition;
    score: number;
    reason: string;
  }>;
}

export interface SimasetProximityAlert {
  incident_id: string;
  asset_id: string;
  ticket_number: string;
  asset_code: string;
  asset_name: string;
  incident_title: string;
  distance_m: number;
}
