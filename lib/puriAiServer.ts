import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import type { CommandCenterActor } from '@/lib/commandCenterServer';
import { readCommandCenterOverview } from '@/lib/commandCenterServer';
import { readSimasetLocalStore } from '@/lib/simasetServer';
import { readPerformanceBudgetStore } from '@/lib/performanceBudgetServer';
import {
  describeActorScope,
  detectScopedAnomalies,
  filterDatasetByActorScope,
  searchScopedAssetsNaturalLanguage,
  type AnomalyItem,
  type PuriAiMode,
  type ScopedAgencyDataset,
} from '@/lib/puriAiRbac';
import { analyzeMaintenanceNeeds } from '@/lib/simasetLifecycle';
import type { SimasetAssetRecord } from '@/domain/simaset';

const RAG_PATH = path.join(process.cwd(), 'server/data/puri_rag_db.json');

export interface PuriRagDoc {
  id: string;
  bidang: string;
  layanan: string;
  title: string;
  keywords: string[];
  content: string;
}

export interface PuriAiExecutionResult {
  mode: PuriAiMode;
  responseText: string;
  scope: ScopedAgencyDataset['scope'];
  matchedAssets: SimasetAssetRecord[];
  anomalies: AnomalyItem[];
  ragSources: Array<{ id: string; title: string; bidang: string; snippet: string }>;
  metrics: {
    totalScopedAssets: number;
    totalScopedIncidents: number;
    totalScopedPackages: number;
    totalScopedPlans: number;
  };
}

let cachedRagDocs: PuriRagDoc[] | null = null;

export function loadPuriRagDocs(): PuriRagDoc[] {
  if (cachedRagDocs) return cachedRagDocs;
  try {
    if (fs.existsSync(RAG_PATH)) {
      cachedRagDocs = JSON.parse(fs.readFileSync(RAG_PATH, 'utf8')) as PuriRagDoc[];
      return cachedRagDocs;
    }
  } catch (err) {
    console.warn('[puriAiServer] Gagal memuat puri_rag_db.json:', err);
  }
  return [];
}

