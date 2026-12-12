import type {
  AssetCondition,
  AssetGeometryType,
  AssetGroup,
  AssetOperationalStatus,
  AssetReferenceItem,
  SimasetAssetRecord,
  SimasetDashboardSummary,
  SimasetInspectionRecord,
  SimasetMaintenanceRecord,
  SimasetWaReportRecord,
  TechnicalFieldSpec,
} from '@/domain/simaset';

export const ASSET_GROUP_META: Record<
  AssetGroup,
  {
    code: AssetGroup;
    label: string;
    shortLabel: string;
    defaultBidang: string;
    color: string;
    description: string;
  }
> = {
  SDA: {
    code: 'SDA',
    label: 'Sumber Daya Air (SDA)',
    shortLabel: 'SDA',
    defaultBidang: 'SDA',
    color: '#3B82F6',
    description: 'Sungai, jaringan irigasi, bendung, bendungan, embung, situ, pintu air, tanggul, dan drainase SDA.',
  },
  BINA_MARGA: {
    code: 'BINA_MARGA',
    label: 'Bina Marga',
    shortLabel: 'Bina Marga',
    defaultBidang: 'BINA_MARGA',
    color: '#F59E0B',
    description: 'Jalan kabupaten, ruas jalan, jembatan, gorong-gorong, talud, DPT, drainase jalan, dan trotoar.',
  },
  AMPL: {
    code: 'AMPL',
    label: 'Air Minum & Penyehatan Lingkungan (AMPL)',
    shortLabel: 'AMPL',
    defaultBidang: 'AMPL',
    color: '#06B6D4',
    description: 'SPAM, IPA, reservoir, intake, perpipaan, pompa, sambungan rumah, IPAL, dan sanitasi.',
  },
  GEDUNG_NEGARA: {
    code: 'GEDUNG_NEGARA',
    label: 'Gedung Negara',
    shortLabel: 'Gedung Negara',
    defaultBidang: 'BANGUNAN_GEDUNG',
    color: '#10B981',
    description: 'Gedung kantor, pelayanan, bangunan pemerintah, struktur, selubung bangunan, MEP, dan proteksi kebakaran.',
  },
};

export const ASSET_GROUP_ORDER: AssetGroup[] = ['SDA', 'BINA_MARGA', 'AMPL', 'GEDUNG_NEGARA'];

export const ASSET_CONDITION_META: Record<
  AssetCondition,
  { code: AssetCondition; label: string; shortLabel: string; color: string; weight: number }
> = {
  GOOD: { code: 'GOOD', label: 'Baik (Good)', shortLabel: 'Baik', color: '#10B981', weight: 1 },
  MINOR: { code: 'MINOR', label: 'Rusak Ringan (Minor)', shortLabel: 'Ringan', color: '#38BDF8', weight: 2 },
  MODERATE: { code: 'MODERATE', label: 'Rusak Sedang (Moderate)', shortLabel: 'Sedang', color: '#F4B400', weight: 3 },
  HEAVY: { code: 'HEAVY', label: 'Rusak Berat (Heavy)', shortLabel: 'Berat', color: '#F97316', weight: 4 },
  CRITICAL: { code: 'CRITICAL', label: 'Kritis / Darurat (Critical)', shortLabel: 'Kritis', color: '#EF4444', weight: 5 },
  UNKNOWN: { code: 'UNKNOWN', label: 'Belum Diperiksa', shortLabel: 'Belum Uji', color: '#94A3B8', weight: 0 },
};

export const CONDITION_ORDER: AssetCondition[] = [
  'GOOD',
  'MINOR',
  'MODERATE',
  'HEAVY',
  'CRITICAL',
  'UNKNOWN',
];

export const OPERATIONAL_STATUS_LABELS: Record<AssetOperationalStatus, string> = {
  OPERATIONAL: 'Beroperasi Normal',
  PARTIAL: 'Beroperasi Terbatas',
  NON_OPERATIONAL: 'Tidak Beroperasi',
  UNDER_REPAIR: 'Dalam Perbaikan',
  DECOMMISSIONED: 'Non-Aktif / Penghapusan',
};

