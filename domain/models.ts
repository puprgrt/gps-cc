export interface DashboardMetrics {
  totalPermohonan: number | null;
  slaKepatuhan: number | null;
  hariIni: number | null;
  bulanIni: number | null;
  tahunIni: number | null;
  persentasePenyelesaian: number | null;
  ikm: number | null;
  totalPengaduan: number | null;
  aiActivity: number | null;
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

export type UserRole = 'super_admin' | 'admin' | 'operator' | 'viewer';

export interface User {
  id: string;                    // Firebase Auth UID
  email: string;
  displayName: string;
  role: UserRole;
  bidang?: string;               // Bidang di Dinas PUPR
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