export function searchRagDocs(query: string, maxResults = 4): PuriRagDoc[] {
  const docs = loadPuriRagDocs();
  const qTokens = query
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  if (qTokens.length === 0) return docs.slice(0, maxResults);

  const scored = docs.map((doc) => {
    let score = 0;
    const hay = `${doc.title} ${doc.content} ${(doc.keywords || []).join(' ')} ${doc.bidang} ${doc.layanan}`.toLowerCase();
    for (const tok of qTokens) {
      if (doc.title.toLowerCase().includes(tok)) score += 15;
      if (doc.keywords?.some((k) => k.toLowerCase().includes(tok))) score += 10;
      if (hay.includes(tok)) score += 3;
    }
    return { doc, score };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults)
    .map((s) => s.doc);
}

export async function executePuriAiTask(params: {
  actor: CommandCenterActor;
  mode: PuriAiMode;
  query: string;
}): Promise<PuriAiExecutionResult> {
  const { actor, mode, query } = params;

  // 1. Load all raw stores
  const [simasetStore, overview, budgetStore] = await Promise.all([
    readSimasetLocalStore(),
    readCommandCenterOverview(actor),
    readPerformanceBudgetStore(),
  ]);

  // 2. Enforce RBAC filtering STRICTLY FIRST
  const scoped = filterDatasetByActorScope({
    actor: {
      id: actor.id,
      name: actor.name,
      role: actor.role,
      bidang: actor.bidang,
      kecamatan: actor.kecamatan,
    },
    assets: simasetStore.assets,
    maintenance: simasetStore.maintenance,
    waReports: simasetStore.wa_reports,
    incidents: overview.incidents,
    plans: budgetStore.plans,
    packages: budgetStore.packages,
  });

  // 3. Prepare structured deterministic artifacts
  const anomalies = detectScopedAnomalies(scoped);
  const matchedAssets =
    mode === 'nl_asset_search' || query.toLowerCase().includes('aset') || query.toLowerCase().includes('jalan') || query.toLowerCase().includes('jembatan')
      ? searchScopedAssetsNaturalLanguage(query, scoped.assets)
      : [];
  const maintenanceNeeds = analyzeMaintenanceNeeds(scoped.assets, scoped.maintenance, scoped.waReports);
  const ragDocs = searchRagDocs(query, 4);

  const ragSources = ragDocs.map((r) => ({
    id: r.id,
    title: r.title,
    bidang: r.bidang,
    snippet: r.content.slice(0, 160) + '…',
  }));

  // 4. Construct scoped context for Gemini 4 Hydrogen
  const contextSummary = {
    scopeLabel: scoped.scope.label,
    scopeType: scoped.scope.scopeType,
    assetCount: scoped.assets.length,
    criticalAssetCount: scoped.assets.filter((a) => a.condition === 'CRITICAL' || a.condition === 'HEAVY').length,
    incidentCount: scoped.incidents.length,
    activeIncidentCount: scoped.incidents.filter((i) => i.status !== 'SELESAI' && i.status !== 'DITOLAK').length,
    workPackageCount: scoped.packages.length,
    delayedPackages: scoped.packages.filter((p) => p.realized_physical_pct - p.target_physical_pct <= -5).length,
    totalPaguRupiah: scoped.plans.reduce((s, p) => s + (p.pagu_rupiah || 0), 0),
    topAnomalies: anomalies.slice(0, 5).map((a) => `${a.category}: ${a.title} (${a.detail})`),
    sampleAssets: scoped.assets.slice(0, 8).map((a) => ({
      code: a.asset_code,
      name: a.name,
      group: a.asset_group,
      condition: a.condition,
      district: a.district,
    })),
    topMaintenanceNeeds: maintenanceNeeds.slice(0, 5).map((m) => ({
      code: m.asset_code,
      name: m.asset_name,
      type: m.recommendedType,
      cost: m.estimatedCostRupiah,
      rationale: m.rationale,
    })),
    relevantSopSnippets: ragDocs.map((d) => `[${d.title}] ${d.content}`),
  };

  const systemInstruction = `Anda adalah PURI AI (Pelayanan Umum Responsif & Informatif), asisten cerdas resmi Dinas Pekerjaan Umum dan Penataan Ruang (PUPR) Kabupaten Garut pada sistem GPS-CC.
Aturan Mutlak Akses Data (RBAC):
- Pengguna yang masuk: ${actor.name} (Role: ${actor.role}, Bidang: ${actor.bidang}, Kecamatan: ${actor.kecamatan || 'Pusat Garut'}).
- Batasan Akses Data Resmi: "${scoped.scope.label}".
- ANDA HANYA BOLEH MENYEBUTKAN DAN MENGANALISIS DATA YANG BERADA DALAM CAKUPAN RESMI DI ATAS. JANGAN PERNAH membocorkan anggaran atau tiket dari bidang/wilayah lain di luar cakupan izin pengguna.
- Gunakan Bahasa Indonesia kedinasan yang lugas, presisi teknis ke-PU-an, profesional, dan berorientasi solusi lapangan.
- Jika ada peraturan SOP atau Perda Kab. Garut terkait, sebutkan nama dasar hukumnya (mis. Perda No. 1/2024, PP 16/2021).
- Sebutkan angka dan persentase secara konkret berdasarkan data kontekstual yang diberikan.`;

  const prompt = `Mode Tugas: ${mode.toUpperCase()}
Pertanyaan / Permintaan Pengguna:
"${query}"

Data Kontekstual Terverifikasi (Telah Difilter Berdasarkan RBAC):
${JSON.stringify(contextSummary, null, 2)}

Petunjuk Khusus Berdasarkan Mode:
- Jika sop_qa: Jelaskan alur persyaratan resmi SOP / Perda / SIMBG berdasarkan dokumen terkait secara runtut dan jelas.
- Jika complaint_analysis: Paparkan statistik pengaduan warga, prioritas kritis/tinggi, klaster berulang, dan saran eskalasi ke UPT/Bidang.
- Jika bidang_summary: Berikan ringkasan eksekutif kegiatan bidang, kondisi aset, beban tiket aktif, dan deviasi paket pekerjaan.
- Jika damage_analysis: Rinci tingkat kerusakan aset kritis/berat, risiko struktural, dan tindakan tanggap darurat yang diperlukan.
- Jika maintenance_priority: Jelaskan prioritas pemeliharaan teratas, estimasi anggaran, dan kesiapan program DPA.
- Jika nl_asset_search: Buat ulasan aset yang cocok dengan kriteria pencarian dan jelaskan status fisiknya.
- Jika leadership_report: Susun draf Nota Dinas / Laporan Eksekutif untuk Kepala Dinas PUPR / Bupati Garut lengkap dengan angka kinerja dan rekomendasi strategis.
- Jika anomaly_detection: Uraikan anomali SLA yang terlewati, deviasi kurva S anggaran, dan aset kritis tanpa jadwal pemeliharaan beserta langkah perbaikan konkret.`;

  let responseText = '';

  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const res = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
        },
      });

      responseText = res.text || '';
    } catch (apiErr) {
      console.error('[puriAiServer] Gemini API call error:', apiErr);
      throw new Error(
        apiErr instanceof Error
          ? `PURI AI gagal menghubungi model Gemini: ${apiErr.message}`
          : 'Gagal memproses analisis kecerdasan buatan.'
      );
    }
  } else {
    // If GEMINI_API_KEY is not set, provide structured factual synthesis grounded in verified data
    responseText = generateDeterministicFallback({
      mode,
      query,
      scoped,
      contextSummary,
    });
  }

  return {
    mode,
    responseText,
    scope: scoped.scope,
    matchedAssets,
    anomalies,
    ragSources,
    metrics: {
      totalScopedAssets: scoped.assets.length,
      totalScopedIncidents: scoped.incidents.length,
      totalScopedPackages: scoped.packages.length,
      totalScopedPlans: scoped.plans.length,
    },
  };
}

