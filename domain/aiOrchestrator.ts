/**
 * ============================================================================
 * PURI MULTI-MODAL AI ORCHESTRATOR 2026 - DOMAIN MODELS
 * Dinas Pekerjaan Umum dan Penataan Ruang (PUPR) Kabupaten Garut
 * ============================================================================
 *
 * Domain types for Multi-Model AI Orchestration, Fallback Circuit Breaker,
 * AI Health Monitoring, Cost Tracking, and 6-Tier Hierarchical Routing.
 */

import type { HierarchicalRoutingDecision } from './aiRouting';

/**
 * Supported AI Providers in PURI AI Orchestrator
 */
export type AIModelProvider = 'GEMINI' | 'NVIDIA' | 'KIMI' | 'LOCAL';

/**
 * Task Categories for Smart Task Distribution
 */
export type AITaskCategory =
  | 'CHAT_GENERAL'
  | 'DOCUMENT_PDF'
  | 'VISION_IMAGE'
  | 'CODING_TECHNICAL'
  | 'REGULATION_LAW'
  | 'SUMMARY'
  | 'CRITICAL_EMERGENCY';

/**
 * Model capabilities and profile metadata
 */
export interface AIModelProfile {
  provider: AIModelProvider;
  modelId: string;
  displayName: string;
  isMultimodal: boolean;
  supportsVision: boolean;
  supportsPdf: boolean;
  maxContextTokens: number;
  isFreeTier: boolean;
  priorityOrder: number;
}

/**
 * Real-time Health Status of an AI Provider
 */
export interface AIProviderHealthStatus {
  provider: AIModelProvider;
  status: 'healthy' | 'degraded' | 'offline' | 'rate_limited' | 'circuit_open' | 'billing_exhausted' | 'auth_error';
  latencyMs: number;
  successRate: number;
  lastCheckedAt: string;
  consecutiveErrors: number;
  circuitBreakerOpen?: boolean;
  cooldownRemainingMs?: number;
  isConfigured?: boolean;
  lastErrorType?: string | null;
  error?: string | null;
}

/**
 * Cost & Performance Dashboard Metric Record
 */
export interface AICostMetricRecord {
  provider: AIModelProvider;
  totalRequests: number;
  successCount: number;
  fallbackCount: number;
  cacheHitCount: number;
  estimatedTokens: number;
  avgLatencyMs: number;
  updatedAt: string;
}

/**
 * Input request payload for PURI AI Orchestrator
 */
export interface AIOrchestratorRequest {
  ticketId?: string;
  conversationId: string;
  senderName?: string;
  userText: string;
  mediaPayload?: {
    base64?: string;
    mimetype?: string;
    fileName?: string;
    size?: number;
  };
  forceCategory?: AITaskCategory;
  requireConsensus?: boolean;
  preferredModel?: string;
  customSystemPrompt?: string;
  conversationHistory?: Array<{
    sender_type: 'user' | 'bot' | 'operator';
    text: string;
    timestamp?: string;
  }>;
}

/**
 * Trusted social media / public report link platforms supported by PURI
 */
export type TrustedLinkPlatform = 'TIKTOK' | 'INSTAGRAM';

/**
 * Verification & extraction result for a single trusted URL
 */
export interface TrustedLinkInspectionResult {
  url: string;
  resolvedUrl: string;
  platform: TrustedLinkPlatform;
  hostname: string;
  status: 'VERIFIED' | 'PARTIAL' | 'BLOCKED' | 'FAILED';
  method: 'OEMBED' | 'OPENGRAPH' | 'META_OEMBED' | 'NONE';
  trustLevel: 'TRUSTED_DOMAIN';
  authorName?: string;
  authorHandle?: string;
  title?: string;
  caption?: string;
  thumbnailUrl?: string;
  publishedAt?: string;
  reason?: string;
}

/**
 * Summary of all trusted links inspected for an AI Orchestrator turn
 */
export interface TrustedLinkSummary {
  hasLinks: boolean;
  checkedCount: number;
  verifiedCount: number;
  untrustedLinks: string[];
  links: TrustedLinkInspectionResult[];
}

/**
 * Standardized execution result returned by PURI AI Orchestrator
 */
export interface AIOrchestratorResponse {
  text: string;
  providerUsed: AIModelProvider;
  modelName: string;
  isFromCache: boolean;
  confidenceScore: number;
  fallbackHistory: string[];
  routingDecision: HierarchicalRoutingDecision;
  linkVerification?: TrustedLinkSummary;
  executionTimeMs: number;
  timestamp: string;
}

/**
 * Cache entry structure for 0-token answers
 */
export interface AICacheEntry {
  key: string;
  questionNormalized: string;
  replyText: string;
  bidang?: string;
  category: AITaskCategory;
  hitCount: number;
  createdAt: string;
  updatedAt: string;
}
