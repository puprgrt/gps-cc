const whatsappClient = require('../core/WhatsAppClient');
const localDb = require('../services/localDbService');
const supabaseService = require('../services/supabaseService');

exports.getStatus = (req, res) => {
  res.json(whatsappClient.getSocketStatus());
};

exports.connectSocket = async (req, res) => {
  try {
    const { phoneNumber } = req.body;
    await whatsappClient.init(phoneNumber);
    res.json({ message: 'Proses inisialisasi / permintaan QR (atau pairing code) dimulai.', status: whatsappClient.connectionState });
  } catch (error) {
    console.error('Connect Error:', error);
    res.status(500).json({ error: error.message });
  }
};

exports.disconnectSocket = async (req, res) => {
  try {
    await whatsappClient.logout();
    res.json({ message: 'Sesi WhatsApp berhasil diputuskan (Logged Out).', status: 'disconnected' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.reconnectSocket = async (req, res) => {
  try {
    // Memaksa tutup socket tapi tidak menghapus auth
    if (whatsappClient.waSocket) {
      whatsappClient.waSocket.end(new Error('Manual reconnect'));
    }
    whatsappClient.scheduleAutoReconnect(null, 1000);
    res.json({ message: 'Menjadwalkan ulang koneksi (Reconnect)...', status: 'connecting' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.handleSendMessage = async (req, res) => {
  try {
    const { to, text, sender } = req.body;
    const isConnected = await whatsappClient.ensureConnected(12000);
    if (!isConnected) {
      return res.status(400).json({ error: 'WhatsApp belum terhubung atau sesi terputus. Silakan Scan QR Code / coba beberapa saat lagi.' });
    }

    if (!to || !text) {
      return res.status(400).json({ error: 'Parameter "to" (nomor tujuan) dan "text" harus diisi.' });
    }

    let targetJid = String(to || '').trim();
    if (targetJid.includes('@g.us') || targetJid.endsWith('@lid')) {
      // Group or native @lid JID, keep as is
    } else {
      let cleanDigits = targetJid.split('@')[0].replace(/\D/g, '');
      if (cleanDigits.startsWith('0')) {
        cleanDigits = '62' + cleanDigits.substring(1);
      } else if (cleanDigits.startsWith('8')) {
        cleanDigits = '62' + cleanDigits;
      }
      targetJid = `${cleanDigits}@s.whatsapp.net`;
    }
    const cleanPhone = '+' + targetJid.split('@')[0];

    const result = await whatsappClient.sendMessageReliable(targetJid, { text });
    
    // Simpan ke database
    const botMsgObj = {
      id: result?.key?.id || `msg-${Date.now()}`,
      sender: sender || 'operator',
      senderName: sender === 'operator' ? 'Admin PUPR' : 'PURI',
      text: text,
      timestamp: new Date().toISOString(),
      status: 'sent',
      type: 'text'
    };
    
    await supabaseService.saveMessage(`conv-${targetJid}`, botMsgObj, { name: cleanPhone, phoneNumber: cleanPhone });
    await whatsappClient.addLog('SEND_MESSAGE', `Pesan Teks ke ${targetJid}: "${text.slice(0, 50)}..."`);
    
    res.json({ message: 'Pesan Teks berhasil dikirim.', data: result, saved: botMsgObj });
  } catch (error) {
    console.error('Error Send Message:', error);
    const errMsg = error.message || String(error);
    const isForbidden = error.data === 403 || errMsg.includes('bukan anggota') || errMsg.includes('dikunci') || errMsg.includes('forbidden');
    const isConnectionError = errMsg.includes('connection closed') || errMsg.includes('closed') || errMsg.includes('timeout') || errMsg.includes('not connected');
    const statusCode = isForbidden ? 403 : isConnectionError ? 503 : 500;
    res.status(statusCode).json({ error: errMsg, isForbidden, connectionError: isConnectionError });
  }
};

// Handle mengirim dokumen PDF/Image via base64 (Contoh minimalis)
exports.handleSendMedia = async (req, res) => {
  try {
    const { to, base64Data, caption, mimetype, fileName, type } = req.body;
    
    const isConnected = await whatsappClient.ensureConnected(12000);
    if (!isConnected) {
      return res.status(400).json({ error: 'WhatsApp belum terhubung atau sesi terputus.' });
    }

    let targetJid = String(to || '').trim();
    if (targetJid.includes('@g.us')) {
      // Group JID
    } else {
      let cleanDigits = targetJid.split('@')[0].replace(/\D/g, '');
      if (cleanDigits.startsWith('0')) {
        cleanDigits = '62' + cleanDigits.substring(1);
      } else if (cleanDigits.startsWith('8')) {
        cleanDigits = '62' + cleanDigits;
      }
      targetJid = `${cleanDigits}@s.whatsapp.net`;
    }
    const cleanPhone = '+' + targetJid.split('@')[0];
    const buffer = Buffer.from(base64Data, 'base64');
    
    let msgOptions = {};
    if (type === 'image') {
      msgOptions = { image: buffer, caption: caption || '' };
    } else if (type === 'document') {
      msgOptions = { document: buffer, mimetype, fileName: fileName || 'document.pdf', caption: caption || '' };
    } else {
      return res.status(400).json({ error: 'Tipe media tidak didukung' });
    }

    const result = await whatsappClient.sendMessageReliable(targetJid, msgOptions);
    
    const botMsgObj = {
      id: result?.key?.id || `msg-${Date.now()}`,
      sender: 'operator',
      senderName: 'Admin PUPR',
      text: caption || `[Mengirim ${type}]`,
      timestamp: new Date().toISOString(),
      status: 'sent',
      type: type,
      metadata: { fileName, mimetype }
    };
    
    await supabaseService.saveMessage(`conv-${targetJid}`, botMsgObj, { name: cleanPhone, phoneNumber: cleanPhone });
    res.json({ message: 'Pesan Media berhasil dikirim.', data: result });
  } catch (error) {
    console.error('Error Send Media:', error);
    const errMsg = error.message || String(error);
    const isConnectionError = errMsg.includes('connection closed') || errMsg.includes('closed') || errMsg.includes('timeout') || errMsg.includes('not connected');
    const statusCode = isConnectionError ? 503 : 500;
    res.status(statusCode).json({ error: errMsg, connectionError: isConnectionError });
  }
};

exports.handleGetConversations = async (req, res) => {
  try {
    const data = await supabaseService.getActiveConversations();
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.handleGetContacts = (req, res) => {
  const contacts = Array.from(whatsappClient.contactsCache.values());
  res.json({ total: contacts.length, contacts });
};

exports.handleGetLogs = async (req, res) => {
  try {
    const data = await localDb.getLogs();
    res.json({ total: data.length, logs: data });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.handleGetBotSettings = async (req, res) => {
  try {
    const settings = await supabaseService.getBotSettings();
    res.json(settings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.handleUpdateBotSettings = async (req, res) => {
  try {
    const updated = await supabaseService.updateBotSettings(req.body);
    res.json({ success: true, settings: updated });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ============================================================================
// COMPLAINT TICKET CONTROLLER
// ============================================================================
const complaintService = require('../services/complaintService');

exports.handleGetComplaints = (req, res) => {
  try {
    const filters = {
      status: req.query.status,
      bidang: req.query.bidang,
      prioritas: req.query.prioritas,
      search: req.query.search
    };
    const list = complaintService.getAllComplaints(filters);
    const stats = complaintService.getStats();
    res.json({ success: true, total: list.length, stats, data: list });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.handleGetComplaintDetail = (req, res) => {
  try {
    const item = complaintService.getComplaintById(req.params.id);
    if (!item) return res.status(404).json({ success: false, error: 'Pengaduan tidak ditemukan.' });
    res.json({ success: true, data: item });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.handleUpdateComplaintStatus = (req, res) => {
  try {
    const { status, catatanPetugas, assignedOperator } = req.body;
    const updated = complaintService.updateComplaintStatus(req.params.id, status, catatanPetugas, assignedOperator);
    if (!updated) return res.status(404).json({ success: false, error: 'Pengaduan tidak ditemukan.' });
    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.handleRecordComplaintResolution = (req, res) => {
  try {
    const { jawaban, staffName, staffPhone, media, status } = req.body;
    const updated = complaintService.recordStaffResolution(req.params.id, {
      jawaban,
      staffName,
      staffPhone,
      media,
      status: status || 'SELESAI',
      channel: 'COMMAND_CENTER'
    });
    if (!updated) return res.status(404).json({ success: false, error: 'Pengaduan tidak ditemukan.' });
    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ============================================================================
// BIDANG & UPT WHATSAPP CONTACTS & FORWARDING CONTROLLER
// ============================================================================
const bidangForwardingService = require('../services/bidangForwardingService');
const uptForwardingService = require('../services/uptForwardingService');
const fieldFollowUpService = require('../services/fieldFollowUpService');

exports.handleGetBidangContacts = async (req, res) => {
  try {
    const settings = await bidangForwardingService.getSettings();
    res.json({ success: true, data: settings });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.handleUpdateBidangContacts = async (req, res) => {
  try {
    const { settings, updatedBy } = req.body;
    const updated = await bidangForwardingService.saveSettings(settings, updatedBy || 'Operator CC');
    res.json({ success: true, message: 'Pengaturan kontak WhatsApp bidang berhasil disimpan.', data: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.handleForwardBidang = async (req, res) => {
  try {
    const dispatchInput = req.body;
    if (!dispatchInput.bidang) {
      return res.status(400).json({ success: false, error: 'Parameter "bidang" wajib diisi.' });
    }
    const result = await bidangForwardingService.dispatchForward(dispatchInput, whatsappClient);
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.handleGetUptContacts = async (req, res) => {
  try {
    const settings = await uptForwardingService.getSettings();
    res.json({ success: true, data: settings });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.handleUpdateUptContacts = async (req, res) => {
  try {
    const { settings, updatedBy } = req.body;
    const updated = await uptForwardingService.saveSettings(settings, updatedBy || 'Admin Command Center');
    res.json({ success: true, message: 'Pengaturan nomor WhatsApp UPT Kecamatan berhasil disimpan.', data: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.handleForwardUpt = async (req, res) => {
  try {
    const result = await uptForwardingService.dispatchForwardToUpt(req.body || {}, whatsappClient);
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.handleGetUptFieldReports = (req, res) => {
  try {
    const reports = fieldFollowUpService.readReports({
      uptId: req.query.uptId,
      bidang: req.query.bidang,
      ticketNumber: req.query.ticketNumber,
      tahap: req.query.tahap,
    });
    res.json({ success: true, total: reports.length, data: reports });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.handleCreateUptFieldReport = async (req, res) => {
  try {
    const body = req.body || {};
    if ((!body.ticketId && !body.ticketNumber) || !body.uraianTindakan) {
      return res.status(400).json({
        success: false,
        error: 'ticketId/ticketNumber dan uraianTindakan wajib diisi.',
      });
    }
    const result = await fieldFollowUpService.processFieldFollowUp(
      {
        ...body,
        sourceChannel: body.sourceChannel || 'WEB_PORTAL_UPT',
        parsedBy: body.parsedBy || 'WEB_FORM',
      },
      whatsappClient
    );
    res.status(result.success ? 200 : 404).json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.handleBroadcastFollowUpFormat = async (req, res) => {
  try {
    const body = req.body || {};
    const result = await fieldFollowUpService.sendFormatGuide(
      {
        mode: body.mode || 'SINGLE_UPT',
        uptId: body.uptId || '',
        bidang: body.bidang || '',
      },
      whatsappClient
    );
    res.status(result.success ? 200 : 400).json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ============================================================================
// UNREPLIED MESSAGE CATCH-UP CONTROLLER
// ============================================================================
const unrepliedReplyWorker = require('../workers/unrepliedReplyWorker');

exports.handleGetUnreplied = async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
    const maxAgeHours = Math.min(Math.max(Number(req.query.maxAgeHours) || 48, 1), 720);
    const items = await unrepliedReplyWorker.findUnrepliedConversations({
      limit,
      maxAgeHours,
      includeCooldown: true,
    });
    res.json({
      success: true,
      count: items.length,
      workerStatus: unrepliedReplyWorker.getStatus(),
      data: items,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.handleProcessUnreplied = async (req, res) => {
  try {
    const body = req.body || {};
    const limit = Math.min(Math.max(Number(body.limit) || 10, 1), 50);
    const maxAgeHours = Math.min(Math.max(Number(body.maxAgeHours) || 48, 1), 720);
    const dryRun = Boolean(body.dryRun);
    const forceRetryCooldown = Boolean(body.forceRetryCooldown);

    const result = await unrepliedReplyWorker.processUnrepliedMessages({
      limit,
      maxAgeHours,
      dryRun,
      forceRetryCooldown,
    });

    const statusCode = result.success
      ? 200
      : result.skippedReason === 'whatsapp_socket_not_open'
        ? 503
        : 409;

    res.status(statusCode).json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};


