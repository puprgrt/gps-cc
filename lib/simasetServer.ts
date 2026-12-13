import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  AssetCondition,
  AssetGeometryType,
  AssetGroup,
  AssetOperationalStatus,
  AssetReferenceItem,
  GeoJsonGeometry,
  SimasetAssetRecord,
  SimasetDocumentRecord,
  SimasetInspectionRecord,
  SimasetMaintenanceRecord,
  SimasetWaReportRecord,
} from '@/domain/simaset';
import type { CommandCenterActor } from '@/lib/commandCenterServer';
import { getCommandCenterDb } from '@/lib/commandCenterServer';
import {
  DEFAULT_ASSET_REFERENCES,
  canValidateInspections,
  findAssetReference,
  generateImmutableAssetCode,
  normalizeAssetCondition,
  normalizeAssetGroup,
} from '@/lib/simasetCore';
import {
  computeGeometryCentroid,
  computeGeometryMetrics,
  validateGeometry,
} from '@/lib/simasetGeo';
import {
  SEED_SIMASET_ASSETS,
  SEED_SIMASET_DOCUMENTS,
  SEED_SIMASET_INSPECTIONS,
  SEED_SIMASET_MAINTENANCE,
  SEED_SIMASET_WA_REPORTS,
} from '@/lib/puprSeedData';
import { assessAssetDamage } from '@/lib/simasetLifecycle';

const STORE_PATH = path.join(process.cwd(), 'server/data/cc_simaset_store.json');
const UPLOAD_PUBLIC_DIR = path.join(process.cwd(), 'public', 'simaset-uploads');

export interface SimasetGeometryHistoryRecord {
  id: string;
  asset_id: string;
  geometry_type: string;
  geojson: GeoJsonGeometry;
  length_m: number;
  area_m2: number;
  change_reason?: string | null;
  changed_by?: string | null;
  changed_by_name?: string | null;
  created_at: string;
}

export interface SimasetLocalStore {
  assets: SimasetAssetRecord[];
  references: AssetReferenceItem[];
  components: unknown[];
  geometry_history: SimasetGeometryHistoryRecord[];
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

function isUuid(val?: string | null): boolean {
  return Boolean(
    val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val)
  );
}

export function readSimasetLocalStore(): SimasetLocalStore {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<SimasetLocalStore>;
      const existingAssets = parsed.assets || [];
      if (existingAssets.length <= 1 && (parsed.inspections || []).length === 0) {
        const mergedIds = new Set(existingAssets.map((a) => a.id));
        const seededAssets = [
          ...existingAssets,
          ...SEED_SIMASET_ASSETS.filter((a) => !mergedIds.has(a.id)),
        ];
        const hydrated: SimasetLocalStore = {
          assets: seededAssets,
          references: (parsed.references as AssetReferenceItem[]) || [],
          components: parsed.components || [],
          geometry_history: (parsed.geometry_history as SimasetGeometryHistoryRecord[]) || [],
          inspections: [...SEED_SIMASET_INSPECTIONS, ...(parsed.inspections || [])],
          documents: [...SEED_SIMASET_DOCUMENTS, ...(parsed.documents || [])],
          maintenance: [...SEED_SIMASET_MAINTENANCE, ...(parsed.maintenance || [])],
          responsibilities: parsed.responsibilities || [],
          wa_reports: [...SEED_SIMASET_WA_REPORTS, ...(parsed.wa_reports || [])],
        };
        writeSimasetLocalStore(hydrated);
        return hydrated;
      }
      return {
        assets: existingAssets,
        references: (parsed.references as AssetReferenceItem[]) || [],
        components: parsed.components || [],
        geometry_history: (parsed.geometry_history as SimasetGeometryHistoryRecord[]) || [],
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
  const initialSeed: SimasetLocalStore = {
    ...EMPTY_STORE,
    assets: [...SEED_SIMASET_ASSETS],
    references: [],
    components: [],
    geometry_history: [],
    inspections: [...SEED_SIMASET_INSPECTIONS],
    documents: [...SEED_SIMASET_DOCUMENTS],
    maintenance: [...SEED_SIMASET_MAINTENANCE],
    responsibilities: [],
    wa_reports: [...SEED_SIMASET_WA_REPORTS],
  };
  writeSimasetLocalStore(initialSeed);
  return initialSeed;
}

export function writeSimasetLocalStore(store: SimasetLocalStore): void {
  try {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    // Expected on read-only serverless runtimes (e.g. Vercel) when Supabase is active
    console.warn('[simasetServer] Skip write cc_simaset_store.json:', err);
  }
}

function mergeReferences(customRefs: AssetReferenceItem[] = []): AssetReferenceItem[] {
  const seen = new Set<string>();
  const merged: AssetReferenceItem[] = [];
  for (const r of [...DEFAULT_ASSET_REFERENCES, ...customRefs]) {
    const code = r.asset_type_code.toUpperCase();
    if (seen.has(code)) continue;
    seen.add(code);
    merged.push(r);
  }
  return merged.sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999));
}

