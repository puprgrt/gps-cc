const supabaseService = require('../services/supabaseService');

const DEFAULT_INTERVAL_MS = 5 * 60 * 1000;
const DEFAULT_COOLDOWN_MS = 15 * 60 * 1000;
const FALLBACK_RETRY_COOLDOWN_MS = 60 * 60 * 1000;
const MAX_COOLDOWN_ENTRIES = 500;

const inFlightMessages = new Set();
const processedCooldownMap = new Map();

let isScanRunning = false;
let intervalTimer = null;
let initialTimer = null;
let lastRunSummary = null;

function pruneCooldownMap(now = Date.now()) {
  if (processedCooldownMap.size <= MAX_COOLDOWN_ENTRIES) {
    for (const [msgId, entry] of processedCooldownMap.entries()) {
      if (now - entry.timestamp > DEFAULT_COOLDOWN_MS * 2) {
        processedCooldownMap.delete(msgId);
      }
    }
    return;
  }

  for (const [msgId, entry] of processedCooldownMap.entries()) {
    if (now - entry.timestamp > DEFAULT_COOLDOWN_MS) {
      processedCooldownMap.delete(msgId);
    }
  }
}

function getClient(deps = {}) {
  if (deps.whatsappClient) return deps.whatsappClient;
  // Lazy require prevents circular dependency with WhatsAppClient.js
  return require('../core/WhatsAppClient');
}

function getSupabaseService(deps = {}) {
  return deps.supabaseService || supabaseService;
}

function resolveMessageType(lastMessage = {}) {
  const mediaType = (lastMessage.media_type || '').toLowerCase();
  if (mediaType.includes('image')) return 'image';
  if (mediaType.includes('pdf') || mediaType.includes('document')) return 'document';
  return 'text';
}

/**
 * Find conversations whose latest message in wa_messages was sent by a citizen ('user')
 * and has not yet received a bot or operator reply.
 */
async function findUnrepliedConversations(options = {}, deps = {}) {
  const {
    limit = 25,
    maxAgeHours = 48,
    includeCooldown = true,
    includeFallbackRetries = true,
  } = options;

  const sb = getSupabaseService(deps);
  const candidates = await sb.getUnrepliedCandidateConversations({
    limit,
    maxAgeHours,
    includeFallbackRetries,
  });
  if (includeCooldown) {
    return candidates;
  }

  const now = Date.now();
  pruneCooldownMap(now);

  return candidates.filter((item) => {
    const msgId = item?.lastMessage?.id;
    if (!msgId) return false;
    if (inFlightMessages.has(msgId)) return false;
    const cooldownEntry = processedCooldownMap.get(msgId);
    const activeCooldownMs = cooldownEntry?.cooldownMs || DEFAULT_COOLDOWN_MS;
    if (cooldownEntry && (now - cooldownEntry.timestamp < activeCooldownMs)) {
      return false;
    }
    return true;
  });
}

/**
 * Process unreplied conversations through the shared MessageHandler.processBotReply pipeline.
 */
