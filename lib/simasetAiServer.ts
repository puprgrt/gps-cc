import type { SimasetWaExtraction } from '@/domain/simaset';

export async function extractWaAssetReportWithGemini(params: {
  rawText: string;
  senderName: string;
  senderPhone: string;
  latitude?: number | null;
  longitude?: number | null;
  mediaBase64?: string | null;
  mediaMimeType?: string | null;
}): Promise<{
  extraction: SimasetWaExtraction;
  confidence: number;
  model: string;
  latencyMs: number;
}> {
  const start = Date.now();
  const codeMatch = /PUPR-GRT-[A-Z]+-\d+-[A-Z0-9]+/i.exec(params.rawText || '');
  return {
    extraction: {
      asset_code: codeMatch ? codeMatch[0].toUpperCase() : null,
      damage_description: (params.rawText || '').slice(0, 280),
      condition_claim: 'MODERATE',
      urgency: 'NORMAL',
      latitude: params.latitude ?? null,
      longitude: params.longitude ?? null,
    },
    confidence: 0.75,
    model: 'local-heuristic-fallback',
    latencyMs: Date.now() - start,
  };
}