const SCHEMA_SDA_LINEAR: TechnicalFieldSpec[] = [
  { key: 'panjang_saluran_m', label: 'Panjang Saluran / Ruas', unit: 'm', fieldType: 'number', placeholder: '1250' },
  { key: 'lebar_atas_m', label: 'Lebar Penampang', unit: 'm', fieldType: 'number', placeholder: '3.5' },
  { key: 'debit_desain_lps', label: 'Debit Rencana', unit: 'L/dtk', fieldType: 'number', placeholder: '450' },
  { key: 'daerah_irigasi', label: 'Daerah Irigasi / DAS', fieldType: 'text', placeholder: 'DI Cimanuk Hulu' },
  { key: 'jenis_konstruksi', label: 'Jenis Konstruksi', fieldType: 'select', options: ['Pasangan Batu', 'Beton Bertulang', 'Tanah', 'Bronjong', 'Ferrocement'] },
];

const SCHEMA_SDA_POINT: TechnicalFieldSpec[] = [
  { key: 'kapasitas_tampung_m3', label: 'Kapasitas Tampung', unit: 'm3', fieldType: 'number', placeholder: '25000' },
  { key: 'elevasi_mercu_m', label: 'Elevasi Mercu / Muka Air', unit: '+m', fieldType: 'number', placeholder: '712.5' },
  { key: 'luas_layanan_ha', label: 'Luas Layanan Irigasi', unit: 'Ha', fieldType: 'number', placeholder: '320' },
  { key: 'jumlah_pintu', label: 'Jumlah Pintu / Bukaan', unit: 'unit', fieldType: 'number', placeholder: '4' },
];

const SCHEMA_BM_ROAD: TechnicalFieldSpec[] = [
  { key: 'panjang_ruas_m', label: 'Panjang Efektif', unit: 'm', fieldType: 'number', placeholder: '2400' },
  { key: 'lebar_perkerasan_m', label: 'Lebar Perkerasan', unit: 'm', fieldType: 'number', placeholder: '4.5' },
  { key: 'jenis_perkerasan', label: 'Jenis Perkerasan', fieldType: 'select', options: ['Aspal Hotmix', 'Beton / Rigid', 'Lapen', 'Telford / Batu', 'Tanah'] },
  { key: 'kelas_jalan', label: 'Kelas / Status Jalan', fieldType: 'select', options: ['Jalan Kabupaten', 'Jalan Strategis Kab.', 'Jalan Lingkungan'] },
  { key: 'sta_awal_akhir', label: 'Rentang STA', fieldType: 'text', placeholder: 'STA 0+000 - 2+400' },
];

const SCHEMA_BM_BRIDGE: TechnicalFieldSpec[] = [
  { key: 'bentang_total_m', label: 'Bentang Total', unit: 'm', fieldType: 'number', placeholder: '24' },
  { key: 'lebar_jembatan_m', label: 'Lebar Lantai Kendaraan', unit: 'm', fieldType: 'number', placeholder: '7' },
  { key: 'tipe_struktur_atas', label: 'Tipe Struktur Atas', fieldType: 'select', options: ['Gelagar Beton', 'Rangka Baja', 'Komposit', 'Box Culvert', 'Jembatan Gantung'] },
  { key: 'kapasitas_muatan_ton', label: 'Kelas Muatan Maks.', unit: 'ton', fieldType: 'number', placeholder: '12' },
];

const SCHEMA_AMPL: TechnicalFieldSpec[] = [
  { key: 'kapasitas_lps', label: 'Kapasitas Produksi / Aliran', unit: 'L/dtk', fieldType: 'number', placeholder: '20' },
  { key: 'jumlah_sambungan_rumah', label: 'Jumlah Sambungan (SR)', unit: 'SR', fieldType: 'number', placeholder: '450' },
  { key: 'diameter_pipa_mm', label: 'Diameter Pipa Utama', unit: 'mm', fieldType: 'number', placeholder: '150' },
  { key: 'material_pipa', label: 'Material Pipa / Bak', fieldType: 'select', options: ['HDPE', 'PVC', 'GI / Besi', 'Beton Bertulang', 'Fiberglass'] },
];

