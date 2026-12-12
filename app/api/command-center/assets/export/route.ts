import { NextRequest, NextResponse } from 'next/server';
import type { AssetCondition, AssetGroup } from '@/domain/simaset';
import { getCommandCenterActor } from '@/lib/commandCenterServer';
import { filterSimasetAssets } from '@/lib/simasetCore';
import { buildGeoJsonFeatureCollection } from '@/lib/simasetGeo';
import { readSimasetOverview } from '@/lib/simasetServer';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const sp = request.nextUrl.searchParams;
  const overview = await readSimasetOverview(actor);

  const filtered = filterSimasetAssets(overview.assets, {
    group: (sp.get('group') as AssetGroup | 'ALL') || 'ALL',
    district: sp.get('district') || 'ALL',
    condition: (sp.get('condition') as AssetCondition | 'ALL') || 'ALL',
    bidang: sp.get('bidang') || 'ALL',
    query: sp.get('q') || '',
  });

  const collection = buildGeoJsonFeatureCollection(filtered);
  return new NextResponse(JSON.stringify(collection, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/geo+json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="simaset-pupr-garut.geojson"',
      'Cache-Control': 'private, no-store',
    },
  });
}
