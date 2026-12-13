/**
 * ============================================================================
 * PURI SOCIAL INTELLIGENCE CENTER (PSIC) - SERVICE LAYER
 * Dinas Pekerjaan Umum dan Penataan Ruang (PUPR) Kabupaten Garut
 * ============================================================================
 *
 * Service layer untuk mengelola data AI Omnichannel Social Media Command
 * Center (PSIC) yang terhubung ke database Supabase dengan graceful fallback.
 */

import { supabase } from '@/lib/supabase';
import type {
  PSICConversation,
  PSICMessage,
  PSICIssue,
  PSICReputationIndex,
  PSICKPIMetric,
  PSICChannelType,
} from '@/domain/psic';
import type { BidangPUPR } from '@/domain/aiRouting';

// ============================================================================
// EMPTY DEFAULT REPUTATION (Ketika belum ada data di Supabase)
// ============================================================================

const EMPTY_REPUTATION: PSICReputationIndex = {
  id: 'rep-empty',
  score: 0,
  positivePercentage: 0,
  neutralPercentage: 0,
  negativePercentage: 0,
  slaComplianceRate: 0,
  totalConversations: 0,
  totalResolvedByAI: 0,
  totalResolvedByOperator: 0,
  periodDate: new Date().toISOString().split('T')[0],
  createdAt: new Date().toISOString(),
};

// ============================================================================
// SERVICE METHODS
// ============================================================================

export class PSICService {
  /**
   * Mengambil daftar seluruh percakapan dari 11 kanal Omnichannel
   */
  static async fetchConversations(filters?: {
    channelType?: PSICChannelType | 'ALL';
    bidang?: BidangPUPR | 'ALL';
    status?: string;
    sentiment?: string;
  }): Promise<PSICConversation[]> {
    try {
      let query = supabase
        .from('psic_conversations')
        .select('*')
        .order('last_message_at', { ascending: false });

      if (filters?.channelType && filters.channelType !== 'ALL') {
        query = query.eq('channel_type', filters.channelType);
      }
      if (filters?.bidang && filters.bidang !== 'ALL') {
        query = query.eq('bidang', filters.bidang);
      }

      const { data, error } = await query;
      if (error || !data || data.length === 0) {
        return [];
      }

      return data.map((item: any) => ({
        id: item.id,
        channelType: item.channel_type as PSICChannelType,
        externalId: item.external_id,
        title: item.title || 'Percakapan Publik',
        author: {
          id: item.author_id,
          name: item.author_name,
          username: item.author_username,
          avatarUrl: item.author_avatar_url,
          isVerified: item.is_verified,
          isInfluencer: item.is_influencer,
          followersCount: item.followers_count,
        },
        bidang: item.bidang as BidangPUPR,
        intent: item.intent,
        smartLabel: item.smart_label,
        priority: item.priority,
        sentiment: item.sentiment,
        emotion: item.emotion,
        feedCategory: item.feed_category,
        confidenceScore: Number(item.confidence_score || 0),
        status: item.status,
        slaDeadline: item.sla_deadline,
        isSlaBreached: Boolean(item.is_sla_breached),
        location: {
          kecamatan: item.kecamatan,
          desa: item.desa,
          addressDetail: item.address_detail,
        },
        lastMessageAt: item.last_message_at,
        createdAt: item.created_at,
        updatedAt: item.updated_at,
      }));
    } catch (e) {
      console.warn('Supabase fetchConversations error:', e);
      return [];
    }
  }

  /**
   * Mengambil riwayat pesan dalam satu percakapan
   */
  static async fetchMessages(conversationId: string): Promise<PSICMessage[]> {
    try {
      const { data, error } = await supabase
        .from('psic_messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true });

      if (error || !data || data.length === 0) {
        return [];
      }

      return data.map((item: any) => ({
        id: item.id,
        conversationId: item.conversation_id,
        senderType: item.sender_type,
        senderName: item.sender_name,
        content: item.content,
        attachmentType: item.attachment_type || 'text',
        attachmentUrl: item.attachment_url,
        voiceTranscription: item.voice_transcription,
        visionAnalysisSummary: item.vision_analysis_summary,
        sentiment: item.sentiment,
        emotion: item.emotion,
        isDraft: item.is_draft,
        createdAt: item.created_at,
      }));
    } catch {
      return [];
    }
  }

  /**
   * Mengambil daftar isu terkini & notifikasi darurat (Crisis Alerts)
   */
  static async fetchIssues(): Promise<PSICIssue[]> {
    try {
      const { data, error } = await supabase
        .from('psic_issues')
        .select('*')
        .order('total_mentions', { ascending: false });

      if (error || !data || data.length === 0) {
        return [];
      }

      return data.map((item: any) => ({
        id: item.id,
        title: item.title,
        keyword: item.keyword,
        bidang: item.bidang as BidangPUPR,
        totalMentions: item.total_mentions,
        timeWindowHours: item.time_window_hours,
        sentimentTrend: item.sentiment_trend,
        isCrisisAlert: Boolean(item.is_crisis_alert),
        affectedKecamatan: item.affected_kecamatan || [],
        status: item.status,
        createdAt: item.created_at,
        updatedAt: item.updated_at,
      }));
    } catch {
      return [];
    }
  }

  /**
   * Mengambil skor Indeks Reputasi Digital terbaru
   */
  static async fetchReputationIndex(): Promise<PSICReputationIndex> {
    try {
      const today = new Date().toISOString().split('T')[0];
      const { data, error } = await supabase
        .from('psic_reputation_index')
        .select('*')
        .eq('period_date', today)
        .single();

      if (error || !data) {
        return EMPTY_REPUTATION;
      }

      return {
        id: data.id,
        score: Number(data.score),
        positivePercentage: Number(data.positive_percentage),
        neutralPercentage: Number(data.neutral_percentage),
        negativePercentage: Number(data.negative_percentage),
        slaComplianceRate: Number(data.sla_compliance_rate),
        totalConversations: Number(data.total_conversations),
        totalResolvedByAI: Number(data.total_resolved_by_ai),
        totalResolvedByOperator: Number(data.total_resolved_by_operator),
        periodDate: data.period_date,
        createdAt: data.created_at,
      };
    } catch {
      return EMPTY_REPUTATION;
    }
  }
}