export async function readSimasetOverview(_actor: CommandCenterActor | null): Promise<{
  dataSource: 'supabase' | 'local' | 'hybrid';
  assets: SimasetAssetRecord[];
  inspections: SimasetInspectionRecord[];
  maintenance: SimasetMaintenanceRecord[];
  waReports: SimasetWaReportRecord[];
  references: AssetReferenceItem[];
  responsibilities: SimasetLocalStore['responsibilities'];
}> {
  void _actor;
  const store = readSimasetLocalStore();
  const db = getCommandCenterDb();

  if (db) {
    try {
      const [assetsRes, inspRes, maintRes, waRes, refRes, respRes] = await Promise.all([
        db
          .from('cc_simaset_assets')
          .select('*')
          .is('deleted_at', null)
          .order('updated_at', { ascending: false }),
        db.from('cc_simaset_inspections').select('*').order('inspected_at', { ascending: false }).limit(200),
        db.from('cc_simaset_maintenance').select('*').order('created_at', { ascending: false }).limit(200),
        db.from('cc_asset_wa_reports').select('*').order('reported_at', { ascending: false }).limit(200),
        db.from('cc_simaset_references').select('*').eq('is_active', true).order('sort_order'),
        db.from('cc_asset_responsibilities').select('*').eq('is_active', true),
      ]);

      if (!assetsRes.error) {
        const dbAssets = (assetsRes.data || []) as SimasetAssetRecord[];
        const assetMap = new Map(dbAssets.map((a) => [a.id, a]));
        const dbInspections = ((inspRes.data || []) as SimasetInspectionRecord[]).map((i) => ({
          ...i,
          asset_code: i.asset_code || assetMap.get(i.asset_id)?.asset_code,
          asset_name: i.asset_name || assetMap.get(i.asset_id)?.name,
        }));
        const dbMaint = ((maintRes.data || []) as SimasetMaintenanceRecord[]).map((m) => ({
          ...m,
          asset_code: m.asset_code || assetMap.get(m.asset_id)?.asset_code,
          asset_name: m.asset_name || assetMap.get(m.asset_id)?.name,
        }));
        const dbWa = ((waRes.data || []) as SimasetWaReportRecord[]).map((w) => ({
          ...w,
          matched_asset_code:
            w.matched_asset_code || (w.matched_asset_id ? assetMap.get(w.matched_asset_id)?.asset_code : null),
          matched_asset_name:
            w.matched_asset_name || (w.matched_asset_id ? assetMap.get(w.matched_asset_id)?.name : null),
        }));
        const customRefs = (refRes.data || []) as AssetReferenceItem[];
        const responsibilities = (respRes.data || store.responsibilities) as SimasetLocalStore['responsibilities'];

        return {
          dataSource: 'supabase',
          assets: dbAssets,
          inspections: dbInspections,
          maintenance: dbMaint,
          waReports: dbWa,
          references: mergeReferences([...store.references, ...customRefs]),
          responsibilities,
        };
      }
    } catch (err) {
      console.warn('[simasetServer] Supabase readSimasetOverview fallback to local:', err);
    }
  }

  return {
    dataSource: 'local',
    assets: store.assets.filter((a) => !a.deleted_at),
    inspections: store.inspections,
    maintenance: store.maintenance,
    waReports: store.wa_reports,
    references: mergeReferences(store.references),
    responsibilities: store.responsibilities,
  };
}

export interface UpsertSimasetAssetInput {
  id?: string;
  permanent_id?: string;
  asset_code?: string;
  name: string;
  asset_group?: AssetGroup | string;
  subgroup?: string;
  asset_type: string;
  asset_type_label?: string;
  description?: string | null;
  owner_name?: string;
  manager_name?: string;
  bidang?: string;
  upt_code?: string | null;
  operational_status?: AssetOperationalStatus | string;
  built_year?: number;
  funding_source?: string | null;
  register_number?: string | null;
  address?: string | null;
  district?: string | null;
  village?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  geojson?: GeoJsonGeometry | null;
  condition?: AssetCondition | string;
  damage_score?: number | null;
  inspection_interval_days?: number | null;
  next_inspection_due?: string | null;
  program_code?: string | null;
  program_name?: string | null;
  budget_year?: number | null;
  budget_pagu_rupiah?: number | null;
  is_public_publishable?: boolean;
  technical_attributes?: Record<string, unknown>;
  aliases?: string[];
  source?: string;
  change_reason?: string;
}