const SCHEMA_GEDUNG: TechnicalFieldSpec[] = [
  { key: 'luas_bangunan_m2', label: 'Luas Bangunan', unit: 'm2', fieldType: 'number', placeholder: '850' },
  { key: 'jumlah_lantai', label: 'Jumlah Lantai', unit: 'lantai', fieldType: 'number', placeholder: '2' },
  { key: 'nomor_pbg_slf', label: 'Nomor PBG / SLF', fieldType: 'text', placeholder: 'SK-PBG-4411/2023' },
  { key: 'daya_listrik_va', label: 'Daya Listrik Terpasang', unit: 'VA', fieldType: 'number', placeholder: '33000' },
  { key: 'sistem_struktur', label: 'Struktur Utama', fieldType: 'select', options: ['Beton Bertulang', 'Konstruksi Baja', 'Kayu / Semi Permanen', 'Precast'] },
];

type RawRefSeed = [
  AssetGroup,
  string,
  string,
  string,
  string,
  AssetGeometryType[],
  TechnicalFieldSpec[],
  number,
];

const RAW_ASSET_REFERENCE_SEEDS: RawRefSeed[] = [
  // A. SUMBER DAYA AIR (12)
  ['SDA', 'Sungai & Jaringan Air', 'SDA_SUNGAI', 'Sungai', 'SDA', ['LineString', 'MultiLineString', 'Polygon'], SCHEMA_SDA_LINEAR, 1],
  ['SDA', 'Irigasi & Drainase', 'SDA_SALURAN_IRIGASI', 'Saluran Irigasi', 'SDA', ['LineString', 'MultiLineString'], SCHEMA_SDA_LINEAR, 2],
  ['SDA', 'Bangunan Pengendali Air', 'SDA_BENDUNG', 'Bendung', 'SDA', ['Point', 'Polygon'], SCHEMA_SDA_POINT, 3],
  ['SDA', 'Tampungan Air', 'SDA_BENDUNGAN', 'Bendungan', 'SDA', ['Point', 'Polygon'], SCHEMA_SDA_POINT, 4],
  ['SDA', 'Tampungan Air', 'SDA_EMBUNG', 'Embung', 'SDA', ['Point', 'Polygon'], SCHEMA_SDA_POINT, 5],
  ['SDA', 'Tampungan Air', 'SDA_SITU', 'Situ', 'SDA', ['Point', 'Polygon'], SCHEMA_SDA_POINT, 6],
  ['SDA', 'Bangunan Pengatur Air', 'SDA_PINTU_AIR', 'Pintu Air', 'SDA', ['Point'], SCHEMA_SDA_POINT, 7],
  ['SDA', 'Bangunan Pengatur Air', 'SDA_BANGUNAN_BAGI', 'Bangunan Bagi', 'SDA', ['Point', 'Polygon'], SCHEMA_SDA_POINT, 8],
  ['SDA', 'Bangunan Pengatur Air', 'SDA_BANGUNAN_SADAP', 'Bangunan Sadap', 'SDA', ['Point', 'Polygon'], SCHEMA_SDA_POINT, 9],
  ['SDA', 'Pengendali Banjir', 'SDA_TANGGUL', 'Tanggul', 'SDA', ['LineString', 'MultiLineString', 'Polygon'], SCHEMA_SDA_LINEAR, 10],
  ['SDA', 'Irigasi & Drainase', 'SDA_DRAINASE', 'Drainase Terkait Kewenangan SDA', 'SDA', ['LineString', 'MultiLineString'], SCHEMA_SDA_LINEAR, 11],
  ['SDA', 'Bangunan Pelengkap', 'SDA_BANGUNAN_PELENGKAP', 'Bangunan Pelengkap SDA', 'SDA', ['Point', 'Polygon'], SCHEMA_SDA_POINT, 12],
  // B. BINA MARGA (10)
  ['BINA_MARGA', 'Jaringan Jalan', 'BM_JALAN_KABUPATEN', 'Jalan Kabupaten', 'BINA_MARGA', ['LineString', 'MultiLineString'], SCHEMA_BM_ROAD, 21],
  ['BINA_MARGA', 'Jaringan Jalan', 'BM_RUAS_JALAN', 'Ruas Jalan', 'BINA_MARGA', ['LineString', 'MultiLineString'], SCHEMA_BM_ROAD, 22],
  ['BINA_MARGA', 'Struktur Penyeberangan', 'BM_JEMBATAN', 'Jembatan', 'BINA_MARGA', ['Point', 'LineString', 'Polygon'], SCHEMA_BM_BRIDGE, 23],
  ['BINA_MARGA', 'Bangunan Pelengkap Jalan', 'BM_GORONG_GORONG', 'Gorong-gorong', 'BINA_MARGA', ['Point', 'LineString'], SCHEMA_BM_BRIDGE, 24],
  ['BINA_MARGA', 'Pengaman Lereng', 'BM_TALUD', 'Talud', 'BINA_MARGA', ['LineString', 'Polygon'], SCHEMA_BM_ROAD, 25],
  ['BINA_MARGA', 'Pengaman Lereng', 'BM_DINDING_PENAHAN_TANAH', 'Dinding Penahan Tanah', 'BINA_MARGA', ['LineString', 'Polygon'], SCHEMA_BM_ROAD, 26],
  ['BINA_MARGA', 'Drainase & Trotoar', 'BM_DRAINASE_JALAN', 'Drainase Jalan', 'BINA_MARGA', ['LineString', 'MultiLineString'], SCHEMA_BM_ROAD, 27],
  ['BINA_MARGA', 'Drainase & Trotoar', 'BM_TROTOAR', 'Trotoar', 'BINA_MARGA', ['LineString', 'Polygon'], SCHEMA_BM_ROAD, 28],
  ['BINA_MARGA', 'Bagian Jalan', 'BM_BAHU_JALAN', 'Bahu Jalan', 'BINA_MARGA', ['LineString', 'Polygon'], SCHEMA_BM_ROAD, 29],
  ['BINA_MARGA', 'Perlengkapan', 'BM_PERLENGKAPAN_JALAN', 'Perlengkapan Jalan', 'BINA_MARGA', ['Point', 'LineString'], SCHEMA_BM_ROAD, 30],
  // C. AMPL (10)
  ['AMPL', 'Sistem Air Minum', 'AMPL_SPAM', 'SPAM', 'AMPL', ['Point', 'LineString', 'Polygon'], SCHEMA_AMPL, 41],
  ['AMPL', 'Instalasi Pengolahan', 'AMPL_IPA', 'IPA', 'AMPL', ['Point', 'Polygon'], SCHEMA_AMPL, 42],
  ['AMPL', 'Penyimpanan Air', 'AMPL_RESERVOIR', 'Reservoir', 'AMPL', ['Point', 'Polygon'], SCHEMA_AMPL, 43],
  ['AMPL', 'Pengambilan Air Baku', 'AMPL_INTAKE', 'Intake', 'AMPL', ['Point', 'Polygon'], SCHEMA_AMPL, 44],
  ['AMPL', 'Distribusi', 'AMPL_JARINGAN_PERPIPAAN', 'Jaringan Perpipaan', 'AMPL', ['LineString', 'MultiLineString'], SCHEMA_AMPL, 45],
  ['AMPL', 'Mekanikal Air', 'AMPL_POMPA', 'Pompa', 'AMPL', ['Point'], SCHEMA_AMPL, 46],
  ['AMPL', 'Pelayanan Konsumen', 'AMPL_SAMBUNGAN_RUMAH', 'Sambungan Rumah', 'AMPL', ['Point'], SCHEMA_AMPL, 47],
  ['AMPL', 'Sanitasi & Air Limbah', 'AMPL_IPAL', 'IPAL', 'AMPL', ['Point', 'Polygon'], SCHEMA_AMPL, 48],
  ['AMPL', 'Sanitasi & Air Limbah', 'AMPL_SARANA_SANITASI', 'Sarana Sanitasi', 'AMPL', ['Point', 'Polygon'], SCHEMA_AMPL, 49],
  ['AMPL', 'Pendukung AMPL', 'AMPL_SARANA_PENUNJANG', 'Sarana Penunjang', 'AMPL', ['Point', 'Polygon'], SCHEMA_AMPL, 50],
  // D. GEDUNG NEGARA (14)
  ['GEDUNG_NEGARA', 'Bangunan Gedung', 'GN_GEDUNG_KANTOR', 'Gedung Kantor', 'BANGUNAN_GEDUNG', ['Point', 'Polygon', 'MultiPolygon'], SCHEMA_GEDUNG, 61],
  ['GEDUNG_NEGARA', 'Bangunan Gedung', 'GN_GEDUNG_PELAYANAN', 'Gedung Pelayanan', 'BANGUNAN_GEDUNG', ['Point', 'Polygon', 'MultiPolygon'], SCHEMA_GEDUNG, 62],
  ['GEDUNG_NEGARA', 'Bangunan Gedung', 'GN_BANGUNAN_PEMERINTAH', 'Bangunan Pemerintah', 'BANGUNAN_GEDUNG', ['Point', 'Polygon', 'MultiPolygon'], SCHEMA_GEDUNG, 63],
  ['GEDUNG_NEGARA', 'Aset Lahan & Tapak', 'GN_TANAH_BANGUNAN', 'Tanah dan Bangunan', 'BANGUNAN_GEDUNG', ['Polygon', 'MultiPolygon', 'Point'], SCHEMA_GEDUNG, 64],
  ['GEDUNG_NEGARA', 'Komponen Struktur', 'GN_STRUKTUR_BANGUNAN', 'Struktur Bangunan', 'BANGUNAN_GEDUNG', ['Point', 'Polygon'], SCHEMA_GEDUNG, 65],
  ['GEDUNG_NEGARA', 'Selubung Bangunan', 'GN_ATAP', 'Atap', 'BANGUNAN_GEDUNG', ['Point', 'Polygon'], SCHEMA_GEDUNG, 66],
  ['GEDUNG_NEGARA', 'Selubung Bangunan', 'GN_DINDING', 'Dinding', 'BANGUNAN_GEDUNG', ['Point', 'LineString'], SCHEMA_GEDUNG, 67],
  ['GEDUNG_NEGARA', 'Arsitektur Interior', 'GN_LANTAI', 'Lantai', 'BANGUNAN_GEDUNG', ['Point', 'Polygon'], SCHEMA_GEDUNG, 68],
  ['GEDUNG_NEGARA', 'Arsitektur Interior', 'GN_PLAFON', 'Plafon', 'BANGUNAN_GEDUNG', ['Point', 'Polygon'], SCHEMA_GEDUNG, 69],
  ['GEDUNG_NEGARA', 'Utilitas MEP', 'GN_INSTALASI_LISTRIK', 'Instalasi Listrik', 'BANGUNAN_GEDUNG', ['Point', 'LineString'], SCHEMA_GEDUNG, 70],
  ['GEDUNG_NEGARA', 'Utilitas MEP', 'GN_INSTALASI_AIR', 'Instalasi Air', 'BANGUNAN_GEDUNG', ['Point', 'LineString'], SCHEMA_GEDUNG, 71],
  ['GEDUNG_NEGARA', 'Utilitas MEP', 'GN_SANITASI', 'Sanitasi Gedung', 'BANGUNAN_GEDUNG', ['Point'], SCHEMA_GEDUNG, 72],
  ['GEDUNG_NEGARA', 'Keselamatan Kebakaran', 'GN_PROTEKSI_KEBAKARAN', 'Proteksi Kebakaran', 'BANGUNAN_GEDUNG', ['Point'], SCHEMA_GEDUNG, 73],
  ['GEDUNG_NEGARA', 'Utilitas MEP', 'GN_FASILITAS_ME', 'Fasilitas Mekanikal Elektrikal', 'BANGUNAN_GEDUNG', ['Point'], SCHEMA_GEDUNG, 74],
];

