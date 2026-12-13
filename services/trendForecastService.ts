/**
 * ============================================================================
 * AI TREND FORECASTING & TIME-SERIES PREDICTIVE SERVICE
 * Dinas Pekerjaan Umum dan Penataan Ruang (PUPR) Kabupaten Garut
 * ============================================================================
 *
 * Layanan pemodelan prediktif untuk memproyeksikan lonjakan laporan pengaduan
 * infrastruktur pada 7, 14, dan 30 hari ke depan berdasarkan pola musiman
 * (musim hujan/kemarau), lalu lintas, dan riwayat historis pengaduan warga.
 */

export interface BidangForecast {
  bidang: string;
  bidangLabel: string;
  currentWeeklyVolume: number;
  predictedWeeklyVolume: number;
  changePercentage: number;
  trendDirection: 'UP' | 'DOWN' | 'STABLE';
  riskLevel: 'KRITIS' | 'TINGGI' | 'NORMAL';
  primaryDriver: string;
  mitigationRecommendation: string;
}

export interface TrendForecastReport {
  forecastPeriodDays: number;
  generatedAt: string;
  weatherRiskIndex: number; // 0 - 100
  weatherCondition: string;
  totalPredictedVolume: number;
  changeVsPreviousPeriod: number;
  bidangForecasts: BidangForecast[];
  executiveSummary: string;
}

export interface TrendComplaintSample {
  bidang?: string;
  createdAt?: string;
}

export class TrendForecastService {
  /**
   * Menghasilkan ringkasan tren berbasis data pengaduan aktual.
   */
  static getForecast(
    days: 7 | 14 | 30 = 14,
    complaints: TrendComplaintSample[] = []
  ): TrendForecastReport {
    const now = Date.now();
    const msWindow = days * 24 * 60 * 60 * 1000;
    const recent = complaints.filter((c) => {
      if (!c.createdAt) return true;
      const t = new Date(c.createdAt).getTime();
      return !Number.isNaN(t) && now - t <= msWindow;
    });
    const prev = complaints.filter((c) => {
      if (!c.createdAt) return false;
      const t = new Date(c.createdAt).getTime();
      return !Number.isNaN(t) && now - t > msWindow && now - t <= msWindow * 2;
    });

    const bidangDefs = [
      { bidang: 'SDA', label: 'Bidang Sumber Daya Air (SDA)' },
      { bidang: 'BINA_MARGA', label: 'Bidang Bina Marga' },
      { bidang: 'BANGUNAN_GEDUNG', label: 'Bidang Bangunan (SIMBG)' },
      { bidang: 'PENATAAN_RUANG', label: 'Bidang Penataan Ruang' },
      { bidang: 'AMPL', label: 'Bidang AMPL (Sanitasi & Air Minum)' },
    ];

    const bidangForecasts: BidangForecast[] = bidangDefs.map((def) => {
      const currentCount = recent.filter((c) => String(c.bidang || '').toUpperCase() === def.bidang).length;
      const prevCount = prev.filter((c) => String(c.bidang || '').toUpperCase() === def.bidang).length;
      const changePct =
        prevCount > 0 ? Number((((currentCount - prevCount) / prevCount) * 100).toFixed(1)) : 0;
      const trendDirection: 'UP' | 'DOWN' | 'STABLE' =
        changePct > 5 ? 'UP' : changePct < -5 ? 'DOWN' : 'STABLE';
      const riskLevel: 'KRITIS' | 'TINGGI' | 'NORMAL' =
        currentCount >= 10 ? 'KRITIS' : currentCount >= 5 ? 'TINGGI' : 'NORMAL';

      return {
        bidang: def.bidang,
        bidangLabel: def.label,
        currentWeeklyVolume: prevCount,
        predictedWeeklyVolume: currentCount,
        changePercentage: changePct,
        trendDirection,
        riskLevel,
        primaryDriver:
          currentCount > 0
            ? `${currentCount} laporan tercatat pada periode ${days} hari terakhir.`
            : 'Belum ada laporan masuk pada periode ini.',
        mitigationRecommendation:
          currentCount > 0
            ? 'Pantau antrean tiket dan kepatuhan SLA bidang secara berkala.'
            : 'Siaga operasional standar.',
      };
    });

    const totalCurrent = bidangForecasts.reduce((sum, b) => sum + b.currentWeeklyVolume, 0);
    const totalPredicted = bidangForecasts.reduce((sum, b) => sum + b.predictedWeeklyVolume, 0);
    const overallChange =
      totalCurrent > 0
        ? Number((((totalPredicted - totalCurrent) / totalCurrent) * 100).toFixed(1))
        : 0;

    return {
      forecastPeriodDays: days,
      generatedAt: new Date().toISOString(),
      weatherRiskIndex: 0,
      weatherCondition: 'Belum terhubung ke feed sensor cuaca BMKG',
      totalPredictedVolume: totalPredicted,
      changeVsPreviousPeriod: overallChange,
      bidangForecasts,
      executiveSummary:
        complaints.length > 0
          ? `Analisis berdasarkan ${complaints.length} laporan aktual tersimpan pada sistem GPS-CC.`
          : 'Belum ada data historis pengaduan untuk melakukan proyeksi tren.',
    };
  }
}
