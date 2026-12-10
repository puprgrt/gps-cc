/**
 * ============================================================================
 * MESSAGE BURST AGGREGATOR (DEBOUNCE & MULTI-MESSAGE COALESCING)
 * PURI AI Assistant — Dinas PUPR Kabupaten Garut
 * ============================================================================
 *
 * Menggabungkan beberapa pesan beruntun (teks, foto, dokumen) dari pengirim
 * yang sama dalam jendela waktu berdekatan (atau saat masih mengetik) menjadi
 * SATU kesatuan konteks sebelum dijawab oleh AI BOT PURI.
 *
 * Melindungi dari:
 * 1. Pengiriman terpecah-pecah dalam 1 menit ("Halo" + "Saya mau lapor" + foto + dokumen)
 * 2. Race condition ketika pesan susulan masuk saat AI sedang memproses pesan pertama
 */

const STANDALONE_CONTROL_COMMANDS = new Set([
  '0',
  'menu',
  'bantuan',
  'help',
  'selesai operator',
  'tutup operator',
  'akhiri operator',
  'putus operator',
  'akhiri sesi',
  'cek pelapor',
  'status operator',
  'info pelapor',
  'format',
  'format tindak lanjut',
  'format lapor',
  'format upt',
  'format bidang',
]);

const PLACEHOLDER_MEDIA_TEXTS = new Set([
  '[gambar]',
  '[dokumen]',
  '[video]',
  '[pesan suara / audio]',
  '[pesan tipe lain]',
]);

