import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveWhatsAppTarget } from './whatsappTargetResolver.ts';

test('resolveWhatsAppTarget resolves @lid using reverse mapping when available', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-target-test-'));
  fs.writeFileSync(path.join(tmpDir, 'lid-mapping-158879933534231_reverse.json'), JSON.stringify('6281916126572'));

  const res = resolveWhatsAppTarget('conv-158879933534231@lid', tmpDir);
  assert.equal(res.targetJid, '6281916126572@s.whatsapp.net');
  assert.equal(res.resolvedPhone, '6281916126572');
  assert.equal(res.wasLidResolved, true);
});

test('resolveWhatsAppTarget preserves explicit @lid JID when reverse mapping does not exist', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-target-empty-'));

  const res = resolveWhatsAppTarget('conv-242326534365354@lid', tmpDir);
  assert.equal(res.targetJid, '242326534365354@lid');
  assert.equal(res.resolvedPhone, null);
  assert.equal(res.wasLidResolved, false);
});

test('resolveWhatsAppTarget normalizes 08 Indonesian phone into 62@s.whatsapp.net', () => {
  const res = resolveWhatsAppTarget('081234567890');
  assert.equal(res.targetJid, '6281234567890@s.whatsapp.net');
  assert.equal(res.resolvedPhone, '6281234567890');
});
