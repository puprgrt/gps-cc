import fs from 'fs';
import path from 'path';
import type { BidangPUPR } from '@/domain/models';
import { normalizeBidangCode } from '@/lib/commandCenterAnalytics';
import type { CommandCenterActor } from '@/lib/commandCenterServer';
import { appendAuditEvent } from '@/lib/commandCenterServer';
import type {
  AnnualActivityPlan,
  ContractDocumentRecord,
  MonthlySCurvePoint,
  WorkPackageRecord,
} from '@/lib/performanceBudget';
import {
  SEED_ANNUAL_PLANS,
  SEED_CONTRACT_DOCS,
  SEED_MONTHLY_SCURVE,
  SEED_WORK_PACKAGES,
} from '@/lib/puprSeedData';

const BUDGET_STORE_PATH = path.join(process.cwd(), 'server/data/cc_budget_store.json');

export interface PerformanceBudgetStore {
  plans: AnnualActivityPlan[];
  packages: WorkPackageRecord[];
  sCurve: MonthlySCurvePoint[];
  documents: ContractDocumentRecord[];
}

export function readPerformanceBudgetStore(): PerformanceBudgetStore {
  try {
    if (fs.existsSync(BUDGET_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(BUDGET_STORE_PATH, 'utf8')) as Partial<PerformanceBudgetStore>;
      return {
        plans: Array.isArray(parsed.plans) && parsed.plans.length > 0 ? parsed.plans : [...SEED_ANNUAL_PLANS],
        packages:
          Array.isArray(parsed.packages) && parsed.packages.length > 0
            ? parsed.packages
            : [...SEED_WORK_PACKAGES],
        sCurve:
          Array.isArray(parsed.sCurve) && parsed.sCurve.length > 0 ? parsed.sCurve : [...SEED_MONTHLY_SCURVE],
        documents:
          Array.isArray(parsed.documents) && parsed.documents.length > 0
            ? parsed.documents
            : [...SEED_CONTRACT_DOCS],
      };
    }
  } catch (err) {
    console.warn('[performanceBudgetServer] Gagal membaca cc_budget_store.json:', err);
  }

  const seeded: PerformanceBudgetStore = {
    plans: [...SEED_ANNUAL_PLANS],
    packages: [...SEED_WORK_PACKAGES],
    sCurve: [...SEED_MONTHLY_SCURVE],
    documents: [...SEED_CONTRACT_DOCS],
  };
  writePerformanceBudgetStore(seeded);
  return seeded;
}