const SHORT_GREETING_REGEX =
  /^(?:halo|hai|hello|hi|assalamu['’]?alaikum(?:\s+warahmatullahi\s+wabarakatuh)?|sampurasun|punten|permisi|selamat\s+(?:pagi|siang|sore|malam)|pagi|siang|sore|malam|min|admin|pak|bu|bapak|ibu|kang|teh)(?:\s+puri)?[.!,\s]*$/i;

const INCOMPLETE_OPENING_REGEX =
  /^(?:mau\s+(?:tanya|lapor|konsultasi|bertanya|mengadu)|izin\s+(?:lapor|bertanya|tanya)|tolong\s*(?:min|pak|bu)?|saya\s+mau\s+(?:lapor|tanya|mengadu)|ini\s+(?:foto|dokumen|berkas|laporannya)?)\s*[.:,]*$/i;

function isStandaloneControlCommand(text = '') {
  const clean = String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return STANDALONE_CONTROL_COMMANDS.has(clean);
}

function isMeaningfulUserText(text = '', fileName = '') {
  const trimmed = String(text || '').trim();
  if (!trimmed) return false;
  if (PLACEHOLDER_MEDIA_TEXTS.has(trimmed.toLowerCase())) return false;
  if (fileName && trimmed.toLowerCase() === String(fileName).trim().toLowerCase()) return false;
  return true;
}

function looksIncompleteOrExpectingFollowUp(item = {}) {
  const type = item.type || 'text';
  const fileName = item.enrichedMetadata?.fileName || '';
  const hasRealText = isMeaningfulUserText(item.text, fileName);

  if ((type === 'image' || type === 'document' || type === 'video') && !hasRealText) {
    return true;
  }

  const trimmed = String(item.text || '').trim();
  if (!trimmed) return true;
  if (SHORT_GREETING_REGEX.test(trimmed)) return true;
  if (INCOMPLETE_OPENING_REGEX.test(trimmed)) return true;
  if (trimmed.length <= 18 && !trimmed.includes('?')) return true;

  return false;
}

function mergeBurstItems(items = []) {
  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }

  const latest = items[items.length - 1];
  const textParts = [];
  const seenTexts = new Set();
  const attachments = [];
  const mediaPayloads = [];
  const bundledMessageIds = [];
  const seenAttachmentKeys = new Set();

  let bestPushName = latest.pushName || 'Warga Garut';
  for (const item of items) {
    if (item.pushName && item.pushName !== 'Warga PUPR' && item.pushName !== 'Warga Garut') {
      bestPushName = item.pushName;
    }
    if (item.messageId) {
      bundledMessageIds.push(item.messageId);
    }

    const fileName = item.enrichedMetadata?.fileName || '';
    const rawText = String(item.text || '').trim();
    if (isMeaningfulUserText(rawText, fileName) && !seenTexts.has(rawText)) {
      seenTexts.add(rawText);
      textParts.push(rawText);
    }

    const isMediaItem = item.type === 'image' || item.type === 'document' || item.type === 'video';
    if (isMediaItem) {
      const resolvedMime =
        item.enrichedMetadata?.mimetype || (item.type === 'image' ? 'image/jpeg' : 'application/pdf');
      const resolvedFileName =
        fileName || `lampiran_${attachments.length + 1}.${item.type === 'image' ? 'jpg' : 'pdf'}`;
      const attKey =
        item.messageId ||
        item.enrichedMetadata?.storagePath ||
        `${resolvedFileName}:${item.enrichedMetadata?.size || ''}`;

      if (!seenAttachmentKeys.has(attKey)) {
        seenAttachmentKeys.add(attKey);
        const captionText = isMeaningfulUserText(rawText, fileName) ? rawText : '';
        attachments.push({
          messageId: item.messageId || `att-${Date.now()}-${attachments.length}`,
          type: item.type,
          fileName: resolvedFileName,
          mimetype: resolvedMime,
          size: item.enrichedMetadata?.size || (item.mediaBuffer ? item.mediaBuffer.length : undefined),
          storagePath: item.enrichedMetadata?.storagePath || null,
          storageBucket: item.enrichedMetadata?.storageBucket || null,
          buffer: item.mediaBuffer || null,
          base64: item.mediaBase64 || null,
          caption: captionText,
          uploadedAt: new Date(item.receivedAt || Date.now()).toISOString(),
        });

        if (item.mediaBase64) {
          mediaPayloads.push({
            base64: item.mediaBase64,
            mimetype: resolvedMime,
            fileName: resolvedFileName,
            type: item.type,
          });
        }
      }
    }
  }

  let mergedText = textParts.join('\n\n').trim();
  if (!mergedText && attachments.length > 0) {
    const labels = attachments.map((a) => `${a.fileName} (${a.type})`);
    mergedText = `[Lampiran ${attachments.length} berkas: ${labels.join(', ')}]`;
  } else if (!mergedText) {
    mergedText = String(latest.text || '').trim();
  }

  const primaryAttachment = attachments[0] || null;
  const primaryMedia = mediaPayloads[0] || null;
  const resolvedType = textParts.length > 0 ? 'text' : latest.type || 'text';

  return {
    senderJid: latest.senderJid,
    text: mergedText,
    type: resolvedType,
    pushName: bestPushName,
    cleanPhone: latest.cleanPhone || '',
    messageId: latest.messageId || null,
    bundledMessageIds,
    msgKey: latest.msgKey || null,
    mediaBase64: primaryMedia?.base64 || null,
    enrichedMetadata: primaryAttachment
      ? {
          mimetype: primaryAttachment.mimetype,
          fileName: primaryAttachment.fileName,
          size: primaryAttachment.size,
          storagePath: primaryAttachment.storagePath,
          storageBucket: primaryAttachment.storageBucket,
        }
      : latest.enrichedMetadata || {},
    mediaBuffer: primaryAttachment?.buffer || null,
    attachments,
    mediaPayloads,
    bundledCount: items.length,
    firstReceivedAt: items[0].receivedAt || Date.now(),
    lastReceivedAt: latest.receivedAt || Date.now(),
    rawItems: items,
  };
}

class MessageBurstAggregator {
  constructor(options = {}) {
    this.defaultQuietMs =
      options.defaultQuietMs ??
      (Number.isFinite(Number(process.env.PURI_BURST_DEBOUNCE_MS))
        ? Number(process.env.PURI_BURST_DEBOUNCE_MS)
        : 4500);
    this.extendedQuietMs =
      options.extendedQuietMs ??
      (Number.isFinite(Number(process.env.PURI_BURST_EXTENDED_MS))
        ? Number(process.env.PURI_BURST_EXTENDED_MS)
        : 9500);
    this.composingGraceMs = options.composingGraceMs ?? 3000;
    this.maxWaitMs =
      options.maxWaitMs ??
      (Number.isFinite(Number(process.env.PURI_BURST_MAX_WAIT_MS))
        ? Number(process.env.PURI_BURST_MAX_WAIT_MS)
        : 20000);
    this.presenceProvider = options.presenceProvider || null;
    this.onFlush = options.onFlush || null;

    this.buckets = new Map();
    this.inFlight = new Map(); // senderJid -> { generation, items }
    this.pendingFollowUps = new Map(); // senderJid -> items[]
    this.generationSeq = new Map(); // senderJid -> number
  }

  setPresenceProvider(fn) {
    this.presenceProvider = fn;
  }

  setOnFlush(fn) {
    this.onFlush = fn;
  }

  nextGeneration(senderJid) {
    const next = (this.generationSeq.get(senderJid) || 0) + 1;
    this.generationSeq.set(senderJid, next);
    return next;
  }

  getLatestGeneration(senderJid) {
    return this.generationSeq.get(senderJid) || 0;
  }

  isUserComposing(senderJid) {
    if (typeof this.presenceProvider !== 'function') return false;
    try {
      const presences = this.presenceProvider(senderJid);
      if (!presences || typeof presences !== 'object') return false;
      return Object.values(presences).some(
        (p) => p && (p.lastKnownPresence === 'composing' || p.lastKnownPresence === 'recording')
      );
    } catch {
      return false;
    }
  }

  isSuperseded(senderJid, runGeneration) {
    const pending = this.pendingFollowUps.get(senderJid);
    if (pending && pending.length > 0) return true;
    const bucket = this.buckets.get(senderJid);
    if (bucket && bucket.items.length > 0) return true;
    return this.getLatestGeneration(senderJid) > runGeneration;
  }

  computeWaitMs(bucket) {
    const latest = bucket.items[bucket.items.length - 1];
    const desiredQuiet = looksIncompleteOrExpectingFollowUp(latest)
      ? this.extendedQuietMs
      : this.defaultQuietMs;
    const elapsed = Date.now() - bucket.firstReceivedAt;
    const remainingCap = Math.max(0, this.maxWaitMs - elapsed);
    return Math.min(desiredQuiet, remainingCap);
  }

  enqueue(item, onFlushOverride = null) {
    const senderJid = item?.senderJid;
    if (!senderJid) return Promise.resolve(null);

    const flushCb = onFlushOverride || this.onFlush;
    const normalizedItem = { ...item, receivedAt: item.receivedAt || Date.now() };
    const gen = this.nextGeneration(senderJid);

    // If AI/bot is currently processing an active turn for this sender, queue for re-merge!
    if (this.inFlight.has(senderJid)) {
      const list = this.pendingFollowUps.get(senderJid) || [];
      list.push(normalizedItem);
      this.pendingFollowUps.set(senderJid, list);
      return Promise.resolve({ queuedWhileInFlight: true, generation: gen });
    }

    const existingBucket = this.buckets.get(senderJid);

    // Standalone control command bypasses waiting ONLY when no active burst is buffered
    if (!existingBucket && isStandaloneControlCommand(normalizedItem.text) && normalizedItem.type === 'text') {
      const singleBundle = mergeBurstItems([normalizedItem]);
      return this.executeFlushedBundle(senderJid, singleBundle, gen, flushCb);
    }

    if (existingBucket) {
      if (existingBucket.timer) {
        clearTimeout(existingBucket.timer);
        existingBucket.timer = null;
      }
      existingBucket.items.push(normalizedItem);
      existingBucket.flushCb = flushCb || existingBucket.flushCb;
    } else {
      let resolvePromise;
      const donePromise = new Promise((resolve) => {
        resolvePromise = resolve;
      });
      this.buckets.set(senderJid, {
        firstReceivedAt: normalizedItem.receivedAt,
        items: [normalizedItem],
        timer: null,
        flushCb,
        donePromise,
        resolvePromise,
      });
    }

    const bucket = this.buckets.get(senderJid);
    this.scheduleBucketFlush(senderJid, bucket);
    return bucket.donePromise;
  }

  scheduleBucketFlush(senderJid, bucket) {
    const waitMs = this.computeWaitMs(bucket);
    bucket.timer = setTimeout(() => {
      const elapsed = Date.now() - bucket.firstReceivedAt;
      if (this.isUserComposing(senderJid) && elapsed + this.composingGraceMs <= this.maxWaitMs) {
        bucket.timer = setTimeout(() => {
          void this.flushBucket(senderJid);
        }, this.composingGraceMs);
        return;
      }
      void this.flushBucket(senderJid);
    }, waitMs);
  }

  async flushBucket(senderJid) {
    const bucket = this.buckets.get(senderJid);
    if (!bucket) return null;
    if (bucket.timer) {
      clearTimeout(bucket.timer);
      bucket.timer = null;
    }
    this.buckets.delete(senderJid);

    const bundle = mergeBurstItems(bucket.items);
    const generation = this.getLatestGeneration(senderJid);
    const result = await this.executeFlushedBundle(senderJid, bundle, generation, bucket.flushCb);
    if (typeof bucket.resolvePromise === 'function') {
      bucket.resolvePromise(result);
    }
    return result;
  }

  async executeFlushedBundle(senderJid, initialBundle, initialGen, flushCb) {
    if (!initialBundle || typeof flushCb !== 'function') return null;

    let currentItems = [...(initialBundle.rawItems || [])];
    let currentBundle = initialBundle;
    let currentGen = initialGen;
    let lastResult = null;
    const maxSupersedeLoops = 3;

    for (let attempt = 0; attempt < maxSupersedeLoops; attempt++) {
      this.inFlight.set(senderJid, { generation: currentGen, items: currentItems });
      try {
        lastResult = await flushCb(currentBundle, {
          generation: currentGen,
          isSuperseded: () => this.isSuperseded(senderJid, currentGen),
        });
      } finally {
        this.inFlight.delete(senderJid);
      }

      const queuedPending = this.pendingFollowUps.get(senderJid);
      const bucket = this.buckets.get(senderJid);
      const extraItems = [];
      if (queuedPending && queuedPending.length > 0) {
        extraItems.push(...queuedPending);
        this.pendingFollowUps.delete(senderJid);
      }
      if (bucket && bucket.items.length > 0) {
        if (bucket.timer) clearTimeout(bucket.timer);
        extraItems.push(...bucket.items);
        this.buckets.delete(senderJid);
        if (typeof bucket.resolvePromise === 'function') {
          bucket.resolvePromise(lastResult);
        }
      }

      if (extraItems.length === 0) {
        break;
      }

      // If previous run aborted before sending because new messages arrived mid-flight,
      // merge all items from the burst and re-run once with the full context.
      if (lastResult?.superseded) {
        currentItems = [...currentItems, ...extraItems];
        currentBundle = mergeBurstItems(currentItems);
        currentGen = this.getLatestGeneration(senderJid);
        continue;
      }

      // Previous run already sent a reply; process newly arrived items as a fresh merged bundle
      currentItems = extraItems;
      currentBundle = mergeBurstItems(currentItems);
      currentGen = this.getLatestGeneration(senderJid);
    }

    return lastResult;
  }

  clearAll() {
    for (const bucket of this.buckets.values()) {
      if (bucket.timer) clearTimeout(bucket.timer);
      if (typeof bucket.resolvePromise === 'function') bucket.resolvePromise(null);
    }
    this.buckets.clear();
    this.inFlight.clear();
    this.pendingFollowUps.clear();
  }
}

module.exports = {
  MessageBurstAggregator,
  mergeBurstItems,
  isStandaloneControlCommand,
  isMeaningfulUserText,
  looksIncompleteOrExpectingFollowUp,
};
