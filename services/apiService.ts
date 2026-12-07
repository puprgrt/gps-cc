import { DashboardMetrics, LayananKinerja, ComplaintData, ComplaintTicket, ComplaintStats } from '../domain/models';
import { supabase } from '../lib/supabase';

export class ApiService {
  static async getDashboardMetrics(): Promise<DashboardMetrics> {
    // Hanya hitung pengaduan dari API tiket; jangan samakan percakapan WhatsApp dengan permohonan.
    try {
      const res = await fetch('/api/pengaduan?limit=1', { cache: 'no-store' });
      if (!res.ok) throw new Error('Gagal mengambil statistik pengaduan');
      const json = await res.json();
      const totalPengaduan = typeof json?.stats?.total === 'number' ? json.stats.total : null;
      return { totalPermohonan: null, slaKepatuhan: null, hariIni: null, bulanIni: null, tahunIni: null, persentasePenyelesaian: null, ikm: null, totalPengaduan, aiActivity: null };
    } catch {
      return { totalPermohonan: null, slaKepatuhan: null, hariIni: null, bulanIni: null, tahunIni: null, persentasePenyelesaian: null, ikm: null, totalPengaduan: null, aiActivity: null };
    }
  }

  static async getLayananKinerja(): Promise<LayananKinerja[]> {
    // Belum ada sumber permohonan tervalidasi untuk volume dan SLA per layanan.
    return [];
  }

  static async getComplaintData(): Promise<ComplaintData[]> {
    // Kategori percakapan WhatsApp bukan kategori pengaduan terverifikasi.
    return [];
  }

  static async getRecentComplaints(limit = 4): Promise<ComplaintTicket[]> {
    try {
      const res = await fetch(`/api/pengaduan?limit=${limit}`);
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          return json.data;
        }
      }
    } catch {
      // Fallback
    }
    return [];
  }

  static async getAllComplaints(filters: {
    status?: string;
    bidang?: string;
    prioritas?: string;
    search?: string;
  } = {}): Promise<{ complaints: ComplaintTicket[]; stats: ComplaintStats }> {
    try {
      const params = new URLSearchParams();
      if (filters.status) params.set('status', filters.status);
      if (filters.bidang) params.set('bidang', filters.bidang);
      if (filters.prioritas) params.set('prioritas', filters.prioritas);
      if (filters.search) params.set('search', filters.search);

      const res = await fetch(`/api/pengaduan?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          return { complaints: json.data || [], stats: json.stats };
        }
      }
    } catch {
      // Fallback
    }
    return {
      complaints: [],
      stats: { total: 0, kritis: 0, tinggi: 0, normal: 0, pending: 0, diproses: 0, selesai: 0, byBidang: {} }
    };
  }

  static async updateComplaintStatus(
    id: string,
    status: string,
    catatanPetugas?: string,
    notifyCitizen = false
  ): Promise<boolean> {
    try {
      const res = await fetch(`/api/pengaduan/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, catatanPetugas, notifyCitizen })
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  static async submitComplaintResolution(
    id: string,
    payload: {
      status?: string;
      catatanPetugas?: string;
      tindakLanjut?: {
        jawabanPetugas: string;
        namaPetugas: string;
        nomorKontakPetugas?: string;
        buktiLampiran?: any[];
      };
      notifyCitizen?: boolean;
    }
  ): Promise<{ success: boolean; data?: ComplaintTicket; error?: string }> {
    try {
      const res = await fetch(`/api/pengaduan/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: payload.status || 'SELESAI',
          catatanPetugas: payload.catatanPetugas || payload.tindakLanjut?.jawabanPetugas,
          tindakLanjut: payload.tindakLanjut,
          notifyCitizen: payload.notifyCitizen ?? true
        })
      });
      return await res.json();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Gagal mengirim tindak lanjut pengaduan';
      return { success: false, error: msg };
    }
  }

  static async createComplaint(
    payload: Partial<ComplaintTicket>
  ): Promise<{ success: boolean; data?: ComplaintTicket; error?: string }> {
    try {
      const res = await fetch('/api/pengaduan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      return json;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat tiket pengaduan.';
      return { success: false, error: msg };
    }
  }
}



