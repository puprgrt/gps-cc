const test = require('node:test');
const assert = require('node:assert/strict');

const {
  MessageBurstAggregator,
  mergeBurstItems,
  looksIncompleteOrExpectingFollowUp,
} = require('./messageBurstAggregator');
const MessageHandler = require('../core/MessageHandler');
const aiOrchestrator = require('../core/AIOrchestrator');
const supabaseService = require('./supabaseService');
const complaintService = require('./complaintService');

test('mergeBurstItems combines texts, removes bare media placeholders, and keeps all attachments', () => {
  const merged = mergeBurstItems([
    {
      senderJid: '628111111111@s.whatsapp.net',
      text: 'Assalamualaikum pak',
      type: 'text',
      pushName: 'Warga PUPR',
      receivedAt: 1000,
    },
    {
      senderJid: '628111111111@s.whatsapp.net',
      text: '[Gambar]',
      type: 'image',
      pushName: 'Kang Ujang',
      mediaBase64: 'IMG_B64',
      enrichedMetadata: { mimetype: 'image/jpeg', fileName: 'jalan_rusak.jpg', size: 1200 },
      receivedAt: 2000,
    },
    {
      senderJid: '628111111111@s.whatsapp.net',
      text: 'Surat_Pengantar_RT.pdf',
      type: 'document',
      pushName: 'Kang Ujang',
      mediaBase64: 'PDF_B64',
      enrichedMetadata: { mimetype: 'application/pdf', fileName: 'Surat_Pengantar_RT.pdf', size: 2400 },
      receivedAt: 3000,
    },
    {
      senderJid: '628111111111@s.whatsapp.net',
      text: 'Ini foto jalan amblas di Kec. Samarang beserta surat pengantar RT',
      type: 'text',
      pushName: 'Kang Ujang',
      receivedAt: 4000,
    },
  ]);

  assert.equal(merged.bundledCount, 4);
  assert.equal(merged.pushName, 'Kang Ujang');
  assert.equal(merged.type, 'text');
  assert.equal(
    merged.text,
    'Assalamualaikum pak\n\nIni foto jalan amblas di Kec. Samarang beserta surat pengantar RT'
  );
  assert.equal(merged.attachments.length, 2);
  assert.equal(merged.mediaPayloads.length, 2);
  assert.equal(merged.attachments[0].fileName, 'jalan_rusak.jpg');
  assert.equal(merged.attachments[1].fileName, 'Surat_Pengantar_RT.pdf');
});

test('looksIncompleteOrExpectingFollowUp detects short greetings and bare media', () => {
  assert.equal(looksIncompleteOrExpectingFollowUp({ type: 'text', text: 'Assalamualaikum' }), true);
  assert.equal(
    looksIncompleteOrExpectingFollowUp({
      type: 'image',
      text: '[Gambar]',
      enrichedMetadata: { fileName: 'Foto_Laporan.jpg' },
    }),
    true
  );
  assert.equal(
    looksIncompleteOrExpectingFollowUp({
      type: 'text',
      text: 'Apa saja persyaratan pengajuan PBG rumah tinggal di Garut?',
    }),
    false
  );
});

test('MessageBurstAggregator coalesces burst messages and suppresses partial reply when superseded mid-flight', async () => {
  const flushedBundles = [];
  let runCount = 0;

  const agg = new MessageBurstAggregator({
    defaultQuietMs: 35,
    extendedQuietMs: 60,
    composingGraceMs: 20,
    maxWaitMs: 300,
    onFlush: async (bundle, meta) => {
      runCount += 1;
      if (runCount === 1) {
        // Simulate AI thinking while a second message arrives mid-flight
        await new Promise((r) => setTimeout(r, 40));
        if (meta.isSuperseded()) {
          return { handled: false, superseded: true };
        }
      }
      flushedBundles.push(bundle);
      return { handled: true };
    },
  });

  const p1 = agg.enqueue({
    senderJid: '628999888777@s.whatsapp.net',
    text: 'Saya mau lapor jalan rusak',
    type: 'text',
    messageId: 'm1',
  });

  // Wait until first flush starts running (in-flight), then send follow-up detail!
  await new Promise((r) => setTimeout(r, 45));
  await agg.enqueue({
    senderJid: '628999888777@s.whatsapp.net',
    text: 'Lokasinya di Jl. Raya Samarang dekat pasar',
    type: 'text',
    messageId: 'm2',
  });

  await p1;

  // Should have executed AI twice internally (1 superseded, 1 final),
  // but produced ONLY ONE final non-superseded reply containing BOTH texts!
  assert.equal(flushedBundles.length, 1);
  assert.equal(flushedBundles[0].bundledCount, 2);
  assert.match(flushedBundles[0].text, /Saya mau lapor jalan rusak/);
  assert.match(flushedBundles[0].text, /Lokasinya di Jl\. Raya Samarang dekat pasar/);
});

