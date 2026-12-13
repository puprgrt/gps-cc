import { NextRequest, NextResponse } from 'next/server';
import { getSimasetAssetDetail, readSimasetLocalStore } from '@/lib/simasetServer';
import { buildPermanentAssetDossier } from '@/lib/simasetLifecycle';
import { readPerformanceBudgetStore } from '@/lib/performanceBudgetServer';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const decoded = decodeURIComponent(code || '').trim();
  if (!decoded) {
    return NextResponse.json({ success: false, error: 'Kode aset tidak valid.' }, { status: 400 });
  }

  const detail = await getSimasetAssetDetail(decoded);
  if (!detail) {
    return NextResponse.json(
      { success: false, error: 'Aset infrastruktur tidak ditemukan.' },
      { status: 404 }
    );
  }

  const asset = detail.asset;
  const store = readSimasetLocalStore();
  const waReports = store.wa_reports.filter((w) => w.matched_asset_id === asset.id);
  const dossier = buildPermanentAssetDossier({
    asset,
    inspections: detail.inspections.filter((i) => i.validation_status === 'VALIDATED'),
    documents: detail.documents,
    maintenance: detail.maintenance,
    waReports,
  });

  const budgetStore = readPerformanceBudgetStore();
  const publicPackages = budgetStore.packages.filter(
    (pkg) =>
      (pkg.asset_id === asset.id || pkg.asset_code === asset.asset_code) &&
      pkg.is_public_publishable !== false
  ).map((pkg) => ({
    package_code: pkg.package_code,
    package_name: pkg.package_name,
    status: pkg.status,
    realized_physical_pct: pkg.realized_physical_pct,
    target_physical_pct: pkg.target_physical_pct,
    start_date: pkg.start_date,
    end_date: pkg.end_date,
  }));

  return NextResponse.json(
    {
      success: true,
      data: {
        asset: {
          id: asset.id,
          permanent_id: asset.permanent_id || asset.id,
          asset_code: asset.asset_code,
          name: asset.name,
          asset_group: asset.asset_group,
          subgroup: asset.subgroup,
          asset_type_label: asset.asset_type_label || asset.asset_type,
          description: asset.description,
          bidang: asset.bidang,
          district: asset.district,
          village: asset.village,
          address: asset.address,
          latitude: asset.latitude,
          longitude: asset.longitude,
          geometry_type: asset.geometry_type,
          length_m: asset.length_m,
          area_m2: asset.area_m2,
          condition: asset.condition,
          operational_status: asset.operational_status,
          built_year: asset.built_year,
          program_code: asset.program_code,
          program_name: asset.program_name,
          budget_year: asset.budget_year,
          budget_pagu_rupiah: asset.budget_pagu_rupiah,
          is_public_publishable: asset.is_public_publishable !== false,
          last_inspected_at: asset.last_inspected_at,
          updated_at: asset.updated_at,
        },
        dossier: {
          permanentId: dossier.permanentId,
          assetCode: dossier.assetCode,
          damage: dossier.damage,
          schedule: dossier.schedule,
          yearlyHistory: dossier.yearlyHistory,
          beforeAfterPairs: dossier.beforeAfterPairs.map((pair) => ({
            key: pair.key,
            title: pair.title,
            beforeUrl: pair.beforeUrl,
            afterUrl: pair.afterUrl,
            completedAt: pair.completedAt,
          })),
          totalBudgetCommitted: dossier.totalBudgetCommitted,
        },
        maintenanceSummary: detail.maintenance.map((m) => ({
          id: m.id,
          title: m.title,
          maintenance_type: m.maintenance_type || 'BERKALA',
          status: m.status,
          program_name: m.program_name || null,
          budget_rupiah: m.budget_rupiah || 0,
          scheduled_at: m.scheduled_at || m.created_at,
          completed_at: m.completed_at || null,
        })),
        workPackages: publicPackages,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
