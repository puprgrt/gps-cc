const test = require('node:test');
const assert = require('node:assert/strict');
const uptForwardingService = require('./uptForwardingService');
const bidangForwardingService = require('./bidangForwardingService');

test('uptForwardingService forwards BINA_MARGA / SDA / AMPL complaints in matching kecamatan and skips untargeted bidang', async () => {
  const origGetUptSettings = uptForwardingService.getSettings;
  const origSaveUptSettings = uptForwardingService.saveSettings;

  const sentMessages = [];
  const mockClient = {
    addLog: () => {},
    sendMessageReliable: async (jid, payload) => {
      sentMessages.push({ jid, payload });
      return { key: { id: `mock-upt-${sentMessages.length}` } };
    },
  };

  try {
    const settings = uptForwardingService.getDefaultSettings();
    settings.contacts.cikajang.nomorWa = '081399887766';
    settings.contacts.cikajang.namaPejabat = 'Dadang UPT Cikajang';

    uptForwardingService.getSettings = async () => settings;
    uptForwardingService.saveSettings = async (s) => s;

    // 1. BINA_MARGA in Cikajang -> dispatched to Cikajang UPT
    const resBm = await uptForwardingService.dispatchForwardToUpt(
      {
        type: 'PENGADUAN',
        bidang: 'BINA_MARGA',
        ticketNumber: 'TKT-901',
        pelaporName: 'Asep',
        pelaporPhone: '628111222333',
        kecamatan: 'Cikajang',
        lokasi: 'Jl. Raya Cikajang',
        judul: 'Jalan amblas di Cikajang',
        deskripsi: 'Jalan kabupaten amblas sepanjang 5 meter di Cikajang.',
        prioritas: 'TINGGI',
      },
      mockClient
    );

    assert.equal(resBm.success, true);
    assert.equal(resBm.uptId, 'cikajang');
    assert.equal(resBm.targetWa, '6281399887766');
    assert.equal(sentMessages.length, 1);
    assert.equal(sentMessages[0].jid, '6281399887766@s.whatsapp.net');
    assert.match(sentMessages[0].payload.text, /DISPOSISI PENGADUAN UPT KECAMATAN/);
    assert.match(sentMessages[0].payload.text, /upt\.cikajang@gps\.cc/);

    // 2. SDA & AMPL also targeted by default
    const resSda = await uptForwardingService.dispatchForwardToUpt(
      {
        type: 'PENGADUAN',
        bidang: 'SDA',
        ticketNumber: 'TKT-902',
        pelaporName: 'Ujang',
        lokasi: 'Saluran Irigasi Cikajang',
        judul: 'Tanggul irigasi jebol',
        deskripsi: 'Saluran irigasi di Cikajang jebol.',
        prioritas: 'KRITIS',
      },
      mockClient
    );
    assert.equal(resSda.success, true);

    const resAmpl = await uptForwardingService.dispatchForwardToUpt(
      {
        type: 'PENGADUAN',
        bidang: 'AMPL',
        ticketNumber: 'TKT-903',
        pelaporName: 'Rina',
        kecamatan: 'Cikajang',
        lokasi: 'Pipa SPAM Cikajang',
        judul: 'Pipa SPAM bocor',
        deskripsi: 'Air bersih terganggu di Cikajang.',
        prioritas: 'NORMAL',
      },
      mockClient
    );
    assert.equal(resAmpl.success, true);

    // 3. JASA_KONSTRUKSI skipped by default unless admin enables it
    const resJakon = await uptForwardingService.dispatchForwardToUpt(
      {
        type: 'PENGADUAN',
        bidang: 'JASA_KONSTRUKSI',
        ticketNumber: 'TKT-904',
        kecamatan: 'Cikajang',
        lokasi: 'Cikajang',
        judul: 'Konsultasi BUJK',
        deskripsi: 'Tanya pembinaan BUJK',
        prioritas: 'NORMAL',
      },
      mockClient
    );
    assert.equal(resJakon.success, false);
    assert.equal(resJakon.reason, 'bidang_not_targeted');
    assert.equal(sentMessages.length, 3);
  } finally {
    uptForwardingService.getSettings = origGetUptSettings;
    uptForwardingService.saveSettings = origSaveUptSettings;
  }
});

test('bidangForwardingService.dispatchForward sends to BOTH PIC Bidang and PIC UPT Kecamatan', async () => {
  const origGetBidangSettings = bidangForwardingService.getSettings;
  const origWriteBidangLocal = bidangForwardingService.writeLocalSettings;
  const origGetUptSettings = uptForwardingService.getSettings;
  const origSaveUptSettings = uptForwardingService.saveSettings;

  const sentMessages = [];
  const mockClient = {
    addLog: () => {},
    sendMessageReliable: async (jid, payload) => {
      sentMessages.push({ jid, payload });
      return { key: { id: `mock-both-${sentMessages.length}` } };
    },
  };

  try {
    const bidangSettings = bidangForwardingService.getDefaultSettings();
    bidangSettings.notifyCitizenOnForward = false;
    bidangSettings.contacts.BINA_MARGA.nomorWa = '6281211110001';

    const uptSettings = uptForwardingService.getDefaultSettings();
    uptSettings.contacts.tarogong_kidul = undefined;
    uptSettings.contacts['tarogong-kidul'].nomorWa = '6281322220002';

    bidangForwardingService.getSettings = async () => bidangSettings;
    bidangForwardingService.writeLocalSettings = () => {};
    uptForwardingService.getSettings = async () => uptSettings;
    uptForwardingService.saveSettings = async (s) => s;

    const result = await bidangForwardingService.dispatchForward(
      {
        type: 'PENGADUAN',
        bidang: 'BINA_MARGA',
        ticketNumber: 'TKT-DUAL-01',
        pelaporName: 'Warga Tarogong',
        pelaporPhone: '628771234567',
        kecamatan: 'Tarogong Kidul',
        lokasi: 'Jl. Pembangunan, Tarogong Kidul',
        judul: 'Jalan berlubang',
        deskripsi: 'Jalan rusak parah dekat Simpang Lima Tarogong Kidul.',
        prioritas: 'TINGGI',
        sendCitizenConfirmation: false,
      },
      mockClient
    );

    assert.equal(result.success, true);
    assert.ok(result.uptForwardResult);
    assert.equal(result.uptForwardResult.success, true);
    assert.equal(result.uptForwardResult.uptId, 'tarogong-kidul');

    const jids = sentMessages.map((m) => m.jid);
    assert.ok(jids.includes('6281211110001@s.whatsapp.net'), 'PIC Bidang harus menerima WA');
    assert.ok(jids.includes('6281322220002@s.whatsapp.net'), 'PIC UPT Kecamatan harus menerima WA');
  } finally {
    bidangForwardingService.getSettings = origGetBidangSettings;
    bidangForwardingService.writeLocalSettings = origWriteBidangLocal;
    uptForwardingService.getSettings = origGetUptSettings;
    uptForwardingService.saveSettings = origSaveUptSettings;
  }
});
