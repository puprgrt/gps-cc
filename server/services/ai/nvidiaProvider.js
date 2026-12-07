/**
 * ============================================================================
 * NVIDIA NIM AI CLOUD PROVIDER (2026 EDITION)
 * PURI Multi-Modal AI Orchestrator 2026 - Dinas PUPR Kabupaten Garut
 * ============================================================================
 *
 * NVIDIA NIM Cloud API adapter via OpenAI-compatible Chat Completions endpoint.
 * High-throughput cloud inference for citizen service, reasoning, and technical tasks.
 *
 * Endpoint: https://integrate.api.nvidia.com/v1/chat/completions
 * Default Model: nvidia/nemotron-3.5-super-vl-120b-a12b
 *
 * Anti-Limit: Inherits retry, timeout, rate limiter, circuit breaker from base.
 */

const AIProviderInterface = require('./aiProviderInterface');

const MODEL_MIGRATION_MAP = {
  'meta/llama-3.3-70b-instruct': 'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'qwen/qwen2.5-72b-instruct': 'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'nvidia/llama-3.1-nemotron-70b-instruct': 'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'deepseek-ai/deepseek-r1': 'nvidia/nemotron-3.5-lightning-30b-a3b',
};

class NvidiaProvider extends AIProviderInterface {
  constructor() {
    super('NVIDIA', process.env.NVIDIA_MODEL || 'nvidia/nemotron-3.5-super-vl-120b-a12b');
    this.name = 'NVIDIA NIM AI Cloud';
    this.apiUrl = process.env.NVIDIA_API_URL || 'https://integrate.api.nvidia.com/v1/chat/completions';
  }

  isConfigured() {
    const key = (process.env.NVIDIA_API_KEY || '').trim();
    return Boolean(key.length > 0 && !key.startsWith('your_'));
  }

  migrateModelName(modelName) {
    if (!modelName) return this.defaultModel;
    const migrated = MODEL_MIGRATION_MAP[modelName];
    if (migrated) {
      console.info(`[NVIDIA] Auto-migrated EOL/legacy model "${modelName}" → "${migrated}"`);
      return migrated;
    }
    return modelName;
  }

  async generateResponse(payload, options = {}) {
    const start = Date.now();
    const apiKey = (process.env.NVIDIA_API_KEY || '').trim();
    if (!apiKey || apiKey.startsWith('your_')) {
      throw new Error('[NVIDIA] API Key (NVIDIA_API_KEY) is not configured in .env.');
    }

    const modelName = this.migrateModelName(options.model || this.defaultModel);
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

    if (media && media.base64 && (media.mimetype || '').startsWith('image/') && modelName.includes('vl')) {
      messages.push({
        role: 'user',
        content: [
          { type: 'text', text: userText },
          {
            type: 'image_url',
            image_url: {
              url: `data:${media.mimetype || 'image/jpeg'};base64,${media.base64}`,
            },
          },
        ],
      });
    } else if (media && media.fileName) {
      messages.push({
        role: 'user',
        content: `${userText}\n\n[Lampiran Media/Dokumen: ${media.fileName} (${media.mimetype || 'file'})]`,
      });
    } else {
      messages.push({ role: 'user', content: userText });
    }

    const requestBody = {
      model: modelName,
      messages,
      temperature: options.temperature ?? 0.5,
      max_tokens: options.maxTokens || 2048,
    };

    // Disable hidden reasoning trace for Nemotron 3.5 reasoning models so `content` is always populated cleanly
    if (modelName.includes('nemotron-3.5-super') || modelName.includes('nemotron-3.5-lightning')) {
      requestBody.chat_template_kwargs = { enable_thinking: false };
    }

    return this.executeWithRetry(async () => {
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify(requestBody),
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
      const msg = data.choices?.[0]?.message;
      const text = (msg?.content || '').trim() || (msg?.reasoning_content || '').trim();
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
