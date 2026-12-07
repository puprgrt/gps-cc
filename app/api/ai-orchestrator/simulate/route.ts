import { NextRequest, NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/routeAuth';
import aiOrchestrator from '@/server/core/AIOrchestrator';
import { validateApiRequest } from '@/lib/apiSecurity';

export const dynamic = 'force-dynamic';

/**
 * POST /api/ai-orchestrator/simulate
 * Simulates an incoming citizen message through PURI Multi-Modal AI Orchestrator 2026.
 * Returns the generated AI reply, model selected, latency, and 6-Tier Hierarchical Routing decision.
 */
export async function POST(req: NextRequest) {
  const access = await requireApiRole(['super_admin', 'admin', 'operator']);
  if (access.response) return access.response;
  try {
    const { errorResponse, payload } = await validateApiRequest(req, {
      requireSignature: false, // Internal simulate API doesn't use webhooks
      rateLimitMaxRequests: 30, // 30 req/min for simulations
    });
    if (errorResponse) return errorResponse;

    const { text, forceCategory, conversationHistory, preferredModel } = payload;

    if (!text || typeof text !== 'string' || !text.trim()) {
      return NextResponse.json(
        { success: false, error: 'Teks pesan tidak boleh kosong' },
        { status: 400 }
      );
    }

    const sanitizedHistory = Array.isArray(conversationHistory)
      ? conversationHistory
          .slice(-8)
          .filter((m: { text?: unknown }) => typeof m?.text === 'string' && m.text.trim().length > 0)
          .map((m: { sender_type?: string; sender?: string; text: string }) => ({
            sender_type: (m.sender_type === 'user' || m.sender === 'user') ? ('user' as const) : ('bot' as const),
            text: m.text.trim(),
          }))
      : undefined;

    const result = await aiOrchestrator.processMessage({
      conversationId: `sim-${Date.now()}`,
      senderName: 'Warga Simulasi',
      userText: text.trim(),
      forceCategory: forceCategory || undefined,
      preferredModel: typeof preferredModel === 'string' ? preferredModel : undefined,
      conversationHistory: sanitizedHistory,
    });

    return NextResponse.json({
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Gagal mengeksekusi simulasi PURI AI Orchestrator';
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
