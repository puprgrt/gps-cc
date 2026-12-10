const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  OperatorRelayService,
  normalizePhoneDigits,
  isOperatorRequestMessage,
  isCloseRelayCommand,
  detectTargetBidangForOperatorMessage,
  resolveActiveContactForBidang,
} = require('./operatorRelayService');
const MessageHandler = require('../core/MessageHandler');
const bidangForwardingService = require('./bidangForwardingService');
const operatorRelaySingleton = require('./operatorRelayService');
const supabaseService = require('./supabaseService');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'operator-relay-test-'));
}

test('isOperatorRequestMessage matches OPERATOR variants and phrases containing operator', () => {
  assert.equal(isOperatorRequestMessage('OPERATOR'), true);
  assert.equal(isOperatorRequestMessage('Operator'), true);
  assert.equal(isOperatorRequestMessage('operator'), true);
  assert.equal(isOperatorRequestMessage('Tolong sambungkan ke operator jalan'), true);
  assert.equal(isOperatorRequestMessage('Ada operator bangunan gedung yang bertugas?'), true);
  assert.equal(isOperatorRequestMessage('Saya butuh bantuan operator'), true);

  // Should not match unrelated words containing substring
  assert.equal(isOperatorRequestMessage('Syarat pendirian koperasi di garut'), false);
  assert.equal(isOperatorRequestMessage('Apa syarat PBG rumah tinggal?'), false);
});

test('detectTargetBidangForOperatorMessage routes to appropriate PUPR Bidang', () => {
  assert.equal(detectTargetBidangForOperatorMessage('Operator jalan berlubang di cikajang'), 'BINA_MARGA');
  assert.equal(detectTargetBidangForOperatorMessage('Minta operator saluran irigasi jebol'), 'SDA');
  assert.equal(detectTargetBidangForOperatorMessage('Hubungi operator PBG gedung'), 'BANGUNAN_GEDUNG');
  assert.equal(detectTargetBidangForOperatorMessage('Operator tata ruang KRK'), 'PENATAAN_RUANG');
  assert.equal(detectTargetBidangForOperatorMessage('Operator air bersih SPAM'), 'AMPL');
  assert.equal(detectTargetBidangForOperatorMessage('Operator jasa konstruksi BUJK'), 'JASA_KONSTRUKSI');
  assert.equal(detectTargetBidangForOperatorMessage('OPERATOR'), 'SEKRETARIAT');
  assert.equal(detectTargetBidangForOperatorMessage('operator', 'SDA'), 'SDA');
});

