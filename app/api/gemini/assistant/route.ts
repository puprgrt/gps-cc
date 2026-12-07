import { NextRequest, NextResponse } from 'next/server';
import aiOrchestrator from '@/server/core/AIOrchestrator';
import { requireApiRole } from '@/lib/routeAuth';

/**
 * POST /api/gemini/assistant
 * Integrated with PURI Multi-Modal AI Orchestrator 2026.
 * Serves web widget & dashboard AI Assistant with 0-Token Cache,
 * RAG First 7 Bidang PUPR, and Cloud -> Local Resilience.
 */
export async function POST(req: NextRequest) {
  const access = await requireApiRole(['super_admin', 'admin', 'operator']);
  if (access.response) return access.response;
  try {
    const { prompt, history, preferredModel } = await req.json();

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return NextResponse.json({ error: 'Prompt is required' }, { status: 400 });
    }

    const conversationHistory = Array.isArray(history)
      ? history
          .slice(-8)
          .filter((m: { text?: unknown }) => typeof m?.text === 'string' && m.text.trim().length > 0)
          .map((m: { sender?: string; text: string }) => ({
            sender_type: m.sender === 'user' ? ('user' as const) : ('bot' as const),
            text: m.text.trim(),
          }))
      : undefined;

    // Remove duplicated current prompt if caller already appended it to history
    if (
      conversationHistory &&
      conversationHistory.length > 0 &&
      conversationHistory[conversationHistory.length - 1].sender_type === 'user' &&
      conversationHistory[conversationHistory.length - 1].text === prompt.trim()
    ) {
      conversationHistory.pop();
    }

    // Process through PURI Multi-Modal AI Orchestrator 2026
    const result = await aiOrchestrator.processMessage({
      conversationId: `web-assistant-${Date.now()}`,
      senderName: 'Admin / Warga Web',
      userText: prompt.trim(),
      preferredModel: typeof preferredModel === 'string' ? preferredModel : undefined,
      conversationHistory,
    });

    return NextResponse.json({
      text: result.text,
      providerUsed: result.providerUsed,
      modelName: result.modelName,
      isFromCache: result.isFromCache,
      confidenceScore: result.confidenceScore,
      fallbackHistory: result.fallbackHistory,
      routingDecision: result.routingDecision,
      executionTimeMs: result.executionTimeMs,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to generate AI assistant response';
    console.error('PURI Assistant API error:', msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
