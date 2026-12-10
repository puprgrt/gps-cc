import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UPT_KECAMATAN_LIST,
  findUptByEmail,
  findUptByKecamatanOrLocation,
} from './uptCatalog.ts';

test('UPT_KECAMATAN_LIST contains all 42 Garut kecamatan with unique uptId and email', () => {
  assert.equal(UPT_KECAMATAN_LIST.length, 42);
  const ids = new Set(UPT_KECAMATAN_LIST.map((u) => u.uptId));
  const emails = new Set(UPT_KECAMATAN_LIST.map((u) => u.defaultEmail));
  assert.equal(ids.size, 42);
  assert.equal(emails.size, 42);
});

test('findUptByEmail matches canonical and hyphenated upt.[kecamatan]@gps.cc emails', () => {
  assert.equal(findUptByEmail('upt.cikajang@gps.cc')?.uptId, 'cikajang');
  assert.equal(findUptByEmail('upt.tarogongkidul@gps.cc')?.uptId, 'tarogong-kidul');
  assert.equal(findUptByEmail('upt.tarogong-kidul@gps.cc')?.uptId, 'tarogong-kidul');
  assert.equal(findUptByEmail('upt.limbangan@gps.cc')?.uptId, 'balubur-limbangan');
  assert.equal(findUptByEmail('bid.bm@gps.cc'), null);
});

test('findUptByKecamatanOrLocation detects kecamatan from address even when default Garut Kota passed', () => {
  const res1 = findUptByKecamatanOrLocation('Garut Kota', 'Jl. Raya Cikajang Km 12, Kp. Mekarsari');
  assert.equal(res1?.uptId, 'cikajang');

  const res2 = findUptByKecamatanOrLocation('', 'Irigasi jebol di Kecamatan Banyuresmi');
  assert.equal(res2?.uptId, 'banyuresmi');

  const res3 = findUptByKecamatanOrLocation('Garut Kota', 'Jl. Ahmad Yani');
  assert.equal(res3?.uptId, 'garut-kota');
});
