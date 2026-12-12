const fs = require('fs');
const path = require('path');
const { GoogleGenAI } = require('@google/genai');
const { downloadMediaMessage, normalizeMessageContent, getContentType } = require('@whiskeysockets/baileys');
const supabaseService = require('../services/supabaseService');
const localDb = require('../services/localDbService'); // Keep for logs if needed
const aiOrchestrator = require('./AIOrchestrator');
const complaintService = require('../services/complaintService');
const bidangForwardingService = require('../services/bidangForwardingService');
const operatorRelayService = require('../services/operatorRelayService');
const fieldFollowUpService = require('../services/fieldFollowUpService');
const followUpFormatService = require('../services/followUpFormatService');
const { MessageBurstAggregator } = require('../services/messageBurstAggregator');
const { tryIngestAssetReportFromBaileys } = require('../services/simasetWaBridge');

class MessageHandler {
  constructor(client, options = {}) {
    this.client = client;
    this.ai = null;
    this.burstAggregator = new MessageBurstAggregator({
      ...(options.burstOptions || {}),
      presenceProvider: (jid) => this.client?.presenceCache?.get(jid),
      onFlush: (bundle, flushMeta) =>
        this.processBotReply({
          ...bundle,
          isSuperseded: flushMeta?.isSuperseded || null,
        }),
    });
  }

  getAiInstance() {
    if (!this.ai && process.env.GEMINI_API_KEY) {
      this.ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    }
    return this.ai;
  }

  async sendPuriReply(senderJid, replyText, isGreeting = false) {
    const logoPath = path.resolve(__dirname, '../../public/puri.png');
    if (isGreeting && fs.existsSync(logoPath)) {
      try {
        await this.client.sendMessageReliable(senderJid, {
          image: fs.readFileSync(logoPath),
          caption: replyText,
          mimetype: 'image/png'
        });
        return;
      } catch (err) {
        console.warn(`[PURI Bot] Gagal mengirim media gambar logo puri.png: ${err.message}. Mengirim sebagai teks biasa...`);
      }
    }
    await this.client.sendMessageReliable(senderJid, { text: replyText });
  }

  formatPuriReply(text) {
    if (!text) return '';
    let cleanText = text.trim();
    
    // Fix Markdown Links: [text](url) -> text (url) or just url
    cleanText = cleanText.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (match, linkText, url) => {
      if (linkText === url) return url;
      return `${linkText} (${url})`;
    });

    // Fix Markdown Bold: **text** -> *text* for WhatsApp
    cleanText = cleanText.replace(/\*\*(.*?)\*\*/g, '*$1*');
    
