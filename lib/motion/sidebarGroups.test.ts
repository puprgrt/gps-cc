import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIDEBAR_GROUPS,
  resolveSidebarGroupForHref,
  resolveActiveSidebarGroup,
} from './sidebarGroups';

test('sidebar groups cover core command center modules', () => {
  const ids = SIDEBAR_GROUPS.map((g) => g.id);
  assert.deepEqual(ids, ['utama', 'commandCenter', 'layananPublik', 'administrasi']);
});

test('resolveSidebarGroupForHref categorizes GPS-CC routes accurately', () => {
  assert.equal(resolveSidebarGroupForHref('/'), 'utama');
  assert.equal(resolveSidebarGroupForHref('/pimpinan'), 'utama');
  assert.equal(resolveSidebarGroupForHref('/command-center'), 'commandCenter');
  assert.equal(resolveSidebarGroupForHref('/command-center/pusat-infrastruktur'), 'commandCenter');
  assert.equal(resolveSidebarGroupForHref('/pengaduan'), 'layananPublik');
  assert.equal(resolveSidebarGroupForHref('/whatsapp'), 'layananPublik');
  assert.equal(resolveSidebarGroupForHref('/spms/pengaturan'), 'administrasi');
});

test('resolveActiveSidebarGroup matches nested routes cleanly', () => {
  assert.equal(resolveActiveSidebarGroup('/command-center/pusat-pengaduan'), 'commandCenter');
  assert.equal(resolveActiveSidebarGroup('/whatsapp/integrasi'), 'administrasi');
  assert.equal(resolveActiveSidebarGroup('/bidang/chat'), 'layananPublik');
  assert.equal(resolveActiveSidebarGroup('/'), 'utama');
});
