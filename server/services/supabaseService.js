require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder_key';
const WHATSAPP_MEDIA_BUCKET = 'whatsapp-media';
const MAX_WHATSAPP_MEDIA_BYTES = 20 * 1024 * 1024;

if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error('[SupabaseService] WARNING: Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Using fallback placeholder.');
}

// Gunakan Service Role Key agar Backend punya hak akses penuh (bypass RLS)
const supabase = createClient(supabaseUrl, supabaseServiceKey);

function safePathSegment(value, fallback) {
  const normalized = String(value || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return normalized || fallback;
}

function extensionForMedia(mimetype, type, fileName = '') {
  const mime = String(mimetype || '').toLowerCase();
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'jpg';
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'application/msword') return 'doc';
  if (mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return 'docx';
  if (mime === 'application/vnd.ms-excel') return 'xls';
  if (mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') return 'xlsx';
  if (mime === 'text/plain') return 'txt';

  const extMatch = String(fileName || '').match(/\.([a-z0-9]{2,5})$/i);
  if (extMatch) return extMatch[1].toLowerCase();
  return type === 'image' ? 'jpg' : 'pdf';
}

async function uploadWhatsAppMedia({ buffer, conversationId, messageId, mimetype, type, fileName = '' }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Lampiran WhatsApp kosong atau tidak valid.');
  }
  if (buffer.length > MAX_WHATSAPP_MEDIA_BYTES) {
    throw new Error(`Lampiran WhatsApp melebihi batas ${MAX_WHATSAPP_MEDIA_BYTES / (1024 * 1024)} MB.`);
  }

  const contentType = String(mimetype || '').split(';')[0].trim().toLowerCase();
  const allowedMimeTypes = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'application/octet-stream',
  ]);
  if (!allowedMimeTypes.has(contentType)) {
    throw new Error(`Tipe lampiran WhatsApp tidak diizinkan: ${contentType || 'unknown'}.`);
  }

  const now = new Date();
  const storagePath = [
    'inbound',
    now.toISOString().slice(0, 7),
    safePathSegment(conversationId, 'conversation'),
    `${safePathSegment(messageId, String(now.getTime()))}.${extensionForMedia(contentType, type, fileName)}`,
  ].join('/');

  const { error } = await supabase.storage.from(WHATSAPP_MEDIA_BUCKET).upload(storagePath, buffer, {
    contentType,
    cacheControl: '0',
    upsert: false,
  });
  if (error) throw error;

  return { storagePath, bucket: WHATSAPP_MEDIA_BUCKET };
}

