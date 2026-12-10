/**
 * ============================================================================
 * GEMINI AI PROVIDER (2026 EDITION)
 * PURI Multi-Modal AI Orchestrator 2026 - Dinas PUPR Kabupaten Garut
 * ============================================================================
 *
 * Google Gemini adapter using official @google/genai SDK.
 * Supports both Google AI Studio keys (AIza...) and Vertex AI Express keys (AQ...).
 *
 * Anti-Limit: Inherits retry, timeout, rate limiter, circuit breaker from base.
 */

const { GoogleGenAI } = require('@google/genai');
const AIProviderInterface = require('./aiProviderInterface');

// Map retired/legacy Gemini model IDs to active GA models
const MODEL_MIGRATION_MAP = {
  'gemini-2.5-flash': 'gemini-3.6-flash',
  'gemini-2.5-pro': 'gemini-3.6-flash',
  'gemini-2.5-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-2.0-flash': 'gemini-3.6-flash',
  'gemini-2.0-flash-lite-preview-02-05': 'gemini-3.5-flash-lite',
  'gemini-1.5-flash': 'gemini-3.5-flash',
  'gemini-1.5-pro': 'gemini-3.6-flash',
  'gemini-pro': 'gemini-3.6-flash',
  'gemini-1.0-pro': 'gemini-3.6-flash',
  'gemini-flash': 'gemini-flash-latest',
};

class GeminiProvider extends AIProviderInterface {
  constructor() {
    super('GEMINI', 'gemini-3.6-flash');
    this.name = 'Google Gemini (3.6 Flash)';
    this.client = null;
    this._clientKey = null;
    this.fallbackModels = ['gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest'];
  }

  isConfigured() {
    const key = (process.env.GEMINI_API_KEY || '').trim();
    return Boolean(key.length > 0 && !key.startsWith('your_'));
  }

  getClient() {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey || apiKey.startsWith('your_')) return null;

    // Only use Vertex AI if explicitly requested via GEMINI_USE_VERTEXAI=true
    const useVertexAi = process.env.GEMINI_USE_VERTEXAI === 'true';
    const cacheKey = `${apiKey}:${useVertexAi}`;

    if (!this.client || this._clientKey !== cacheKey) {
      this.client = new GoogleGenAI(useVertexAi ? { vertexai: true, apiKey } : { apiKey });
      this._clientKey = cacheKey;
    }
    return this.client;
  }

  /**
   * Normalize / migrate deprecated or invalid model names to supported GA models
   * @param {string} modelName
   * @returns {string}
   */
  migrateModelName(modelName) {
    if (!modelName) return this.defaultModel;
    const migrated = MODEL_MIGRATION_MAP[modelName];
    if (migrated) {
      console.info(`[GEMINI] Auto-migrated model "${modelName}" → "${migrated}"`);
      return migrated;
    }
    return modelName;
  }

  async generateResponse(payload, options = {}) {
    const start = Date.now();
    const aiClient = this.getClient();
    if (!aiClient) {
      throw new Error('[GEMINI] API Key (GEMINI_API_KEY) is not configured in .env.');
    }

    const primaryModel = this.migrateModelName(options.model || this.defaultModel);
    const systemPrompt = payload.systemPrompt || 'Anda adalah PURI, Asisten Virtual AI Dinas PUPR Kabupaten Garut.';
    const userText = payload.userText || '';
    const media = payload.media;
    const mediaList = Array.isArray(payload.mediaList) && payload.mediaList.length > 0
      ? payload.mediaList.filter((m) => m && m.base64)
      : (media && media.base64 ? [media] : []);

    const contentsPayload = [];

    // Add conversation history if available (must alternate user/model and start with user)
    if (payload.conversationHistory && payload.conversationHistory.length > 0) {
      for (const msg of payload.conversationHistory) {
        if (!msg.text) continue;
        const role = msg.sender_type === 'user' ? 'user' : 'model';
        if (contentsPayload.length === 0 && role !== 'user') continue;
        const last = contentsPayload[contentsPayload.length - 1];
        if (last && last.role === role) {
          last.parts[0].text += '\n' + msg.text;
        } else {
          contentsPayload.push({ role, parts: [{ text: msg.text }] });
        }
      }
      // Ensure last item in history isn't 'user' before pushing current 'user' message
      if (contentsPayload.length > 0 && contentsPayload[contentsPayload.length - 1].role === 'user') {
        contentsPayload.pop();
      }
    }

    // Add the current message (supports 1 or multiple images/PDFs in the same burst)
    if (mediaList.length > 0) {
      const parts = [{ text: userText || '[Lampiran Media]' }];
      for (const m of mediaList.slice(0, 6)) {
        parts.push({
          inlineData: {
            data: m.base64,
            mimeType: m.mimetype || 'application/octet-stream',
          },
        });
      }
      contentsPayload.push({
        role: 'user',
        parts,
      });
    } else {
      contentsPayload.push({
        role: 'user',
        parts: [{ text: userText }],
      });
    }

    const modelsToTry = [...new Set([primaryModel, ...this.fallbackModels])];
    let lastError = null;

    for (const modelName of modelsToTry) {
      try {
        const result = await this.executeWithRetry(async () => {
          const response = await aiClient.models.generateContent({
            model: modelName,
            contents: contentsPayload,
            config: {
              systemInstruction: systemPrompt,
              temperature: options.temperature ?? 0.5,
              maxOutputTokens: options.maxTokens || 2048,
            },
          });

          const text =
            response.text ||
            response.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') ||
            '';
          const latencyMs = Date.now() - start;
          const estimatedTokens = Math.ceil((systemPrompt.length + userText.length + text.length) / 4);

          return {
            text,
            confidence: 96,
            modelName,
            tokensUsed: estimatedTokens,
            latencyMs,
          };
        });

        return result;
      } catch (err) {
        lastError = err;
        const msgLower = (err.message || '').toLowerCase();
        const isInvalidRequestOrArg =
          (err.status === 400 || msgLower.includes('invalid_argument')) &&
          !msgLower.includes('not found') &&
          !msgLower.includes('model');
        const isNonRetryableProjectError =
          err.isCircuitOpen ||
          err.isProjectBlocked ||
          err.isAuthError ||
          err.isBillingExhausted ||
          isInvalidRequestOrArg ||
          this.isProjectBlockedError(err) ||
          this.isAuthenticationError(err) ||
          this.isBillingError(err);

        if (isNonRetryableProjectError) {
          console.warn(`[GEMINI] Non-retryable error on model ${modelName} (${err.errorType || 'PROJECT/AUTH'}): ${err.message}. Skipping remaining models in GEMINI.`);
          throw err;
        }
        console.warn(`[GEMINI] Model ${modelName} failed: ${err.message}. Trying next fallback model...`);
      }
    }

    if (lastError && this.isRateLimitError(lastError)) {
      lastError.isRateLimit = true;
    }
    throw lastError;
  }
}

module.exports = GeminiProvider;