export const DEFAULT_ASSET_REFERENCES: AssetReferenceItem[] = RAW_ASSET_REFERENCE_SEEDS.map(
  ([asset_group, subgroup, asset_type_code, asset_type_label, default_bidang, allowed_geometries, technical_schema, sort_order]) => ({
    id: `ref-${asset_type_code.toLowerCase()}`,
    asset_group,
    subgroup,
    asset_type_code,
    asset_type_label,
    default_bidang,
    allowed_geometries,
    technical_schema,
    is_active: true,
    sort_order,
  })
);

export function normalizeAssetCondition(raw?: string | null): AssetCondition {
  const s = String(raw || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (s === 'GOOD' || s === 'BAIK') return 'GOOD';
  if (s === 'MINOR' || s === 'RINGAN' || s === 'RUSAK_RINGAN' || s === 'WARNING' || s === 'WASPADA') {
    return 'MINOR';
  }
  if (s === 'MODERATE' || s === 'SEDANG' || s === 'RUSAK_SEDANG') return 'MODERATE';
  if (s === 'HEAVY' || s === 'BERAT' || s === 'RUSAK_BERAT' || s === 'DAMAGED' || s === 'RUSAK') {
    return 'HEAVY';
  }
  if (s === 'CRITICAL' || s === 'KRITIS' || s === 'DARURAT' || s === 'AMBRUK' || s === 'PUTUS') {
    return 'CRITICAL';
  }
  return 'UNKNOWN';
}

export function normalizeAssetGroup(raw?: string | null, assetType?: string | null): AssetGroup {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'SDA' || s.includes('SUMBER DAYA AIR')) return 'SDA';
  if (s === 'BINA_MARGA' || s.includes('BINA MARGA')) return 'BINA_MARGA';
  if (s === 'AMPL' || s.includes('AIR MINUM') || s.includes('SANITASI')) return 'AMPL';
  if (s === 'GEDUNG_NEGARA' || s.includes('GEDUNG') || s === 'BANGUNAN_GEDUNG') return 'GEDUNG_NEGARA';

  const type = String(assetType || '').trim().toUpperCase();
  if (
    type.startsWith('SDA_') ||
    type.includes('IRIGASI') ||
    type.includes('SUNGAI') ||
    type.includes('BENDUNG') ||
    type.includes('EMBUNG') ||
    type.includes('SITU') ||
    type.includes('TANGGUL') ||
    type.includes('PINTU_AIR')
  ) {
    return 'SDA';
  }
  if (
    type.startsWith('AMPL_') ||
    type.includes('SPAM') ||
    type.includes('IPA') ||
    type.includes('RESERVOIR') ||
    type.includes('INTAKE') ||
    type.includes('PIPA') ||
    type.includes('POMPA') ||
    type.includes('IPAL')
  ) {
    return 'AMPL';
  }
  if (
    type.startsWith('GN_') ||
    type.includes('GEDUNG') ||
    type.includes('ATAP') ||
    type.includes('LANTAI') ||
    type.includes('STRUKTUR') ||
    type.includes('LISTRIK')
  ) {
    return 'GEDUNG_NEGARA';
  }
  return 'BINA_MARGA';
}

