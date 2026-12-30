import type { BidangPUPR } from '@/domain/aiRouting';

export interface UptKecamatanMeta {
  uptId: string;
  kecamatan: string;
  namaUpt: string;
  emailSlug: string;
  defaultEmail: string;
  aliases: string[];
}

const RAW_GARUT_KECAMATAN: Array<{ name: string; slug?: string; aliases?: string[] }> = [
  { name: 'Banjarwangi' },
  { name: 'Banyuresmi' },
  { name: 'Bayongbong' },
  { name: 'Balubur Limbangan', slug: 'baluburlimbangan', aliases: ['blubur limbangan', 'bl. limbangan', 'bl limbangan', 'limbangan'] },
  { name: 'Bungbulang' },
  { name: 'Caringin' },
  { name: 'Cibalong' },
  { name: 'Cibatu' },
  { name: 'Cibiuk', aliases: ['cibuluh'] },
  { name: 'Cigedug' },
  { name: 'Cihurip' },
  { name: 'Cikajang' },
  { name: 'Cikelet' },
  { name: 'Cilawu' },
  { name: 'Cisewu' },
  { name: 'Cisompet' },
  { name: 'Cisurupan' },
  { name: 'Garut Kota', slug: 'garutkota', aliases: ['garut kota'] },
  { name: 'Kadungora' },
  { name: 'Karangpawitan' },
  { name: 'Karangtengah' },
  { name: 'Kersamanah' },
  { name: 'Leles' },
  { name: 'Leuwigoong', aliases: ['leuwisari'] },
  { name: 'Malangbong' },
  { name: 'Mekarmukti' },
  { name: 'Pakenjeng' },
  { name: 'Pameungpeuk' },
  { name: 'Pamulihan' },
  { name: 'Pangatikan' },
  { name: 'Pasirwangi' },
  { name: 'Peundeuy' },
  { name: 'Samarang' },
  { name: 'Selaawi' },
  { name: 'Singajaya' },
  { name: 'Sucinaraja' },
  { name: 'Sukaresmi' },
  { name: 'Sukawening' },
  { name: 'Talegong' },
  { name: 'Tarogong Kaler', slug: 'tarogongkaler', aliases: ['tarogong kaler'] },
  { name: 'Tarogong Kidul', slug: 'tarogongkidul', aliases: ['tarogong kidul', 'tarogong'] },
  { name: 'Wanaraja' },
];

function slugifyId(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function compactSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export const UPT_KECAMATAN_LIST: UptKecamatanMeta[] = RAW_GARUT_KECAMATAN.map((item) => {
  const emailSlug = item.slug || compactSlug(item.name);
  const uptId = slugifyId(item.name);
  return {
    uptId,
    kecamatan: item.name,
    namaUpt: `UPT PUTR Kec. ${item.name}`,
    emailSlug,
    defaultEmail: `upt.${emailSlug}@gps.cc`,
    aliases: Array.from(new Set([item.name.toLowerCase(), ...(item.aliases || [])])),
  };
});

export const UPT_META_MAP: Record<string, UptKecamatanMeta> = Object.fromEntries(
  UPT_KECAMATAN_LIST.map((u) => [u.uptId, u])
);

export const DEFAULT_UPT_TARGET_BIDANGS: BidangPUPR[] = ['BINA_MARGA', 'SDA', 'AMPL'];

export function normalizeKecamatanLookup(raw?: string | null): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/\b(kecamatan|kec\.?|uptd?|pupr|putr)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findUptByEmail(email?: string | null): UptKecamatanMeta | null {
  const lower = String(email || '').trim().toLowerCase();
  if (!lower.startsWith('upt.')) return null;
  const localPart = lower.split('@')[0] || '';
  const rawSlug = localPart.replace(/^upt\./, '').replace(/[^a-z0-9]/g, '');
  if (!rawSlug) return null;

  for (const meta of UPT_KECAMATAN_LIST) {
    if (meta.emailSlug === rawSlug || compactSlug(meta.kecamatan) === rawSlug) {
      return meta;
    }
    if (meta.aliases.some((alias) => compactSlug(alias) === rawSlug)) {
      return meta;
    }
  }
  return null;
}

export function findUptByKecamatanOrLocation(
  kecamatan?: string | null,
  lokasi?: string | null,
  deskripsi?: string | null
): UptKecamatanMeta | null {
  const explicit = normalizeKecamatanLookup(kecamatan);
  const combined = normalizeKecamatanLookup(`${lokasi || ''} ${deskripsi || ''}`);

  // 1. Prioritaskan lokasi/deskripsi apabila kecamatan masih default/kosong
  const candidatePool = [
    ...(explicit && explicit !== 'garut kota' ? [explicit] : []),
    ...(combined ? [combined] : []),
    ...(explicit ? [explicit] : []),
  ];

  // Sort aliases longest-first so "tarogong kidul" matches before "tarogong"
  const searchEntries: Array<{ alias: string; meta: UptKecamatanMeta }> = [];
  for (const meta of UPT_KECAMATAN_LIST) {
    for (const alias of meta.aliases) {
      searchEntries.push({ alias: normalizeKecamatanLookup(alias), meta });
    }
  }
  searchEntries.sort((a, b) => b.alias.length - a.alias.length);

  for (const text of candidatePool) {
    for (const entry of searchEntries) {
      if (!entry.alias) continue;
      if (text === entry.alias) return entry.meta;
      const escaped = entry.alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(text)) {
        return entry.meta;
      }
    }
  }

  return null;
}