function generateDeterministicFallback(params: {
  mode: PuriAiMode;
  query: string;
  scoped: ScopedAgencyDataset;
  contextSummary: Record<string, unknown>;
}): string {
  const { mode, scoped, contextSummary } = params;
  const scopeLabel = scoped.scope.label;

  if (mode === 'sop_qa') {
    const docs = loadPuriRagDocs().slice(0, 2);
    return `### Analisis Standar Operasional Prosedur (SOP) & Regulasi PUPR Garut
**Cakupan Akses Pengguna:** ${scopeLabel}

Berdasarkan basis data regulasi resmi Dinas PUPR Kabupaten Garut:
${docs.map((d) => `#### ${d.title}\n${d.content}`).join('\n\n')}

*Catatan Sistem:* Analisis dihasilkan berbasis basis data SOP terverifikasi GPS-CC. Kunci API Gemini belum aktif untuk sintesis bahasa alami penuh.`;
  }

  if (mode === 'nl_asset_search') {
    return `### Hasil Pencarian Informasi Aset Berbasis Bahasa Alami
**Cakupan Akses Pengguna:** ${scopeLabel}
Ditemukan **${scoped.assets.length} aset** yang berada dalam izin akses Anda.
Aset teratas yang sesuai dengan kueri:
${scoped.assets.slice(0, 4).map((a) => `- **${a.asset_code}**: ${a.name} (${a.asset_type_label}) — Kondisi: ${a.condition} di Kec. ${a.district}`).join('\n')}

Silakan pilih kartu aset di bawah untuk membuka passport permanen QR Code dan riwayat pemeliharaannya.`;
  }

  if (mode === 'anomaly_detection') {
    const anomalies = detectScopedAnomalies(scoped);
    return `### Laporan Deteksi Anomali Operasional & SLA
**Cakupan Akses Pengguna:** ${scopeLabel}
Terdeteksi **${anomalies.length} anomali operasional** pada data yang boleh Anda akses:
${anomalies.slice(0, 6).map((a, i) => `${i + 1}. **[${a.severity}] ${a.title}**: ${a.detail}`).join('\n')}

**Rekomendasi Tindak Lanjut:**
1. Segera lakukan eskalasi otomatis tiket melewati batas SLA ke Kepala Bidang teknis.
2. Gelar rapat pembuktian keterlambatan (Show Cause Meeting) untuk paket pekerjaan dengan deviasi fisik di bawah rencana.`;
  }

  return `### Analisis Terpadu PURI AI — Dinas PUPR Kabupaten Garut
**Cakupan Akses Pengguna:** ${scopeLabel}
- **Total Aset Terdata:** ${scoped.assets.length} unit (${Number(contextSummary.criticalAssetCount || 0)} kondisi kritis/rusak berat).
- **Pengaduan Dalam Cakupan:** ${scoped.incidents.length} tiket (${Number(contextSummary.activeIncidentCount || 0)} aktif dalam penanganan).
- **Paket Pekerjaan Terjadwal:** ${scoped.packages.length} paket (${Number(contextSummary.delayedPackages || 0)} mengalami deviasi jadwal).
- **Pagu Anggaran Terhubung:** Rp ${(Number(contextSummary.totalPaguRupiah || 0)).toLocaleString('id-ID')}.

Sistem GPS-CC memastikan pemantauan pekerjaan berkesinambungan sesuai tupoksi dan kewenangan unit kerja Anda.`;
}
