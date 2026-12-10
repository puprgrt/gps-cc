import type { BidangPUPR, BidangServiceCatalogItem } from '@/domain/models';

export interface BidangMetaInfo {
  id: BidangPUPR;
  shortLabel: string;
  namaBidang: string;
  deskripsi: string;
  defaultEmail: string;
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  borderClass: string;
}

export const BIDANG_LIST_ORDER: BidangPUPR[] = [
  'BANGUNAN_GEDUNG',
  'BINA_MARGA',
  'SDA',
  'PENATAAN_RUANG',
  'AMPL',
  'JASA_KONSTRUKSI',
  'SEKRETARIAT',
];

export const BIDANG_META_MAP: Record<BidangPUPR, BidangMetaInfo> = {
  BANGUNAN_GEDUNG: {
    id: 'BANGUNAN_GEDUNG',
    shortLabel: 'Bangunan Gedung',
    namaBidang: 'Bidang Bangunan Gedung (PBG, SLF & BGN)',
    deskripsi: 'Pelayanan PBG, Sertifikat Laik Fungsi (SLF), SIMBG, dan pemeriksaan teknis keandalan bangunan gedung.',
    defaultEmail: 'bid.bg@gps.cc',
    accentColor: '#10B981',
    badgeBg: 'bg-emerald-500/15',
    badgeText: 'text-emerald-300',
    borderClass: 'border-emerald-500/30',
  },
  BINA_MARGA: {
    id: 'BINA_MARGA',
    shortLabel: 'Bina Marga',
    namaBidang: 'Bidang Bina Marga (Jalan & Jembatan)',
    deskripsi: 'Pembangunan, rehabilitasi, pemeliharaan jalan & jembatan kabupaten, serta Tim Reaksi Cepat (TRC).',
    defaultEmail: 'bid.bm@gps.cc',
    accentColor: '#F59E0B',
    badgeBg: 'bg-amber-500/15',
    badgeText: 'text-amber-300',
    borderClass: 'border-amber-500/30',
  },
  SDA: {
    id: 'SDA',
    shortLabel: 'Sumber Daya Air',
    namaBidang: 'Bidang Sumber Daya Air (SDA)',
    deskripsi: 'Pengelolaan jaringan irigasi, normalisasi drainase/sungai, pengendalian banjir, dan rekomendasi teknis SDA.',
    defaultEmail: 'bid.sda@gps.cc',
    accentColor: '#3B82F6',
    badgeBg: 'bg-blue-500/15',
    badgeText: 'text-blue-300',
    borderClass: 'border-blue-500/30',
  },
  PENATAAN_RUANG: {
    id: 'PENATAAN_RUANG',
    shortLabel: 'Penataan Ruang',
    namaBidang: 'Bidang Penataan Ruang (KRK & PKKPR)',
    deskripsi: 'Pelayanan Informasi Tata Ruang (Pelipur), KRK, PKKPR, Pengesahan Siteplan, dan pengawasan zonasi RTRW/RDTR.',
    defaultEmail: 'bid.tr@gps.cc',
    accentColor: '#A855F7',
    badgeBg: 'bg-purple-500/15',
    badgeText: 'text-purple-300',
    borderClass: 'border-purple-500/30',
  },
  AMPL: {
    id: 'AMPL',
    shortLabel: 'AMPL',
    namaBidang: 'Bidang Air Minum & Penyehatan Lingkungan (AMPL)',
    deskripsi: 'Pengembangan SPAM perdesaan, sanitasi permukiman, IPLT/IPAL komunal, dan tangki septik komunal.',
    defaultEmail: 'bid.ampl@gps.cc',
    accentColor: '#06B6D4',
    badgeBg: 'bg-cyan-500/15',
    badgeText: 'text-cyan-300',
    borderClass: 'border-cyan-500/30',
  },
  JASA_KONSTRUKSI: {
    id: 'JASA_KONSTRUKSI',
    shortLabel: 'Jasa Konstruksi',
    namaBidang: 'Bidang Jasa Konstruksi (Jakon)',
    deskripsi: 'Pembinaan penyedia/pengguna jasa konstruksi, fasilitasi sertifikasi tenaga kerja (SKK) & BUJK.',
    defaultEmail: 'bid.jakon@gps.cc',
    accentColor: '#6366F1',
    badgeBg: 'bg-indigo-500/15',
    badgeText: 'text-indigo-300',
    borderClass: 'border-indigo-500/30',
  },
  SEKRETARIAT: {
    id: 'SEKRETARIAT',
    shortLabel: 'Sekretariat',
    namaBidang: 'Sekretariat / Subbagian Umum & Kepegawaian',
    deskripsi: 'Koordinasi persuratan, disposisi pimpinan, layanan keterbukaan informasi publik (PPID), & loket umum.',
    defaultEmail: 'sekre.pupr@gps.cc',
    accentColor: '#94A3B8',
    badgeBg: 'bg-slate-500/20',
    badgeText: 'text-slate-300',
    borderClass: 'border-slate-500/30',
  },
};

