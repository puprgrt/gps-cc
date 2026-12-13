export type SidebarGroupId =
  | 'utama'
  | 'commandCenter'
  | 'layananPublik'
  | 'administrasi';

export interface SidebarGroupMeta {
  id: SidebarGroupId;
  label: string;
  defaultOpen: boolean;
}

export const SIDEBAR_GROUPS: SidebarGroupMeta[] = [
  { id: 'utama', label: 'Utama & Eksekutif', defaultOpen: true },
  { id: 'commandCenter', label: 'Command Center & WebGIS', defaultOpen: true },
  { id: 'layananPublik', label: 'Layanan & Pengaduan', defaultOpen: true },
  { id: 'administrasi', label: 'AI, SPMS & Pengaturan', defaultOpen: false },
];

const GROUP_BY_HREF: Record<string, SidebarGroupId> = {
  '/': 'utama',
  '/pimpinan': 'utama',
  '/bidang': 'utama',
  '/upt': 'utama',
  '/command-center': 'commandCenter',
  '/command-center/pusat-infrastruktur': 'commandCenter',
  '/command-center/kinerja-anggaran': 'commandCenter',
  '/command-center/puri-ai': 'commandCenter',
  '/command-center/integrasi': 'commandCenter',
  '/gis': 'commandCenter',
  '/monitoring': 'commandCenter',
  '/publik': 'layananPublik',
  '/pengaduan': 'layananPublik',
  '/whatsapp': 'layananPublik',
  '/bidang/chat': 'layananPublik',
  '/upt/pelaporan': 'layananPublik',
  '/pelayanan': 'layananPublik',
  '/sipeka': 'layananPublik',
  '/sipeka/kalkulator': 'layananPublik',
  '/ai-cs': 'administrasi',
  '/spms': 'administrasi',
  '/social': 'administrasi',
  '/puri-meet': 'administrasi',
  '/ai-dashboard': 'administrasi',
  '/kb': 'administrasi',
  '/whatsapp/integrasi': 'administrasi',
  '/spms/survei': 'administrasi',
  '/spms/pengaturan': 'administrasi',
  '/analisis': 'administrasi',
};

export function resolveSidebarGroupForHref(href: string): SidebarGroupId {
  if (GROUP_BY_HREF[href]) return GROUP_BY_HREF[href];
  if (href.startsWith('/command-center')) return 'commandCenter';
  if (href.startsWith('/spms') || href.startsWith('/ai-') || href.startsWith('/kb')) {
    return 'administrasi';
  }
  if (
    href.startsWith('/pengaduan') ||
    href.startsWith('/whatsapp') ||
    href.startsWith('/sipeka') ||
    href.startsWith('/pelayanan')
  ) {
    return 'layananPublik';
  }
  return 'utama';
}

export function resolveActiveSidebarGroup(pathname: string): SidebarGroupId | null {
  if (!pathname) return null;
  if (GROUP_BY_HREF[pathname]) return GROUP_BY_HREF[pathname];

  const sortedPrefixes = Object.keys(GROUP_BY_HREF)
    .filter((k) => k !== '/')
    .sort((a, b) => b.length - a.length);

  for (const prefix of sortedPrefixes) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return GROUP_BY_HREF[prefix];
    }
  }
  return resolveSidebarGroupForHref(pathname);
}