export async function upsertSimasetAsset(
  input: UpsertSimasetAssetInput,
  actor: CommandCenterActor
): Promise<SimasetAssetRecord> {
  const now = new Date().toISOString();
  const name = String(input.name || '').trim();
  if (!name) {
    throw new Error('Nama aset wajib diisi.');
  }

  const store = readSimasetLocalStore();
  const existingAsset = store.assets.find(
    (a) =>
      (input.id && a.id === input.id) ||
      (input.asset_code && a.asset_code === input.asset_code)
  );
  const allRefs = mergeReferences(store.references);
  const refItem = findAssetReference(input.asset_type, allRefs);
  const assetGroup = normalizeAssetGroup(
    input.asset_group || refItem?.asset_group,
    input.asset_type || refItem?.asset_type_code
  );
  const assetType = (refItem?.asset_type_code || input.asset_type || 'BM_JALAN_KABUPATEN').toUpperCase();
  const assetTypeLabel = input.asset_type_label || refItem?.asset_type_label || assetType;
  const subgroup = input.subgroup || refItem?.subgroup || 'Infrastruktur PUPR';
  const bidang = (input.bidang || refItem?.default_bidang || assetGroup).toUpperCase();

  let geometry: GeoJsonGeometry;
  if (input.geojson && input.geojson.type && input.geojson.coordinates !== undefined) {
    const validated = validateGeometry(input.geojson);
    if (!validated.valid || !validated.geometry) {
      throw new Error(validated.error || 'Geometri spasial aset tidak valid.');
    }
    geometry = validated.geometry;
  } else {
    const lat = Number(input.latitude);
    const lng = Number(input.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new Error('Koordinat latitude & longitude atau geometri GeoJSON wajib diisi.');
    }
    geometry = { type: 'Point', coordinates: [lng, lat] };
  }

  const centroid = computeGeometryCentroid(geometry);
  const metrics = computeGeometryMetrics(geometry);

  const id = existingAsset?.id || (input.id && isUuid(input.id) ? input.id : crypto.randomUUID());
  const assetCode =
    (input.asset_code || '').trim() ||
    existingAsset?.asset_code ||
    generateImmutableAssetCode(assetGroup);
  const permanentId =
    existingAsset?.permanent_id ||
    input.permanent_id ||
    `PERM-${assetCode.replace(/^PUPR-/, '')}`;
  const condition = normalizeAssetCondition(input.condition || 'GOOD');
  const damageAssessment = assessAssetDamage(condition, input.damage_score ?? existingAsset?.damage_score);
  const operationalStatus = (
    ['OPERATIONAL', 'PARTIAL', 'NON_OPERATIONAL', 'UNDER_REPAIR', 'DECOMMISSIONED'].includes(
      String(input.operational_status || 'OPERATIONAL').toUpperCase()
    )
      ? String(input.operational_status || 'OPERATIONAL').toUpperCase()
      : 'OPERATIONAL'
  ) as AssetOperationalStatus;

  const record: SimasetAssetRecord = {
    id,
    permanent_id: permanentId,
    asset_code: assetCode,
    name,
    asset_group: assetGroup,
    subgroup,
    asset_type: assetType,
    asset_type_label: assetTypeLabel,
    description: input.description || null,
    owner_name: input.owner_name || 'Pemerintah Kabupaten Garut',
    manager_name: input.manager_name || 'Dinas PUPR Kabupaten Garut',
    bidang,
    upt_code: input.upt_code || null,
    operational_status: operationalStatus,
    built_year: Number(input.built_year) || existingAsset?.built_year || 0,
    funding_source: input.funding_source || 'APBD Kabupaten Garut',
    register_number: input.register_number || existingAsset?.register_number || null,
    address: input.address || null,
    district: input.district || null,
    village: input.village || null,
    latitude: Number.isFinite(Number(input.latitude)) ? Number(input.latitude) : centroid.latitude,
    longitude: Number.isFinite(Number(input.longitude)) ? Number(input.longitude) : centroid.longitude,
    geometry_type: geometry.type as AssetGeometryType,
    geojson: geometry,
    length_m: metrics.length_m,
    area_m2: metrics.area_m2,
    condition,
    damage_score: damageAssessment.damageScore,
    damage_level_label: damageAssessment.damageGradeLabel,
    inspection_interval_days:
      input.inspection_interval_days ?? existingAsset?.inspection_interval_days ?? 90,
    next_inspection_due: input.next_inspection_due ?? existingAsset?.next_inspection_due ?? null,
    program_code: input.program_code ?? existingAsset?.program_code ?? null,
    program_name: input.program_name ?? existingAsset?.program_name ?? null,
    budget_year: input.budget_year ?? existingAsset?.budget_year ?? new Date().getUTCFullYear(),
    budget_pagu_rupiah: input.budget_pagu_rupiah ?? existingAsset?.budget_pagu_rupiah ?? 0,
    is_public_publishable:
      input.is_public_publishable ?? existingAsset?.is_public_publishable ?? true,
    yearly_conditions: existingAsset?.yearly_conditions || [],
    technical_attributes: input.technical_attributes || {},
    aliases: Array.isArray(input.aliases) ? input.aliases : [],
    qr_token: `QR-${assetCode}`,
    source: input.source || 'SIMASET_WEBGIS',
    is_uninspected: condition === 'UNKNOWN',
    last_inspected_at: existingAsset?.last_inspected_at || null,
    last_validated_at: existingAsset?.last_validated_at || null,
    last_validated_by: existingAsset?.last_validated_by || null,
    observed_at: now,
    created_at: existingAsset?.created_at || now,
    updated_at: now,
    deleted_at: null,
  };

  const db = getCommandCenterDb();
  if (db) {
    const dbPayload = {
      ...(input.id && isUuid(input.id) ? { id: input.id } : { id: record.id }),
      asset_code: record.asset_code,
      name: record.name,
      asset_group: record.asset_group,
      subgroup: record.subgroup,
      asset_type: record.asset_type,
      asset_type_label: record.asset_type_label,
      description: record.description,
      owner_name: record.owner_name,
      manager_name: record.manager_name,
      bidang: record.bidang,
      upt_code: record.upt_code,
      operational_status: record.operational_status,
      built_year: record.built_year,
      funding_source: record.funding_source,
      register_number: record.register_number,
      address: record.address,
      district: record.district,
      village: record.village,
      latitude: record.latitude,
      longitude: record.longitude,
      geometry_type: record.geometry_type,
      geojson: record.geojson,
      length_m: record.length_m,
      area_m2: record.area_m2,
      condition: record.condition,
      technical_attributes: record.technical_attributes,
      aliases: record.aliases,
      qr_token: record.qr_token,
      source: record.source,
      is_uninspected: record.is_uninspected,
      observed_at: record.observed_at,
      updated_at: now,
    };

    const { data, error } = await db
      .from('cc_simaset_assets')
      .upsert(dbPayload, { onConflict: 'asset_code' })
      .select()
      .single();

    if (error) {
      throw new Error(`Gagal menyimpan aset ke Supabase: ${error.message}`);
    }

    const saved = data as SimasetAssetRecord;
    await db.from('cc_simaset_geometry_history').insert({
      asset_id: saved.id,
      geometry_type: saved.geometry_type,
      geojson: saved.geojson,
      length_m: saved.length_m || 0,
      area_m2: saved.area_m2 || 0,
      change_reason: input.change_reason || (input.id ? 'Pembaruan data aset' : 'Registrasi aset baru'),
      changed_by: actor.id,
      changed_by_name: actor.name,
    });

    // Best-effort sync to local JSON store
    const idx = store.assets.findIndex((a) => a.id === saved.id || a.asset_code === saved.asset_code);
    if (idx !== -1) store.assets[idx] = saved;
    else store.assets.unshift(saved);
    writeSimasetLocalStore(store);

    return saved;
  }

  const existingIdx = store.assets.findIndex(
    (a) => (input.id && a.id === input.id) || a.asset_code === record.asset_code
  );
  if (existingIdx !== -1) {
    record.id = store.assets[existingIdx].id;
    record.created_at = store.assets[existingIdx].created_at;
    store.assets[existingIdx] = record;
  } else {
    store.assets.unshift(record);
  }
  store.geometry_history.unshift({
    id: crypto.randomUUID(),
    asset_id: record.id,
    geometry_type: String(record.geometry_type),
    geojson: record.geojson,
    length_m: record.length_m || 0,
    area_m2: record.area_m2 || 0,
    change_reason: input.change_reason || (input.id ? 'Pembaruan data aset' : 'Registrasi aset baru'),
    changed_by: actor.id,
    changed_by_name: actor.name,
    created_at: now,
  });
  writeSimasetLocalStore(store);
  return record;
}

