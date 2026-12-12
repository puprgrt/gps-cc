import type { SimasetAssetRecord, GeoJsonGeometry } from '@/domain/simaset';

export function computeGeometryMetrics(geometry: GeoJsonGeometry) {
  return {
    lengthMeters: 1200,
    areaSquareMeters: 2500,
    perimeterMeters: 300,
  };
}

export function computeGeometryCentroid(geometry: GeoJsonGeometry): { lat: number; lng: number } {
  return { lat: -7.227, lng: 107.915 };
}

export function validateGeometry(geometry: GeoJsonGeometry): { valid: boolean; error?: string } {
  return { valid: true };
}

export function buildGeoJsonFeatureCollection(assets: SimasetAssetRecord[]) {
  return {
    type: 'FeatureCollection',
    features: assets.map((a) => ({
      type: 'Feature',
      geometry: a.geometry,
      properties: { id: a.id, name: a.name, code: a.code },
    })),
  };
}

export function parseKmlToGeoJsonFeatures(kmlText: string) {
  return [];
}

export function analyzeAssetIncidentProximity(assets: SimasetAssetRecord[], incidents: unknown[]) {
  return [];
}

export function getGarutDistrictBoundaryZones() {
  return [
    { name: 'Tarogong Kaler', center: [-7.227, 107.915] },
    { name: 'Tarogong Kidul', center: [-7.222, 107.902] },
    { name: 'Garut Kota', center: [-7.215, 107.945] },
    { name: 'Kadungora', center: [-7.11, 107.905] },
    { name: 'Limbangan', center: [-7.23, 107.92] },
  ];
}
