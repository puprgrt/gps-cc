import { GoogleGenAI, Type } from '@google/genai';
import type { SimasetWaExtraction } from '@/domain/simaset';

function createGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey.startsWith('your_')) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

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
  const client = createGeminiClient();

  if (client) {
    try {
      const parts: Array<{ text?: string; inlineData?: { data: string; mimeType: string } }> = [
        {
          text:
            `Ekstrak laporan infrastruktur WhatsApp Dinas PUPR Kab. Garut.\n` +
            `Pengirim: ${params.senderName} (${params.senderPhone})\n` +
            `Pesan: "${params.rawText}"\n` +
            `Koordinat lampiran: lat=${params.latitude ?? 'null'}, lng=${params.longitude ?? 'null'}`,
        },
      ];
      if (params.mediaBase64 && params.mediaMimeType) {
        parts.push({
          inlineData: {
            data: params.mediaBase64,
            mimeType: params.mediaMimeType,
          },
        });
      }

      const response = await client.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              asset_code: { type: Type.STRING, nullable: true },
              asset_group: { type: Type.STRING, nullable: true },
              asset_name: { type: Type.STRING, nullable: true },
              district: { type: Type.STRING, nullable: true },
              village: { type: Type.STRING, nullable: true },
              location_text: { type: Type.STRING, nullable: true },
              condition_claim: { type: Type.STRING },
              damage_description: { type: Type.STRING },
              follow_up_recommendation: { type: Type.STRING, nullable: true },
              urgency: { type: Type.STRING },
            },
            required: ['damage_description', 'condition_claim', 'urgency'],
          },
          temperature: 0.2,
        },
      });

      const parsed = JSON.parse(response.text || '{}') as Partial<SimasetWaExtraction>;
      return {
        extraction: {
          asset_code: parsed.asset_code || (codeMatch ? codeMatch[0].toUpperCase() : null),
          asset_group: parsed.asset_group || null,
          asset_name: parsed.asset_name || null,
          district: parsed.district || null,
          village: parsed.village || null,
          location_text: parsed.location_text || null,
          condition_claim: parsed.condition_claim || 'MODERATE',
          damage_description: parsed.damage_description || (params.rawText || '').slice(0, 280),
          follow_up_recommendation: parsed.follow_up_recommendation || null,
          urgency: parsed.urgency || 'NORMAL',
          latitude: params.latitude ?? null,
          longitude: params.longitude ?? null,
        },
        confidence: 0.93,
        model: 'gemini-4-hydrogen',
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      console.warn('[simasetAiServer] Gemini extraction failed, falling back to parser:', err);
    }
  }

  return {
    extraction: {
      asset_code: codeMatch ? codeMatch[0].toUpperCase() : null,
      damage_description: (params.rawText || '').slice(0, 280),
      condition_claim: 'MODERATE',
      urgency: 'NORMAL',
      latitude: params.latitude ?? null,
      longitude: params.longitude ?? null,
    },
    confidence: 0.72,
    model: 'rule-parser',
    latencyMs: Date.now() - start,
  };
}