export function findAssetReference(
  typeOrCode?: string | null,
  customRefs: AssetReferenceItem[] = []
): AssetReferenceItem | undefined {
  const pool = [...DEFAULT_ASSET_REFERENCES, ...customRefs];
  const needle = String(typeOrCode || '').trim().toUpperCase();
  if (!needle) return undefined;
  return (
    pool.find((r) => r.asset_type_code.toUpperCase() === needle) ||
    pool.find((r) => r.asset_type_label.toUpperCase() === needle) ||
    pool.find((r) => r.asset_type_code.toUpperCase().includes(needle) || needle.includes(r.asset_type_label.toUpperCase()))
  );
}

export function generateImmutableAssetCode(group: AssetGroup, seedSuffix?: string): string {
  const prefixMap: Record<AssetGroup, string> = {
    SDA: 'SDA',
    BINA_MARGA: 'BM',
    AMPL: 'AMPL',
    GEDUNG_NEGARA: 'GN',
  };
  const now = new Date();
  const yymmdd = `${String(now.getUTCFullYear()).slice(-2)}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(
    now.getUTCDate()
  ).padStart(2, '0')}`;
  const rand =
    seedSuffix ||
    Math.floor(1000 + Math.random() * 9000)
      .toString(36)
      .toUpperCase()
      .padStart(4, '0');
  return `PUPR-GRT-${prefixMap[group]}-${yymmdd}-${rand}`;
}

