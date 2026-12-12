import type { GeoJsonGeometry, SimasetAssetRecord, SimasetProximityAlert } from '@/domain/simaset';
import type { CommandCenterIncidentRecord } from '@/lib/commandCenterAnalytics';
import { UPT_KECAMATAN_LIST } from '@/constants/uptCatalog';

const EARTH_RADIUS_M = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

function lineLengthMeters(coords: [number, number][]): number {
  let total = 0;
  for (let i = 1; i < coords.length; i += 1) {
    const [lng1, lat1] = coords[i - 1];
    const [lng2, lat2] = coords[i];
    if (
      Number.isFinite(lat1) &&
      Number.isFinite(lng1) &&
      Number.isFinite(lat2) &&
      Number.isFinite(lng2)
    ) {
      total += haversineDistanceMeters(lat1, lng1, lat2, lng2);
    }
  }
  return total;
}

function ringAreaSqMeters(ring: [number, number][]): number {
  if (ring.length < 3) return 0;
  let sum = 0;
  const meanLat = ring.reduce((acc, pt) => acc + pt[1], 0) / ring.length;
  const cosLat = Math.cos(toRad(meanLat));
  const metersPerDegLat = 111132.92;
  const metersPerDegLng = 111412.84 * cosLat;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1Deg, y1Deg] = ring[i];
    const [x2Deg, y2Deg] = ring[(i + 1) % ring.length];
    const x1 = x1Deg * metersPerDegLng;
    const y1 = y1Deg * metersPerDegLat;
    const x2 = x2Deg * metersPerDegLng;
    const y2 = y2Deg * metersPerDegLat;
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

function asCoordPair(pt: unknown): [number, number] | null {
  if (!Array.isArray(pt) || pt.length < 2) return null;
  const lng = Number(pt[0]);
  const lat = Number(pt[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return [lng, lat];
}

function asCoordList(arr: unknown): [number, number][] {
  if (!Array.isArray(arr)) return [];
  return arr.map(asCoordPair).filter((p): p is [number, number] => p !== null);
}

export function validateGeometry(geometry: GeoJsonGeometry): {
  valid: boolean;
  geometry?: GeoJsonGeometry;
  error?: string;
} {
  if (!geometry || !geometry.type) {
    return { valid: false, error: 'Geometri tidak valid.' };
  }
  const t = geometry.type;
  if (t === 'Point') {
    const pt = asCoordPair(geometry.coordinates);
    if (!pt) return { valid: false, error: 'Koordinat Point harus [lng, lat].' };
    return { valid: true, geometry: { type: 'Point', coordinates: pt } };
  }
  if (t === 'LineString') {
    const pts = asCoordList(geometry.coordinates);
    if (pts.length < 2) return { valid: false, error: 'LineString minimal memiliki 2 titik.' };
    return { valid: true, geometry: { type: 'LineString', coordinates: pts } };
  }
  if (t === 'MultiLineString') {
    const lines = Array.isArray(geometry.coordinates)
      ? geometry.coordinates.map(asCoordList).filter((l) => l.length >= 2)
      : [];
    if (lines.length === 0) return { valid: false, error: 'MultiLineString minimal 1 garis valid.' };
    return { valid: true, geometry: { type: 'MultiLineString', coordinates: lines } };
  }
  if (t === 'Polygon') {
    const rings = Array.isArray(geometry.coordinates)
      ? geometry.coordinates.map(asCoordList).filter((r) => r.length >= 3)
      : [];
    if (rings.length === 0) return { valid: false, error: 'Polygon minimal memiliki 3 titik.' };
    const closed = rings.map((r) => {
      const first = r[0];
      const last = r[r.length - 1];
      return first[0] === last[0] && first[1] === last[1] ? r : [...r, first];
    });
    return { valid: true, geometry: { type: 'Polygon', coordinates: closed } };
  }
  if (t === 'MultiPolygon') {
    const polys = Array.isArray(geometry.coordinates)
      ? geometry.coordinates
          .map((p) => (Array.isArray(p) ? p.map(asCoordList).filter((r) => r.length >= 3) : []))
          .filter((p) => p.length > 0)
      : [];
    if (polys.length === 0) return { valid: false, error: 'MultiPolygon minimal memiliki 1 poligon.' };
    return { valid: true, geometry: { type: 'MultiPolygon', coordinates: polys } };
  }
  return { valid: false, error: `Tipe geometri ${t} tidak didukung.` };
}

export function computeGeometryMetrics(geometry: GeoJsonGeometry): {
  length_m: number;
  area_m2: number;
} {
  if (!geometry) return { length_m: 0, area_m2: 0 };
  if (geometry.type === 'LineString') {
    const pts = asCoordList(geometry.coordinates);
    return { length_m: Number(lineLengthMeters(pts).toFixed(2)), area_m2: 0 };
  }
  if (geometry.type === 'MultiLineString' && Array.isArray(geometry.coordinates)) {
    let total = 0;
    for (const line of geometry.coordinates) {
      total += lineLengthMeters(asCoordList(line));
    }
    return { length_m: Number(total.toFixed(2)), area_m2: 0 };
  }
  if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates)) {
    const rings = geometry.coordinates.map(asCoordList);
    const outer = rings[0] || [];
    return { length_m: 0, area_m2: Number(ringAreaSqMeters(outer).toFixed(2)) };
  }
  if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    let area = 0;
    for (const poly of geometry.coordinates) {
      if (Array.isArray(poly) && poly.length > 0) {
        area += ringAreaSqMeters(asCoordList(poly[0]));
      }
    }
    return { length_m: 0, area_m2: Number(area.toFixed(2)) };
  }
  return { length_m: 0, area_m2: 0 };
}