export interface ImportedSpatialFeatureInput {
  name?: string;
  geometry: GeoJsonGeometry;
  properties?: Record<string, unknown>;
}

export async function importSimasetSpatialFeatures(
  params: {
    features: ImportedSpatialFeatureInput[];
    defaultAssetType?: string;
    defaultDistrict?: string;
    defaultCondition?: AssetCondition | string;
    sourceLabel?: string;
  },
  actor: CommandCenterActor
): Promise<{ imported: SimasetAssetRecord[]; skipped: Array<{ index: number; reason: string }> }> {
  const imported: SimasetAssetRecord[] = [];
  const skipped: Array<{ index: number; reason: string }> = [];

  for (let i = 0; i < params.features.length; i += 1) {
    const feat = params.features[i];
    const props = feat.properties || {};
    const validated = validateGeometry(feat.geometry);
    if (!validated.valid || !validated.geometry) {
      skipped.push({ index: i, reason: validated.error || 'Geometri tidak valid' });
      continue;
    }

    const rawName =
      feat.name ||
      props.name ||
      props.nama ||
      props.NAMA ||
      props.Nama_Aset ||
      props.nama_aset ||
      props.title ||
      props.label ||
      props.ruas ||
      props.NAMOBJ ||
      `Fitur Spasial #${i + 1}`;

    const rawType = String(
      props.asset_type ||
        props.jenis_aset ||
        props.jenis ||
        props.type ||
        params.defaultAssetType ||
        ''
    ).trim();

    const inferredType =
      rawType ||
      (validated.geometry.type.includes('Line')
        ? 'BM_JALAN_KABUPATEN'
        : validated.geometry.type.includes('Polygon')
          ? 'GN_GEDUNG_KANTOR'
          : 'SDA_BENDUNG');

    const rawDistrict =
      String(
        props.district ||
          props.kecamatan ||
          props.KECAMATAN ||
          props.WADMKC ||
          params.defaultDistrict ||
          ''
      ).trim() || null;

    const rawVillage =
      String(props.village || props.desa || props.kelurahan || props.WADMKD || '').trim() || null;

    const rawCode = String(props.asset_code || props.kode_aset || props.kode || '').trim() || undefined;
    const rawCond = String(props.condition || props.kondisi || params.defaultCondition || 'GOOD');

    const reservedKeys = new Set([
      'name',
      'nama',
      'NAMA',
      'Nama_Aset',
      'nama_aset',
      'title',
      'label',
      'asset_type',
      'jenis_aset',
      'district',
      'kecamatan',
      'KECAMATAN',
      'village',
      'desa',
      'kelurahan',
      'asset_code',
      'kode_aset',
      'condition',
      'kondisi',
    ]);
    const techAttrs: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(props)) {
      if (!reservedKeys.has(k) && v !== undefined && v !== null && v !== '') {
        techAttrs[k] = v;
      }
    }

    try {
      const saved = await upsertSimasetAsset(
        {
          asset_code: rawCode,
          name: String(rawName).slice(0, 190),
          asset_type: inferredType,
          district: rawDistrict,
          village: rawVillage,
          address: props.address ? String(props.address) : props.alamat ? String(props.alamat) : null,
          description: props.description ? String(props.description) : props.keterangan ? String(props.keterangan) : null,
          condition: rawCond,
          geojson: validated.geometry,
          technical_attributes: techAttrs,
          source: params.sourceLabel || 'SPATIAL_IMPORT',
          change_reason: `Impor spasial (${params.sourceLabel || 'WebGIS'})`,
        },
        actor
      );
      imported.push(saved);
    } catch (err) {
      skipped.push({
        index: i,
        reason: err instanceof Error ? err.message : 'Gagal menyimpan fitur',
      });
    }
  }

  return { imported, skipped };
}

