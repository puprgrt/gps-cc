export type AssetGroup = 'SDA' | 'BINA_MARGA' | 'AMPL' | 'GEDUNG_NEGARA';

export type AssetCondition = 'GOOD' | 'MINOR' | 'MODERATE' | 'HEAVY' | 'CRITICAL' | 'UNKNOWN';

export type AssetOperationalStatus = 'OPERATIONAL' | 'PARTIAL' | 'NON_OPERATIONAL' | 'UNDER_REPAIR' | 'DECOMMISSIONED';

export type AssetGeometryType = 'Point' | 'LineString' | 'Polygon' | 'MultiPoint' | 'MultiLineString' | 'MultiPolygon';

export interface GeoJsonGeometry {
  type: AssetGeometryType;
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
  code: string;
  group: AssetGroup;
  category: string;
  name: string;
  defaultBidang: string;
  allowedGeometryTypes: AssetGeometryType[];
  technicalFields: TechnicalFieldSpec[];
  version: number;
}

export interface SimasetAssetRecord {
  id: string;
  code: string;
  name: string;
  group: AssetGroup;
  category: string;
  bidang: string;
  condition: AssetCondition;
  operationalStatus: AssetOperationalStatus;
  geometry: GeoJsonGeometry;
  technicalData: Record<string, unknown>;
  address?: string;
  kecamatan?: string;
  desa?: string;
  lat?: number;
  lng?: number;
  photoUrl?: string;
  lastInspectedAt?: string;
  lastCondition?: AssetCondition;
  createdAt?: string;
  updatedAt?: string;
}

export interface SimasetInspectionRecord {
  id: string;
  assetId: string;
  inspectorName: string;
  inspectorPhone?: string;
  condition: AssetCondition;
  notes: string;
  photoUrl?: string;
  lat?: number;
  lng?: number;
  createdAt: string;
}

export interface SimasetMaintenanceRecord {
  id: string;
  assetId: string;
  title: string;
  description: string;
  budgetRupiah: number;
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  contractor?: string;
  startDate?: string;
  targetCompletionDate?: string;
  createdAt: string;
}

export interface SimasetWaReportRecord {
  id: string;
  senderPhone: string;
  senderName: string;
  textMessage: string;
  matchedAssetId?: string;
  verifiedStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  createdAt: string;
}

export interface SimasetDashboardSummary {
  totalAssets: number;
  goodCount: number;
  minorCount: number;
  moderateCount: number;
  heavyCount: number;
  criticalCount: number;
  unknownCount: number;
  groupSummary: Record<AssetGroup, { total: number; critical: number; good: number }>;
  priorityHandling: Array<{
    assetId: string;
    assetName: string;
    group: AssetGroup;
    condition: AssetCondition;
    bidang: string;
    recommendation: string;
  }>;
}

export interface SimasetProximityAlert {
  id: string;
  assetId: string;
  assetName: string;
  distanceMeters: number;
  message: string;
}