test('OperatorRelayService resolves PIC via PN, @lid mapping, persists sessions, and returns last connected citizen', () => {
  const tmpDir = makeTempDir();
  const authDir = path.join(tmpDir, 'auth');
  const sessFile = path.join(tmpDir, 'sessions.json');
  fs.mkdirSync(authDir, { recursive: true });
  fs.writeFileSync(path.join(authDir, 'lid-mapping-9988776655_reverse.json'), JSON.stringify('6281211917543'));

  const settings = {
    contacts: {
      BINA_MARGA: {
        bidang: 'BINA_MARGA',
        namaBidang: 'Bidang Bina Marga',
        nomorWa: '6281211917543',
        namaPejabat: 'Asep Kamal',
        isActive: true,
      },
      SEKRETARIAT: {
        bidang: 'SEKRETARIAT',
        namaBidang: 'Sekretariat',
        nomorWa: '6281323536343',
        namaPejabat: 'Hisbi',
        isActive: true,
      },
    },
  };

  const svc = new OperatorRelayService({ sessionsFilePath: sessFile, authDir });

  // Match PIC via @lid reverse mapping file
  const picByLid = svc.findPicBidangBySender({
    senderJid: '9988776655@lid',
    settings,
  });
  assert.ok(picByLid);
  assert.equal(picByLid.bidang, 'BINA_MARGA');
  assert.equal(picByLid.normalizedPicPhone, '6281211917543');

  // Register first citizen then second citizen -> last connected citizen wins
  svc.registerConnectedSession({
    picPhone: '081211917543',
    bidang: 'BINA_MARGA',
    namaBidang: 'Bidang Bina Marga',
    picName: 'Asep Kamal',
    citizenJid: '628111111111@s.whatsapp.net',
    citizenName: 'Pelapor Pertama',
    lastMessageText: 'Operator jalan',
  });
  svc.registerConnectedSession({
    picPhone: '6281211917543',
    bidang: 'BINA_MARGA',
    namaBidang: 'Bidang Bina Marga',
    picName: 'Asep Kamal',
    citizenJid: '628222222222@s.whatsapp.net',
    citizenName: 'Pelapor Terakhir',
    lastMessageText: 'Operator jembatan',
  });

  // Reload from disk to confirm persistence
  const reloadedSvc = new OperatorRelayService({ sessionsFilePath: sessFile, authDir });
  const active = reloadedSvc.getActiveSessionForPic('6281211917543');
  assert.ok(active);
  assert.equal(active.citizenName, 'Pelapor Terakhir');
  assert.equal(active.citizenJid, '628222222222@s.whatsapp.net');
  assert.equal(active.alertStatus, 'WAITING');

  const bidangAlerts = reloadedSvc.listActiveAlertsForBidang('BINA_MARGA');
  assert.equal(bidangAlerts.length, 1);
  assert.equal(bidangAlerts[0].citizenName, 'Pelapor Terakhir');

  reloadedSvc.markSessionRespondedByWeb({
    bidang: 'BINA_MARGA',
    citizenConvId: active.citizenConvId,
    operatorName: 'Admin Bina Marga',
  });
  const afterWebReply = reloadedSvc.listActiveAlertsForBidang('BINA_MARGA');
  assert.equal(afterWebReply[0].alertStatus, 'RESPONDED');

  assert.equal(isCloseRelayCommand('SELESAI OPERATOR'), true);
  reloadedSvc.closeSessionForPic('6281211917543');
  assert.equal(reloadedSvc.getActiveSessionForPic('6281211917543'), null);
  assert.equal(reloadedSvc.listActiveAlertsForBidang('BINA_MARGA').length, 0);
});

test('resolveActiveContactForBidang falls back to active SEKRETARIAT if requested bidang is inactive', () => {
  const settings = {
    contacts: {
      SDA: { bidang: 'SDA', namaBidang: 'Bidang SDA', nomorWa: '6281383981866', namaPejabat: 'Milka', isActive: false },
      SEKRETARIAT: { bidang: 'SEKRETARIAT', namaBidang: 'Sekretariat', nomorWa: '6281323536343', namaPejabat: 'Hisbi', isActive: true },
    },
  };
  const resolved = resolveActiveContactForBidang(settings, 'SDA');
  assert.ok(resolved);
  assert.equal(resolved.bidang, 'SEKRETARIAT');
  assert.equal(normalizePhoneDigits(resolved.picPhone), '6281323536343');
});

