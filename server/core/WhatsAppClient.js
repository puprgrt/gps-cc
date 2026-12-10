const { 
  default: makeWASocket, 
  useMultiFileAuthState: getMultiFileAuthState, 
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const fs = require('fs');
const path = require('path');
const qrcodeTerminal = require('qrcode-terminal');
const { SESSION_PATH } = require('../config/baileys');
const supabaseService = require('../services/supabaseService');
const localDb = require('../services/localDbService');

const MessageHandler = require('./MessageHandler');
const CallHandler = require('./CallHandler');

const logger = pino({ level: 'silent' });

class WhatsAppClient {
  constructor() {
    this.waSocket = null;
    this.currentQrCode = null;
    this.currentPairingCode = null;
    this.connectionState = 'disconnected'; // 'disconnected' | 'qr_ready' | 'connecting' | 'connected'
    this.userInfo = null;
    
    // In-memory cache
    this.inboundMessagesCache = [];
    this.contactsCache = new Map();
    this.presenceCache = new Map();
    this.socketLogs = [];

    // Reconnection strategy state variables
    this.reconnectAttempts = 0;
    this.MAX_RECONNECT_ATTEMPTS = 15;
    this.reconnectTimer = null;
    this.isReconnecting = false;
    this.isExplicitlyLoggedOut = false; // Flag: user explicitly logged out → do NOT auto-reconnect
    this.isInitializing = false;
    this.authSessionEpoch = 0;
    
    // Handlers
    this.messageHandler = new MessageHandler(this);
    this.callHandler = new CallHandler(this);
  }

  async addLog(event, details, level = 'info') {
    const logEntry = {
      id: `slog-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      event,
      details,
      level,
    };
    this.socketLogs.unshift(logEntry);
    if (this.socketLogs.length > 200) this.socketLogs.pop();
    await localDb.saveLog(event, details, level);
  }

  ensureSessionDirExists(sessionDir = SESSION_PATH) {
    if (!fs.existsSync(sessionDir)) {
      fs.mkdirSync(sessionDir, { recursive: true });
    }
  }

  detachCurrentSocket() {
    if (!this.waSocket) return;
    try {
      this.waSocket.ev?.removeAllListeners?.();
    } catch {
      // Ignore cleanup errors on closing socket
    }
    try {
      this.waSocket.ws?.close?.();
    } catch {
      // Ignore ws close errors
    }
    this.waSocket = null;
  }

  createSafeAuthState(rawState, rawSaveCreds, activeEpoch, sessionDir = SESSION_PATH) {
    const safeSaveCreds = async () => {
      if (this.authSessionEpoch !== activeEpoch || this.isExplicitlyLoggedOut) {
        return;
      }
      try {
        this.ensureSessionDirExists(sessionDir);
        await rawSaveCreds();
      } catch (err) {
        if (err?.code === 'ENOENT') {
          try {
            this.ensureSessionDirExists(sessionDir);
            if (this.authSessionEpoch === activeEpoch && !this.isExplicitlyLoggedOut) {
              await rawSaveCreds();
            }
            return;
          } catch (retryErr) {
            console.warn('[PUPR Baileys] Gagal menyimpan creds.json setelah retry:', retryErr.message);
            return;
          }
        }
        console.warn('[PUPR Baileys] Warning saat menyimpan creds.json:', err.message);
      }
    };

    const origKeys = rawState.keys;
    const safeKeys = {
      get: (...args) => origKeys.get(...args),
      set: async (data) => {
        if (this.authSessionEpoch !== activeEpoch || this.isExplicitlyLoggedOut) {
          return;
        }
        try {
          this.ensureSessionDirExists(sessionDir);
          await origKeys.set(data);
        } catch (err) {
          if (err?.code === 'ENOENT') {
            try {
              this.ensureSessionDirExists(sessionDir);
              if (this.authSessionEpoch === activeEpoch && !this.isExplicitlyLoggedOut) {
                await origKeys.set(data);
              }
              return;
            } catch (retryErr) {
              console.warn('[PUPR Baileys] Gagal menyimpan auth keys setelah retry:', retryErr.message);
              return;
            }
          }
          console.warn('[PUPR Baileys] Warning saat menyimpan auth keys:', err.message);
        }
      },
    };

    return {
      state: {
        creds: rawState.creds,
        keys: safeKeys,
      },
      saveCreds: safeSaveCreds,
    };
  }

  clearSessionAuth(sessionDir = SESSION_PATH) {
    this.authSessionEpoch += 1;
    try {
      if (fs.existsSync(sessionDir)) {
        for (const entry of fs.readdirSync(sessionDir)) {
          fs.rmSync(path.join(sessionDir, entry), { recursive: true, force: true });
        }
        console.log(`[PUPR Baileys] Directory sesi ${sessionDir} berhasil dibersihkan.`);
        this.addLog('SESSION_CLEARED', `Sesi di ${sessionDir} dibersihkan karena logout / kredensial kadaluarsa`, 'warn');
      }
      this.ensureSessionDirExists(sessionDir);
    } catch (err) {
      console.error('[PUPR Baileys] Gagal membersihkan direktori sesi:', err);
    }
  }

  scheduleAutoReconnect(reasonCode = null, customDelayMs = null) {
    // Guard: Do NOT auto-reconnect if user explicitly logged out
    if (this.isExplicitlyLoggedOut) {
      console.log('[PUPR Baileys] Auto-reconnect DIBATALKAN karena user sudah logout secara manual.');
      this.addLog('RECONNECT_SKIPPED', 'Auto-reconnect dibatalkan — sesi di-logout manual oleh user.', 'info');
      this.connectionState = 'disconnected';
      this.isReconnecting = false;
      return;
    }

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const isRestart = reasonCode === DisconnectReason.restartRequired || reasonCode === 515 || reasonCode === 428;
    if (!isRestart) {
      this.reconnectAttempts++;
    }
    this.isReconnecting = true;

    const baseDelay = customDelayMs || (isRestart ? 1000 : Math.min(2000 * Math.pow(1.3, Math.max(0, this.reconnectAttempts - 1)), 20000));
    const delayMs = Math.round(baseDelay);

    console.log(`[PUPR Baileys Reconnect] Menjadwalkan penyambungan kembali (${isRestart ? 'Stream Restart' : `Percobaan #${this.reconnectAttempts}`}) dalam ${delayMs}ms...`);
    this.addLog('RECONNECT_SCHEDULED', `Penyambungan kembali otomatis dijadwalkan dalam ${(delayMs / 1000).toFixed(1)} detik.`, 'info');

    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      try {
        await this.init(null);
      } catch (err) {
        console.error('[PUPR Baileys] Reconnect attempt error:', err);
        this.scheduleAutoReconnect(null, 3000);
      }
    }, delayMs);
  }

  async init(phoneNumber = null) {
    if (this.isInitializing) {
      console.log('[PUPR Baileys] Inisialisasi koneksi sudah berjalan, melewati panggilan duplikat.');
      return;
    }

    // Reset explicit-logout flag when user initiates a new connection
    this.isExplicitlyLoggedOut = false;
    this.isInitializing = true;
    const activeEpoch = ++this.authSessionEpoch;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    this.detachCurrentSocket();

    try {
      // Pastikan direktori ada sebelum memanggil useMultiFileAuthState
      this.ensureSessionDirExists(SESSION_PATH);

      console.log(`[PUPR Baileys] SESSION_PATH (absolut): ${SESSION_PATH}`);

      const rawAuth = await getMultiFileAuthState(SESSION_PATH);
      const { state, saveCreds } = this.createSafeAuthState(
        rawAuth.state,
        rawAuth.saveCreds,
        activeEpoch,
        SESSION_PATH
      );
      const { version } = await fetchLatestBaileysVersion();

      // Log apakah sesi yang tersimpan berisi credentials yang valid
      const hasExistingSession = !!(state.creds && state.creds.registered);
      console.log(`[PUPR Baileys] Memulai koneksi Baileys ${version.join('.')} | Sesi tersimpan: ${hasExistingSession ? 'YA ✅' : 'TIDAK (perlu QR baru)'}`);
      this.addLog('SOCKET_INITIALIZING', `Memulai engine Baileys MD v${version.join('.')} | Sesi tersimpan: ${hasExistingSession ? 'Ya' : 'Tidak'}`);
      this.connectionState = 'connecting';

      this.waSocket = makeWASocket({
        version,
        logger,
        printQRInTerminal: true,
        auth: state,
        browser: Browsers.windows('Desktop'), // More stable identity — avoids Meta session invalidation
        markOnlineOnConnect: true,
        syncFullHistory: false,
        emitOwnEvents: false, // Reduce unnecessary event traffic
        connectTimeoutMs: 60000,
        defaultQueryTimeoutMs: 60000,
        keepAliveIntervalMs: 25000, // Standard 25s keep-alive (NAT timeout is typically 60s)
        retryRequestDelayMs: 2000,
      });

      // 1. Credentials Persistence Listener (aman terhadap ENOENT & sesi kadaluarsa)
      this.waSocket.ev.on('creds.update', saveCreds);

      // 2. Connection State Lifecycle Listener
      this.waSocket.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          this.currentQrCode = qr;
          this.connectionState = 'qr_ready';
          this.isReconnecting = false;
          console.log('[PUPR Baileys] QR Code baru dihasilkan dari Meta!');
          qrcodeTerminal.generate(qr, { small: true });
          this.addLog('QR_RECEIVED', 'QR Code autentikasi baru diterima dari Meta WhatsApp');
        }

        if (connection === 'close') {
          const statusCode = lastDisconnect?.error?.output?.statusCode;
          const isLoggedOut = statusCode === DisconnectReason.loggedOut || statusCode === 401;
          const isRestartRequired = statusCode === DisconnectReason.restartRequired;

          this.connectionState = 'disconnected';
          this.currentQrCode = null;

          if (isLoggedOut || statusCode === 440) {
            // Sesi dicabut oleh WhatsApp / user logout dari HP
            console.warn(`[PUPR Baileys] Sesi ditolak / Dilogout dari WhatsApp (Kode: ${statusCode}). Membersihkan sesi lama.`);
            this.addLog('DISCONNECTED_LOGGED_OUT', `Sesi ditolak oleh Meta WhatsApp (Kode: ${statusCode}). Memerlukan scan QR baru.`, 'error');
            this.isExplicitlyLoggedOut = true;
            this.detachCurrentSocket();
            this.clearSessionAuth();
            this.isReconnecting = false;
            console.log('[PUPR Baileys] Menunggu user untuk menghubungkan ulang secara manual (Scan QR / Pairing Code).');
            this.addLog('WAITING_FOR_USER', 'Sesi terputus. Menunggu user menghubungkan ulang secara manual.', 'info');
          } else {
            // Disconnect sementara (network issue, restart required, etc.) — reconnect otomatis DENGAN sesi yang ada
            console.log(`[PUPR Baileys] Koneksi tertutup sementara. Status Code: ${statusCode}`);
            this.addLog('DISCONNECTED', `Koneksi tertutup sementara (Kode: ${statusCode || 'Unknown'}). Reconnect otomatis dengan sesi tersimpan...`, 'warn');
            const delay = isRestartRequired ? 1000 : null;
            this.scheduleAutoReconnect(statusCode, delay);
          }
        }

        if (connection === 'open') {
          console.log('[PUPR Baileys] Koneksi WhatsApp Socket Berhasil & Stabil!');
          this.addLog('CONNECTED', 'Terhubung ke jaringan Meta WhatsApp', 'success');
          
          this.connectionState = 'connected';
          this.currentQrCode = null;
          this.currentPairingCode = null;
          this.reconnectAttempts = 0;
          this.isReconnecting = false;

          const me = this.waSocket.user;
          if (me) {
            this.userInfo = {
              id: me.id,
              name: me.name,
              phone: me.id.split(':')[0],
            };
            this.addLog('USER_INFO', `Masuk sebagai: ${me.name || me.id}`);
          }

          try {
            const unrepliedReplyWorker = require('../workers/unrepliedReplyWorker');
            unrepliedReplyWorker.triggerInitialCatchup(6000);
          } catch (workerErr) {
            console.warn('[PUPR Baileys] Failed to schedule initial unreplied catch-up:', workerErr.message);
          }
        }
      });

      // 3. Incoming Message Listener
      this.waSocket.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type === 'notify') {
          await this.messageHandler.handleIncoming(messages);
          return;
        }

        if (type === 'append') {
          const missedMessages = await this.filterRecentMissedAppendMessages(messages, 12);
          if (missedMessages.length > 0) {
            this.addLog(
              'MISSED_APPEND_CATCHUP',
              `Mendeteksi ${missedMessages.length} pesan offline baru (append) yang belum diproses`
            );
            await this.messageHandler.handleIncoming(missedMessages);
          }
        }
      });

      // 3b. History Sync Listener (catches unread/offline messages synced on connect via messaging-history.set)
      this.waSocket.ev.on('messaging-history.set', async ({ chats = [], contacts = [], messages = [] }) => {
        if (Array.isArray(contacts) && contacts.length > 0) {
          this.syncContacts(contacts);
        }
        const missedHistory = await this.filterRecentMissedHistoryMessages({ chats, messages }, 12);
        if (missedHistory.length > 0) {
          this.addLog(
            'MISSED_HISTORY_CATCHUP',
            `Mendeteksi ${missedHistory.length} pesan offline dari history sync yang belum dibalas`
          );
          await this.messageHandler.handleIncoming(missedHistory);
        }
      });

      // 4. Call Listener
      this.waSocket.ev.on('call', async (calls) => {
        await this.callHandler.handleIncoming(calls);
      });

      // 5. Contacts and Presence
      this.waSocket.ev.on('contacts.upsert', async (contacts) => {
        this.syncContacts(contacts);
      });

      this.waSocket.ev.on('presence.update', ({ id, presences }) => {
        this.presenceCache.set(id, presences);
      });

      // Phone Pairing Code Mode
      if (phoneNumber && !state.creds.registered) {
        setTimeout(async () => {
          try {
            const cleanPhone = phoneNumber.replace(/[^0-9]/g, '');
            const code = await this.waSocket.requestPairingCode(cleanPhone);
            this.currentPairingCode = code;
            console.log(`[PUPR Baileys] Kode Tautan Telepon: ${code}`);
            this.addLog('PAIRING_CODE_GEN', `Kode tautan dihasilkan: ${code}`);
          } catch (err) {
            console.error('[PUPR Baileys] Gagal meminta kode tautan:', err);
          }
        }, 3000);
      }

    } catch (error) {
      console.error('[PUPR Baileys] Error menginisialisasi socket:', error);
      this.addLog('INIT_ERROR', `Gagal inisialisasi socket: ${error.message}`, 'error');
      this.connectionState = 'disconnected';
      this.scheduleAutoReconnect(null);
    } finally {
      this.isInitializing = false;
    }
  }

  async logout() {
    // Set flag FIRST to prevent auto-reconnect from triggering
    this.isExplicitlyLoggedOut = true;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectAttempts = 0;
    this.isReconnecting = false;

    if (this.waSocket) {
      try { await this.waSocket.logout(); } catch (e) { }
      this.detachCurrentSocket();
    }
    this.connectionState = 'disconnected';
    this.currentQrCode = null;
    this.currentPairingCode = null;
    this.userInfo = null;
    this.clearSessionAuth();
    this.addLog('LOGOUT', 'Sesi WhatsApp berhasil diputuskan & dilogout oleh user. Auto-reconnect DINONAKTIFKAN sampai user login kembali.');
    console.log('[PUPR Baileys] Logout berhasil. Auto-reconnect DINONAKTIFKAN. Sesi TIDAK akan login kembali sampai user menghubungkan ulang.');
  }

  isSocketOpen() {
    if (!this.waSocket) return false;
    if (this.connectionState !== 'connected') return false;
    try {
      const ws = this.waSocket.ws;
      if (ws) {
        if (typeof ws.isOpen === 'boolean' && !ws.isOpen) return false;
        if (ws.readyState !== undefined && ws.readyState !== 1) return false;
      }
    } catch (e) {
      return false;
    }
    return true;
  }

  async ensureConnected(timeoutMs = 15000) {
    if (this.isSocketOpen()) {
      return true;
    }

    console.log('[PUPR Baileys] Sesi tidak dalam keadaan tersambung aktif (ws closed/disconnected). Memastikan koneksi...');
    this.addLog('ENSURE_CONNECTED', 'Sesi tidak aktif saat pengiriman pesan. Menunggu / memulai koneksi ulang...', 'warn');

    if (!this.isReconnecting && this.connectionState === 'disconnected') {
      try {
        await this.init(null);
      } catch (err) {
        console.error('[PUPR Baileys] Gagal inisialisasi koneksi:', err.message);
      }
    }

    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (this.isSocketOpen()) {
        console.log('[PUPR Baileys] Koneksi socket siap!');
        return true;
      }
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    console.warn('[PUPR Baileys] ensureConnected timeout setelah ' + timeoutMs + 'ms');
    return false;
  }

  async sendMessageReliable(targetJid, content, options = {}) {
    const maxRetries = options.maxRetries || 3;
    const delayMs = options.delayMs || 1500;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        if (!this.isSocketOpen()) {
          await this.ensureConnected(12000);
        }

        if (!this.waSocket) {
          throw new Error('whatsappClient.waSocket tidak tersedia (belum diinisialisasi).');
        }

        const result = await this.waSocket.sendMessage(targetJid, content);
        return result;
      } catch (err) {
        const errMsg = err.message || String(err);
        const isForbidden = err.data === 403 || errMsg.includes('forbidden') || errMsg.includes('not-authorized');
        if (isForbidden) {
          const groupMsg = targetJid.includes('@g.us') 
            ? 'Akun WhatsApp Anda bukan anggota grup ini atau grup tersebut dikunci (Hanya Admin yang dapat mengirim pesan).' 
            : 'Akses ditolak oleh WhatsApp (403 Forbidden).';
          console.warn(`[PUPR Baileys] Gagal mengirim pesan ke ${targetJid}: ${groupMsg}`);
          this.addLog('SEND_FORBIDDEN', `Pesan ke ${targetJid} ditolak: ${groupMsg}`, 'error');
          throw new Error(groupMsg);
        }

        const isConnectionError = 
          errMsg.includes('connection closed') ||
          errMsg.includes('closed') ||
          errMsg.includes('timeout') ||
          errMsg.includes('timed out') ||
          errMsg.includes('not connected') ||
          errMsg.includes('503') ||
          errMsg.includes('socket');

        console.warn(`[PUPR Baileys] Gagal mengirim pesan ke ${targetJid} (Percobaan #${attempt}/${maxRetries}): ${errMsg}`);

        if (attempt < maxRetries && isConnectionError) {
          this.addLog('SEND_RETRY', `Mengirim ulang pesan ke ${targetJid} (percobaan #${attempt}/${maxRetries}) setelah error: ${errMsg}`, 'warn');
          await new Promise(r => setTimeout(r, delayMs * attempt));
          await this.ensureConnected(10000);
          continue;
        }

        if (attempt === maxRetries) {
          this.addLog('SEND_FAILED', `Gagal mengirim pesan ke ${targetJid} setelah ${maxRetries}x percobaan: ${errMsg}`, 'error');
          throw new Error(`Gagal mengirim pesan (Baileys error: ${errMsg}) setelah ${maxRetries}x percobaan otomatis.`);
        }

        throw err;
      }
    }
  }

  /**
   * Helper method to send a message to a WhatsApp recipient.
   * Supports target as phone number ('62812...' or '+62812...') or full JID ('...s.whatsapp.net').
   * Supports content as plain string (auto-converted to { text: content }) or Baileys content object.
   */
  async sendMessage(target, content, options = {}) {
    let targetJid = String(target || '').trim();
    if (!targetJid) {
      throw new Error('Target phone number or JID is required.');
    }
    if (!targetJid.includes('@')) {
      let cleanPhone = targetJid.replace(/\D/g, '');
      if (cleanPhone.startsWith('0')) {
        cleanPhone = '62' + cleanPhone.substring(1);
      } else if (cleanPhone.startsWith('8')) {
        cleanPhone = '62' + cleanPhone;
      }
      targetJid = `${cleanPhone}@s.whatsapp.net`;
    } else if (targetJid.includes('+')) {
      targetJid = targetJid.replace(/^\+/, '').replace(/\+/g, '');
    }

    const payload = typeof content === 'string' ? { text: content } : content;
    return await this.sendMessageReliable(targetJid, payload, options);
  }

  /**
   * Helper method specifically for text messages.
   */
  async sendTextMessage(target, text, options = {}) {
    return await this.sendMessage(target, { text }, options);
  }

  syncContacts(contacts = []) {
    const validContacts = [];
    for (const contact of contacts) {
      if (!contact?.id) continue;
      const formatted = {
        id: contact.id,
        name: contact.name || contact.notify || contact.verifiedName || contact.id.split('@')[0],
        imgUrl: contact.imgUrl || null,
      };
      this.contactsCache.set(contact.id, formatted);
      if (contact.id.endsWith('@s.whatsapp.net')) {
        validContacts.push(formatted);
      }
    }
    if (validContacts.length > 0) {
      supabaseService.upsertContacts(validContacts).catch(err => {
        console.error('[PUPR Baileys] Error syncing contacts to Supabase:', err);
      });
    }
  }

  isDirectUserJid(jid) {
    if (!jid || jid === 'status@broadcast') return false;
    return !jid.includes('@broadcast') && !jid.includes('@newsletter') && !jid.includes('@g.us');
  }

  extractMsgTimestampSec(msg) {
    const rawTs = msg?.messageTimestamp;
    return Number(typeof rawTs === 'object' && rawTs !== null ? (rawTs.low ?? 0) : (rawTs ?? 0));
  }

  /**
   * Filter Baileys 'append' history/offline sync messages so only recent, unseen 1:1 inbound messages
   * enter the real-time MessageHandler pipeline.
   */
  async filterRecentMissedAppendMessages(
    messages = [],
    maxAgeHours = 12,
    hasMessageFn = supabaseService.hasMessageId
  ) {
    if (!Array.isArray(messages) || messages.length === 0) {
      return [];
    }

    const cutoffEpochSec = Math.floor(Date.now() / 1000) - (maxAgeHours * 3600);
    const missed = [];

    for (const msg of messages) {
      const msgId = msg?.key?.id;
      const remoteJid = msg?.key?.remoteJid || '';
      if (!msgId || msg?.key?.fromMe || !msg?.message) continue;
      if (!this.isDirectUserJid(remoteJid)) continue;

      const tsSec = this.extractMsgTimestampSec(msg);
      if (!tsSec || tsSec < cutoffEpochSec) {
        continue;
      }

      try {
        const alreadySaved = await hasMessageFn(msgId);
        if (alreadySaved) continue;
      } catch {
        // Proceed conservatively if existence check fails transiently
      }

      missed.push(msg);
    }

    return missed;
  }

  /**
   * Filter Baileys 'messaging-history.set' offline batches, picking only the latest message per 1:1 chat
   * when that chat ends on a recent inbound user message with no newer bot/operator reply in Supabase.
   */
  async filterRecentMissedHistoryMessages(
    { messages = [] } = {},
    maxAgeHours = 12,
    deps = {}
  ) {
    if (!Array.isArray(messages) || messages.length === 0) {
      return [];
    }

    const hasMessageFn = deps.hasMessageFn || supabaseService.hasMessageId;
    const getLatestConvMsgFn = deps.getLatestConversationMessageFn || supabaseService.getLatestConversationMessage;
    const cutoffEpochSec = Math.floor(Date.now() / 1000) - (maxAgeHours * 3600);

    // Track chronologically latest message (fromMe or inbound) per direct chat JID
    const latestPerChat = new Map();
    for (const msg of messages) {
      const msgId = msg?.key?.id;
      const remoteJid = msg?.key?.remoteJid || '';
      if (!msgId || !msg?.message || !this.isDirectUserJid(remoteJid)) continue;

      const tsSec = this.extractMsgTimestampSec(msg);
      if (!tsSec) continue;

      const prev = latestPerChat.get(remoteJid);
      if (!prev || tsSec > prev.tsSec || (tsSec === prev.tsSec && msg.key?.fromMe)) {
        latestPerChat.set(remoteJid, { msg, tsSec });
      }
    }

    const missed = [];
    for (const [remoteJid, entry] of latestPerChat.entries()) {
      const { msg, tsSec } = entry;
      if (msg.key?.fromMe) continue;
      if (tsSec < cutoffEpochSec) continue;

      try {
        const alreadySaved = await hasMessageFn(msg.key.id);
        if (alreadySaved) continue;

        const dbLatest = await getLatestConvMsgFn(`conv-${remoteJid}`);
        if (dbLatest && (dbLatest.sender_type === 'bot' || dbLatest.sender_type === 'operator')) {
          const dbTsMs = dbLatest.timestamp ? new Date(dbLatest.timestamp).getTime() : 0;
          if (dbTsMs >= tsSec * 1000) continue;
        }
      } catch {
        // Ignore transient lookup failures
      }

      missed.push(msg);
    }

    return missed;
  }

  getSocketStatus() {
    return {
      status: this.connectionState,
      qrCodeRaw: this.currentQrCode,
      pairingCode: this.currentPairingCode,
      userInfo: this.userInfo,
      baileysVersion: '@whiskeysockets/baileys v7.0.0-rc13',
      serverTime: new Date().toISOString(),
      logs: this.socketLogs.slice(0, 50),
      inboundMessagesCount: this.inboundMessagesCache.length,
      contactsSyncedCount: this.contactsCache.size,
      reconnection: {
        reconnectAttempts: this.reconnectAttempts,
        maxReconnectAttempts: this.MAX_RECONNECT_ATTEMPTS,
        isReconnecting: this.isReconnecting,
        hasActiveTimer: !!this.reconnectTimer,
      },
    };
  }
}

// Export a singleton instance
const instance = new WhatsAppClient();
module.exports = instance;