async function processUnrepliedMessages(options = {}, deps = {}) {
  const {
    limit = 10,
    maxAgeHours = 48,
    dryRun = false,
    pacingDelayMs = 500,
    forceRetryCooldown = false,
    includeFallbackRetries = true,
  } = options;

  if (isScanRunning) {
    return {
      success: false,
      skippedReason: 'scan_already_in_progress',
      scanned: 0,
      unrepliedFound: 0,
      repliedCount: 0,
      skippedCount: 0,
      failedCount: 0,
      items: [],
    };
  }

  isScanRunning = true;
  const startedAt = new Date().toISOString();

  try {
    const sb = getSupabaseService(deps);
    const client = dryRun ? deps.whatsappClient : getClient(deps);

    if (!dryRun && (!client || !client.isSocketOpen() || !client.messageHandler?.processBotReply)) {
      const summary = {
        success: false,
        skippedReason: 'whatsapp_socket_not_open',
        startedAt,
        finishedAt: new Date().toISOString(),
        scanned: 0,
        unrepliedFound: 0,
        repliedCount: 0,
        skippedCount: 0,
        failedCount: 0,
        items: [],
      };
      lastRunSummary = summary;
      return summary;
    }

    const botSettings = await sb.getBotSettings().catch(() => null);
    if (
      botSettings &&
      botSettings.is_active === false &&
      botSettings.is_menu_active === false &&
      botSettings.is_keyword_active === false
    ) {
      const summary = {
        success: true,
        skippedReason: 'all_bot_features_disabled',
        startedAt,
        finishedAt: new Date().toISOString(),
        scanned: 0,
        unrepliedFound: 0,
        repliedCount: 0,
        skippedCount: 0,
        failedCount: 0,
        items: [],
      };
      lastRunSummary = summary;
      return summary;
    }

    const allCandidates = await sb.getUnrepliedCandidateConversations({
      limit,
      maxAgeHours,
      includeFallbackRetries,
    });
    const now = Date.now();
    pruneCooldownMap(now);

    let repliedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    const items = [];

    for (const candidate of allCandidates) {
      const msgId = candidate?.lastMessage?.id;
      if (!msgId) {
        skippedCount += 1;
        continue;
      }

      if (inFlightMessages.has(msgId)) {
        skippedCount += 1;
        items.push({
          conversationId: candidate.conversationId,
          senderJid: candidate.senderJid,
          pushName: candidate.pushName,
          messageId: msgId,
          reason: candidate.reason || 'unreplied_user_message',
          status: 'skipped_in_flight',
        });
        continue;
      }

      const cooldownEntry = processedCooldownMap.get(msgId);
      const activeCooldownMs = cooldownEntry?.cooldownMs || DEFAULT_COOLDOWN_MS;
      if (!forceRetryCooldown && cooldownEntry && (now - cooldownEntry.timestamp < activeCooldownMs)) {
        skippedCount += 1;
        items.push({
          conversationId: candidate.conversationId,
          senderJid: candidate.senderJid,
          pushName: candidate.pushName,
          messageId: msgId,
          reason: candidate.reason || 'unreplied_user_message',
          status: 'skipped_cooldown',
        });
        continue;
      }

      const trailingMessages =
        Array.isArray(candidate.trailingUserMessages) && candidate.trailingUserMessages.length > 0
          ? candidate.trailingUserMessages
          : [candidate.lastMessage];

      const noiseTexts = new Set(['[gambar]', '[dokumen]', '[video]', '[pesan tipe lain]']);
      const bundledTextParts = [];
      const seenParts = new Set();
      const bundledAttachments = [];

      for (const m of trailingMessages) {
        const t = String(m?.text || '').trim();
        if (t && !noiseTexts.has(t.toLowerCase()) && !seenParts.has(t)) {
          seenParts.add(t);
          bundledTextParts.push(t);
        }
        const resolvedT = resolveMessageType(m);
        if (resolvedT === 'image' || resolvedT === 'document') {
          bundledAttachments.push({
            messageId: m.id,
            type: resolvedT,
            mimetype: m.media_type || (resolvedT === 'image' ? 'image/jpeg' : 'application/pdf'),
            storagePath: m.media_url || null,
            caption: t,
            uploadedAt: m.timestamp || new Date().toISOString(),
          });
        }
      }

      const messageText = (bundledTextParts.join('\n\n') || candidate.lastMessage.text || '').trim();
      if (!messageText) {
        skippedCount += 1;
        items.push({
          conversationId: candidate.conversationId,
          senderJid: candidate.senderJid,
          pushName: candidate.pushName,
          messageId: msgId,
          reason: candidate.reason || 'unreplied_user_message',
          status: 'skipped_empty_text',
        });
        continue;
      }

      if (dryRun) {
        items.push({
          conversationId: candidate.conversationId,
          senderJid: candidate.senderJid,
          pushName: candidate.pushName,
          messageId: msgId,
          reason: candidate.reason || 'unreplied_user_message',
          preview: messageText.slice(0, 100),
          timestamp: candidate.lastMessage.timestamp,
          status: 'dry_run_candidate',
        });
        continue;
      }

      inFlightMessages.add(msgId);
      try {
        const result = await client.messageHandler.processBotReply({
          senderJid: candidate.senderJid,
          text: messageText,
          type: bundledTextParts.length > 0 ? 'text' : resolveMessageType(candidate.lastMessage),
          pushName: candidate.pushName,
          cleanPhone: candidate.cleanPhone,
          attachments: bundledAttachments.length > 0 ? bundledAttachments : undefined,
          bundledCount: trailingMessages.length,
        });

        const returnedFallback = Boolean(result?.isFallback);
        processedCooldownMap.set(msgId, {
          timestamp: Date.now(),
          action: result?.action || (result?.handled ? 'replied' : 'unhandled'),
          cooldownMs: (candidate.reason === 'fallback_bot_reply' && returnedFallback)
            ? FALLBACK_RETRY_COOLDOWN_MS
            : DEFAULT_COOLDOWN_MS,
        });

        if (result && result.handled) {
          repliedCount += 1;
          items.push({
            conversationId: candidate.conversationId,
            senderJid: candidate.senderJid,
            pushName: candidate.pushName,
            messageId: msgId,
            reason: candidate.reason || 'unreplied_user_message',
            action: result.action,
            providerUsed: result.providerUsed,
            isFallback: returnedFallback,
            status: 'replied',
          });
          if (pacingDelayMs > 0) {
            await new Promise((resolve) => setTimeout(resolve, pacingDelayMs));
          }
        } else {
          skippedCount += 1;
          items.push({
            conversationId: candidate.conversationId,
            senderJid: candidate.senderJid,
            pushName: candidate.pushName,
            messageId: msgId,
            action: result?.action || 'no_matching_rule',
            status: 'skipped_unhandled',
          });
        }
      } catch (err) {
        failedCount += 1;
        processedCooldownMap.set(msgId, {
          timestamp: Date.now(),
          action: 'error',
        });
        items.push({
          conversationId: candidate.conversationId,
          senderJid: candidate.senderJid,
          pushName: candidate.pushName,
          messageId: msgId,
          status: 'failed',
          error: err.message,
        });
      } finally {
        inFlightMessages.delete(msgId);
      }
    }

    const summary = {
      success: true,
      dryRun,
      startedAt,
      finishedAt: new Date().toISOString(),
      scanned: allCandidates.length,
      unrepliedFound: allCandidates.length,
      repliedCount,
      skippedCount,
      failedCount,
      items,
    };

    if (repliedCount > 0 && client?.addLog) {
      client.addLog(
        'UNREPLIED_CATCHUP',
        `Worker membalas ${repliedCount} pesan warga yang belum terjawab (ditemukan: ${allCandidates.length})`,
        'success'
      );
    }

    lastRunSummary = summary;
    return summary;
  } finally {
    isScanRunning = false;
  }
}