test('MessageHandler bundles multi-message + document bursts in handleIncoming into ONE AI reply', async () => {
  const origProcessMessage = aiOrchestrator.processMessage;
  const origGetBotSettings = supabaseService.getBotSettings;
  const origGetMenus = supabaseService.getBotMenuFlows;
  const origGetKeywords = supabaseService.getBotKeywords;
  const origGetHistory = supabaseService.getConversationHistory;
  const origSaveMessage = supabaseService.saveMessage;
  const origUpdateConv = supabaseService.updateConversationStatus;
  const origAutoIngest = complaintService.handleAutoIngest;

  const sentReplies = [];
  const aiCalls = [];

  const mockClient = {
    inboundMessagesCache: [],
    presenceCache: new Map(),
    addLog: () => {},
    sendMessageReliable: async (jid, payload) => {
      sentReplies.push({ jid, payload });
      return { key: { id: `bot-${sentReplies.length}` } };
    },
  };

  try {
    supabaseService.getBotSettings = async () => ({
      is_active: true,
      is_menu_active: true,
      is_keyword_active: true,
      min_text_length: 2,
    });
    supabaseService.getBotMenuFlows = async () => [];
    supabaseService.getBotKeywords = async () => [];
    supabaseService.getConversationHistory = async () => [
      {
        id: 'old-bot-1',
        sender_type: 'bot',
        text: 'Ada yang bisa dibantu?',
        timestamp: new Date(Date.now() - 20 * 1000).toISOString(),
      },
      {
        id: 'm-prev-user',
        sender_type: 'user',
        text: 'Punten pak',
        timestamp: new Date(Date.now() - 5 * 1000).toISOString(),
      },
    ];
    supabaseService.saveMessage = async () => true;
    supabaseService.updateConversationStatus = async () => true;
    complaintService.handleAutoIngest = async () => null;

    aiOrchestrator.processMessage = async (req) => {
      aiCalls.push(req);
      return {
        text: 'Terima kasih, laporan Anda sudah kami catat dalam satu kesatuan.',
        providerUsed: 'LOCAL',
        modelName: 'test-model',
        isFromCache: false,
        confidenceScore: 98,
        fallbackHistory: [],
        executionTimeMs: 12,
        routingDecision: { primaryBidang: 'BINA_MARGA', intent: 'INFORMASI', prioritas: 'NORMAL' },
      };
    };

    const handler = new MessageHandler(mockClient, {
      burstOptions: {
        defaultQuietMs: 30,
        extendedQuietMs: 50,
        composingGraceMs: 15,
        maxWaitMs: 250,
      },
    });

    await handler.handleIncoming([
      {
        key: { remoteJid: '628555123456@s.whatsapp.net', fromMe: false, id: 'msg-a' },
        pushName: 'Teh Rina',
        messageTimestamp: Math.floor(Date.now() / 1000),
        message: { conversation: 'Assalamualaikum min' },
      },
      {
        key: { remoteJid: '628555123456@s.whatsapp.net', fromMe: false, id: 'msg-b' },
        pushName: 'Teh Rina',
        messageTimestamp: Math.floor(Date.now() / 1000),
        message: { conversation: 'Saya mau tanya syarat pengajuan KRK dan PBG untuk ruko' },
      },
    ]);

    assert.equal(aiCalls.length, 1, 'AI harus dipanggil hanya 1 kali untuk burst pesan beruntun');
    assert.equal(sentReplies.length, 1, 'Hanya 1 balasan bot yang boleh dikirim ke warga');
    assert.match(aiCalls[0].userText, /Punten pak/);
    assert.match(aiCalls[0].userText, /Assalamualaikum min/);
    assert.match(aiCalls[0].userText, /syarat pengajuan KRK dan PBG/);
    assert.ok(aiCalls[0].sameMinuteContextHint, 'Hint konteks satu kesatuan sesi harus dikirim ke AI');
    assert.equal(
      aiCalls[0].conversationHistory.some((h) => h.id === 'm-prev-user'),
      false,
      'Pesan trailing user yang sudah digabung tidak boleh duplikat di conversationHistory'
    );
  } finally {
    aiOrchestrator.processMessage = origProcessMessage;
    supabaseService.getBotSettings = origGetBotSettings;
    supabaseService.getBotMenuFlows = origGetMenus;
    supabaseService.getBotKeywords = origGetKeywords;
    supabaseService.getConversationHistory = origGetHistory;
    supabaseService.saveMessage = origSaveMessage;
    supabaseService.updateConversationStatus = origUpdateConv;
    complaintService.handleAutoIngest = origAutoIngest;
  }
});
