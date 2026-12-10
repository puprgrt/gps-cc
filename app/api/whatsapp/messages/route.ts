import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { resolveWhatsAppTarget } from '@/lib/whatsappTargetResolver';

function getBaileysUrl(): string {
  let targetUrl = (process.env.BAILEYS_API_URL || 'http://localhost:3001').trim();
  if (targetUrl.includes('vercel.app')) {
    targetUrl = 'https://gps-cc-whatsapp-bot-production.up.railway.app';
  }
  return targetUrl.replace(/\/$/, '');
}

function getBaileysApiKey(): string {
  return String(process.env.BAILEYS_API_KEY || 'pupr-garut-baileys-key-2026')
    .replace(/^["']|["']$/g, '')
    .trim();
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder_key';
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

export async function GET() {
  try {
    const baileysUrl = getBaileysUrl();
    const apiKey = getBaileysApiKey();

    try {
      const res = await fetch(`${baileysUrl}/api/conversations`, {
        headers: { 'x-baileys-api-key': apiKey },
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        return NextResponse.json(data);
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      console.warn('[API /messages] Standalone Baileys server unreachable, trying Supabase fallback:', msg);
    }

    const { data: conversations, error } = await supabaseAdmin
      .from('wa_conversations')
      .select('*, wa_contacts(name, phone_number)')
      .order('updated_at', { ascending: false });

    if (!error && conversations) {
      return NextResponse.json({
        conversations: conversations.map((c) => {
          const contactObj = Array.isArray(c.wa_contacts) ? c.wa_contacts[0] : c.wa_contacts;
          const fallbackPhone = c.id.replace('conv-', '').split('@')[0];
          return {
            id: c.id,
            contactName: contactObj?.name || c.contact_name || fallbackPhone,
            contactNumber: contactObj?.phone_number || fallbackPhone,
            lastMessage: c.last_message || '',
            timestamp: c.updated_at,
            unreadCount: c.unread_count || 0,
            status: c.status || 'pending',
            tags: c.tags || [],
            category: c.category || 'Umum',
            messages: c.messages || [],
          };
        }),
        logs: [],
      });
    }

    return NextResponse.json({ conversations: [], logs: [] });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Internal error';
    console.error('Error fetching whatsapp messages:', msg);
    return NextResponse.json({ conversations: [], logs: [], warning: msg });
  }
}

async function postToBaileysWithRetry(
  endpoint: string,
  payload: Record<string, unknown>,
  maxRetries = 2
): Promise<{ ok: boolean; status: number; data: Record<string, unknown>; error?: string }> {
  const baileysUrl = getBaileysUrl();
  const apiKey = getBaileysApiKey();

  for (let i = 1; i <= maxRetries; i++) {
    try {
      const res = await fetch(`${baileysUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-baileys-api-key': apiKey,
        },
        body: JSON.stringify(payload),
      });

      const resData = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.ok) {
        return { ok: true, status: res.status, data: resData };
      }

      const errMsg = String(resData.error || 'WhatsApp belum terhubung atau koneksi terputus.');
      const isConnectionErr =
        res.status >= 500 ||
        errMsg.toLowerCase().includes('connection closed') ||
        errMsg.toLowerCase().includes('closed') ||
        errMsg.toLowerCase().includes('timeout');

      if (i < maxRetries && isConnectionErr) {
        console.warn(`[API ${endpoint}] Attempt #${i} failed (${errMsg}). Retrying in 1.5s...`);
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }

      return { ok: false, status: isConnectionErr ? 503 : res.status, data: resData, error: errMsg };
    } catch {
      if (i < maxRetries) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      return {
        ok: false,
        status: 503,
        data: {},
        error: 'Server Baileys tidak dapat dihubungi. Pastikan server Baileys aktif.',
      };
    }
  }
  return { ok: false, status: 500, data: {}, error: 'Unknown error' };
}

async function mirrorMessageToOriginalConversation(
  originalConversationId: string,
  msgObj: {
    id: string;
    sender: string;
    text: string;
    timestamp: string;
    mediaUrl?: string;
    mediaType?: string;
  }
) {
  try {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
    const nowIso = msgObj.timestamp || new Date().toISOString();

    await supabaseAdmin
      .from('wa_conversations')
      .update({
        last_message: msgObj.text,
        status: msgObj.sender === 'operator' ? 'active' : 'bot_handling',
        unread_count: 0,
        updated_at: nowIso,
      })
      .eq('id', originalConversationId);

    await supabaseAdmin.from('wa_messages').insert({
      id: msgObj.id,
      conversation_id: originalConversationId,
      sender_type: msgObj.sender,
      text: msgObj.text,
      status: 'sent',
      timestamp: nowIso,
      ...(msgObj.mediaUrl ? { media_url: msgObj.mediaUrl } : {}),
      ...(msgObj.mediaType ? { media_type: msgObj.mediaType } : {}),
    });
  } catch (err) {
    console.warn('[API /messages] Gagal sinkronisasi pesan ke thread LID di Supabase:', err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, conversationId, text, sender, note, tag } = body;
    const baileysUrl = getBaileysUrl();
    const apiKey = getBaileysApiKey();

    if (action === 'send_message') {
      if (!conversationId || !text || !String(text).trim()) {
        return NextResponse.json(
          { error: 'conversationId dan isi pesan wajib diisi.' },
          { status: 400 }
        );
      }

      const resolved = resolveWhatsAppTarget(String(conversationId));
      const result = await postToBaileysWithRetry('/api/send-message', {
        to: resolved.targetJid,
        text: String(text),
        sender: sender || 'operator',
      });

      if (!result.ok) {
        console.warn('[API send_message] Baileys returned error:', result.error);
        return NextResponse.json({ error: result.error }, { status: result.status });
      }

      const baileysSaved = (result.data?.saved as Record<string, unknown> | undefined) || {};
      const savedMsg = {
        id: String(baileysSaved.id || `msg-web-${Date.now()}`),
        sender: String(baileysSaved.sender || sender || 'operator'),
        senderName: String(
          baileysSaved.senderName || (sender === 'operator' ? 'Admin PUPR' : 'PURI')
        ),
        text: String(baileysSaved.text || text),
        timestamp: String(baileysSaved.timestamp || new Date().toISOString()),
        status: 'sent',
        type: 'text',
      };

      // Sync back to original @lid conversation in Supabase if LID was resolved to PN JID
      if (resolved.wasLidResolved) {
        await mirrorMessageToOriginalConversation(resolved.originalConversationId, {
          id: `${savedMsg.id}-lid`,
          sender: savedMsg.sender,
          text: savedMsg.text,
          timestamp: savedMsg.timestamp,
        });
      }

      return NextResponse.json({
        success: true,
        data: result.data,
        saved: savedMsg,
        resolvedTarget: resolved.targetJid,
      });
    }

    if (action === 'send_media') {
      const { base64Data, caption, mimetype, fileName, type } = body;
      if (!conversationId || !base64Data) {
        return NextResponse.json(
          { error: 'conversationId dan lampiran media wajib diisi.' },
          { status: 400 }
        );
      }

      const resolved = resolveWhatsAppTarget(String(conversationId));
      const result = await postToBaileysWithRetry('/api/send-media', {
        to: resolved.targetJid,
        base64Data,
        caption,
        mimetype,
        fileName,
        type,
      });

      if (!result.ok) {
        console.warn('[API send_media] Baileys returned error:', result.error);
        return NextResponse.json({ error: result.error }, { status: result.status });
      }

      const baileysData = (result.data?.data as Record<string, unknown> | undefined) || {};
      const keyObj = (baileysData.key as Record<string, unknown> | undefined) || {};
      const savedMedia = {
        id: String(keyObj.id || `msg-media-${Date.now()}`),
        sender: 'operator',
        senderName: 'Admin PUPR',
        text: String(caption || `[Mengirim ${type || 'media'}]`),
        timestamp: new Date().toISOString(),
        status: 'sent',
        type: String(type || 'document'),
        metadata: { fileName, mimetype },
      };

      if (resolved.wasLidResolved) {
        await mirrorMessageToOriginalConversation(resolved.originalConversationId, {
          id: `${savedMedia.id}-lid`,
          sender: savedMedia.sender,
          text: savedMedia.text,
          timestamp: savedMedia.timestamp,
          mediaType: String(mimetype || type || 'document'),
        });
      }

      return NextResponse.json({
        success: true,
        data: result.data,
        saved: savedMedia,
        resolvedTarget: resolved.targetJid,
      });
    }

    if (action === 'add_note') {
      if (conversationId && note) {
        await fetch(`${baileysUrl}/api/add-note`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-baileys-api-key': apiKey,
          },
          body: JSON.stringify({ conversationId, note }),
        }).catch(() => null);
        return NextResponse.json({ success: true });
      }
    }

    if (action === 'add_tag') {
      if (conversationId && tag) {
        await fetch(`${baileysUrl}/api/add-tag`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-baileys-api-key': apiKey,
          },
          body: JSON.stringify({ conversationId, tag }),
        }).catch(() => null);
        return NextResponse.json({ success: true });
      }
    }

    return NextResponse.json({ error: 'Action tidak didukung' }, { status: 400 });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Bad Request';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