/**
 * Trigger a debounced one-shot catch-up shortly after WhatsApp connection opens.
 */
function triggerInitialCatchup(delayMs = 6000) {
  if (initialTimer) {
    clearTimeout(initialTimer);
  }

  initialTimer = setTimeout(() => {
    initialTimer = null;
    processUnrepliedMessages({ limit: 15, maxAgeHours: 24 }).catch((err) => {
      console.error('[UnrepliedReplyWorker] Initial catch-up error:', err.message);
    });
  }, delayMs);

  return initialTimer;
}

function start(intervalMs = DEFAULT_INTERVAL_MS) {
  if (intervalTimer) {
    return;
  }

  console.log(`[UnrepliedReplyWorker] Starting periodic unreplied-message catch-up worker (interval: ${Math.round(intervalMs / 1000)}s)...`);
  intervalTimer = setInterval(() => {
    processUnrepliedMessages({ limit: 10, maxAgeHours: 48 }).catch((err) => {
      console.error('[UnrepliedReplyWorker] Periodic catch-up error:', err.message);
    });
  }, intervalMs);
}

function stop() {
  if (intervalTimer) {
    clearInterval(intervalTimer);
    intervalTimer = null;
  }
  if (initialTimer) {
    clearTimeout(initialTimer);
    initialTimer = null;
  }
}

function getStatus() {
  return {
    isRunning: Boolean(intervalTimer),
    isScanRunning,
    inFlightCount: inFlightMessages.size,
    cooldownCacheSize: processedCooldownMap.size,
    lastRunSummary,
  };
}

function resetStateForTests() {
  inFlightMessages.clear();
  processedCooldownMap.clear();
  lastRunSummary = null;
  isScanRunning = false;
}

module.exports = {
  findUnrepliedConversations,
  processUnrepliedMessages,
  triggerInitialCatchup,
  start,
  stop,
  getStatus,
  resetStateForTests,
};