export function computeGeometryCentroid(geometry: GeoJsonGeometry): {
  latitude: number;
  longitude: number;
} {
  const pts: [number, number][] = [];
  const collect = (node: unknown) => {
    const pair = asCoordPair(node);
    if (pair) {
      pts.push(pair);
      return;
    }
    if (Array.isArray(node)) {
      for (const child of node) collect(child);
    }
  };
  collect(geometry?.coordinates);
  if (pts.length === 0) return { latitude: -7.214, longitude: 107.906 };
  const sumLng = pts.reduce((acc, p) => acc + p[0], 0);
  const sumLat = pts.reduce((acc, p) => acc + p[1], 0);
  return {
    latitude: Number((sumLat / pts.length).toFixed(6)),
    longitude: Number((sumLng / pts.length).toFixed(6)),
  };
}

export function buildGeoJsonFeatureCollection(assets: ReadonlyArray<SimasetAssetRecord>) {
  return {
    type: 'FeatureCollection' as const,
    features: assets.map((a) => ({
      type: 'Feature' as const,
      geometry: a.geojson,
      properties: {
        id: a.id,
        asset_code: a.asset_code,
        name: a.name,
        asset_group: a.asset_group,
        asset_type: a.asset_type,
        condition: a.condition,
        district: a.district,
      },
    })),
  };
}

export function parseKmlToGeoJsonFeatures(
  kmlText: string
): Array<{ name: string; geometry: GeoJsonGeometry }> {
  const results: Array<{ name: string; geometry: GeoJsonGeometry }> = [];
  const placemarkRegex = /<Placemark[^>]*>([\s\S]*?)<\/Placemark>/gi;
  let match: RegExpExecArray | null;
  while ((match = placemarkRegex.exec(kmlText)) !== null) {
    const block = match[1];
    const nameMatch = /<name[^>]*>([\s\S]*?)<\/name>/i.exec(block);
    const name = nameMatch ? nameMatch[1].trim() : 'Placemark';
    const coordsMatch = /<coordinates[^>]*>([\s\S]*?)<\/coordinates>/i.exec(block);
    if (!coordsMatch) continue;
    const rawCoords = coordsMatch[1]
      .trim()
      .split(/\s+/)
      .map((token) => {
        const [lngStr, latStr] = token.split(',');
        const lng = Number(lngStr);
        const lat = Number(latStr);
        return Number.isFinite(lng) && Number.isFinite(lat) ? ([lng, lat] as [number, number]) : null;
      })
      .filter((p): p is [number, number] => p !== null);
    if (rawCoords.length === 0) continue;

    if (/<Polygon/i.test(block) && rawCoords.length >= 3) {
      results.push({ name, geometry: { type: 'Polygon', coordinates: [rawCoords] } });
    } else if (/<LineString/i.test(block) && rawCoords.length >= 2) {
      results.push({ name, geometry: { type: 'LineString', coordinates: rawCoords } });
    } else {
      results.push({ name, geometry: { type: 'Point', coordinates: rawCoords[0] } });
    }
  }
  return results;
}

export function analyzeAssetIncidentProximity(
  assets: ReadonlyArray<SimasetAssetRecord>,
  incidents: ReadonlyArray<CommandCenterIncidentRecord>,
  maxDistanceMeters = 500
): SimasetProximityAlert[] {
  const alerts: SimasetProximityAlert[] = [];
  for (const inc of incidents) {
    if (typeof inc.latitude !== 'number' || typeof inc.longitude !== 'number') continue;
    for (const asset of assets) {
      if (asset.deleted_at) continue;
      if (!Number.isFinite(asset.latitude) || !Number.isFinite(asset.longitude)) continue;
      const dist = haversineDistanceMeters(
        inc.latitude,
        inc.longitude,
        asset.latitude,
        asset.longitude
      );
      if (dist <= maxDistanceMeters) {
        alerts.push({
          incident_id: inc.id,
          asset_id: asset.id,
          ticket_number: inc.ticket_number,
          asset_code: asset.asset_code,
          asset_name: asset.name,
          incident_title: inc.title,
          distance_m: Math.round(dist),
        });
      }
    }
  }
  return alerts.sort((a, b) => a.distance_m - b.distance_m);
}

export function getGarutDistrictBoundaryZones(): Array<{
  uptId: string;
  kecamatan: string;
  polygon: [number, number][];
}> {
  return UPT_KECAMATAN_LIST.slice(0, 12).map((u, idx) => {
    const row = Math.floor(idx / 4);
    const col = idx % 4;
    const baseLat = -7.12 - row * 0.08;
    const baseLng = 107.82 + col * 0.08;
    return {
      uptId: u.uptId,
      kecamatan: u.kecamatan,
      polygon: [
        [baseLat, baseLng],
        [baseLat, baseLng + 0.06],
        [baseLat - 0.06, baseLng + 0.06],
        [baseLat - 0.06, baseLng],
      ],
    };
  });
}
