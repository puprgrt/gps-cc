import type { SimasetAssetRecord, SimasetWaExtraction, SimasetWaReportRecord } from '@/domain/simaset';
import { normalizeAssetGroup } from '@/lib/simasetCore';
import { haversineDistanceMeters } from '@/lib/simasetGeo';

export function normalizeIndonesianPhone(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function matchAssetForWhatsAppReport(params: {
  assets: ReadonlyArray<SimasetAssetRecord>;
  extraction: Partial<SimasetWaExtraction>;
  rawText: string;
  senderPhone?: string;
  latitude?: number | null;
  longitude?: number | null;
  responsibilities?: ReadonlyArray<unknown>;
  priorReports?: ReadonlyArray<SimasetWaReportRecord>;
}): {
  certainty: 'CERTAIN' | 'AMBIGUOUS' | 'UNMATCHED';
  topTier: string | null;
  matchedAsset: SimasetAssetRecord | null;
  candidates: Array<{ asset_id: string; asset_code: string; name: string; score: number }>;
} {
  const active = params.assets.filter((a) => !a.deleted_at);
  const codeNeedle = String(params.extraction.asset_code || '').trim().toUpperCase();
  const rawUpper = String(params.rawText || '').toUpperCase();

  // Tier 1: Exact asset code match
  for (const a of active) {
    const code = a.asset_code.toUpperCase();
    if ((codeNeedle && code === codeNeedle) || rawUpper.includes(code)) {
      return {
        certainty: 'CERTAIN',
        topTier: 'ASSET_CODE',
        matchedAsset: a,
        candidates: [{ asset_id: a.id, asset_code: a.asset_code, name: a.name, score: 100 }],
      };
    }
  }

  // Tier 2: Coordinate / district / group scoring
  const targetGroup = params.extraction.asset_group
    ? normalizeAssetGroup(String(params.extraction.asset_group))
    : null;
  const distNeedle = String(params.extraction.district || '').trim().toLowerCase();
  const villNeedle = String(params.extraction.village || '').trim().toLowerCase();
  const lat = params.latitude ?? params.extraction.latitude ?? null;
  const lng = params.longitude ?? params.extraction.longitude ?? null;

  const scored = active
    .map((a) => {
      let score = 0;
      if (targetGroup && a.asset_group === targetGroup) score += 30;
      if (distNeedle && String(a.district || '').toLowerCase().includes(distNeedle)) score += 25;
      if (villNeedle && String(a.village || '').toLowerCase().includes(villNeedle)) score += 20;
      if (typeof lat === 'number' && typeof lng === 'number') {
        const d = haversineDistanceMeters(lat, lng, a.latitude, a.longitude);
        if (d <= 250) score += 45;
        else if (d <= 1000) score += 20;
      }
      const rawLower = String(params.rawText || '').toLowerCase();
      if (rawLower.includes(a.name.toLowerCase())) score += 40;
      return { asset: a, score };
    })
    .filter((item) => item.score >= 30)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return { certainty: 'UNMATCHED', topTier: null, matchedAsset: null, candidates: [] };
  }

  const candidates = scored.slice(0, 5).map((s) => ({
    asset_id: s.asset.id,
    asset_code: s.asset.asset_code,
    name: s.asset.name,
    score: s.score,
  }));

  if (scored.length === 1 && scored[0].score >= 70) {
    return {
      certainty: 'CERTAIN',
      topTier: 'SPATIAL_NAME',
      matchedAsset: scored[0].asset,
      candidates,
    };
  }

  return {
    certainty: 'AMBIGUOUS',
    topTier: 'DISTRICT_GROUP',
    matchedAsset: null,
    candidates,
  };
}
