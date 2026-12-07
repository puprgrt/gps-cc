import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/routeAuth';
import aiOrchestrator from '@/server/core/AIOrchestrator';

export const dynamic = 'force-dynamic';

/**
 * GET /api/ai-orchestrator/cost
 * Returns cost analytics, token estimations, cache hit ratios,
 * and fallback frequency across all Free Tier & Open Weight models.
 */
export async function GET() {
  const access = await requireApiRole(['super_admin', 'admin']);
  if (access.response) return access.response;
  try {
    const costMetrics = aiOrchestrator.getCostMetrics();
    return NextResponse.json({
      success: true,
      data: costMetrics,
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error fetching AI cost metrics';
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
