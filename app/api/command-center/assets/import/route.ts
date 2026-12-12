import { NextRequest, NextResponse } from 'next/server';
import { canManageCommandCenter, getCommandCenterActor } from '@/lib/commandCenterServer';
import type { GeoJsonGeometry } from '@/domain/simaset';
import { parseKmlToGeoJsonFeatures } from '@/lib/simasetGeo';
import {
  importSimasetSpatialFeatures,
  type ImportedSpatialFeatureInput,
} from '@/lib/simasetServer';

export const dynamic = 'force-dynamic';

function canEditSimaset(role: string): boolean {
  return canManageCommandCenter(role) || role === 'bidang' || role === 'upt';
}

function extractFeaturesFromGeoJsonObject(raw: unknown): ImportedSpatialFeatureInput[] {
  if (!raw || typeof raw !== 'object') return [];
  const obj = raw as Record<string, unknown>;

  if (obj.type === 'FeatureCollection' && Array.isArray(obj.features)) {
    const items: ImportedSpatialFeatureInput[] = [];
    for (const f of obj.features) {
      if (!f || typeof f !== 'object') continue;
      const feat = f as Record<string, unknown>;
      if (!feat.geometry || typeof feat.geometry !== 'object') continue;
      items.push({
        geometry: feat.geometry as GeoJsonGeometry,
        properties:
          feat.properties && typeof feat.properties === 'object'
            ? (feat.properties as Record<string, unknown>)
            : {},
      });
    }
    return items;
  }

  if (obj.type === 'Feature' && obj.geometry && typeof obj.geometry === 'object') {
    return [
      {
        geometry: obj.geometry as GeoJsonGeometry,
        properties:
          obj.properties && typeof obj.properties === 'object'
            ? (obj.properties as Record<string, unknown>)
            : {},
      },
    ];
  }

  if (typeof obj.type === 'string' && obj.coordinates !== undefined) {
    return [{ geometry: obj as unknown as GeoJsonGeometry, properties: {} }];
  }

  if (Array.isArray(raw)) {
    return raw.flatMap((entry) => extractFeaturesFromGeoJsonObject(entry));
  }

  return [];
}

export async function POST(request: NextRequest) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  if (!canEditSimaset(actor.role)) {
    return NextResponse.json(
      { success: false, error: 'Role tidak memiliki izin mengimpor data spasial SIMASET.' },
      { status: 403 }
    );
  }

  try {
    const contentType = request.headers.get('content-type') || '';
    let features: ImportedSpatialFeatureInput[] = [];
    let defaultAssetType = '';
    let defaultDistrict = '';
    let defaultCondition = 'GOOD';
    let sourceLabel = 'SPATIAL_IMPORT';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file') as File | null;
      defaultAssetType = String(formData.get('asset_type') || '').trim();
      defaultDistrict = String(formData.get('district') || '').trim();
      defaultCondition = String(formData.get('condition') || 'GOOD').trim();
      const featuresJson = formData.get('features') as string | null;

      if (featuresJson) {
        features = JSON.parse(featuresJson) as ImportedSpatialFeatureInput[];
      } else if (file) {
        if (file.size > 25 * 1024 * 1024) {
          return NextResponse.json(
            { success: false, error: 'Ukuran file maksimal 25 MB.' },
            { status: 400 }
          );
        }
        const fileName = file.name.toLowerCase();
        sourceLabel = `IMPORT_${fileName.split('.').pop()?.toUpperCase() || 'GEO'}`;

        if (fileName.endsWith('.geojson') || fileName.endsWith('.json')) {
          const text = await file.text();
          features = extractFeaturesFromGeoJsonObject(JSON.parse(text));
        } else if (fileName.endsWith('.kml')) {
          const text = await file.text();
          features = parseKmlToGeoJsonFeatures(text).map((f) => ({
            name: f.name,
            geometry: f.geometry,
            properties: { name: f.name },
          }));
        } else if (fileName.endsWith('.zip')) {
          const buf = await file.arrayBuffer();
          const shpModule = (await import('shpjs')) as unknown as {
            default: (data: ArrayBuffer) => Promise<unknown>;
          };
          const parsedShp = await shpModule.default(buf);
          features = extractFeaturesFromGeoJsonObject(parsedShp);
        } else {
          return NextResponse.json(
            {
              success: false,
              error: 'Format file harus .geojson, .json, .kml, atau Shapefile (.zip).',
            },
            { status: 400 }
          );
        }
      }
    } else {
      const body = (await request.json()) as {
        features?: ImportedSpatialFeatureInput[];
        geojson?: unknown;
        asset_type?: string;
        district?: string;
        condition?: string;
        source?: string;
      };
      defaultAssetType = String(body.asset_type || '').trim();
      defaultDistrict = String(body.district || '').trim();
      defaultCondition = String(body.condition || 'GOOD').trim();
      sourceLabel = String(body.source || 'SPATIAL_IMPORT').trim();
      if (Array.isArray(body.features)) {
        features = body.features;
      } else if (body.geojson) {
        features = extractFeaturesFromGeoJsonObject(body.geojson);
      }
    }

    if (features.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Tidak ada fitur geometri valid yang ditemukan dalam file.' },
        { status: 400 }
      );
    }

    if (features.length > 500) {
      return NextResponse.json(
        { success: false, error: 'Maksimal 500 fitur per unggahan agar impor tetap stabil.' },
        { status: 400 }
      );
    }

    const result = await importSimasetSpatialFeatures(
      {
        features,
        defaultAssetType,
        defaultDistrict,
        defaultCondition,
        sourceLabel,
      },
      actor
    );

    if (result.imported.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: result.skipped[0]?.reason || 'Semua fitur gagal divalidasi.',
          skipped: result.skipped,
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        importedCount: result.imported.length,
        skippedCount: result.skipped.length,
        skipped: result.skipped,
        data: result.imported,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[api/command-center/assets/import] POST error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Gagal memproses file spasial.',
      },
      { status: 400 }
    );
  }
}
