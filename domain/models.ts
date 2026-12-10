export interface DashboardMetrics {
  totalPermohonan: number;
  slaKepatuhan: number;
  hariIni: number;
  bulanIni: number;
  tahunIni: number;
  persentasePenyelesaian: number;
  ikm: number;
  totalPengaduan: number;
  aiActivity: number;
}

export interface LayananKinerja {
  id: string;
  nama: string;
  total: number;
  selesai: number;
  proses: number;
  sla: number;
}

export interface ComplaintData {
  kategori: string;
  jumlah: number;
}

export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'kepala_dinas'
  | 'sekretaris_dinas'
  | 'bidang'
  | 'upt'
  | 'operator'
  | 'viewer';

export interface User {
  id: string;                    // Firebase Auth UID
  email: string;
  displayName: string;
  role: UserRole;
  bidang?: string;               // Bidang di Dinas PUPR
  kecamatan?: string;            // Kecamatan untuk akun UPT PUPR
  uptId?: string;                // Slug UPT Kecamatan
  jabatan?: string;
  phoneNumber?: string;
  avatarUrl?: string;
  isActive: boolean;
  lastLoginAt?: number | Date;   // Timestamp
  createdAt?: number | Date;
  updatedAt?: number | Date;
}

export * from './aiRouting';
export * from './aiOrchestrator';
export * from './whatsappIntegration';
export * from './complaint';
export * from './bidang';
export * from './upt';
export * from './pimpinan';