async function downloadWhatsAppMedia(storagePath, bucket = WHATSAPP_MEDIA_BUCKET) {
  if (!storagePath) return null;
  try {
    const cleanPath = String(storagePath).replace(/^\/+/, '');
    if (/^https?:\/\//i.test(cleanPath)) {
      const res = await fetch(cleanPath, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    }

    const { data, error } = await supabase.storage.from(bucket || WHATSAPP_MEDIA_BUCKET).download(cleanPath);
    if (error || !data) {
      return null;
    }
    if (typeof data.arrayBuffer === 'function') {
      return Buffer.from(await data.arrayBuffer());
    }
    return Buffer.isBuffer(data) ? data : null;
  } catch (err) {
    console.warn('[SupabaseService] Failed to download WhatsApp media:', err.message || err);
    return null;
  }
}

async function saveMessage(conversationId, messageData, contactData = null) {
  try {
    // Ignore status broadcast conversations
    if (conversationId && (conversationId.includes('@broadcast') || conversationId === 'conv-status@broadcast')) {
      return false;
    }

    // 1. Simpan atau Update Kontak
    let contactId = null;
    if (contactData && contactData.phoneNumber) {
      let rawDigits = String(contactData.phoneNumber).split('@')[0].replace(/\D/g, '');
      if (rawDigits.startsWith('0')) {
        rawDigits = '62' + rawDigits.substring(1);
      } else if (rawDigits.startsWith('8')) {
        rawDigits = '62' + rawDigits;
      }
      const canonicalPhone = rawDigits || String(contactData.phoneNumber).replace(/^\+/, '');

      if (canonicalPhone && !canonicalPhone.toLowerCase().includes('broadcast')) {
        const { data: contact, error: contactError } = await supabase
          .from('wa_contacts')
          .upsert({ 
            phone_number: canonicalPhone,
            name: contactData.name || canonicalPhone,
            last_active_at: new Date().toISOString()
          }, { onConflict: 'phone_number', returning: 'representation' })
          .select()
          .single();
        
        if (!contactError && contact) {
          contactId = contact.id;
        }
      }
    }

    // 2. Simpan atau Update Percakapan (Sesi)
    const { data: conv, error: convError } = await supabase
      .from('wa_conversations')
      .upsert({
        id: conversationId,
        contact_id: contactId,
        last_message: messageData.text || '',
        status: messageData.sender === 'user' ? 'pending' : 'active',
        unread_count: messageData.sender === 'user' ? 1 : 0,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' })
      .select()
      .single();

    if (convError) throw convError;

    // 3. Simpan Pesan Individu
    const payload = {
      id: messageData.id,
      conversation_id: conversationId,
      sender_type: messageData.sender,
      text: messageData.text,
      status: 'sent',
      timestamp: new Date().toISOString()
    };

    if (messageData.metadata && (messageData.metadata.storagePath || messageData.metadata.fileUrl)) {
      payload.media_url = messageData.metadata.storagePath || messageData.metadata.fileUrl;
      payload.media_type = messageData.metadata.mimetype || messageData.type;
    } else if (messageData.type === 'image' || messageData.type === 'document' || messageData.type === 'video' || messageData.type === 'audio') {
      payload.media_type = messageData.metadata?.mimetype || messageData.type;
    }

    const { error: msgError } = await supabase
      .from('wa_messages')
      .insert(payload);

    if (msgError) throw msgError;

    return true;
  } catch (error) {
    console.error('[SupabaseService] Error saving message:', error);
    return false;
  }
}

async function updateConversationStatus(conversationId, status, metadata = {}) {
  try {
    const payload = {
      status,
      updated_at: new Date().toISOString(),
      ...metadata,
    };
    const { error } = await supabase
      .from('wa_conversations')
      .update(payload)
      .eq('id', conversationId);

    if (error) {
      console.warn('[SupabaseService] Error updating conversation status:', error.message || error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[SupabaseService] Exception in updateConversationStatus:', err.message || err);
    return false;
  }
}

async function getActiveConversations() {
  const { data, error } = await supabase
    .from('wa_conversations')
    .select(`
      *,
      contact:contact_id(*),
      messages:wa_messages(*)
    `)
    .order('updated_at', { ascending: false });

  if (error) {
    console.error('[SupabaseService] Error fetching conversations:', error);
    return [];
  }
  return data;
}

async function upsertContacts(contactsArray) {
  if (!contactsArray || contactsArray.length === 0) return;
  try {
    const formatted = [];
    for (const c of contactsArray) {
      if (!c.id || c.id.includes('@broadcast') || c.id.includes('@g.us')) continue;
      let rawDigits = c.id.split('@')[0].replace(/\D/g, '');
      if (!rawDigits) continue;
      if (rawDigits.startsWith('0')) {
        rawDigits = '62' + rawDigits.substring(1);
      } else if (rawDigits.startsWith('8')) {
        rawDigits = '62' + rawDigits;
      }
      formatted.push({
        phone_number: rawDigits,
        name: c.name || rawDigits,
        last_active_at: new Date().toISOString()
      });
    }

    if (formatted.length === 0) return;

    const { error } = await supabase
      .from('wa_contacts')
      .upsert(formatted, { onConflict: 'phone_number', ignoreDuplicates: false });
    
    if (error) console.error('[SupabaseService] Error syncing contacts:', error);
  } catch (err) {
    console.error('[SupabaseService] Error in upsertContacts:', err);
  }
}

async function getBotSettings() {
  try {
    const { data, error } = await supabase
      .from('wa_bot_settings')
      .select('*')
      .eq('id', 'default')
      .single();

    if (error && error.code === 'PGRST116') {
      // Row not found, create default
      const defaultSettings = {
        id: 'default',
        is_active: true,
        is_menu_active: true,
        is_keyword_active: true,
        model: 'gemini-2.0-flash',
        system_prompt: 'Anda adalah "PURI" (Pelayanan Umum & Informasi PUPR Garut), Asisten Virtual AI Resmi Dinas Pekerjaan Umum dan Penataan Ruang Kabupaten Garut. Anda HANYA melayani informasi dan pengaduan seputar tugas dan kewenangan Dinas PUPR Kabupaten Garut (7 Bidang: Bina Marga, SDA, Bangunan Gedung, Penataan Ruang, AMPL, Jasa Konstruksi, dan Sekretariat). DILARANG menjawab pertanyaan di luar konteks Dinas PUPR Garut. Jika ada pertanyaan di luar kewenangan PUPR Garut, tolaklah secara sopan, santun, ramah, dan arahkan kembali ke konteks pelayanan PUPR Garut.',
        min_text_length: 2
      };
      await supabase.from('wa_bot_settings').upsert(defaultSettings);
      return defaultSettings;
    }

    if (error) throw error;
    return data;
  } catch (err) {
    console.error('[SupabaseService] Error getting bot settings:', err);
    return {
      is_active: true,
      is_menu_active: true,
      is_keyword_active: true,
      model: 'gemini-2.0-flash',
      system_prompt: 'Anda adalah "PURI" (Pelayanan Umum & Informasi PUPR Garut), Asisten Virtual AI Resmi Dinas Pekerjaan Umum dan Penataan Ruang Kabupaten Garut. Anda HANYA melayani informasi dan pengaduan seputar tugas dan kewenangan Dinas PUPR Kabupaten Garut (7 Bidang: Bina Marga, SDA, Bangunan Gedung, Penataan Ruang, AMPL, Jasa Konstruksi, dan Sekretariat). DILARANG menjawab pertanyaan di luar konteks Dinas PUPR Garut. Jika ada pertanyaan di luar kewenangan PUPR Garut, tolaklah secara sopan, santun, ramah, dan arahkan kembali ke konteks pelayanan PUPR Garut.',
      min_text_length: 2
    };
  }
}

async function updateBotSettings(settings) {
  try {
    const payload = {
      id: 'default',
      is_active: settings.is_active ?? true,
      model: settings.model || 'gemini-2.0-flash',
      system_prompt: settings.system_prompt,
      min_text_length: settings.min_text_length || 2,
      updated_at: new Date().toISOString()
    };
    const { data, error } = await supabase
      .from('wa_bot_settings')
      .upsert(payload, { onConflict: 'id' })
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (err) {
    console.error('[SupabaseService] Error updating bot settings:', err);
    throw err;
  }
}

async function getBotMenuFlows() {
  try {
    const { data, error } = await supabase
      .from('wa_bot_menu_flows')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (error && error.code === '42P01') {
      return [];
    }
    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('[SupabaseService] Error getting bot menu flows:', err);
    return [];
  }
}

async function getBotKeywords() {
  try {
    const { data, error } = await supabase
      .from('wa_bot_keywords')
      .select('*')
      .eq('is_active', true);

    if (error && (error.code === '42P01' || error.code === 'PGRST205')) {
      return [];
    }
    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('[SupabaseService] Error getting bot keywords:', err);
    return [];
  }
}

// ============================================================================
// PURI RAG KNOWLEDGE BASE & FAQ CACHE (SUPABASE DEFAULT DB)
// ============================================================================
async function saveRAGDocument(docData) {
  try {
    const docId = docData.id || `doc-${Date.now()}`;
    const payload = {
      id: docId,
      bidang: docData.bidang,
      title: docData.title,
      keywords: docData.keywords || [],
      content: docData.content,
      updated_at: docData.updatedAt || new Date().toISOString(),
    };

    const { error } = await supabase
      .from('puri_rag_knowledge_base')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      if (error.code === '42P01') {
        console.warn('[SupabaseService] Table puri_rag_knowledge_base does not exist yet. Storing in local disk DB.');
        return false;
      }
      throw error;
    }
    return true;
  } catch (err) {
    console.warn('[SupabaseService] Fallback saving RAG document:', err.message || err);
    return false;
  }
}

async function getAllRAGDocuments() {
  try {
    const { data, error } = await supabase
      .from('puri_rag_knowledge_base')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error && (error.code === '42P01' || error.code === 'PGRST205')) {
      return [];
    }
    if (error) throw error;

    return (data || []).map((item) => ({
      id: item.id,
      bidang: item.bidang,
      title: item.title,
      keywords: item.keywords || [],
      content: item.content,
      updatedAt: item.updated_at || item.updatedAt,
    }));
  } catch (err) {
    console.warn('[SupabaseService] Error fetching RAG docs from Supabase:', err.message || err);
    return [];
  }
}

async function saveFAQEntry(entryData) {
  try {
    const qKey = entryData.queryKey || entryData.key || `faq-${Date.now()}`;
    const payload = {
      query_key: qKey,
      reply_text: entryData.replyText,
      category: entryData.category || 'CHAT_GENERAL',
      hit_count: entryData.hitCount || 1,
      updated_at: entryData.updatedAt || new Date().toISOString(),
    };

    const { error } = await supabase
      .from('puri_faq_cache')
      .upsert(payload, { onConflict: 'query_key' });

    if (error) {
      if (error.code === '42P01') {
        return false;
      }
      throw error;
    }
    return true;
  } catch (err) {
    console.warn('[SupabaseService] Fallback saving FAQ entry:', err.message || err);
    return false;
  }
}

async function getAllFAQEntries() {
  try {
    const { data, error } = await supabase
      .from('puri_faq_cache')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error && (error.code === '42P01' || error.code === 'PGRST205')) {
      return [];
    }
    if (error) throw error;

    return (data || []).map((item) => ({
      queryKey: item.query_key || item.queryKey,
      replyText: item.reply_text || item.replyText,
      category: item.category || 'CHAT_GENERAL',
      hitCount: item.hit_count || item.hitCount || 1,
      updatedAt: item.updated_at || item.updatedAt,
    }));
  } catch (err) {
    console.warn('[SupabaseService] Error fetching FAQ entries from Supabase:', err.message || err);
    return [];
  }
}

// ============================================================================
// SPMS (Smart Public Service Performance Management System)
// ============================================================================
async function saveSurveyResponse(responseData) {
  try {
    const payload = {
      respondent_name: responseData.name,
      respondent_phone: responseData.phoneNumber,
      layanan: responseData.layanan || 'PENGADUAN',
      channel: responseData.channel || 'WHATSAPP',
      status: 'COMPLETED',
      dimensions: responseData.dimensions || {},
      nps_score: responseData.npsScore || 0,
      comment: responseData.comment || '',
      sentimen: responseData.sentimen || 'NETRAL',
      ticket_id: responseData.ticketId,
      submitted_at: new Date().toISOString()
    };

    const { error } = await supabase
      .from('spms_survey_responses')
      .insert(payload);

    if (error) {
      if (error.code === '42P01') {
        console.warn('[SupabaseService] Table spms_survey_responses does not exist yet.');
        return false;
      }
      throw error;
    }
    return true;
  } catch (err) {
    console.error('[SupabaseService] Error saving survey response:', err.message || err);
    return false;
  }
}

// ============================================================================
// CONVERSATION HISTORY (MEMORY)
// ============================================================================
async function getConversationHistory(conversationId, limit = 10) {
  try {
    const { data, error } = await supabase
      .from('wa_messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('timestamp', { ascending: false })
      .limit(limit);

    if (error) {
      console.warn('[SupabaseService] Error fetching conversation history:', error.message);
      return [];
    }

    // Return in chronological order for prompt injection
    return (data || []).reverse();
  } catch (err) {
    console.error('[SupabaseService] Exception in getConversationHistory:', err.message || err);
    return [];
  }
}

// ============================================================================
// SPREADSHEET INTEGRATION
// ============================================================================
async function getSpreadsheetConfigs() {
  try {
    const { data, error } = await supabase
      .from('puri_spreadsheets')
      .select('*')
      .order('layanan_name', { ascending: true });

    if (error) {
      if (error.code === '42P01') {
        console.warn('[SupabaseService] Table puri_spreadsheets does not exist yet.');
        return [];
      }
      throw error;
    }
    return data || [];
  } catch (err) {
    console.error('[SupabaseService] Error getting spreadsheet configs:', err.message || err);
    return [];
  }
}

async function saveSpreadsheetConfig(config) {
  try {
    const payload = {
      layanan_name: config.layanan_name,
      bidang: config.bidang || 'SEKRETARIAT',
      spreadsheet_id: config.spreadsheet_id,
      sheet_name: config.sheet_name || 'Sheet1',
      description: config.description || '',
      column_mapping: config.column_mapping || {},
      is_active: config.is_active !== undefined ? config.is_active : true,
      cache_ttl_minutes: config.cache_ttl_minutes || 15,
      updated_at: new Date().toISOString()
    };

    if (config.id) {
      payload.id = config.id;
    }

    const { data, error } = await supabase
      .from('puri_spreadsheets')
      .upsert(payload, { onConflict: 'id' })
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (err) {
    console.error('[SupabaseService] Error saving spreadsheet config:', err.message || err);
    throw err;
  }
}

async function deleteSpreadsheetConfig(id) {
  try {
    const { error } = await supabase
      .from('puri_spreadsheets')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('[SupabaseService] Error deleting spreadsheet config:', err.message || err);
    throw err;
  }
}

async function hasMessageId(messageId) {
  if (!messageId) return false;
  try {
    const { data, error } = await supabase
      .from('wa_messages')
      .select('id')
      .eq('id', messageId)
      .maybeSingle();

    if (error) return false;
    return Boolean(data && data.id);
  } catch {
    return false;
  }
}

function isFallbackBotReply(text = '') {
  const t = String(text || '');
  if (!t) return false;
  return (
    /sistem AI kami sedang dalam pemulihan/i.test(t) ||
    /\[SOP \/ Regulasi\s+/i.test(t) ||
    (/Asisten Virtual Dinas PUPR/i.test(t) && /Ketik \*MENU\*/i.test(t) && /\[SOP\s*\/\s*Regulasi/i.test(t))
  );
}

async function getLatestConversationMessage(conversationId) {
  if (!conversationId) return null;
  try {
    const { data, error } = await supabase
      .from('wa_messages')
      .select('id, sender_type, text, timestamp')
      .eq('conversation_id', conversationId)
      .order('timestamp', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;
    return data;
  } catch {
    return null;
  }
}

async function getUnrepliedCandidateConversations({ limit = 25, maxAgeHours = 48, includeFallbackRetries = true } = {}) {
  try {
    const safeLimit = Math.min(Math.max(Number(limit) || 25, 1), 100);
    const safeHours = Math.min(Math.max(Number(maxAgeHours) || 48, 1), 720);
    const cutoffIso = new Date(Date.now() - safeHours * 60 * 60 * 1000).toISOString();

    const { data: conversations, error: convErr } = await supabase
      .from('wa_conversations')
      .select(`
        id,
        contact_id,
        last_message,
        status,
        unread_count,
        updated_at,
        category,
        bidang,
        prioritas,
        contact:contact_id(id, phone_number, name)
      `)
      .neq('status', 'resolved')
      .gte('updated_at', cutoffIso)
      .order('updated_at', { ascending: false })
      .limit(safeLimit * 2);

    if (convErr) {
      console.error('[SupabaseService] Error querying unreplied candidate conversations:', convErr.message || convErr);
      return [];
    }

    const candidates = (conversations || []).filter(conv => {
      const convId = conv?.id || '';
      if (!convId.startsWith('conv-')) return false;
      const jid = convId.replace(/^conv-/, '');
      if (!jid || jid === 'status@broadcast') return false;
      if (jid.includes('@broadcast') || jid.includes('@newsletter') || jid.includes('@g.us')) return false;
      return true;
    }).slice(0, safeLimit);

    if (candidates.length === 0) return [];

    const hydrated = await Promise.all(
      candidates.map(async (conv) => {
        const { data: latestMsgs, error: msgErr } = await supabase
          .from('wa_messages')
          .select('id, conversation_id, sender_type, text, timestamp, media_url, media_type')
          .eq('conversation_id', conv.id)
          .order('timestamp', { ascending: false })
          .limit(10);

        if (msgErr || !latestMsgs || latestMsgs.length === 0) {
          return null;
        }

        const latestMsg = latestMsgs[0];
        let targetUserMsg = null;
        let reason = 'unreplied_user_message';
        let fallbackMessage = null;
        const trailingUserMsgs = [];

        if (latestMsg && latestMsg.sender_type === 'user') {
          targetUserMsg = latestMsg;
          for (const m of latestMsgs) {
            if (m.sender_type !== 'user') break;
            trailingUserMsgs.unshift(m);
          }
        } else if (
          includeFallbackRetries &&
          latestMsg &&
          latestMsg.sender_type === 'bot' &&
          isFallbackBotReply(latestMsg.text) &&
          latestMsgs[1] &&
          latestMsgs[1].sender_type === 'user' &&
          String(latestMsgs[1].text || '').trim().length >= 5
        ) {
          targetUserMsg = latestMsgs[1];
          reason = 'fallback_bot_reply';
          fallbackMessage = latestMsg;
          for (const m of latestMsgs.slice(1)) {
            if (m.sender_type !== 'user') break;
            trailingUserMsgs.unshift(m);
          }
        } else {
          return null;
        }

        const msgTs = targetUserMsg.timestamp ? new Date(targetUserMsg.timestamp).getTime() : 0;
        if (!msgTs || msgTs < Date.now() - safeHours * 60 * 60 * 1000) {
          return null;
        }

        const senderJid = conv.id.replace(/^conv-/, '');
        const cleanPhone = conv.contact?.phone_number
          ? `+${String(conv.contact.phone_number).replace(/\D/g, '')}`
          : `+${senderJid.split('@')[0]}`;

        return {
          conversationId: conv.id,
          senderJid,
          pushName: conv.contact?.name || senderJid.split('@')[0] || 'Warga Garut',
          cleanPhone,
          status: conv.status,
          updatedAt: conv.updated_at,
          reason,
          fallbackMessage,
          lastMessage: targetUserMsg,
          trailingUserMessages: trailingUserMsgs,
          recentUserMessageCount: trailingUserMsgs.length,
        };
      })
    );

    return hydrated.filter(Boolean);
  } catch (err) {
    console.error('[SupabaseService] Exception in getUnrepliedCandidateConversations:', err.message || err);
    return [];
  }
}

async function getConversationReportContext(conversationId, { windowHours = 12, maxMessages = 20 } = {}) {
  const emptyContext = {
    conversationId: conversationId || '',
    userMessages: [],
    rawReportText: '',
    attachments: [],
  };
  if (!conversationId) return emptyContext;

  try {
    const cutoffIso = new Date(Date.now() - windowHours * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from('wa_messages')
      .select('id, sender_type, text, timestamp, media_url, media_type')
      .eq('conversation_id', conversationId)
      .gte('timestamp', cutoffIso)
      .order('timestamp', { ascending: true })
      .limit(maxMessages);

    if (error || !Array.isArray(data)) {
      return emptyContext;
    }

    const noiseTexts = new Set(['[pesan tipe lain]', '[stiker]', '[kontak]']);
    const userMessages = [];
    const attachments = [];
    const seenTexts = new Set();

    for (const row of data) {
      if (row.sender_type !== 'user') continue;

      const textVal = String(row.text || '').trim();
      const lowerText = textVal.toLowerCase();
      if (textVal && !noiseTexts.has(lowerText) && !seenTexts.has(textVal)) {
        seenTexts.add(textVal);
        userMessages.push(textVal);
      }

      const mime = String(row.media_type || '').toLowerCase();
      const hasMedia = Boolean(row.media_url) || (mime && !mime.includes('audio'));
      if (hasMedia) {
        const isImage = mime.startsWith('image/') || mime === 'image';
        const isVideo = mime.startsWith('video/') || mime === 'video';
        const attType = isImage ? 'image' : isVideo ? 'video' : 'document';
        const extFromPath = row.media_url ? String(row.media_url).split('.').pop()?.split('?')[0] : '';
        const inferredExt = extFromPath && extFromPath.length <= 5
          ? extFromPath
          : extensionForMedia(mime, attType);
        const looksLikeFilename = /\.[a-z0-9]{2,5}$/i.test(textVal) && !textVal.includes('\n');
        const defaultName = attType === 'image'
          ? `Foto_Laporan_${row.id.slice(-6)}.${inferredExt}`
          : `Dokumen_Pelapor_${row.id.slice(-6)}.${inferredExt}`;

        attachments.push({
          messageId: row.id,
          type: attType,
          fileName: looksLikeFilename ? textVal : defaultName,
          mimetype: mime.includes('/') ? mime : (isImage ? 'image/jpeg' : 'application/pdf'),
          storagePath: row.media_url || null,
          storageBucket: WHATSAPP_MEDIA_BUCKET,
          caption: textVal,
          timestamp: row.timestamp,
        });
      }
    }

    return {
      conversationId,
      userMessages,
      rawReportText: userMessages.join('\n\n'),
      attachments,
    };
  } catch (err) {
    console.warn('[SupabaseService] Error loading conversation report context:', err.message || err);
    return emptyContext;
  }
}

module.exports = {
  supabase,
  WHATSAPP_MEDIA_BUCKET,
  uploadWhatsAppMedia,
  downloadWhatsAppMedia,
  getConversationReportContext,
  saveMessage,
  updateConversationStatus,
  getActiveConversations,
  hasMessageId,
  isFallbackBotReply,
  getLatestConversationMessage,
  getUnrepliedCandidateConversations,
  upsertContacts,
  getBotSettings,
  updateBotSettings,
  getBotMenuFlows,
  getBotKeywords,
  saveRAGDocument,
  getAllRAGDocuments,
  saveFAQEntry,
  getAllFAQEntries,
  saveSurveyResponse,
  getConversationHistory,
  getSpreadsheetConfigs,
  saveSpreadsheetConfig,
  deleteSpreadsheetConfig,
};
