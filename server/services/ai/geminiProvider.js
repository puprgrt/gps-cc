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

// Map legacy/retired or deprecated Gemini model IDs to supported GA models
const MODEL_MIGRATION_MAP = {
  'gemini-3.6-flash': 'gemini-2.5-flash',
  'gemini-3.7-flash': 'gemini-2.5-flash',
  'gemini-3.5-flash': 'gemini-2.5-flash',
  'gemini-3.5-flash-lite': 'gemini-2.5-flash-lite',
  'gemini-2.0-flash-lite-preview-02-05': 'gemini-2.5-flash-lite',
  'gemini-1.5-flash': 'gemini-2.5-flash',
  'gemini-1.5-pro': 'gemini-2.5-pro',
  'gemini-pro': 'gemini-2.5-flash',
  'gemini-1.0-pro': 'gemini-2.5-flash',
  'gemini-flash': 'gemini-2.5-flash',
  'gemini-flash-latest': 'gemini-2.5-flash',
};

class GeminiProvider extends AIProviderInterface {
  constructor() {
    super('GEMINI', 'gemini-2.5-flash');
    this.name = 'Google Gemini (2.5 Flash)';
    this.client = null;
    this._clientKey = null;
    this.fallbackModels = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro'];
  }

  isConfigured() {
    return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
  }

  getClient() {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) return null;

    const useVertexAi = process.env.GEMINI_USE_VERTEXAI === 'true' || apiKey.startsWith('AQ.');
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

    // Add the current message
    if (media && media.base64) {
      contentsPayload.push({
        role: 'user',
        parts: [
          { text: userText || '[Lampiran Media]' },
          {
            inlineData: {
              data: media.base64,
              mimeType: media.mimetype || 'application/octet-stream',
            },
          },
        ],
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
