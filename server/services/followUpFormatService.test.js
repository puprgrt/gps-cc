const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const followUpFormatService = require('./followUpFormatService');
const fieldFollowUpService = require('./fieldFollowUpService');
const complaintService = require('./complaintService');
const uptForwardingService = require('./uptForwardingService');
const bidangForwardingService = require('./bidangForwardingService');
const supabaseService = require('./supabaseService');
const MessageHandler = require('../core/MessageHandler');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'upt-followup-test-'));
}

test('followUpFormatService parses Format Baku accurately and protects Bidang operator relay chat', () => {
  const bakuMsg = followUpFormatService.buildStandardFollowUpTemplate({
    ticketNumber: 'TKT-20261210-001',
    unitPelapor: 'UPT PUPR Kec. Cikajang',
    petugas: 'Dadang S.',
    status: 'PENGERJAAN',
    progres: 75,
    lokasi: 'Jl. Raya Cikajang KM 4',
    tindakan: 'Penambalan hotmix sedang berjalan di titik kerusakan utama.',
    kendala: 'Hujan ringan di lokasi',
  });

  const parsed = followUpFormatService.parseFollowUpMessage(bakuMsg, { senderRole: 'UPT' });
  assert.equal(parsed.isFollowUpCandidate, true);
  assert.equal(parsed.hasStandardHeader, true);
  assert.equal(parsed.parsedBy, 'FORMAT_BAKU');
  assert.equal(parsed.ticketNumber, 'TKT-20261210-001');
  assert.equal(parsed.tahap, 'PENGERJAAN');
  assert.equal(parsed.ticketStatus, 'DIPROSES');
  assert.equal(parsed.progresPersen, 75);
  assert.equal(parsed.petugas, 'Dadang S.');
  assert.equal(parsed.kendala, 'Hujan ringan di lokasi');

  // Status SELESAI maps to ticketStatus SELESAI & 100%
  const doneParsed = followUpFormatService.parseFollowUpMessage(
    'LAPOR TINDAK LANJUT\nNo. Tiket: TKT-20261210-002\nStatus: SELESAI\nTindakan: Selesai diperbaiki.'
  );
  assert.equal(doneParsed.tahap, 'SELESAI');
  assert.equal(doneParsed.ticketStatus, 'SELESAI');
  assert.equal(doneParsed.progresPersen, 100);

  // Casual Bidang chat without Format Baku or ticket number must NOT be hijacked from operatorRelay
  const casualBidang = followUpFormatService.parseFollowUpMessage(
    'Siap Pak Dedi, tim survei Bina Marga segera meluncur siang ini.',
    { senderRole: 'BIDANG' }
  );
  assert.equal(casualBidang.isFollowUpCandidate, false);

  // Citizen status inquiry must NOT be treated as staff follow-up
  const citizenCheck = followUpFormatService.parseFollowUpMessage('Cek status TKT-20261210-001 dong min');
  assert.equal(citizenCheck.isFollowUpCandidate, false);

  // Format request recognition
  assert.equal(followUpFormatService.isFormatRequestMessage('FORMAT TINDAK LANJUT'), true);
  assert.equal(followUpFormatService.isFormatRequestMessage('format'), true);
});

test('Disposisi messages to BOTH UPT and Tim Bidang include the Format Baku block', () => {
  const uptSettings = uptForwardingService.getDefaultSettings();
  const uptContact = uptSettings.contacts.cikajang;
  const uptText = uptForwardingService.formatUptForwardMessage(
    {
      ticketNumber: 'TKT-20261210-007',
      bidang: 'BINA_MARGA',
      pelaporName: 'Kang Asep',
      pelaporPhone: '628123456789',
      lokasi: 'Jl. Raya Cikajang',
      deskripsi: 'Jalan berlubang',
      prioritas: 'TINGGI',
    },
    uptContact
  );
  assert.match(uptText, /LAPOR TINDAK LANJUT/);
  assert.match(uptText, /No\. Tiket: TKT-20261210-007/);
  assert.match(uptText, /Pilihan Status: SURVEI \| PENGERJAAN \| KENDALA \| SELESAI/);

  const bidangSettings = bidangForwardingService.getDefaultSettings();
  const bidangContact = bidangSettings.contacts.BINA_MARGA;
  const bidangText = bidangForwardingService.formatForwardMessage(
    {
      type: 'PENGADUAN',
      bidang: 'BINA_MARGA',
      ticketNumber: 'TKT-20261210-007',
      pelaporName: 'Kang Asep',
      pelaporPhone: '628123456789',
      lokasi: 'Jl. Raya Cikajang',
      kecamatan: 'Cikajang',
      deskripsi: 'Jalan berlubang',
      prioritas: 'TINGGI',
    },
    bidangContact,
    bidangSettings
  );
  assert.match(bidangText, /LAPOR TINDAK LANJUT/);
  assert.match(bidangText, /No\. Tiket: TKT-20261210-007/);
});