export async function getSimasetAssetDetail(assetId: string): Promise<{
  asset: SimasetAssetRecord;
  documents: SimasetDocumentRecord[];
  inspections: SimasetInspectionRecord[];
  maintenance: SimasetMaintenanceRecord[];
  geometryHistory: SimasetGeometryHistoryRecord[];
} | null> {
  const store = readSimasetLocalStore();
  const db = getCommandCenterDb();

  if (db && isUuid(assetId)) {
    try {
      const [assetRes, docRes, inspRes, maintRes, geomRes] = await Promise.all([
        db.from('cc_simaset_assets').select('*').eq('id', assetId).is('deleted_at', null).maybeSingle(),
        db.from('cc_simaset_documents').select('*').eq('asset_id', assetId).order('created_at', { ascending: false }),
        db.from('cc_simaset_inspections').select('*').eq('asset_id', assetId).order('inspected_at', { ascending: false }),
        db.from('cc_simaset_maintenance').select('*').eq('asset_id', assetId).order('created_at', { ascending: false }),
        db.from('cc_simaset_geometry_history').select('*').eq('asset_id', assetId).order('created_at', { ascending: false }),
      ]);
      if (!assetRes.error && assetRes.data) {
        return {
          asset: assetRes.data as SimasetAssetRecord,
          documents: (docRes.data || []) as SimasetDocumentRecord[],
          inspections: (inspRes.data || []) as SimasetInspectionRecord[],
          maintenance: (maintRes.data || []) as SimasetMaintenanceRecord[],
          geometryHistory: (geomRes.data || []) as SimasetGeometryHistoryRecord[],
        };
      }
    } catch (err) {
      console.warn('[simasetServer] getSimasetAssetDetail fallback:', err);
    }
  }

  const asset = store.assets.find(
    (a) => !a.deleted_at && (a.id === assetId || a.asset_code === assetId)
  );
  if (!asset) return null;

  return {
    asset,
    documents: store.documents.filter((d) => d.asset_id === asset.id),
    inspections: store.inspections.filter((i) => i.asset_id === asset.id),
    maintenance: store.maintenance.filter((m) => m.asset_id === asset.id),
    geometryHistory: store.geometry_history.filter((g) => g.asset_id === asset.id),
  };
}

export async function softDeleteSimasetAsset(assetId: string): Promise<boolean> {
  const now = new Date().toISOString();
  const db = getCommandCenterDb();
  if (db && isUuid(assetId)) {
    const { error } = await db
      .from('cc_simaset_assets')
      .update({ deleted_at: now, updated_at: now })
      .eq('id', assetId);
    if (!error) return true;
  }

  const store = readSimasetLocalStore();
  const target = store.assets.find((a) => a.id === assetId || a.asset_code === assetId);
  if (!target) return false;
  target.deleted_at = now;
  target.updated_at = now;
  writeSimasetLocalStore(store);
  return true;
}

