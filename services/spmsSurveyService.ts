import type { SurveyFormData } from '@/domain/spms';

export class SPMSSurveyService {
  /**
   * Mengirim data survei publik melalui server-side API proxy
   * @param data Data dari form survei publik
   */
  static async submitSurvey(data: SurveyFormData): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch('/api/spms/survey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      const json = await res.json();
      if (!res.ok || json.success === false) {
        return { success: false, error: json.error || 'Gagal mengirim survei' };
      }
      return { success: true };
    } catch (error: any) {
      console.error('Failed to submit survey via API:', error);
      return { success: false, error: error.message || 'Terjadi kesalahan sistem' };
    }
  }

  /**
   * Mengambil konfigurasi survei (dinamis) melalui server-side API proxy
   */
  static async getSettings(): Promise<any> {
    try {
      const res = await fetch('/api/spms/settings', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && (data.questions || data.title)) {
          return {
            ...data,
            questions: typeof data.questions === 'string' ? JSON.parse(data.questions) : (data.questions || []),
            layananOptions: typeof data.layananOptions === 'string' ? JSON.parse(data.layananOptions) : (data.layananOptions || data.layanan_options || []),
            personalDataFields: typeof data.personalDataFields === 'string' ? JSON.parse(data.personalDataFields) : (data.personalDataFields || data.personal_data_fields || []),
          };
        }
      }
    } catch (err) {
      console.warn('Failed to fetch survey settings from API, using default', err);
    }
    return this.getDefaultSettings();
  }

  /**
   * Menyimpan konfigurasi survei melalui server-side API proxy
   */
  static async saveSettings(settings: any): Promise<{success: boolean; error?: string}> {
    try {
      const res = await fetch('/api/spms/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });
      const json = await res.json();
      if (!res.ok || json.success === false) {
        return { success: false, error: json.error || 'Gagal menyimpan pengaturan' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Gagal menyimpan pengaturan' };
    }
  }

  private static getDefaultSettings() {
    return {
      id: 'default',
      title: 'Survei Kepuasan Masyarakat',
      description: 'Partisipasi Anda sangat berarti untuk meningkatkan kualitas pelayanan publik kami. Data Anda dijamin kerahasiaannya.',
      questions: [
        { id: 'U1', label: 'Kesesuaian Persyaratan Pelayanan', isActive: true, order: 1 },
        { id: 'U2', label: 'Kemudahan Sistem & Prosedur', isActive: true, order: 2 },
        { id: 'U3', label: 'Kecepatan Waktu Pelayanan', isActive: true, order: 3 },
        { id: 'U4', label: 'Kesesuaian Biaya/Tarif', isActive: true, order: 4 },
        { id: 'U5', label: 'Kualitas Produk Layanan', isActive: true, order: 5 },
        { id: 'U6', label: 'Kompetensi/Kemampuan Petugas', isActive: true, order: 6 },
        { id: 'U7', label: 'Sikap & Perilaku Petugas', isActive: true, order: 7 },
        { id: 'U8', label: 'Kualitas Sarana & Prasarana', isActive: true, order: 8 },
        { id: 'U9', label: 'Penanganan Pengaduan & Saran', isActive: true, order: 9 }
      ],
      layananOptions: [
        { value: 'KRK', label: 'Keterangan Rencana Kabupaten (KRK)', isActive: true },
        { value: 'PKKPR', label: 'Persetujuan Kesesuaian Kegiatan Pemanfaatan Ruang (PKKPR)', isActive: true },
        { value: 'PEIL_BANJIR', label: 'Rekomendasi Peil Banjir', isActive: true },
        { value: 'IRIGASI', label: 'Rekomendasi Teknis Pemanfaatan Air Irigasi', isActive: true },
        { value: 'RUMIJA', label: 'Rekomendasi Pemanfaatan Ruang Milik Jalan (RUMIJA)', isActive: true },
        { value: 'SITEPLAN', label: 'Pengesahan Siteplan', isActive: true },
        { value: 'PBG', label: 'Persetujuan Bangunan Gedung (PBG)', isActive: true },
        { value: 'SLF', label: 'Sertifikat Laik Fungsi (SLF)', isActive: true },
        { value: 'PENGADUAN', label: 'Layanan Pengaduan Masyarakat', isActive: true },
        { value: 'INFORMASI_PUBLIK', label: 'Layanan Informasi Publik', isActive: true }
      ],
      personalDataFields: [
        { id: 'respondentName', label: 'Nama Lengkap', isActive: true, isRequired: false, fieldType: 'text' },
        { id: 'respondentPhone', label: 'Nomor WhatsApp', isActive: true, isRequired: false, fieldType: 'tel' },
        {
          id: 'gender', label: 'Jenis Kelamin', isActive: true, isRequired: false, fieldType: 'select',
          options: ['Laki-laki', 'Perempuan']
        },
        {
          id: 'education', label: 'Pendidikan Terakhir', isActive: true, isRequired: false, fieldType: 'select',
          options: ['SD/Sederajat', 'SMP/Sederajat', 'SMA/SMK/Sederajat', 'D1/D2/D3', 'S1/D4', 'S2', 'S3']
        },
        {
          id: 'occupation', label: 'Pekerjaan', isActive: true, isRequired: false, fieldType: 'select',
          options: ['PNS/TNI/Polri', 'Pegawai Swasta', 'Wiraswasta/Pengusaha', 'Pelajar/Mahasiswa', 'Petani/Nelayan', 'Ibu Rumah Tangga', 'Pensiunan', 'Lainnya']
        }
      ]
    };
  }
}
