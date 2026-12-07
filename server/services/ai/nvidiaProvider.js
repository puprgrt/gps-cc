/**
 * ============================================================================
 * NVIDIA NIM AI CLOUD PROVIDER (2026 EDITION)
 * PURI Multi-Modal AI Orchestrator 2026 - Dinas PUPR Kabupaten Garut
 * ============================================================================
 *
 * NVIDIA NIM Cloud API adapter via OpenAI-compatible Chat Completions endpoint.
 * Primary high-throughput cloud inference for general chat, reasoning, and technical analysis.
 *
 * Endpoint: https://integrate.api.nvidia.com/v1/chat/completions
 * Default Model: meta/llama-3.3-70b-instruct
 *
 * Anti-Limit: Inherits retry, timeout, rate limiter, circuit breaker from base.
 */

const AIProviderInterface = require('./aiProviderInterface');

class NvidiaProvider extends AIProviderInterface {
  constructor() {
    super('NVIDIA', process.env.NVIDIA_MODEL || 'meta/llama-3.3-70b-instruct');
    this.name = 'NVIDIA NIM AI Cloud';
    this.apiUrl = process.env.NVIDIA_API_URL || 'https://integrate.api.nvidia.com/v1/chat/completions';
  }

  isConfigured() {
    const key = (process.env.NVIDIA_API_KEY || '').trim();
    return Boolean(key.length > 0 && !key.startsWith('your_'));
  }

  async generateResponse(payload, options = {}) {
    const start = Date.now();
    const apiKey = (process.env.NVIDIA_API_KEY || '').trim();
    if (!apiKey || apiKey.startsWith('your_')) {
      throw new Error('[NVIDIA] API Key (NVIDIA_API_KEY) is not configured in .env.');
    }

    const modelName = options.model || this.defaultModel;
    const systemPrompt = payload.systemPrompt || 'Anda adalah PURI, Asisten Virtual AI Dinas PUPR Kabupaten Garut.';
    const userText = payload.userText || '';
    const media = payload.media;

    const messages = [
      { role: 'system', content: systemPrompt },
    ];

    if (payload.conversationHistory && payload.conversationHistory.length > 0) {
      for (const msg of payload.conversationHistory) {
        if (!msg.text) continue;
        messages.push({
          role: msg.sender_type === 'user' ? 'user' : 'assistant',
          content: msg.text,
        });
      }
    }

    if (media && media.fileName) {
      messages.push({
        role: 'user',
        content: `${userText}\n\n[Lampiran Media/Dokumen: ${media.fileName} (${media.mimetype || 'file'})]`,
      });
    } else {
      messages.push({ role: 'user', content: userText });
    }

    return this.executeWithRetry(async () => {
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: modelName,
          messages,
          temperature: options.temperature ?? 0.5,
          max_tokens: options.maxTokens || 2048,
        }),
        signal: this.createTimeoutSignal(),
      });

      if (!response.ok) {
        const errorText = await response.text();
        const err = new Error(`[NVIDIA] API Request Failed (${response.status}): ${errorText}`);
        err.status = response.status;
        if (this.isBillingError(err)) {
          err.isBillingExhausted = true;
        } else if (this.isRateLimitError(err)) {
          err.isRateLimit = true;
        }
        throw err;
      }

      const data = await response.json();
      const text = data.choices?.[0]?.message?.content || '';
      const latencyMs = Date.now() - start;
      const tokensUsed = data.usage?.total_tokens || Math.ceil((systemPrompt.length + userText.length + text.length) / 4);

      return {
        text,
        confidence: 95,
        modelName,
        tokensUsed,
        latencyMs,
      };
    });
  }
}

module.exports = NvidiaProvider;