test('MessageHandler executes UPT WA -> GPS records -> Forward to PIC Bidang & Pelapor -> Confirm UPT', async () => {
  const tmpDir = makeTempDir();
  const origReportsPath = fieldFollowUpService.reportsFilePath;
  const origReadComplaints = complaintService.readComplaints;
  const origWriteComplaints = complaintService.writeComplaints;
  const origGetUptSettings = uptForwardingService.getSettings;
  const origGetBidangSettings = bidangForwardingService.getSettings;
  const origGetBotSettings = supabaseService.getBotSettings;
  const origGetMenus = supabaseService.getBotMenuFlows;
  const origGetKeywords = supabaseService.getBotKeywords;
  const origSaveMessage = supabaseService.saveMessage;

  let complaintsStore = [
    {
      id: 'tkt-test-1',
      nomorTiket: 'TKT-20261210-011',
      conversationId: 'conv-6287711122233@s.whatsapp.net',
      pelapor: 'Ibu Siti',
      nomorKontak: '6287711122233',
      lokasi: 'Jl. Raya Cikajang KM 3',
      kecamatan: 'Cikajang',
      judul: 'Jalan berlubang dekat pasar Cikajang',
      deskripsi: 'Jalan rusak parah membahayakan pengendara.',
      bidang: 'BINA_MARGA',
      bidangLabel: 'Bina Marga (Jalan & Jembatan)',
      kategori: 'Kerusakan Jalan',
      prioritas: 'TINGGI',
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      source: 'WHATSAPP_BOT',
    },
  ];

  const sentMessages = [];
  const mockClient = {
    inboundMessagesCache: [],
    addLog: () => {},
    sendMessageReliable: async (jid, payload) => {
      sentMessages.push({ jid, payload });
      return { key: { id: `mock-msg-${sentMessages.length}` } };
    },
  };

  try {
    fieldFollowUpService.reportsFilePath = path.join(tmpDir, 'upt_field_reports.json');
    complaintService.readComplaints = () => complaintsStore;
    complaintService.writeComplaints = (next) => {
      complaintsStore = next;
      return true;
    };

    const uptSettings = uptForwardingService.getDefaultSettings();
    uptSettings.contacts.cikajang.nomorWa = '6281399001122';
    uptSettings.contacts.cikajang.namaPejabat = 'Dadang Koord UPT';
    uptForwardingService.getSettings = async () => uptSettings;

    const bidangSettings = bidangForwardingService.getDefaultSettings();
    bidangSettings.contacts.BINA_MARGA.nomorWa = '6281211998877';
    bidangSettings.contacts.BINA_MARGA.namaPejabat = 'Ir. Asep PIC BM';
    bidangForwardingService.getSettings = async () => bidangSettings;

    supabaseService.getBotSettings = async () => ({ is_active: true, is_menu_active: true, is_keyword_active: true });
    supabaseService.getBotMenuFlows = async () => [];
    supabaseService.getBotKeywords = async () => [];
    supabaseService.saveMessage = async () => true;

    const handler = new MessageHandler(mockClient);

    // 1. UPT sends FORMAT request -> receives Format Baku
    const fmtRes = await handler.processBotReply({
      senderJid: '6281399001122@s.whatsapp.net',
      text: 'FORMAT',
      type: 'text',
      pushName: 'Dadang UPT',
      cleanPhone: '6281399001122',
    });
    assert.equal(fmtRes.handled, true);
    assert.equal(fmtRes.action, 'staff_resolution');
    assert.equal(sentMessages.length, 1);
    assert.match(sentMessages[0].payload.text, /FORMAT BAKU TINDAK LANJUT/);

    // 2. UPT sends Format Baku follow-up report -> GPS records -> forwards to PIC Bidang & Pelapor
    sentMessages.length = 0;
    const uptReportText = followUpFormatService.buildStandardFollowUpTemplate({
      ticketNumber: 'TKT-20261210-011',
      unitPelapor: 'UPT PUPR Kec. Cikajang',
      petugas: 'Dadang Koord UPT',
      status: 'PENGERJAAN',
      progres: 60,
      lokasi: 'Jl. Raya Cikajang KM 3',
      tindakan: 'Penambalan lubang dengan agregat dan aspal dingin sedang berlangsung.',
      kendala: 'Tidak ada',
    });

    const res = await handler.processBotReply({
      senderJid: '6281399001122@s.whatsapp.net',
      text: uptReportText,
      type: 'text',
      pushName: 'Dadang UPT',
      cleanPhone: '6281399001122',
    });

    assert.equal(res.handled, true);
    assert.equal(res.action, 'staff_resolution');

    // Verify GPS recorded on ticket & field reports file
    assert.equal(complaintsStore[0].status, 'DIPROSES');
    assert.equal(complaintsStore[0].riwayatTindakLanjut.length, 1);
    assert.equal(complaintsStore[0].riwayatTindakLanjut[0].progresPersen, 60);

    const savedReports = fieldFollowUpService.readReports({ uptId: 'cikajang' });
    assert.equal(savedReports.length, 1);
    assert.equal(savedReports[0].forwardStatus.gpsRecorded, true);
    assert.equal(savedReports[0].forwardStatus.picBidang.sent, true);
    assert.equal(savedReports[0].forwardStatus.pelapor.sent, true);

    // Verify WhatsApp deliveries: PIC Bidang, Pelapor, and confirmation to UPT
    const toBidang = sentMessages.find((m) => m.jid === '6281211998877@s.whatsapp.net');
    const toPelapor = sentMessages.find((m) => m.jid === '6287711122233@s.whatsapp.net');
    const toUpt = sentMessages.find((m) => m.jid === '6281399001122@s.whatsapp.net');

    assert.ok(toBidang, 'PIC Bidang harus menerima forward tindak lanjut dari UPT');
    assert.match(toBidang.payload.text, /LAPORAN TINDAK LANJUT LAPANGAN UPT/);
    assert.match(toBidang.payload.text, /TKT-20261210-011/);
    assert.match(toBidang.payload.text, /60%/);

    assert.ok(toPelapor, 'Pelapor harus menerima update progres tindak lanjut UPT');
    assert.match(toPelapor.payload.text, /Ibu Siti/);
    assert.match(toPelapor.payload.text, /SEDANG DALAM PENGERJAAN \(60%\)/);

    assert.ok(toUpt, 'UPT harus menerima konfirmasi bahwa GPS mencatat dan WA diteruskan');
    assert.match(toUpt.payload.text, /Forward PIC Bidang: ✅ Terkirim/);
    assert.match(toUpt.payload.text, /Forward Pelapor: ✅ Terkirim/);

    // 3. Test sendFormatGuide broadcast to both active UPT and Tim Bidang
    sentMessages.length = 0;
    const broadcastRes = await fieldFollowUpService.sendFormatGuide(
      { mode: 'ALL_UPT_AND_BIDANG' },
      mockClient
    );
    assert.equal(broadcastRes.success, true);
    assert.ok(broadcastRes.sentCount >= 2);
    const broadcastJids = sentMessages.map((m) => m.jid);
    assert.ok(broadcastJids.includes('6281399001122@s.whatsapp.net'));
    assert.ok(broadcastJids.includes('6281211998877@s.whatsapp.net'));
  } finally {
    fieldFollowUpService.reportsFilePath = origReportsPath;
    complaintService.readComplaints = origReadComplaints;
    complaintService.writeComplaints = origWriteComplaints;
    uptForwardingService.getSettings = origGetUptSettings;
    bidangForwardingService.getSettings = origGetBidangSettings;
    supabaseService.getBotSettings = origGetBotSettings;
    supabaseService.getBotMenuFlows = origGetMenus;
    supabaseService.getBotKeywords = origGetKeywords;
    supabaseService.saveMessage = origSaveMessage;
  }
});
