import { NextRequest, NextResponse } from 'next/server';
import {
  getCommandCenterActor,
  readCommandCenterOverview,
} from '@/lib/commandCenterServer';
import { readSimasetLocalStore } from '@/lib/simasetServer';
import { readPerformanceBudgetStore } from '@/lib/performanceBudgetServer';
import {
  detectScopedAnomalies,
  filterDatasetByActorScope,
  type PuriAiMode,
} from '@/lib/puriAiRbac';
import { executePuriAiTask } from '@/lib/puriAiServer';

export const dynamic = 'force-dynamic';

export async function GET() {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const [simasetStore, overview, budgetStore] = await Promise.all([
      readSimasetLocalStore(),
      readCommandCenterOverview(actor),
      readPerformanceBudgetStore(),
    ]);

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

    const anomalies = detectScopedAnomalies(scoped);

    return NextResponse.json(
      {
        success: true,
        data: {
          scope: scoped.scope,
          metrics: {
            assetsCount: scoped.assets.length,
            criticalAssetsCount: scoped.assets.filter(
              (a) => a.condition === 'CRITICAL' || a.condition === 'HEAVY'
            ).length,
            incidentsCount: scoped.incidents.length,
            activeIncidentsCount: scoped.incidents.filter(
              (i) => i.status !== 'SELESAI' && i.status !== 'DITOLAK'
            ).length,
            packagesCount: scoped.packages.length,
            delayedPackagesCount: scoped.packages.filter(
              (p) => p.realized_physical_pct - p.target_physical_pct <= -5
            ).length,
            plansCount: scoped.plans.length,
          },
          anomalies: anomalies.slice(0, 10),
        },
      },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  } catch (err) {
    console.error('[puri-ai] GET error:', err);
    return NextResponse.json(
      { success: false, error: 'Gagal memuat status PURI AI.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const mode = (String(body.mode || 'sop_qa').toLowerCase() as PuriAiMode);
    const query = String(body.query || body.prompt || '').trim();

    if (!query) {
      return NextResponse.json(
        { success: false, error: 'Pertanyaan atau instruksi wajib diisi.' },
        { status: 400 }
      );
    }

    const result = await executePuriAiTask({
      actor,
      mode,
      query,
    });

    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    console.error('[puri-ai] POST error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Gagal memproses tugas PURI AI.',
      },
      { status: 500 }
    );
  }
}