    if (cleanText.startsWith('🤖') || cleanText.startsWith('🏛️') || cleanText.startsWith('*PURI') || cleanText.startsWith('PURI:')) {
      return cleanText;
    }
    return `🏛️ *PURI (Pelayanan Umum & Informasi PUPR Garut)*\n────────────────────────\n${cleanText}`;
  }

  async handleIncoming(messages) {
    const enqueuePromises = [];

    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue;

      try {
        const senderJid = msg.key.remoteJid;
        // Ignore WhatsApp Status / Broadcast / Newsletter / Channel updates
        if (!senderJid || senderJid === 'status@broadcast' || senderJid.includes('@broadcast') || senderJid.includes('@newsletter') || senderJid.includes('@g.us')) {
          continue;
        }

        const pushName = msg.pushName || 'Warga PUPR';
        let rawDigits = senderJid.split('@')[0].replace(/\D/g, '');
        if (rawDigits.startsWith('0')) {
          rawDigits = '62' + rawDigits.substring(1);
        } else if (rawDigits.startsWith('8')) {
          rawDigits = '62' + rawDigits;
        }
        const cleanPhone = rawDigits || senderJid.split('@')[0];
        
        const { text, type, metadata } = this.extractMessageContent(msg);

        let mediaBase64 = null;
        let mediaBuffer = null;
        let enrichedMetadata = { ...(metadata || {}) };
        if (type === 'document' || type === 'image') {
          try {
            try {
              mediaBuffer = await downloadMediaMessage(
                msg,
                'buffer',
                {},
                { 
                  logger: this.client.waSocket?.logger,
                  reuploadRequest: this.client.waSocket?.updateMediaMessage ? this.client.waSocket.updateMediaMessage.bind(this.client.waSocket) : undefined
                }
              );
            } catch (innerErr) {
              mediaBuffer = await downloadMediaMessage(msg, 'buffer');
            }

            if (mediaBuffer) {
              mediaBase64 = mediaBuffer.toString('base64');
              enrichedMetadata.size = mediaBuffer.length;
              const mime = enrichedMetadata.mimetype || (type === 'image' ? 'image/jpeg' : 'application/pdf');
              try {
                const uploaded = await supabaseService.uploadWhatsAppMedia({
                  buffer: mediaBuffer,
                  conversationId: `conv-${senderJid}`,
                  messageId: msg.key.id,
                  mimetype: mime,
                  type,
                  fileName: enrichedMetadata.fileName || '',
                });
                enrichedMetadata.storagePath = uploaded.storagePath;
                enrichedMetadata.storageBucket = uploaded.bucket;
                enrichedMetadata.fileName = enrichedMetadata.fileName || `Lampiran_${type === 'image' ? 'Foto' : 'Dokumen'}.${type === 'image' ? 'jpg' : 'pdf'}`;
              } catch (storageErr) {
                console.error('[MEDIA_STORAGE_ERROR] Gagal menyimpan lampiran ke Supabase Storage:', storageErr.message);
                this.client.addLog('MEDIA_STORAGE_ERROR', `Gagal menyimpan lampiran privat: ${storageErr.message}`);
                enrichedMetadata.storageError = true;
              }

              this.client.addLog('MEDIA_DOWNLOAD', `Berhasil mengunduh lampiran ${type} (${(mediaBuffer.length / 1024).toFixed(1)} KB) dari ${pushName}`);
            }
          } catch (downloadErr) {
            this.client.addLog('MEDIA_ERROR', `Gagal mengunduh media dari ${pushName}: ${downloadErr.message}`);
          }
        }

        const inboundData = {
          id: msg.key.id,
          sender: 'user',
          text,
          type,
          metadata: enrichedMetadata,
          timestamp: new Date((msg.messageTimestamp || Date.now() / 1000) * 1000).toISOString(),
          status: 'read',
        };

        // Add to cache
        this.client.inboundMessagesCache.unshift({ jid: senderJid, pushName, ...inboundData });
        if (this.client.inboundMessagesCache.length > 200) this.client.inboundMessagesCache.pop();

        this.client.addLog('INBOUND_MESSAGE', `Pesan masuk dari ${pushName || senderJid} [${type}]: "${text.slice(0, 50)}..."`);
        
        // Save to Supabase in non-blocking fashion
        supabaseService.saveMessage(`conv-${senderJid}`, inboundData, { name: pushName, phoneNumber: cleanPhone }).catch(err => {
          console.warn('[MessageHandler] Non-blocking save inbound error:', err.message);
        });
        
        const p = this.burstAggregator.enqueue({
          senderJid,
          text,
          type,
          pushName,
          cleanPhone,
          messageId: msg.key.id,
          msgKey: msg.key,
          mediaBase64,
          enrichedMetadata,
          mediaBuffer,
        });
        enqueuePromises.push(p);
      } catch (msgError) {
        console.error('[MessageHandler] Uncaught error processing inbound message:', msgError);
        this.client.addLog('INBOUND_PROCESSING_ERROR', `Error memproses pesan: ${msgError.message}`, 'error');
      }
    }

    if (enqueuePromises.length > 0) {
      await Promise.allSettled(enqueuePromises);
    }
  }

  /**
   * Shared bot reply pipeline used by both real-time handleIncoming and unreplied catch-up worker.
   * Preserves priority order: staff resolution -> status -> escalation -> menu -> keyword -> AI.
   */
  async processBotReply({
    senderJid,
    text = '',
    type = 'text',
    pushName = 'Warga Garut',
    cleanPhone = '',
    messageId = null,
    msgKey = null,
    mediaBase64 = null,
    enrichedMetadata = {},
    mediaBuffer = null,
    attachments = null,
    mediaPayloads = null,
    bundledCount = 1,
    isSuperseded = null,
  }) {
    if (!senderJid) {
      return { handled: false, action: 'invalid_jid' };
    }

    const resolvedPhone = cleanPhone || `+${senderJid.split('@')[0]}`;

    // Fetch dynamic Bot Settings, Menu Flows, & Keyword Rules with fallback
    let botSettings = { is_active: true, is_menu_active: true, is_keyword_active: true, model: 'auto', min_text_length: 2 };
    let menuFlows = [];
    let keywordRules = [];

    try {
      const [sRes, mRes, kRes] = await Promise.allSettled([
        supabaseService.getBotSettings(),
        supabaseService.getBotMenuFlows(),
        supabaseService.getBotKeywords()
      ]);
      if (sRes.status === 'fulfilled' && sRes.value) botSettings = sRes.value;
      if (mRes.status === 'fulfilled' && mRes.value) menuFlows = mRes.value;
      if (kRes.status === 'fulfilled' && kRes.value) keywordRules = kRes.value;
    } catch (settingsFetchErr) {
      console.warn('[MessageHandler] Error loading dynamic settings, using resilient defaults:', settingsFetchErr.message);
    }

    const cleanInput = (text || '').trim().toLowerCase();

    // Priority -1: Pelaporan Tindak Lanjut Lapangan oleh UPT / Tim Bidang (Format Baku / AI)
    const isStaffResolutionHandled = await this.tryHandleStaffComplaintResolution(
      senderJid,
      text,
      pushName,
      resolvedPhone,
      type,
      mediaBase64,
      enrichedMetadata,
      mediaBuffer,
      msgKey
    );
    if (isStaffResolutionHandled) {
      return { handled: true, action: 'staff_resolution' };
    }

    // Priority -0.75: Laporan Kondisi Aset Infrastruktur SIMASET (#aset / kode aset / QR / lokasi)
    const isSimasetAssetHandled = await tryIngestAssetReportFromBaileys({
      client: this.client,
      senderJid,
      cleanPhone: resolvedPhone,
      pushName,
      messageId,
      text,
      type,
      enrichedMetadata,
      mediaBase64,
    });
    if (isSimasetAssetHandled) {
      return { handled: true, action: 'simaset_asset_report' };
    }

    // Priority -0.5: Balasan Langsung PIC Bidang via WA ke Pelapor Terakhir yang Tersambung
    const isPicRelayHandled = await this.tryHandlePicRelayReply({
      senderJid,
      text,
      type,
      pushName,
      cleanPhone: resolvedPhone,
      msgKey,
      mediaBuffer,
      enrichedMetadata,
    });
    if (isPicRelayHandled) {
      return { handled: true, action: 'pic_relay_forwarded' };
    }

    // Priority 0: Cek Status Permohonan / Tiket
    if (type === 'text') {
      const isStatusHandled = await this.tryHandleStatusCheck(senderJid, text, pushName, resolvedPhone);
      if (isStatusHandled) {
        return { handled: true, action: 'status_check' };
      }
    }

    // Priority 0.5: Human Operator Escalation Request (mengirim Alert + Pesan ke PIC Bidang)
    if (type === 'text') {
      const isEscalateHandled = await this.tryHandleHumanEscalation(senderJid, text, pushName, resolvedPhone, msgKey);
      if (isEscalateHandled) {
        return { handled: true, action: 'human_escalation' };
      }
    }

    // Priority 1: Interactive Menu Key (Check if is_menu_active is enabled)
    const isMenuEnabled = botSettings.is_menu_active ?? true;
    if (isMenuEnabled && type === 'text' && menuFlows.length > 0) {
      const matchedFlow = menuFlows.find(f =>
        f.menu_key.toLowerCase() === cleanInput ||
        (cleanInput === '0' && f.menu_key.toLowerCase() === 'menu') ||
        (cleanInput === 'bantuan' && f.menu_key.toLowerCase() === 'menu') ||
        (cleanInput === 'help' && f.menu_key.toLowerCase() === 'menu')
      );

      if (matchedFlow) {
        const replyText = this.formatPuriReply(matchedFlow.reply_text);
        const botMsgObj = {
          id: `msg-menu-${Date.now()}`,
          sender: 'bot',
          senderName: 'PURI',
          text: replyText,
          timestamp: new Date().toISOString(),
          status: 'sent',
          type: 'text'
        };

        await this.sendPuriReply(senderJid, replyText, matchedFlow.menu_key.toLowerCase() === 'menu');
        await supabaseService.saveMessage(`conv-${senderJid}`, botMsgObj, { name: pushName, phoneNumber: resolvedPhone }).catch(() => {});
        this.client.addLog('MENU_REPLY', `Respon Menu Interaktif [${matchedFlow.menu_key}] dikirim ke ${pushName}`);
        return { handled: true, action: 'menu_reply' };
      }
    }

    // Priority 2: Keyword Reply Rules (Check if is_keyword_active is enabled)
    const isKeywordEnabled = botSettings.is_keyword_active ?? true;
    const isAiEnabled = botSettings.is_active ?? true;
    if (isKeywordEnabled && type === 'text' && keywordRules.length > 0) {
      const greetingKeywords = new Set(['halo', 'hai', 'hi', 'assalamualaikum', 'pagi', 'siang', 'sore', 'malam', 'punten', 'sampurasun', 'halo, puri.']);
      const isDetailedMessage =
        cleanInput.length > 35 ||
        cleanInput.includes('?') ||
        /https?:\/\//i.test(cleanInput) ||
        /\b(jl\.?|jalan|desa|kecamatan|kp\.?|kampung|rt|rw|syarat|cara|bagaimana|kenapa|kapan|berapa|rusak|ambruk|banjir|longsor|pbg|slf|krk|pkkpr)\b/i.test(cleanInput);

      const matchedKeyword = keywordRules.find(k => {
        const kw = (k.keyword || '').toLowerCase().trim();
        if (!kw) return false;
        if (k.match_type === 'EXACT') return cleanInput === kw;

        // Prevent greeting keywords from swallowing full questions/complaints meant for AI
        if (greetingKeywords.has(kw) && isAiEnabled && (cleanInput.length > 25 || isDetailedMessage)) {
          return false;
        }

        if (k.match_type === 'STARTS_WITH') return cleanInput.startsWith(kw);

        // For CONTAINS rules when AI is active, let AI handle detailed questions/complaints
        if (isAiEnabled && isDetailedMessage && cleanInput !== kw) {
          return false;
        }
        return cleanInput.includes(kw); // CONTAINS (default)
      });

      if (matchedKeyword) {
        const replyText = this.formatPuriReply(matchedKeyword.reply_text);
        const botMsgObj = {
          id: `msg-kw-${Date.now()}`,
          sender: 'bot',
          senderName: 'PURI',
          text: replyText,
          timestamp: new Date().toISOString(),
          status: 'sent',
          type: 'text'
        };

        await this.sendPuriReply(senderJid, replyText, false);
        await supabaseService.saveMessage(`conv-${senderJid}`, botMsgObj, { name: pushName, phoneNumber: resolvedPhone }).catch(() => {});
        this.client.addLog('KEYWORD_REPLY', `Respon Kata Kunci [${matchedKeyword.keyword}] dikirim ke ${pushName}`);
        return { handled: true, action: 'keyword_reply' };
      }
    }

    // Priority 3: AI Orchestrator Reply (Check if is_active is enabled)
    const isValidText = text && text.length >= (botSettings.min_text_length || 2);
    const hasBundledAttachments = Array.isArray(attachments) && attachments.length > 0;
    const isMediaMessage = (type === 'document' || type === 'image' || hasBundledAttachments);
    if (isAiEnabled && (isValidText || isMediaMessage)) {
      const resolvedMime = enrichedMetadata?.mimetype || (type === 'image' ? 'image/jpeg' : 'application/pdf');
      const resolvedFileName = enrichedMetadata?.fileName || `lampiran.${type === 'image' ? 'jpg' : 'pdf'}`;
      const mediaPayload = (Array.isArray(mediaPayloads) && mediaPayloads.length > 0)
        ? mediaPayloads[0]
        : (isMediaMessage && mediaBase64)
          ? {
              base64: mediaBase64,
              mimetype: resolvedMime,
              fileName: resolvedFileName,
            }
          : null;
      const resolvedMediaList = (Array.isArray(mediaPayloads) && mediaPayloads.length > 0)
        ? mediaPayloads
        : (mediaPayload ? [mediaPayload] : []);
      const inboundAttachment = hasBundledAttachments
        ? attachments[0]
        : isMediaMessage
          ? {
              messageId: messageId || `att-${Date.now()}`,
              type,
              fileName: resolvedFileName,
              mimetype: resolvedMime,
              size: enrichedMetadata?.size || (mediaBuffer ? mediaBuffer.length : undefined),
              storagePath: enrichedMetadata?.storagePath || null,
              storageBucket: enrichedMetadata?.storageBucket || null,
              buffer: mediaBuffer || null,
              base64: mediaBase64 || null,
              caption: text || '',
              uploadedAt: new Date().toISOString(),
            }
          : null;
      const inboundAttachments = hasBundledAttachments
        ? attachments
        : (inboundAttachment ? [inboundAttachment] : []);

      const aiResult = await this.handleGeminiAiReply(
        senderJid,
        text || `[Lampiran ${type}]`,
        pushName,
        botSettings,
        mediaPayload,
        inboundAttachment,
        {
          inboundAttachments,
          mediaList: resolvedMediaList,
          bundledCount,
          isSuperseded,
        }
      );
      if (aiResult?.superseded) {
        return { handled: false, action: 'superseded', superseded: true };
      }
      const aiHandled = Boolean(aiResult && (aiResult === true || aiResult.handled));
      return {
        handled: aiHandled,
        action: aiHandled ? 'ai_reply' : 'ai_failed',
        providerUsed: aiResult?.providerUsed,
        modelName: aiResult?.modelName,
        isFallback: Boolean(aiResult?.isFallback),
      };
    }

    return { handled: false, action: 'no_matching_rule' };
  }

  extractMessageContent(msg) {
    let rawMessage = msg.message || {};
    if (rawMessage.messageContextInfo && rawMessage.messageContextInfo.message) {
      rawMessage = rawMessage.messageContextInfo.message;
    }
    const m = normalizeMessageContent(rawMessage) || rawMessage;
    const contentType = getContentType(m) || '';

    const imageMsg = m.imageMessage || m.viewOnceMessageV2Extension?.message?.imageMessage;
    if (imageMsg || contentType === 'imageMessage') {
      const img = imageMsg || m[contentType];
      return { 
        text: img?.caption || img?.text || '[Gambar]', 
        type: 'image', 
        metadata: { mimetype: img?.mimetype || 'image/jpeg', fileName: img?.fileName || 'Foto_Laporan.jpg' } 
      };
    }

    const docMsg = m.documentMessage || m.documentWithCaptionMessage?.message?.documentMessage || m.viewOnceMessageV2Extension?.message?.documentMessage;
    if (docMsg || contentType === 'documentMessage' || contentType === 'documentWithCaptionMessage') {
      const doc = docMsg || m.documentMessage || m[contentType];
      return { 
        text: doc?.caption || doc?.fileName || '[Dokumen]', 
        type: 'document', 
        metadata: { fileName: doc?.fileName || 'Lampiran_Dokumen.pdf', mimetype: doc?.mimetype || 'application/pdf' } 
      };
    }

    const vidMsg = m.videoMessage;
    if (vidMsg || contentType === 'videoMessage') {
      const vid = vidMsg || m[contentType];
      return { 
        text: vid?.caption || '[Video]', 
        type: 'video', 
        metadata: { mimetype: vid?.mimetype || 'video/mp4', seconds: vid?.seconds } 
      };
    }

    const audioMsg = m.audioMessage;
    if (audioMsg || contentType === 'audioMessage') {
      const aud = audioMsg || m[contentType];
      return { 
        text: '[Pesan Suara / Audio]', 
        type: 'audio', 
        metadata: { ptt: aud?.ptt, seconds: aud?.seconds } 
      };
    }

    if (m.locationMessage) {
      return { 
        text: '[Berbagi Lokasi]', 
        type: 'location', 
        metadata: { degreesLatitude: m.locationMessage.degreesLatitude, degreesLongitude: m.locationMessage.degreesLongitude } 
      };
    }

    if (m.contactMessage || m.contactsArrayMessage) {
      return { text: '[Kontak]', type: 'contact', metadata: null };
    }

    if (m.pollCreationMessage) {
      return { text: '[Polling] ' + m.pollCreationMessage.name, type: 'poll', metadata: null };
    }

    const textMsg = m.conversation || m.extendedTextMessage?.text || m.text || '';
    if (textMsg) {
      return { 
        text: textMsg, 
        type: 'text', 
        metadata: null 
      };
    }

    return { text: '[Pesan Tipe Lain]', type: 'unknown', metadata: null };
  }

  async handleGeminiAiReply(
    senderJid,
    messageText,
    pushName,
    botSettings = {},
    mediaPayload = null,
    inboundAttachment = null,
    bundleOptions = {}
  ) {
    try {
      const cleanPhone = '+' + senderJid.split('@')[0];
      const convId = `conv-${senderJid}`;
      const inboundAttachments = Array.isArray(bundleOptions.inboundAttachments) && bundleOptions.inboundAttachments.length > 0
        ? bundleOptions.inboundAttachments
        : (inboundAttachment ? [inboundAttachment] : []);
      const mediaList = Array.isArray(bundleOptions.mediaList) && bundleOptions.mediaList.length > 0
        ? bundleOptions.mediaList
        : (mediaPayload ? [mediaPayload] : []);
      const bundledCount = bundleOptions.bundledCount || 1;
      const isSuperseded = bundleOptions.isSuperseded || null;

      // Fetch previous messages for context & coalesce trailing un-replied user messages from the same session
      let conversationHistory = (await supabaseService.getConversationHistory(convId, 12)) || [];
      const trailingUserMsgs = [];
      while (
        conversationHistory.length > 0 &&
        conversationHistory[conversationHistory.length - 1].sender_type === 'user'
      ) {
        trailingUserMsgs.unshift(conversationHistory.pop());
      }

      const noiseTexts = new Set(['[gambar]', '[dokumen]', '[video]', '[pesan tipe lain]']);
      const nowMs = Date.now();
      const recentTrailingTexts = trailingUserMsgs
        .filter((m) => {
          const ts = m.timestamp ? new Date(m.timestamp).getTime() : nowMs;
          const isRecentSameSession = nowMs - ts <= 5 * 60 * 1000;
          const t = String(m.text || '').trim();
          return isRecentSameSession && t && !noiseTexts.has(t.toLowerCase());
        })
        .map((m) => String(m.text).trim());

      const normalizedCurrent = String(messageText || '').trim();
      const missingEarlierParts = recentTrailingTexts.filter(
        (t) => !normalizedCurrent.includes(t)
      );
      const effectiveMessageText =
        missingEarlierParts.length > 0
          ? `${missingEarlierParts.join('\n\n')}\n\n${normalizedCurrent}`.trim()
          : normalizedCurrent;

      const lastBotMsg =
        conversationHistory.length > 0
          ? conversationHistory[conversationHistory.length - 1]
          : null;
      const lastBotMs = lastBotMsg?.timestamp ? new Date(lastBotMsg.timestamp).getTime() : 0;
      const isSameMinuteAfterBot = Boolean(lastBotMs && nowMs - lastBotMs <= 90 * 1000);
      const isMultiBubble =
        bundledCount > 1 || missingEarlierParts.length > 0 || isSameMinuteAfterBot;

      const sameMinuteContextHint = isMultiBubble
        ? [
            'Pengguna mengirimkan beberapa pesan dan/atau lampiran dokumen/foto secara beruntun dalam satu sesi waktu yang berdekatan (menit yang sama).',
            'Pahami seluruh rangkaian teks dan lampiran tersebut sebagai SATU kesatuan pertanyaan, pengaduan, atau pelaporan yang saling berhubungan.',
            isSameMinuteAfterBot
              ? 'Jangan mengulang sapaan atau jawaban yang baru saja Anda kirim dalam 1 menit terakhir; lanjutkan/lengkapi informasi secara ringkas, menyatu, dan terfokus.'
              : 'Berikan SATU jawaban yang terpadu, terstruktur, dan langsung menjawab keseluruhan maksud pengguna.',
          ].join(' ')
        : undefined;

      // Call PURI Multi-Modal AI Orchestrator 2026 (Free Tier / Local Fallback + 6-Tier Routing)
      const orchestratorResult = await aiOrchestrator.processMessage({
        conversationId: convId,
        senderName: pushName,
        userText: effectiveMessageText,
        mediaPayload: mediaPayload || undefined,
        mediaList,
        bundledCount: Math.max(bundledCount, 1 + missingEarlierParts.length),
        sameMinuteContextHint,
        preferredModel: botSettings.model || 'auto',
        customSystemPrompt: botSettings.system_prompt || undefined,
        conversationHistory: conversationHistory,
      });

      // Race-condition guard: if the user sent another follow-up message while AI was thinking,
      // suppress sending this partial reply so BurstAggregator can merge & send ONE complete reply.
      if (typeof isSuperseded === 'function' && isSuperseded()) {
        this.client.addLog(
          'AI_REPLY_SUPERSEDED',
          `Pesan susulan masuk saat AI memproses pesan ${pushName}; menggabungkan konteks untuk 1 balasan terpadu.`
        );
        return { handled: false, superseded: true };
      }

      const rawReply = orchestratorResult.text;
      
      if (rawReply) {
        const replyText = this.formatPuriReply(rawReply);
        
        // Prepare Bot message object including 6-Tier PURI Routing metadata
        const botMsgObj = {
          id: `msg-${Date.now()}`,
          sender: 'bot',
          senderName: 'PURI',
          text: replyText,
          timestamp: new Date().toISOString(),
          status: 'sent',
          type: 'text',
          metadata: {
            aiOrchestrator: {
              providerUsed: orchestratorResult.providerUsed,
              modelName: orchestratorResult.modelName,
              isFromCache: orchestratorResult.isFromCache,
              confidenceScore: orchestratorResult.confidenceScore,
              fallbackHistory: orchestratorResult.fallbackHistory,
              executionTimeMs: orchestratorResult.executionTimeMs,
              routingDecision: orchestratorResult.routingDecision,
              linkVerification: orchestratorResult.linkVerification,
              bundledCount: Math.max(bundledCount, 1 + missingEarlierParts.length),
            },
          },
        };

        await this.sendPuriReply(senderJid, replyText, false);
        await supabaseService.saveMessage(convId, botMsgObj, { name: pushName, phoneNumber: cleanPhone });

        // --- Otomatis Tangkap Ringkasan Laporan Pengaduan & Catat Tiket Pengaduan ---
        const complaintTicket = await complaintService.handleAutoIngest(
          replyText,
          effectiveMessageText,
          {
            name: pushName,
            phoneNumber: cleanPhone,
            senderJid,
            conversationId: convId,
            attachment: inboundAttachment,
            attachments: inboundAttachments,
            linkVerification: orchestratorResult.linkVerification,
          },
          orchestratorResult.routingDecision,
          this.client
        );

        if (complaintTicket) {
          this.client.addLog(
            'COMPLAINT_REGISTERED',
            `Pengaduan resmi [${complaintTicket.nomorTiket}] (${complaintTicket.prioritas}) tercatat untuk ${pushName}: ${complaintTicket.judul.slice(0, 60)}`
          );
        }

        // Update conversation status & 6-Tier PURI Routing metadata
        const shouldEscalate = 
          complaintTicket !== null ||
          orchestratorResult.routingDecision?.isEmergency === true ||
          (orchestratorResult.confidenceScore && orchestratorResult.confidenceScore < 85) ||
          orchestratorResult.routingDecision?.intent === 'PENGADUAN';

        await supabaseService.updateConversationStatus(
          convId,
          shouldEscalate ? 'pending' : 'bot_handling',
          {
            category: complaintTicket ? 'PENGADUAN' : 'UMUM',
            bidang: complaintTicket ? complaintTicket.bidang : (orchestratorResult.routingDecision?.primaryBidang || 'SEKRETARIAT'),
            prioritas: complaintTicket ? complaintTicket.prioritas : (orchestratorResult.routingDecision?.prioritas || 'NORMAL'),
            layanan: complaintTicket ? 'Pengaduan Masyarakat' : 'Informasi Umum',
            assigned_operator: orchestratorResult.routingDecision?.assignedOperatorId || 'OP-SEKRETARIAT-01',
            smart_labels: complaintTicket 
              ? ['Pengaduan', complaintTicket.kategori, complaintTicket.bidang] 
              : (orchestratorResult.routingDecision?.smartLabels || ['Informasi'])
          }
        );

        // Structured logging for AI Cost & Performance Dashboard
        const logTag = orchestratorResult.isFromCache
          ? 'AI_CACHE_HIT'
          : `AI_${orchestratorResult.providerUsed}_REPLY`;
        const logMsg = `Respon [${orchestratorResult.providerUsed} - ${orchestratorResult.modelName}] dikirim ke ${pushName} (${orchestratorResult.executionTimeMs}ms, Conf: ${orchestratorResult.confidenceScore}%)`;
        this.client.addLog(logTag, logMsg);
        
        console.log(`[PURI_ORCHESTRATOR] ${logMsg} | Routing Bidang: ${orchestratorResult.routingDecision?.primaryBidang}`);
        
        // --- SPMS Integration: Catch SURVEY_SUBMISSION ---
        if (orchestratorResult.routingDecision?.intent === 'SURVEY_SUBMISSION') {
          console.log(`[SPMS] Menangkap submission survei dari ${pushName}`);
          
          // Simple extraction logic: extract first number 1-10 as NPS, determine sentiment
          let npsScore = 8; // default
          const scoreMatch = messageText.match(/\b([1-9]|10)\b/);
          if (scoreMatch) {
             npsScore = parseInt(scoreMatch[1], 10);
          }
          
          let sentimen = 'NETRAL';
          if (npsScore >= 9) sentimen = 'POSITIF';
          else if (npsScore <= 6) sentimen = 'NEGATIF';

          // Simulate scoring dimensions based on overall score
          const baseDim = (npsScore / 10) * 5;
          const dimensions = {
            kemudahan_informasi: Math.min(5, Math.max(1, Math.round(baseDim))),
            kecepatan_pelayanan: Math.min(5, Math.max(1, Math.round(baseDim))),
            keramahan_petugas: Math.min(5, Math.max(1, Math.round(baseDim))),
            kepuasan_keseluruhan: Math.min(5, Math.max(1, Math.round(baseDim)))
          };

          await supabaseService.saveSurveyResponse({
            name: pushName,
            phoneNumber: cleanPhone,
            layanan: orchestratorResult.routingDecision.layanan || 'INFORMASI',
            channel: 'WHATSAPP',
            npsScore,
            sentimen,
            comment: messageText,
            dimensions,
            ticketId: orchestratorResult.routingDecision.ticketId
          });
        }

        // --- Auto-Forward Permohonan Baru / Konsultasi ke WhatsApp Bidang Terkait ---
        if (!complaintTicket && (orchestratorResult.routingDecision?.intent === 'PERMOHONAN_BARU' || orchestratorResult.routingDecision?.intent === 'PERMOHONAN' || orchestratorResult.routingDecision?.intent === 'KONSULTASI')) {
          try {
            const bidangForwardingService = require('../services/bidangForwardingService');
            const targetBidang = orchestratorResult.routingDecision.primaryBidang || 'SEKRETARIAT';
            const forwardSettings = await bidangForwardingService.getSettings();
            const contact = forwardSettings.contacts ? forwardSettings.contacts[targetBidang] : null;

            if (forwardSettings.isEnabled && contact && contact.isActive && contact.autoForwardPermohonan) {
              console.log(`[MessageHandler] 🚀 Mem-forward otomatis permohonan ke WA ${contact.namaBidang} (${contact.nomorWa})`);
              bidangForwardingService.dispatchForward({
                type: 'PERMOHONAN',
                bidang: targetBidang,
                ticketNumber: orchestratorResult.routingDecision.ticketId || `REQ-${Date.now().toString().slice(-6)}`,
                conversationId: convId,
                pelaporName: pushName,
                pelaporPhone: cleanPhone,
                pelaporJid: senderJid,
                lokasi: 'Kabupaten Garut',
                layanan: orchestratorResult.routingDecision.layanan || 'Layanan Publik PUPR',
                judul: `Permohonan ${orchestratorResult.routingDecision.layanan || 'Teknis PUPR'}`,
                deskripsi: effectiveMessageText,
                rawReportText: effectiveMessageText,
                attachments: inboundAttachments.length > 0 ? inboundAttachments : undefined,
                prioritas: orchestratorResult.routingDecision.prioritas || 'NORMAL',
                catatanDisposisi: `Diteruskan otomatis oleh AI PURI (Intent: ${orchestratorResult.routingDecision.intent}).`,
                dispatchedBy: 'AI PURI Auto-Forward Engine'
              }, this.client).catch(e => console.error('[MessageHandler] Gagal auto-forward permohonan:', e.message));
            }
          } catch (fwdErr) {
            console.warn('[MessageHandler] Warning auto-forward permohonan:', fwdErr.message);
          }
        }
        
        return {
          handled: true,
          providerUsed: orchestratorResult.providerUsed,
          modelName: orchestratorResult.modelName,
          isFallback: orchestratorResult.modelName === 'puri-smart-knowledge-fallback',
        };
      }
      return { handled: false };
    } catch (error) {
      console.error('[MessageHandler] Gagal mengirim balasan PURI AI Orchestrator:', error.message);
      this.client.addLog('AI_ORCHESTRATOR_ERROR', `Gagal merespons AI: ${error.message}`, 'error');
      return { handled: false };
    }
  }

  async tryHandleStatusCheck(senderJid, text, pushName, cleanPhone) {
    // Delegated to AIOrchestrator and SpreadsheetService for smart contextual responses.
    return false;
  }

  async tryHandlePicRelayReply({
    senderJid,
    text = '',
    type = 'text',
    pushName = 'PIC Bidang PUPR',
    cleanPhone = '',
    msgKey = null,
    mediaBuffer = null,
    enrichedMetadata = {},
  }) {
    try {
      const settings = await bidangForwardingService.getSettings();
      const picMatch = operatorRelayService.findPicBidangBySender({
        senderJid,
        cleanPhone,
        msgKey,
        settings,
      });
      if (!picMatch) return false;

      const picPhone = picMatch.normalizedPicPhone;

      if (type === 'text' && operatorRelayService.isCloseRelayCommand(text)) {
        const closed = operatorRelayService.closeSessionForPic(picPhone);
        const replyText = closed
          ? `✅ Sesi sambungan operator dengan pelapor *${closed.citizenName}* (${closed.citizenPhone}) telah ditutup.`
          : 'ℹ️ Saat ini tidak ada sesi pelapor yang aktif tersambung.';
        await this.sendPuriReply(senderJid, replyText, false);
        this.client.addLog('OPERATOR_SESSION_CLOSED', `PIC ${picMatch.contact.namaBidang} (${picPhone}) menutup sesi operator.`);
        return true;
      }

      if (type === 'text' && operatorRelayService.isStatusRelayCommand(text)) {
        const active = operatorRelayService.getActiveSessionForPic(picPhone);
        const replyText = active
          ? `ℹ️ *PELAPOR TERAKHIR TERSAMBUNG*\n• Nama: *${active.citizenName}*\n• Kontak: ${active.citizenPhone}\n• Bidang: ${active.namaBidang}\n• Pesan: "${active.lastMessageText || '-'}"`
          : 'ℹ️ Belum ada pelapor yang tersambung ke akun PIC Anda.';
        await this.sendPuriReply(senderJid, replyText, false);
        return true;
      }

      const activeSession = operatorRelayService.getActiveSessionForPic(picPhone);
      if (!activeSession) {
        return false;
      }

      // Skip forwarding if PIC is clearly invoking a menu command for the bot itself
      if (type === 'text' && /^(?:0|menu|bantuan|help|#\S+)$/i.test(String(text || '').trim())) {
        return false;
      }

      const hasMedia = Boolean(mediaBuffer && (type === 'image' || type === 'document'));
      const forwardedText = operatorRelayService.formatCitizenForwardFromPic({
        session: activeSession,
        text: String(text || '').trim(),
        hasMedia,
      });

      if (type === 'image' && mediaBuffer) {
        await this.client.sendMessageReliable(activeSession.citizenJid, {
          image: mediaBuffer,
          mimetype: enrichedMetadata?.mimetype || 'image/jpeg',
          caption: forwardedText,
        });
      } else if (type === 'document' && mediaBuffer) {
        await this.client.sendMessageReliable(activeSession.citizenJid, {
          document: mediaBuffer,
          mimetype: enrichedMetadata?.mimetype || 'application/pdf',
          fileName: enrichedMetadata?.fileName || 'Lampiran_Bidang_PUPR.pdf',
          caption: forwardedText,
        });
      } else {
        await this.client.sendMessageReliable(activeSession.citizenJid, {
          text: forwardedText,
        });
      }

      operatorRelayService.touchSession(picPhone);

      const savedOperatorMsg = {
        id: `msg-pic-fwd-${Date.now()}`,
        sender: 'operator',
        senderName: activeSession.picName || pushName,
        text: forwardedText,
        timestamp: new Date().toISOString(),
        status: 'sent',
        type: hasMedia ? type : 'text',
      };
      await supabaseService
        .saveMessage(activeSession.citizenConvId, savedOperatorMsg, {
          name: activeSession.citizenName,
          phoneNumber: activeSession.citizenPhone,
        })
        .catch(() => {});

      await this.client.sendMessageReliable(senderJid, {
        text: `✅ Balasan Anda diteruskan ke pelapor terakhir: *${activeSession.citizenName}* (${activeSession.citizenPhone}).\n_Ketik *SELESAI OPERATOR* untuk menutup sesi._`,
      });

      this.client.addLog(
        'OPERATOR_PIC_REPLY_FORWARDED',
        `Balasan WA PIC ${activeSession.namaBidang} (${picPhone}) diteruskan ke pelapor ${activeSession.citizenName} (${activeSession.citizenPhone})`
      );
      return true;
    } catch (err) {
      console.warn('[MessageHandler] Warning pada tryHandlePicRelayReply:', err.message);
      return false;
    }
  }

  async tryHandleHumanEscalation(senderJid, text, pushName, cleanPhone, msgKey = null) {
    if (!operatorRelayService.isOperatorRequestMessage(text)) return false;

    const convId = `conv-${senderJid}`;
    let recentContextLines = [];
    let conversationBidang = null;

    try {
      const history = await supabaseService.getConversationHistory(convId, 6);
      if (Array.isArray(history) && history.length > 0) {
        recentContextLines = history
          .filter((h) => h.sender_type === 'user' && h.text && h.text !== text)
          .slice(-3)
          .map((h) => String(h.text).slice(0, 140));
      }

      if (supabaseService.supabase) {
        const { data: convRow } = await supabaseService.supabase
          .from('wa_conversations')
          .select('bidang')
          .eq('id', convId)
          .maybeSingle();
        if (convRow?.bidang) {
          conversationBidang = convRow.bidang;
        }
      }
    } catch {
      // Proceed cleanly without DB history if offline
    }

    const combinedContextText = [text, ...recentContextLines].join(' ');
    const preferredBidang = operatorRelayService.detectTargetBidangForOperatorMessage(
      combinedContextText,
      conversationBidang
    );

    let settings = null;
    try {
      settings = await bidangForwardingService.getSettings();
    } catch {
      settings = bidangForwardingService.readLocalSettings();
    }

    const resolvedPic = operatorRelayService.resolveActiveContactForBidang(settings, preferredBidang);
    let alertDispatched = false;

    const resolvedCitizenPhone =
      operatorRelayService
        .collectCandidatePhones({ senderJid, cleanPhone, msgKey, authDir: operatorRelayService.authDir })[0] ||
      cleanPhone ||
      senderJid.split('@')[0];

    if (resolvedPic) {
      const alertText = operatorRelayService.formatPicAlertMessage({
        contact: resolvedPic.contact,
        bidang: resolvedPic.bidang,
        pushName,
        cleanPhone: resolvedCitizenPhone,
        text,
        recentContextLines,
      });

      try {
        await this.client.sendMessageReliable(resolvedPic.picJid, { text: alertText });
        alertDispatched = true;

        operatorRelayService.registerConnectedSession({
          picPhone: resolvedPic.picPhone,
          bidang: resolvedPic.bidang,
          namaBidang: resolvedPic.contact.namaBidang,
          picName: resolvedPic.contact.namaPejabat,
          citizenJid: senderJid,
          citizenConvId: convId,
          citizenPhone: resolvedCitizenPhone,
          citizenName: pushName,
          lastMessageText: text,
          source: 'OPERATOR_ESCALATION',
        });

        this.client.addLog(
          'OPERATOR_ALERT_SENT',
          `Alert & pesan warga "${pushName}" (${resolvedCitizenPhone}) dikirim ke PIC ${resolvedPic.contact.namaBidang} (${resolvedPic.picPhone})`
        );
      } catch (picErr) {
        console.warn(`[MessageHandler] Gagal kirim alert operator ke PIC ${resolvedPic.picPhone}:`, picErr.message);
        this.client.addLog(
          'OPERATOR_ALERT_ERROR',
          `Gagal mengirim alert operator ke PIC ${resolvedPic.contact.namaBidang}: ${picErr.message}`,
          'warn'
        );
      }
    }

    const picTargetDesc = resolvedPic
      ? `*${resolvedPic.contact.namaPejabat || 'PIC Bidang'}* (${resolvedPic.contact.namaBidang})`
      : '*Operator Bidang Pelayanan PUPR Garut*';

    const replyText =
      `🏛️ *PURI (Pelayanan Umum & Informasi PUPR Garut)*\n` +
      `────────────────────────\n` +
      `🙏 *PENGALIHAN KE OPERATOR / PIC BIDANG*\n\n` +
      `Pesan Anda telah kami teruskan secara otomatis ${alertDispatched ? 'beserta notifikasi prioritas ' : ''}ke ${picTargetDesc}.\n` +
      `Petugas kami dapat membalas langsung obrolan ini (jam kerja Senin–Jumat, 08:00–15:30 WIB, atau respon cepat layanan darurat).\n\n` +
      `Terima kasih atas kesabaran Anda!`;

    const botMsgObj = {
      id: `msg-esc-${Date.now()}`,
      sender: 'bot',
      senderName: 'PURI',
      text: replyText,
      timestamp: new Date().toISOString(),
      status: 'sent',
      type: 'text',
    };

    await this.sendPuriReply(senderJid, replyText, false);
    await supabaseService.saveMessage(convId, botMsgObj, { name: pushName, phoneNumber: resolvedCitizenPhone });
    await supabaseService.updateConversationStatus(convId, 'pending', {
      prioritas: 'TINGGI',
      bidang: resolvedPic?.bidang || preferredBidang || 'SEKRETARIAT',
      smart_labels: ['Eskalasi Operator', 'Alert PIC Bidang'],
      assigned_operator: resolvedPic?.contact?.namaPejabat || 'OP-SEKRETARIAT-01 (Online)',
    });
    this.client.addLog('ESCALATION_TRIGGERED', `Warga ${pushName} meminta terhubung dengan Operator (${resolvedPic?.bidang || preferredBidang})`);
    return true;
  }

  /**
   * Flow Tindak Lanjut Lapangan UPT & Tim Bidang via WhatsApp:
   * - Mengenali Format Baku (`LAPOR TINDAK LANJUT ...`) maupun pesan alami dari nomor WA resmi UPT / Bidang
   * - Alur UPT: UPT mengirim pesan -> GPS mencatat -> Forward ke PIC Bidang & Pelapor/Pengadu
   * - Mendukung permintaan format (`FORMAT` / `FORMAT TINDAK LANJUT`) & fallback perintah staf (`JAWAB #TKT-...`)
   */
  async tryHandleStaffComplaintResolution(
    senderJid,
    text,
    pushName,
    cleanPhone,
    type,
    mediaBase64,
    enrichedMetadata,
    mediaBuffer,
    msgKey = null
  ) {
    if (!text && type !== 'image' && type !== 'document') return false;

    const rawText = String(text || '').trim();
    const hasMediaProof = Boolean((type === 'image' || type === 'document') && mediaBuffer);
    const senderCtx = await fieldFollowUpService.identifySenderContext({
      senderJid,
      cleanPhone,
      msgKey,
    });

    const parsed = await aiOrchestrator.extractFieldFollowUpReport(rawText, {
      hasMedia: hasMediaProof,
      senderRole: senderCtx?.role || null,
    });

    if (parsed.isFormatRequest && senderCtx) {
      const unitName =
        senderCtx.role === 'UPT' ? senderCtx.namaUpt : senderCtx.namaBidang;
      const formatReply =
        `🏛️ *FORMAT BAKU TINDAK LANJUT LAPANGAN — DINAS PUPR GARUT*\n` +
        `────────────────────────\n` +
        `Yth. *${senderCtx.namaPejabat || pushName}* (${unitName}),\n\n` +
        `${followUpFormatService.buildFormatInstructionBlock({
          ticketNumber: 'TKT-YYYYMMDD-001',
          unitPelapor: unitName,
          petugas: senderCtx.namaPejabat || pushName,
          lokasi: senderCtx.role === 'UPT' ? `Kec. ${senderCtx.kecamatan}` : 'Lokasi Kejadian',
          recipientRole: senderCtx.role,
        })}`;
      await this.sendPuriReply(senderJid, formatReply, false);
      this.client.addLog('FORMAT_BAKU_SENT', `Format baku dikirim ke ${unitName} (${senderCtx.phone})`);
      return true;
    }

    if (!parsed.isFollowUpCandidate) {
      return false;
    }

    const ticket = parsed.ticketNumber
      ? complaintService.findComplaintByAnyNumber(parsed.ticketNumber)
      : null;

    if (!ticket) {
      if (senderCtx?.role === 'UPT' || parsed.hasStandardHeader) {
        const unitLabel =
          senderCtx?.role === 'UPT'
            ? senderCtx.namaUpt
            : senderCtx?.namaBidang || 'Petugas Lapangan';
        const openTickets = complaintService
          .getAllComplaints({})
          .filter((c) => {
            if (c.status === 'SELESAI' || c.status === 'DITOLAK') return false;
            if (senderCtx?.role === 'UPT' && senderCtx.kecamatan) {
              return (
                String(c.kecamatan || '').toLowerCase().includes(senderCtx.kecamatan.toLowerCase()) ||
                String(c.lokasi || '').toLowerCase().includes(senderCtx.kecamatan.toLowerCase())
              );
            }
            return true;
          })
          .slice(0, 5);

        const listBlock =
          openTickets.length > 0
            ? `\n\n📋 *Daftar Tiket Aktif Terkait:*\n${openTickets
                .map((t) => `• *${t.nomorTiket}* — ${t.judul} (${t.lokasi})`)
                .join('\n')}`
            : '';

        const guideMsg =
          `⚠️ *NOMOR TIKET BELUM DITEMUKAN / BELUM TERCANTUM*\n` +
          `────────────────────────\n` +
          `Yth. *${senderCtx?.namaPejabat || pushName}* (${unitLabel}),\n` +
          `${parsed.ticketNumber ? `Tiket *${parsed.ticketNumber}* belum ditemukan di sistem GPS-CC.` : 'Pesan tindak lanjut belum mencantumkan Nomor Tiket yang valid.'}` +
          `${listBlock}\n\n` +
          `${followUpFormatService.buildFormatInstructionBlock({
            ticketNumber: openTickets[0]?.nomorTiket || 'TKT-YYYYMMDD-001',
            unitPelapor: unitLabel,
            petugas: senderCtx?.namaPejabat || pushName,
            lokasi: openTickets[0]?.lokasi || 'Lokasi Kejadian',
            recipientRole: senderCtx?.role || 'UPT',
          })}`;

        await this.sendPuriReply(senderJid, guideMsg, false);
        return true;
      }
      return false;
    }

    const attachments = hasMediaProof
      ? [
          {
            type: type === 'document' ? 'document' : 'image',
            buffer: mediaBuffer,
            base64: mediaBase64 || mediaBuffer.toString('base64'),
            fileName:
              enrichedMetadata?.fileName ||
              `Bukti_${ticket.nomorTiket}.${type === 'image' ? 'jpg' : 'pdf'}`,
            mimetype:
              enrichedMetadata?.mimetype ||
              (type === 'image' ? 'image/jpeg' : 'application/pdf'),
            size: mediaBuffer.length,
          },
        ]
      : [];

    const reporterRole = senderCtx?.role === 'BIDANG' ? 'BIDANG' : 'UPT';
    const unitPelapor =
      parsed.unitPelapor ||
      (senderCtx?.role === 'UPT'
        ? senderCtx.namaUpt
        : senderCtx?.role === 'BIDANG'
          ? senderCtx.namaBidang
          : 'Tim Lapangan PUPR');
    const reporterName =
      parsed.petugas || senderCtx?.namaPejabat || pushName || 'Petugas Lapangan PUPR';

    const result = await fieldFollowUpService.processFieldFollowUp(
      {
        ticketNumber: ticket.nomorTiket,
        uptId: senderCtx?.role === 'UPT' ? senderCtx.uptId : undefined,
        kecamatan: senderCtx?.role === 'UPT' ? senderCtx.kecamatan : ticket.kecamatan,
        namaUpt: senderCtx?.role === 'UPT' ? senderCtx.namaUpt : undefined,
        reporterRole,
        reporterName,
        reporterPhone: senderCtx?.phone || cleanPhone,
        unitPelapor,
        tahap: parsed.tahap,
        progresPersen: parsed.progresPersen,
        lokasi: parsed.lokasi || ticket.lokasi,
        uraianTindakan: parsed.uraianTindakan,
        kendala: parsed.kendala,
        attachments,
        sourceChannel: reporterRole === 'BIDANG' ? 'WHATSAPP_BIDANG' : 'WHATSAPP_UPT',
        parsedBy: parsed.parsedBy || 'FORMAT_BAKU',
        rawMessage: rawText,
        forwardToBidang: reporterRole === 'UPT',
        forwardToPelapor: true,
      },
      this.client
    );

    if (!result.success) {
      return false;
    }

    const rpt = result.report;
    const bidangStatusLine =
      reporterRole === 'UPT'
        ? rpt.forwardStatus.picBidang.sent
          ? `✅ Terkirim ke *${rpt.forwardStatus.picBidang.targetName || ticket.bidang}* (+${rpt.forwardStatus.picBidang.targetWa})`
          : `⚠️ Tidak terkirim (${rpt.forwardStatus.picBidang.error || 'Nomor WA Bidang belum diatur'})`
        : rpt.forwardStatus.picUpt?.sent
          ? `✅ Koordinasi terkirim ke *${rpt.forwardStatus.picUpt.targetName}*`
          : 'ℹ️ Laporan berasal dari Tim Bidang';

    const pelaporStatusLine = rpt.forwardStatus.pelapor.sent
      ? `✅ Terkirim ke *${ticket.pelapor}* (+${rpt.forwardStatus.pelapor.targetWa})`
      : `⚠️ Tidak terkirim (${rpt.forwardStatus.pelapor.error || 'Kontak pelapor tidak tersedia'})`;

    const staffReply =
      `✅ *LAPORAN TINDAK LANJUT BERHASIL DICATAT GPS-CC*\n` +
      `────────────────────────\n` +
      `📋 *Nomor Tiket:* ${ticket.nomorTiket}\n` +
      `🏢 *Unit Pelapor:* ${rpt.unitPelapor}\n` +
      `👷 *Petugas:* ${rpt.reporterName}\n` +
      `⚡ *Tahap / Status:* *${rpt.tahap}* (${rpt.progresPersen}% → Tiket *${rpt.ticketStatus}*)\n` +
      `📍 *Lokasi:* ${rpt.lokasi}\n\n` +
      `📝 *Uraian Tindakan:*\n"${rpt.uraianTindakan}"\n` +
      `${rpt.kendala ? `⚠️ *Kendala:* ${rpt.kendala}\n` : ''}` +
      `📸 *Lampiran Bukti:* ${rpt.attachments.length > 0 ? 'Foto/Dokumen Tersimpan & Ikut Diteruskan' : 'Tanpa Lampiran'}\n` +
      `────────────────────────\n` +
      `📡 *Status Auto-Workflow:*\n` +
      `• GPS Command Center: ✅ Tercatat\n` +
      `• Forward PIC Bidang: ${bidangStatusLine}\n` +
      `• Forward Pelapor: ${pelaporStatusLine}\n\n` +
      `_Terima kasih atas pelaporan cepat rekan-rekan lapangan Dinas PUPR Garut._ 👷‍♂️✨`;

    await this.sendPuriReply(senderJid, staffReply, false);
    return true;
  }
}

module.exports = MessageHandler;