export async function saveSimasetDocument(
  input: {
    asset_id: string;
    maintenance_id?: string | null;
    work_phase?: 'SEBELUM' | 'PROSES' | 'SESUDAH' | 'DOKUMEN' | string | null;
    doc_category: string;
    file_name: string;
    mime_type: string;
    buffer: Buffer;
    caption?: string;
    wa_message_id?: string;
  },
  _actor: CommandCenterActor
): Promise<SimasetDocumentRecord> {
  void _actor;
  const now = new Date().toISOString();
  const docId = crypto.randomUUID();
  const safeName = input.file_name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `simaset/${input.asset_id}/${Date.now()}-${safeName}`;
  let resolvedUrl = '';

  const db = getCommandCenterDb();

  // 1. Try Supabase Storage bucket (whatsapp-media or simaset-documents) if configured
  if (db) {
    for (const bucket of ['simaset-documents', 'whatsapp-media']) {
      try {
        const { error: uploadErr } = await db.storage.from(bucket).upload(storagePath, input.buffer, {
          contentType: input.mime_type || 'application/octet-stream',
          upsert: true,
        });
        if (!uploadErr) {
          const { data: signedData } = await db.storage
            .from(bucket)
            .createSignedUrl(storagePath, 60 * 60 * 24 * 365);
          if (signedData?.signedUrl) {
            resolvedUrl = signedData.signedUrl;
          } else {
            const { data: pubData } = db.storage.from(bucket).getPublicUrl(storagePath);
            resolvedUrl = pubData.publicUrl;
          }
          break;
        }
      } catch {
        // Try next storage option
      }
    }
  }

  // 2. Fallback: local public/simaset-uploads/ if filesystem is writable
  if (!resolvedUrl) {
    try {
      const targetDir = path.join(UPLOAD_PUBLIC_DIR, input.asset_id);
      fs.mkdirSync(targetDir, { recursive: true });
      const diskName = `${Date.now()}-${safeName}`;
      fs.writeFileSync(path.join(targetDir, diskName), input.buffer);
      resolvedUrl = `/simaset-uploads/${encodeURIComponent(input.asset_id)}/${encodeURIComponent(diskName)}`;
    } catch {
      // Read-only filesystem fallback (e.g. Vercel without storage bucket): compact data URL (<= 2.5MB)
      if (input.buffer.byteLength <= 2_500_000) {
        resolvedUrl = `data:${input.mime_type || 'application/octet-stream'};base64,${input.buffer.toString('base64')}`;
      } else {
        throw new Error(
          'Bucket penyimpanan Supabase belum tersedia dan file melebihi batas cadangan 2,5 MB.'
        );
      }
    }
  }

  const doc: SimasetDocumentRecord = {
    id: docId,
    asset_id: input.asset_id,
    maintenance_id: input.maintenance_id || null,
    work_phase: input.work_phase || null,
    doc_category: input.doc_category || 'FOTO_LAPANGAN',
    file_name: input.file_name,
    mime_type: input.mime_type || 'application/octet-stream',
    url: resolvedUrl,
    caption: input.caption || null,
    wa_message_id: input.wa_message_id || null,
    created_at: now,
  };

  if (db && isUuid(input.asset_id)) {
    const { data, error } = await db
      .from('cc_simaset_documents')
      .insert({
        id: doc.id,
        asset_id: doc.asset_id,
        doc_category: doc.doc_category,
        file_name: doc.file_name,
        mime_type: doc.mime_type,
        url: doc.url,
        caption: doc.caption,
        wa_message_id: doc.wa_message_id,
      })
      .select()
      .single();
    if (!error && data) {
      return data as SimasetDocumentRecord;
    }
  }

  const store = readSimasetLocalStore();
  store.documents.unshift(doc);
  writeSimasetLocalStore(store);
  return doc;
}