export function canInspectAssets(role: string): boolean {
  return ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang', 'upt'].includes(
    role.trim().toLowerCase()
  );
}

export function canValidateInspections(role: string): boolean {
  return ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator'].includes(
    role.trim().toLowerCase()
  );
}

export function canManageMaintenance(role: string): boolean {
  return ['super_admin', 'admin', 'kepala_dinas', 'sekretaris_dinas', 'operator', 'bidang', 'upt'].includes(
    role.trim().toLowerCase()
  );
}

export function filterSimasetAssets(
  assets: ReadonlyArray<SimasetAssetRecord>,
  filters: {
    group?: AssetGroup | 'ALL';
    assetType?: string;
    condition?: AssetCondition | 'ALL';
    district?: string;
    village?: string;
    bidang?: string;
    uninspectedOnly?: boolean;
    query?: string;
  }
): SimasetAssetRecord[] {
  const q = String(filters.query || '').trim().toLowerCase();
  const dist = String(filters.district || '').trim().toLowerCase();
  const vill = String(filters.village || '').trim().toLowerCase();
  const bidang = String(filters.bidang || '').trim().toUpperCase();
  const assetType = String(filters.assetType || '').trim().toUpperCase();

  return assets.filter((asset) => {
    if (asset.deleted_at) return false;
    if (filters.group && filters.group !== 'ALL' && asset.asset_group !== filters.group) {
      return false;
    }
    if (assetType && assetType !== 'ALL' && asset.asset_type.toUpperCase() !== assetType) {
      return false;
    }
    if (filters.condition && filters.condition !== 'ALL' && asset.condition !== filters.condition) {
      return false;
    }
    if (dist && dist !== 'all' && !String(asset.district || '').toLowerCase().includes(dist)) {
      return false;
    }
    if (vill && !String(asset.village || '').toLowerCase().includes(vill)) {
      return false;
    }
    if (bidang && bidang !== 'ALL' && asset.bidang.toUpperCase() !== bidang) {
      return false;
    }
    if (filters.uninspectedOnly && !asset.is_uninspected && asset.condition !== 'UNKNOWN') {
      return false;
    }
    if (q) {
      const hay = [
        asset.asset_code,
        asset.name,
        asset.asset_type,
        asset.asset_type_label,
        asset.subgroup,
        asset.district,
        asset.village,
        asset.address,
        ...(asset.aliases || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function computeSimasetDashboardSummary(params: {
  assets: ReadonlyArray<SimasetAssetRecord>;
  inspections: ReadonlyArray<SimasetInspectionRecord>;
  maintenance: ReadonlyArray<SimasetMaintenanceRecord>;
  waReports: ReadonlyArray<SimasetWaReportRecord>;
}): SimasetDashboardSummary {
  const activeAssets = params.assets.filter((a) => !a.deleted_at);
  const byGroup: Record<AssetGroup, number> = {
    SDA: 0,
    BINA_MARGA: 0,
    AMPL: 0,
    GEDUNG_NEGARA: 0,
  };
  const byCondition: Record<AssetCondition, number> = {
    GOOD: 0,
    MINOR: 0,
    MODERATE: 0,
    HEAVY: 0,
    CRITICAL: 0,
    UNKNOWN: 0,
  };
  const districtMap = new Map<
    string,
    { district: string; total: number; critical: number; heavy: number; uninspected: number }
  >();

  let uninspectedCount = 0;
  const priorityCandidates: SimasetDashboardSummary['priorityHandling'] = [];

  for (const a of activeAssets) {
    byGroup[a.asset_group] = (byGroup[a.asset_group] || 0) + 1;
    const cond = normalizeAssetCondition(a.condition);
    byCondition[cond] = (byCondition[cond] || 0) + 1;
    if (a.is_uninspected || cond === 'UNKNOWN') {
      uninspectedCount += 1;
    }

    const dKey = (a.district || 'Belum Tercatat').trim() || 'Belum Tercatat';
    const distRow = districtMap.get(dKey) || {
      district: dKey,
      total: 0,
      critical: 0,
      heavy: 0,
      uninspected: 0,
    };
    distRow.total += 1;
    if (cond === 'CRITICAL') distRow.critical += 1;
    if (cond === 'HEAVY') distRow.heavy += 1;
    if (a.is_uninspected || cond === 'UNKNOWN') distRow.uninspected += 1;
    districtMap.set(dKey, distRow);

    if (cond === 'CRITICAL' || cond === 'HEAVY' || cond === 'MODERATE') {
      const openMaint = params.maintenance.filter(
        (m) => m.asset_id === a.id && m.status !== 'SELESAI' && m.status !== 'DIBATALKAN'
      ).length;
      const condWeight = ASSET_CONDITION_META[cond].weight * 20;
      const score = Math.min(100, condWeight + (openMaint > 0 ? 10 : 0));
      priorityCandidates.push({
        asset_id: a.id,
        asset_code: a.asset_code,
        name: a.name,
        asset_group: a.asset_group,
        district: dKey,
        condition: cond,
        score,
        reason:
          cond === 'CRITICAL'
            ? 'Kondisi kritis — perlu penanganan segera'
            : cond === 'HEAVY'
              ? 'Kerusakan berat — perlu rehabilitasi'
              : 'Kerusakan sedang — pemeliharaan terencana',
      });
    }
  }

  const byDistrict = Array.from(districtMap.values()).sort(
    (a, b) => b.critical - a.critical || b.heavy - a.heavy || b.total - a.total
  );

  const maintenanceActiveCount = params.maintenance.filter(
    (m) => m.status !== 'SELESAI' && m.status !== 'DIBATALKAN'
  ).length;
  const maintenanceCompletedCount = params.maintenance.filter((m) => m.status === 'SELESAI').length;
  const waVerificationQueueCount = params.waReports.filter(
    (r) => r.verification_status === 'PENDING_VERIFICATION'
  ).length;
  const pendingInspectionsCount = params.inspections.filter(
    (i) => i.validation_status === 'PENDING_VALIDATION'
  ).length;

  // Damage & WA report trend bucketed by YYYY-MM (or day when compact)
  const trendMap = new Map<
    string,
    {
      period: string;
      label: string;
      criticalOrHeavy: number;
      moderateOrMinor: number;
      good: number;
      waReports: number;
    }
  >();

  for (const insp of params.inspections) {
    const dt = new Date(insp.inspected_at || insp.created_at);
    if (Number.isNaN(dt.getTime())) continue;
    const period = dt.toISOString().slice(0, 7);
    const label = dt.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' });
    const row = trendMap.get(period) || {
      period,
      label,
      criticalOrHeavy: 0,
      moderateOrMinor: 0,
      good: 0,
      waReports: 0,
    };
    const cond = normalizeAssetCondition(insp.overall_condition);
    if (cond === 'CRITICAL' || cond === 'HEAVY') row.criticalOrHeavy += 1;
    else if (cond === 'MODERATE' || cond === 'MINOR') row.moderateOrMinor += 1;
    else if (cond === 'GOOD') row.good += 1;
    trendMap.set(period, row);
  }

  for (const rpt of params.waReports) {
    const dt = new Date(rpt.reported_at || rpt.created_at);
    if (Number.isNaN(dt.getTime())) continue;
    const period = dt.toISOString().slice(0, 7);
    const label = dt.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' });
    const row = trendMap.get(period) || {
      period,
      label,
      criticalOrHeavy: 0,
      moderateOrMinor: 0,
      good: 0,
      waReports: 0,
    };
    row.waReports += 1;
    trendMap.set(period, row);
  }

  const damageTrend = Array.from(trendMap.values())
    .sort((a, b) => a.period.localeCompare(b.period))
    .slice(-12);

  return {
    totalAssets: activeAssets.length,
    byGroup,
    byCondition,
    byDistrict,
    uninspectedCount,
    criticalCount: byCondition.CRITICAL,
    heavyCount: byCondition.HEAVY,
    waReportsTotal: params.waReports.length,
    waVerificationQueueCount,
    maintenanceActiveCount,
    maintenanceCompletedCount,
    pendingInspectionsCount,
    damageTrend,
    priorityHandling: priorityCandidates
      .sort((a, b) => b.score - a.score || a.asset_code.localeCompare(b.asset_code))
      .slice(0, 12),
  };
}