export const BIDANG_SERVICE_CATALOG: Record<BidangPUPR, BidangServiceCatalogItem[]> = {
  BANGUNAN_GEDUNG: [
    {
      id: 'bg-pbg',
      namaLayanan: 'Persetujuan Bangunan Gedung (PBG)',
      deskripsi: 'Persetujuan teknis rencana bangunan baru, renovasi, atau perluasan sesuai PP No. 16 Tahun 2021 (termasuk jalur MBR Prototipe).',
      persyaratanUtama: ['KTP Pemohon', 'Bukti Kepemilikan Tanah', 'KRK / PKKPR', 'Gambar Teknis (Arsitektur, Struktur, MEP)', 'SPPT PBB'],
      estimasiSla: '10 - 21 Hari Kerja',
      biaya: 'Retribusi PBG (Perda No. 1/2024)',
      kanalUtama: 'SIMBG (simbg.pu.go.id) & SIPEKA BG',
    },
    {
      id: 'bg-slf',
      namaLayanan: 'Sertifikat Laik Fungsi (SLF)',
      deskripsi: 'Sertifikat kelayakan fungsi bangunan sebelum dimanfaatkan (masa berlaku 20 thn hunian, 5 thn non-hunian).',
      persyaratanUtama: ['Salinan PBG', 'Laporan Pengkaji Teknis', 'As-Built Drawings', 'Foto Kondisi Terbangun'],
      estimasiSla: '7 - 14 Hari Kerja',
      biaya: 'Rp 0,- (Gratis)',
      kanalUtama: 'SIMBG & Inspeksi Lapangan',
    },
  ],
  BINA_MARGA: [
    {
      id: 'bm-aduan',
      namaLayanan: 'Penanganan Jalan & Jembatan Kabupaten (TRC)',
      deskripsi: 'Survei dan tindak lanjut kerusakan jalan kabupaten, lubang jalan, longsor bahu jalan, dan kerusakan jembatan.',
      persyaratanUtama: ['Lokasi Ruas Jalan/Kecamatan', 'Titik Koordinat / Patokan', 'Foto/Video Kondisi Lapangan'],
      estimasiSla: '2 Jam (Darurat) / 24 Jam (Survei Awal)',
      biaya: 'Rp 0,- (Gratis)',
      kanalUtama: 'WhatsApp PURI & GPS-CC',
    },
    {
      id: 'bm-sempadan',
      namaLayanan: 'Ijin Pemanfaatan Sempadan Jalan & Bukaan Akses',
      deskripsi: 'Rekomendasi teknis pembuatan plat penutup saluran tepi jalan dan akses masuk persil pada jalan kabupaten.',
      persyaratanUtama: ['KTP Pemohon', 'Denah Lokasi & Gambar Rencana Bukaan', 'Foto Titik Akses Jalan'],
      estimasiSla: '5 - 7 Hari Kerja',
      biaya: 'Sesuai Ketentuan Teknis',
      kanalUtama: 'Loket Bina Marga DPUPR',
    },
  ],
  SDA: [
    {
      id: 'sda-peil',
      namaLayanan: 'Rekomendasi Peil Banjir',
      deskripsi: 'Kajian teknis acuan elevasi lantai bangunan dan sistem drainase tapak untuk kawasan rawan genangan.',
      persyaratanUtama: ['KRK/PKKPR', 'Peta Kontur & Siteplan', 'Bukti Penguasaan Lahan'],
      estimasiSla: '7 - 10 Hari Kerja',
      biaya: 'Rp 0,- (Gratis)',
      kanalUtama: 'Bidang SDA DPUPR',
    },
    {
      id: 'sda-irigasi',
      namaLayanan: 'Rekomendasi Teknis Irigasi & Penanganan Banjir',
      deskripsi: 'Rekomtek pelintasan/sempadan saluran irigasi serta tanggap darurat tanggul jebol, kirmir longsor, dan banjir.',
      persyaratanUtama: ['Surat Permohonan / Laporan Lokasi', 'Nama Daerah Irigasi / Sungai', 'Foto Kondisi Eksisting'],
      estimasiSla: '2 Jam (Darurat) / 7 Hari Kerja (Rekomtek)',
      biaya: 'Rp 0,- (Gratis)',
      kanalUtama: 'Satgas SDA & GPS-CC',
    },
  ],
  PENATAAN_RUANG: [
    {
      id: 'tr-krk',
      namaLayanan: 'Keterangan Rencana Kabupaten (KRK)',
      deskripsi: 'Informasi ketentuan KDB, KLB, KDH, GSB, dan zonasi peruntukan lahan berdasarkan RTRW/RDTR Kab. Garut.',
      persyaratanUtama: ['KTP', 'Sertifikat / Alas Hak Tanah', 'Denah Lokasi / Koordinat', 'SPPT PBB Terakhir'],
      estimasiSla: '5 - 7 Hari Kerja',
      biaya: 'Rp 0,- (Gratis)',
      kanalUtama: 'Pelipur Tata Ruang DPUPR',
    },
    {
      id: 'tr-pkkpr',
      namaLayanan: 'PKKPR & Pengesahan Siteplan',
      deskripsi: 'Verifikasi kesesuaian kegiatan pemanfaatan ruang (berusaha via OSS RBA / non-berusaha) & pengesahan siteplan perumahan.',
      persyaratanUtama: ['NIB (untuk usaha)', 'Peta Poligon SHP/KML', 'Rencana Tapak & PSU/RTH Minimal'],
      estimasiSla: '7 - 14 Hari Kerja',
      biaya: 'Rp 0,- (Gratis)',
      kanalUtama: 'OSS RBA & Bidang Penataan Ruang',
    },
  ],
  AMPL: [
    {
      id: 'ampl-spam',
      namaLayanan: 'Layanan SPAM Perdesaan & Air Minum',
      deskripsi: 'Fasilitasi usulan sarana penyediaan air minum perdesaan (Pamsimas/SPAM) dan pemeliharaan jaringan air minum masyarakat.',
      persyaratanUtama: ['Proposal / Surat Pengantar Desa', 'Data Jumlah KK Penerima Manfaat', 'Lokasi Sumber Air'],
      estimasiSla: '5 Hari Kerja (Verifikasi Usulan)',
      biaya: 'Rp 0,- (Program Pemerintah)',
      kanalUtama: 'Musrenbang & Bidang AMPL',
    },
    {
      id: 'ampl-sanitasi',
      namaLayanan: 'Sanitasi Lingkungan & Tangki Septik Komunal',
      deskripsi: 'Layanan pengajuan IPAL komunal, tangki septik komunal, penyedotan lumpur tinja (IPLT), dan drainase lingkungan.',
      persyaratanUtama: ['Usulan RT/RW/Desa', 'Kesiapan Lahan Hibah Komunal', 'Data Penerima Manfaat'],
      estimasiSla: '5 Hari Kerja (Survei Awal)',
      biaya: 'Rp 0,- / Sesuai Retribusi IPLT',
      kanalUtama: 'Bidang AMPL DPUPR',
    },
  ],
  JASA_KONSTRUKSI: [
    {
      id: 'jk-bujk',
      namaLayanan: 'Pembinaan & Pengawasan BUJK',
      deskripsi: 'Pendampingan registrasi IUJK/SBU melalui OSS RBA, evaluasi tertib usaha, dan kepatuhan K3 konstruksi.',
      persyaratanUtama: ['NIB & Profil Badan Usaha', 'SBU Aktif', 'Data Tenaga Kerja Konstruksi'],
      estimasiSla: '3 - 5 Hari Kerja',
      biaya: 'Rp 0,- (Pembinaan)',
      kanalUtama: 'Bidang Jakon & LPJK',
    },
    {
      id: 'jk-skk',
      namaLayanan: 'Fasilitasi Sertifikasi Tenaga Kerja Konstruksi (SKK)',
      deskripsi: 'Pelatihan dan uji kompetensi tenaga terampil dan tenaga ahli konstruksi bekerja sama dengan LSP/LPJK.',
      persyaratanUtama: ['KTP & Ijazah Terakhir', 'Surat Pengalaman Kerja Proyek', 'Pas Foto'],
      estimasiSla: 'Sesuai Jadwal Gelombang Pelatihan',
      biaya: 'Gratis (Kuota Pembinaan APBD)',
      kanalUtama: 'Bidang Jasa Konstruksi',
    },
  ],
  SEKRETARIAT: [
    {
      id: 'sek-ppid',
      namaLayanan: 'Layanan Informasi Publik (PPID) & Persuratan',
      deskripsi: 'Pengelolaan permohonan informasi publik sesuai UU KIP No. 14/2008, persuratan masuk, dan disposisi pimpinan.',
      persyaratanUtama: ['Identitas Pemohon (KTP)', 'Formulir Permohonan Informasi / Surat Resmi', 'Tujuan Penggunaan Informasi'],
      estimasiSla: 'Maks. 10 Hari Kerja (PPID)',
      biaya: 'Rp 0,- (Gratis)',
      kanalUtama: 'ppid.garutkab.go.id & Loket Sekretariat',
    },
    {
      id: 'sek-skm',
      namaLayanan: 'Survei Kepuasan Masyarakat (SKM) & Konsultasi Umum',
      deskripsi: 'Pengelolaan umpan balik warga, koordinasi lintas bidang, dan administrasi kepegawaian Dinas PUPR Garut.',
      persyaratanUtama: ['Identitas Responden / Pelapor', 'Layanan yang Dinilai'],
      estimasiSla: 'Real-time / 1 Hari Kerja',
      biaya: 'Rp 0,- (Gratis)',
      kanalUtama: 'SPMS & Hotline PURI',
    },
  ],
};