export async function createAssetInspection(
  input: {
    asset_id: string;
    overall_condition: SimasetInspectionRecord['overall_condition'];
    damage_score?: number;
    inspection_period?: string | null;
    next_scheduled_at?: string | null;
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
  const autoValidate = Boolean(input.auto_validate && canValidateInspections(actor.role));
  const validationStatus: SimasetInspectionRecord['validation_status'] = autoValidate
    ? 'VALIDATED'
    : 'PENDING_VALIDATION';

  const db = getCommandCenterDb();
  const inspId = crypto.randomUUID();

  if (db && isUuid(input.asset_id)) {
    const { data: inspData, error: inspErr } = await db
      .from('cc_simaset_inspections')
      .insert({
        id: inspId,
        asset_id: input.asset_id,
        inspector_name: actor.name,
        overall_condition: input.overall_condition,
        notes: input.notes || null,
        recommendation: input.recommendation || null,
        urgency: input.urgency || 'NORMAL',
        inspection_latitude: input.inspection_latitude ?? null,
        inspection_longitude: input.inspection_longitude ?? null,
        inspection_location_text: input.inspection_location_text ?? null,
        source_channel: input.source_channel || 'MANUAL_INSPECTION',
        wa_report_id: input.wa_report_id && isUuid(input.wa_report_id) ? input.wa_report_id : null,
        media_urls: input.media_urls || [],
        validation_status: validationStatus,
        inspected_at: now,
      })
      .select()
      .single();

    if (!inspErr && inspData) {
      if (autoValidate) {
        await db
          .from('cc_simaset_assets')
          .update({
            condition: input.overall_condition,
            is_uninspected: false,
            last_inspected_at: now,
            last_validated_at: now,
            last_validated_by: isUuid(actor.id) ? actor.id : null,
            updated_at: now,
          })
          .eq('id', input.asset_id);
      } else {
        await db
          .from('cc_simaset_assets')
          .update({ last_inspected_at: now, updated_at: now })
          .eq('id', input.asset_id);
      }
      return inspData as SimasetInspectionRecord;
    }
  }

  const store = readSimasetLocalStore();
  const asset = store.assets.find((a) => a.id === input.asset_id);
  const dmg = assessAssetDamage(input.overall_condition, input.damage_score);
  const record: SimasetInspectionRecord = {
    id: inspId,
    asset_id: input.asset_id,
    asset_code: asset?.asset_code,
    asset_name: asset?.name,
    inspector_name: actor.name,
    overall_condition: input.overall_condition,
    damage_score: dmg.damageScore,
    damage_pct: dmg.damageScore,
    inspection_period: input.inspection_period || `BERKALA_${new Date().getUTCFullYear()}`,
    next_scheduled_at: input.next_scheduled_at || null,
    notes: input.notes || null,
    recommendation: input.recommendation || null,
    urgency: input.urgency || 'NORMAL',
    inspection_latitude: input.inspection_latitude ?? null,
    inspection_longitude: input.inspection_longitude ?? null,
    inspection_location_text: input.inspection_location_text ?? null,
    source_channel: input.source_channel,
    wa_report_id: input.wa_report_id || null,
    media_urls: input.media_urls || [],
    validation_status: validationStatus,
    inspected_at: now,
    created_at: now,
  };
  store.inspections.unshift(record);
  if (autoValidate && asset) {
    asset.condition = input.overall_condition;
    asset.damage_score = dmg.damageScore;
    asset.damage_level_label = dmg.damageGradeLabel;
    asset.is_uninspected = false;
    asset.last_inspected_at = now;
    asset.last_validated_at = now;
    asset.next_inspection_due = input.next_scheduled_at || asset.next_inspection_due || null;
    asset.updated_at = now;
    const yr = new Date().getUTCFullYear();
    const list = [...(asset.yearly_conditions || [])].filter((y) => y.year !== yr);
    list.push({
      year: yr,
      condition: input.overall_condition,
      condition_score: dmg.conditionScore,
      damage_pct: dmg.damageScore,
      notes: input.notes || null,
      inspector_name: actor.name,
      recorded_at: now,
    });
    asset.yearly_conditions = list.sort((a, b) => a.year - b.year);
  }
  writeSimasetLocalStore(store);
  return record;
}

export async function validateAssetInspection(
  params: {
    asset_id: string;
    inspection_id: string;
    decision: 'VALIDATED' | 'REJECTED';
  },
  actor: CommandCenterActor
): Promise<SimasetInspectionRecord> {
  if (!canValidateInspections(actor.role)) {
    throw new Error('FORBIDDEN_VALIDATION_ROLE');
  }
  const now = new Date().toISOString();
  const db = getCommandCenterDb();

  if (db && isUuid(params.inspection_id)) {
    const { data, error } = await db
      .from('cc_simaset_inspections')
      .update({ validation_status: params.decision })
      .eq('id', params.inspection_id)
      .select()
      .single();

    if (!error && data) {
      const updated = data as SimasetInspectionRecord;
      if (params.decision === 'VALIDATED') {
        await db
          .from('cc_simaset_assets')
          .update({
            condition: updated.overall_condition,
            is_uninspected: false,
            last_validated_at: now,
            last_validated_by: isUuid(actor.id) ? actor.id : null,
            updated_at: now,
          })
          .eq('id', updated.asset_id);
      }
      return updated;
    }
  }

  const store = readSimasetLocalStore();
  const insp = store.inspections.find(
    (i) => i.id === params.inspection_id && i.asset_id === params.asset_id
  );
  if (!insp) throw new Error('INSPECTION_NOT_FOUND');
  insp.validation_status = params.decision;
  if (params.decision === 'VALIDATED') {
    const asset = store.assets.find((a) => a.id === insp.asset_id);
    if (asset) {
      asset.condition = insp.overall_condition;
      asset.is_uninspected = false;
      asset.last_validated_at = now;
      asset.updated_at = now;
    }
  }
  writeSimasetLocalStore(store);
  return insp;
}

export async function createSimasetReference(input: {
  asset_group: AssetGroup;
  subgroup: string;
  asset_type_code: string;
  asset_type_label: string;
  default_bidang: string;
  allowed_geometries: AssetGeometryType[];
}): Promise<AssetReferenceItem> {
  const code = input.asset_type_code.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
  if (!code || !input.asset_type_label.trim()) {
    throw new Error('Kode dan label jenis aset wajib diisi.');
  }

  const item: AssetReferenceItem = {
    id: crypto.randomUUID(),
    asset_group: input.asset_group,
    subgroup: input.subgroup.trim() || 'Klasifikasi Tambahan',
    asset_type_code: code,
    asset_type_label: input.asset_type_label.trim(),
    default_bidang: input.default_bidang || ASSET_DEFAULT_BIDANG[input.asset_group],
    allowed_geometries:
      input.allowed_geometries.length > 0 ? input.allowed_geometries : ['Point'],
    technical_schema: [],
    is_active: true,
    sort_order: 200,
  };

  const db = getCommandCenterDb();
  if (db) {
    const { data, error } = await db
      .from('cc_simaset_references')
      .upsert(
        {
          id: item.id,
          asset_group: item.asset_group,
          subgroup: item.subgroup,
          asset_type_code: item.asset_type_code,
          asset_type_label: item.asset_type_label,
          default_bidang: item.default_bidang,
          allowed_geometries: item.allowed_geometries,
          technical_schema: item.technical_schema,
          is_active: true,
          sort_order: item.sort_order,
        },
        { onConflict: 'asset_type_code' }
      )
      .select()
      .single();
    if (!error && data) return data as AssetReferenceItem;
  }

  const store = readSimasetLocalStore();
  store.references.push(item);
  writeSimasetLocalStore(store);
  return item;
}

const ASSET_DEFAULT_BIDANG: Record<AssetGroup, string> = {
  SDA: 'SDA',
  BINA_MARGA: 'BINA_MARGA',
  AMPL: 'AMPL',
  GEDUNG_NEGARA: 'BANGUNAN_GEDUNG',
};

export async function createSimasetMaintenance(input: {
  asset_id: string;
  title: string;
  description?: string | null;
  maintenance_type?: string;
  status?: string;
  program_code?: string | null;
  program_name?: string | null;
  budget_code?: string | null;
  budget_rupiah?: number;
  contractor?: string | null;
  scheduled_at?: string | null;
}): Promise<SimasetMaintenanceRecord> {
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const db = getCommandCenterDb();

  if (db && isUuid(input.asset_id)) {
    const { data, error } = await db
      .from('cc_simaset_maintenance')
      .insert({
        id,
        asset_id: input.asset_id,
        title: input.title.trim(),
        description: input.description || null,
        status: input.status || 'TERJADWAL',
        budget_rupiah: Number(input.budget_rupiah) || 0,
        contractor: input.contractor || null,
        scheduled_at: input.scheduled_at || now,
      })
      .select()
      .single();
    if (!error && data) return data as SimasetMaintenanceRecord;
  }

  const store = readSimasetLocalStore();
  const asset = store.assets.find((a) => a.id === input.asset_id);
  const record: SimasetMaintenanceRecord = {
    id,
    asset_id: input.asset_id,
    asset_code: asset?.asset_code,
    asset_name: asset?.name,
    title: input.title.trim(),
    description: input.description || null,
    maintenance_type: input.maintenance_type || 'BERKALA',
    status: input.status || 'TERJADWAL',
    program_code: input.program_code || asset?.program_code || null,
    program_name: input.program_name || asset?.program_name || null,
    budget_code: input.budget_code || null,
    budget_rupiah: Number(input.budget_rupiah) || 0,
    contractor: input.contractor || null,
    scheduled_at: input.scheduled_at || now,
    created_at: now,
  };
  store.maintenance.unshift(record);
  writeSimasetLocalStore(store);
  return record;
}

export async function updateSimasetMaintenanceStatus(
  id: string,
  status: string
): Promise<SimasetMaintenanceRecord | null> {
  const now = new Date().toISOString();
  const completedAt = status === 'SELESAI' ? now : null;
  const db = getCommandCenterDb();

  if (db && isUuid(id)) {
    const { data, error } = await db
      .from('cc_simaset_maintenance')
      .update({ status, completed_at: completedAt })
      .eq('id', id)
      .select()
      .single();
    if (!error && data) return data as SimasetMaintenanceRecord;
  }

  const store = readSimasetLocalStore();
  const row = store.maintenance.find((m) => m.id === id);
  if (!row) return null;
  row.status = status;
  if (completedAt) row.completed_at = completedAt;
  writeSimasetLocalStore(store);
  return row;
}
