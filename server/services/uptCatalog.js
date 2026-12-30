/**
 * Canonical 42 Kecamatan Kabupaten Garut catalog for CommonJS Baileys backend.
 * Mirrors constants/uptCatalog.ts.
 */

const RAW_GARUT_KECAMATAN = [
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

const DEFAULT_UPT_TARGET_BIDANGS = ['BINA_MARGA', 'SDA', 'AMPL'];

function slugifyId(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function compactSlug(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

const UPT_KECAMATAN_LIST = RAW_GARUT_KECAMATAN.map((item) => {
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

function normalizeKecamatanLookup(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/\b(kecamatan|kec\.?|uptd?|pupr|putr)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findUptByKecamatanOrLocation(kecamatan, lokasi, deskripsi) {
  const explicit = normalizeKecamatanLookup(kecamatan);
  const combined = normalizeKecamatanLookup(`${lokasi || ''} ${deskripsi || ''}`);

  const candidatePool = [];
  if (explicit && explicit !== 'garut kota') candidatePool.push(explicit);
  if (combined) candidatePool.push(combined);
  if (explicit) candidatePool.push(explicit);

  const searchEntries = [];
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

module.exports = {
  UPT_KECAMATAN_LIST,
  DEFAULT_UPT_TARGET_BIDANGS,
  findUptByKecamatanOrLocation,
  normalizeKecamatanLookup,
};
