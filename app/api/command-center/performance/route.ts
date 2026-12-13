import { NextRequest, NextResponse } from 'next/server';
import { getCommandCenterActor } from '@/lib/commandCenterServer';
import {
  addContractDocument,
  readPerformanceBudgetStore,
  updateWorkPackageProgress,
  upsertAnnualPlan,
} from '@/lib/performanceBudgetServer';
import {
  analyzePackageDeviations,
  computeBidangBudgetScorecard,
  computeOverallBudgetSummary,
} from '@/lib/performanceBudget';

export const dynamic = 'force-dynamic';

export async function GET() {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const store = readPerformanceBudgetStore();
    const scorecard = computeBidangBudgetScorecard(store.plans, store.packages);
    const overall = computeOverallBudgetSummary(store.plans, store.packages);
    const deviations = analyzePackageDeviations(store.packages);

    return NextResponse.json(
      {
        success: true,
        data: {
          plans: store.plans,
          packages: store.packages,
          sCurve: store.sCurve,
          documents: store.documents,
          scorecard,
          overall,
          deviations,
        },
      },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  } catch (err) {
    console.error('[performance] GET error:', err);
    return NextResponse.json(
      { success: false, error: 'Gagal memuat data kinerja dan anggaran.' },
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
    const action = String(body.action || '').trim().toUpperCase();

    if (action === 'UPSERT_PLAN') {
      const programCode = String(body.program_code || '').trim();
      const programName = String(body.program_name || '').trim();
      const activityName = String(body.activity_name || '').trim();
      if (!programCode || !programName || !activityName) {
        return NextResponse.json(
          { success: false, error: 'Kode program, nama program, dan nama kegiatan wajib diisi.' },
          { status: 400 }
        );
      }
      const plan = await upsertAnnualPlan(
        {
          id: body.id ? String(body.id) : undefined,
          fiscal_year: body.fiscal_year ? Number(body.fiscal_year) : 2026,
          program_code: programCode,
          program_name: programName,
          activity_name: activityName,
          bidang: String(body.bidang || 'BINA_MARGA'),
          upt_code: body.upt_code ? String(body.upt_code).trim() : null,
          pagu_rupiah: Number(body.pagu_rupiah || 0),
          target_physical_pct: Number(body.target_physical_pct || 0),
          realized_physical_pct: Number(body.realized_physical_pct || 0),
          realized_financial_rupiah: Number(body.realized_financial_rupiah || 0),
        },
        actor
      );
      return NextResponse.json({ success: true, data: plan }, { status: 201 });
    }

    if (action === 'UPDATE_PACKAGE_PROGRESS') {
      const packageId = String(body.package_id || '').trim();
      if (!packageId) {
        return NextResponse.json({ success: false, error: 'ID paket wajib diisi.' }, { status: 400 });
      }
      const updated = await updateWorkPackageProgress(
        {
          package_id: packageId,
          target_physical_pct: body.target_physical_pct !== undefined ? Number(body.target_physical_pct) : undefined,
          realized_physical_pct: Number(body.realized_physical_pct ?? 0),
          paid_financial_rupiah: Number(body.paid_financial_rupiah ?? 0),
          status: body.status ? (String(body.status) as any) : undefined,
        },
        actor
      );
      if (!updated) {
        return NextResponse.json({ success: false, error: 'Paket pekerjaan tidak ditemukan.' }, { status: 404 });
      }
      return NextResponse.json({ success: true, data: updated });
    }

    if (action === 'ADD_CONTRACT_DOC') {
      const packageId = String(body.package_id || '').trim();
      const docType = String(body.doc_type || 'KONTRAK').toUpperCase();
      const docNumber = String(body.doc_number || '').trim();
      const title = String(body.title || '').trim();
      const signedAt = String(body.signed_at || new Date().toISOString().slice(0, 10));

      if (!packageId || !docNumber || !title) {
        return NextResponse.json(
          { success: false, error: 'Paket, nomor dokumen, dan judul dokumen wajib diisi.' },
          { status: 400 }
        );
      }

      const doc = await addContractDocument(
        {
          package_id: packageId,
          doc_type: (docType as any),
          doc_number: docNumber,
          title,
          signed_at: signedAt,
          value_rupiah: body.value_rupiah !== undefined ? Number(body.value_rupiah) : null,
          file_url: body.file_url ? String(body.file_url) : null,
        },
        actor
      );
      return NextResponse.json({ success: true, data: doc }, { status: 201 });
    }

    return NextResponse.json({ success: false, error: 'Aksi anggaran tidak dikenali.' }, { status: 400 });
  } catch (err) {
    console.error('[performance] POST error:', err);
    return NextResponse.json(
      { success: false, error: 'Gagal memproses data anggaran.' },
      { status: 500 }
    );
  }
}