test('MessageHandler alerts PIC on citizen "Operator" message and forwards PIC reply to last connected citizen', async () => {
  const tmpDir = makeTempDir();
  const origSessionsPath = operatorRelaySingleton.sessionsFilePath;
  const origMap = operatorRelaySingleton.sessionsByPic;
  const origLoaded = operatorRelaySingleton.loaded;

  const origGetSettings = bidangForwardingService.getSettings;
  const origGetBotSettings = supabaseService.getBotSettings;
  const origGetMenus = supabaseService.getBotMenuFlows;
  const origGetKeywords = supabaseService.getBotKeywords;
  const origGetHistory = supabaseService.getConversationHistory;
  const origSaveMsg = supabaseService.saveMessage;
  const origUpdateConv = supabaseService.updateConversationStatus;

  const sentMessages = [];
  const mockClient = {
    inboundMessagesCache: [],
    addLog: () => {},
    sendMessageReliable: async (jid, payload) => {
      sentMessages.push({ jid, payload });
      return { key: { id: `mock-${sentMessages.length}` } };
    },
  };

  try {
    operatorRelaySingleton.sessionsFilePath = path.join(tmpDir, 'relay.json');
    operatorRelaySingleton.sessionsByPic = new Map();
    operatorRelaySingleton.loaded = true;

    bidangForwardingService.getSettings = async () => ({
      isEnabled: true,
      contacts: {
        BINA_MARGA: {
          bidang: 'BINA_MARGA',
          namaBidang: 'Bidang Bina Marga',
          nomorWa: '6281211917543',
          namaPejabat: 'Asep Kamal',
          isActive: true,
        },
        SEKRETARIAT: {
          bidang: 'SEKRETARIAT',
          namaBidang: 'Sekretariat',
          nomorWa: '6281323536343',
          namaPejabat: 'Hisbi',
          isActive: true,
        },
      },
    });
    supabaseService.getBotSettings = async () => ({ is_active: true, is_menu_active: true, is_keyword_active: true });
    supabaseService.getBotMenuFlows = async () => [];
    supabaseService.getBotKeywords = async () => [];
    supabaseService.getConversationHistory = async () => [];
    supabaseService.saveMessage = async () => true;
    supabaseService.updateConversationStatus = async () => true;

    const handler = new MessageHandler(mockClient);

    // 1. Citizen sends message containing "Operator" for Bina Marga
    const escRes = await handler.processBotReply({
      senderJid: '628777000111@s.whatsapp.net',
      text: 'Halo Operator jalan di Kecamatan Tarogong Kidul rusak parah',
      type: 'text',
      pushName: 'Kang Dedi',
      cleanPhone: '628777000111',
    });

    assert.equal(escRes.handled, true);
    assert.equal(escRes.action, 'human_escalation');

    const picAlert = sentMessages.find((m) => m.jid === '6281211917543@s.whatsapp.net');
    const citizenAck = sentMessages.find((m) => m.jid === '628777000111@s.whatsapp.net');
    assert.ok(picAlert, 'Alert & pesan warga harus dikirim ke WA PIC Bina Marga');
    assert.match(picAlert.payload.text, /PEMBERITAHUAN KOMUNIKASI PIC BIDANG/);
    assert.match(picAlert.payload.text, /membutuhkan komunikasi langsung dengan \*PIC Bidang\*/);
    assert.match(picAlert.payload.text, /Kang Dedi/);
    assert.match(picAlert.payload.text, /Operator jalan di Kecamatan Tarogong Kidul/);
    assert.ok(citizenAck, 'Konfirmasi pengalihan ke PIC harus dikirim ke warga');
    assert.match(citizenAck.payload.text, /Asep Kamal/);

    // 2. PIC replies from their WA number -> forwarded to last connected citizen!
    sentMessages.length = 0;
    const picReplyRes = await handler.processBotReply({
      senderJid: '6281211917543@s.whatsapp.net',
      text: 'Siap Pak Dedi, tim survei Bina Marga segera meluncur siang ini.',
      type: 'text',
      pushName: 'Asep Kamal',
      cleanPhone: '6281211917543',
    });

    assert.equal(picReplyRes.handled, true);
    assert.equal(picReplyRes.action, 'pic_relay_forwarded');

    const forwardedToCitizen = sentMessages.find((m) => m.jid === '628777000111@s.whatsapp.net');
    const confirmToPic = sentMessages.find((m) => m.jid === '6281211917543@s.whatsapp.net');
    assert.ok(forwardedToCitizen, 'Balasan PIC harus di-forward ke pelapor terakhir yang tersambung');
    assert.match(forwardedToCitizen.payload.text, /BALASAN OPERATOR BIDANG BINA MARGA/i);
    assert.match(forwardedToCitizen.payload.text, /tim survei Bina Marga segera meluncur/);
    assert.ok(confirmToPic);
    assert.match(confirmToPic.payload.text, /Balasan Anda diteruskan ke pelapor terakhir/);
  } finally {
    operatorRelaySingleton.sessionsFilePath = origSessionsPath;
    operatorRelaySingleton.sessionsByPic = origMap;
    operatorRelaySingleton.loaded = origLoaded;
    bidangForwardingService.getSettings = origGetSettings;
    supabaseService.getBotSettings = origGetBotSettings;
    supabaseService.getBotMenuFlows = origGetMenus;
    supabaseService.getBotKeywords = origGetKeywords;
    supabaseService.getConversationHistory = origGetHistory;
    supabaseService.saveMessage = origSaveMsg;
    supabaseService.updateConversationStatus = origUpdateConv;
  }
});