export function writePerformanceBudgetStore(store: PerformanceBudgetStore): void {
  const dir = path.dirname(BUDGET_STORE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(BUDGET_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

export async function upsertAnnualPlan(
  input: {
    id?: string;
    fiscal_year?: number;
    program_code: string;
    program_name: string;
    activity_name: string;
    bidang: BidangPUPR | string;
    upt_code?: string | null;
    pagu_rupiah: number;
    target_physical_pct: number;
    realized_physical_pct: number;
    realized_financial_rupiah: number;
  },
  actor: CommandCenterActor
): Promise<AnnualActivityPlan> {
  const store = readPerformanceBudgetStore();
  const dev = input.realized_physical_pct - input.target_physical_pct;
  const status: AnnualActivityPlan['status'] =
    input.realized_physical_pct >= 100
      ? 'SELESAI'
      : dev <= -10
        ? 'DEVIASI_BERAT'
        : dev <= -3
          ? 'WASPADA'
          : 'ON_TRACK';

  const record: AnnualActivityPlan = {
    id: input.id || `plan-${Date.now()}`,
    fiscal_year: input.fiscal_year || 2026,
    program_code: input.program_code.trim(),
    program_name: input.program_name.trim(),
    activity_name: input.activity_name.trim(),
    bidang: normalizeBidangCode(input.bidang),
    upt_code: input.upt_code || null,
    pagu_rupiah: Math.max(0, Number(input.pagu_rupiah) || 0),
    target_physical_pct: Math.min(100, Math.max(0, Number(input.target_physical_pct) || 0)),
    realized_physical_pct: Math.min(100, Math.max(0, Number(input.realized_physical_pct) || 0)),
    realized_financial_rupiah: Math.max(0, Number(input.realized_financial_rupiah) || 0),
    status,
  };

  const idx = store.plans.findIndex((p) => p.id === record.id);
  if (idx !== -1) store.plans[idx] = record;
  else store.plans.unshift(record);
  writePerformanceBudgetStore(store);

  await appendAuditEvent({
    actor,
    action: 'UPSERT_ANNUAL_PLAN',
    entity_type: 'annual_plan',
    entity_id: record.id,
    after_data: { program_code: record.program_code, activity_name: record.activity_name },
  });
  return record;
}

export async function updateWorkPackageProgress(
  input: {
    package_id: string;
    target_physical_pct?: number;
    realized_physical_pct: number;
    paid_financial_rupiah: number;
    status?: WorkPackageRecord['status'];
  },
  actor: CommandCenterActor
): Promise<WorkPackageRecord | null> {
  const store = readPerformanceBudgetStore();
  const idx = store.packages.findIndex(
    (p) => p.id === input.package_id || p.package_code === input.package_id
  );
  if (idx === -1) return null;

  const prev = store.packages[idx];
  const nextTarget =
    typeof input.target_physical_pct === 'number' && Number.isFinite(input.target_physical_pct)
      ? Math.min(100, Math.max(0, input.target_physical_pct))
      : prev.target_physical_pct;
  const nextRealized = Math.min(100, Math.max(0, Number(input.realized_physical_pct) || 0));
  const nextPaid = Math.max(0, Number(input.paid_financial_rupiah) || 0);
  const dev = nextRealized - nextTarget;
  const derivedStatus: WorkPackageRecord['status'] =
    input.status ||
    (nextRealized >= 100
      ? 'SELESAI'
      : dev <= -10
        ? 'KRITIS_DEVIASI'
        : 'BERJALAN');

  const updated: WorkPackageRecord = {
    ...prev,
    target_physical_pct: nextTarget,
    realized_physical_pct: nextRealized,
    paid_financial_rupiah: nextPaid,
    status: derivedStatus,
    updated_at: new Date().toISOString(),
  };
  store.packages[idx] = updated;
  writePerformanceBudgetStore(store);

  await appendAuditEvent({
    actor,
    action: 'UPDATE_WORK_PACKAGE_PROGRESS',
    entity_type: 'work_package',
    entity_id: updated.id,
    after_data: {
      package_code: updated.package_code,
      realized_physical_pct: updated.realized_physical_pct,
      paid_financial_rupiah: updated.paid_financial_rupiah,
    },
  });
  return updated;
}

export async function addContractDocument(
  input: {
    package_id: string;
    doc_type: ContractDocumentRecord['doc_type'];
    doc_number: string;
    title: string;
    signed_at: string;
    value_rupiah?: number | null;
    file_url?: string | null;
  },
  actor: CommandCenterActor
): Promise<ContractDocumentRecord> {
  const store = readPerformanceBudgetStore();
  const record: ContractDocumentRecord = {
    id: `cdoc-${Date.now()}`,
    package_id: input.package_id,
    doc_type: input.doc_type,
    doc_number: input.doc_number.trim(),
    title: input.title.trim(),
    signed_at: input.signed_at,
    value_rupiah: input.value_rupiah ?? null,
    file_url: input.file_url || null,
    uploaded_by: actor.name,
  };
  store.documents.unshift(record);
  writePerformanceBudgetStore(store);

  await appendAuditEvent({
    actor,
    action: 'ADD_CONTRACT_DOCUMENT',
    entity_type: 'contract_doc',
    entity_id: record.id,
    after_data: { doc_type: record.doc_type, doc_number: record.doc_number },
  });
  return record;
}
