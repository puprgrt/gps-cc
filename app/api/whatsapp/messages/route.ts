import { NextRequest, NextResponse } from 'next/server';
import { requireApiRole, isConfiguredSecret } from '@/lib/routeAuth';
import { createClient } from '@supabase/supabase-js';

function getBaileysUrl(): string {
  return (process.env.BAILEYS_API_URL || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3001')).replace(/\/$/, '');
}

function getBaileysApiKey(): string {
  const key = String(process.env.BAILEYS_API_KEY || '').replace(/^["']|["']$/g, '').trim();
  return isConfiguredSecret(key) ? key : '';
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseAdmin = supabaseUrl && supabaseServiceKey
  ? createClient(supabaseUrl, supabaseServiceKey, { auth: { autoRefreshToken: false, persistSession: false } })
  : null;

export async function GET() {
  const access = await requireApiRole(['super_admin', 'admin']);
  if (access.response) return access.response;
  try {
    const baileysUrl = getBaileysUrl();
    const apiKey = getBaileysApiKey();

    // 1. Try fetching from Baileys Standalone Server
    try {
      if (!apiKey) throw new Error('BAILEYS_API_KEY belum dikonfigurasi.');
      const res = await fetch(`${baileysUrl}/api/conversations`, {
        headers: {
          'x-baileys-api-key': apiKey,
        },
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        return NextResponse.json(data);
      }
    } catch (e: any) {
      console.warn('[API /messages] Standalone Baileys server unreachable, trying Supabase fallback:', e.message);
    }

    // 2. Fallback: Fetch directly from Supabase DB using Service Role Key
    if (!supabaseAdmin) return NextResponse.json({ conversations: [], logs: [], warning: 'Supabase service role belum dikonfigurasi.' }, { status: 503 });
    const { data: conversations, error } = await supabaseAdmin
      .from('wa_conversations')
      .select('*, wa_contacts(name, phone_number)')
      .order('updated_at', { ascending: false });

    if (!error && conversations) {
      return NextResponse.json({
        conversations: conversations.map(c => {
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
          messages: c.messages || []
        };
      }),
        logs: []
      });
    }

    // 3. Graceful Empty Response (200 OK) to prevent 500 console errors
    return NextResponse.json({ conversations: [], logs: [] });
  } catch (error: any) {
    console.error('Error fetching whatsapp messages:', error);
    return NextResponse.json({ conversations: [], logs: [], warning: error.message });
  }
}

async function postToBaileysWithRetry(endpoint: string, payload: any, maxRetries = 2): Promise<{ ok: boolean; status: number; data: any; error?: string }> {
  const baileysUrl = getBaileysUrl();
  const apiKey = getBaileysApiKey();
  if (!apiKey) return { ok: false, status: 503, data: {}, error: 'Gateway WhatsApp belum dikonfigurasi.' };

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

      const resData = await res.json().catch(() => ({}));
      if (res.ok) {
        return { ok: true, status: res.status, data: resData };
      }

      const errMsg = resData.error || 'WhatsApp belum terhubung atau koneksi terputus.';
      const isConnectionErr = res.status >= 500 || errMsg.toLowerCase().includes('connection closed') || errMsg.toLowerCase().includes('closed') || errMsg.toLowerCase().includes('timeout');

      if (i < maxRetries && isConnectionErr) {
        console.warn(`[API ${endpoint}] Attempt #${i} failed (${errMsg}). Retrying in 1.5s...`);
        await new Promise(r => setTimeout(r, 1500));
        continue;
      }

      return { ok: false, status: isConnectionErr ? 503 : res.status, data: resData, error: errMsg };
    } catch (err: any) {
      if (i < maxRetries) {
        await new Promise(r => setTimeout(r, 1500));
        continue;
      }
      return { ok: false, status: 503, data: {}, error: 'Server Baileys tidak dapat dihubungi. Pastikan server Baileys aktif.' };
    }
  }
  return { ok: false, status: 500, data: {}, error: 'Unknown error' };
}

export async function POST(req: NextRequest) {
  const access = await requireApiRole(['super_admin', 'admin', 'operator']);
  if (access.response) return access.response;
  try {
    const body = await req.json();
    const { action, conversationId, text, sender, note, tag } = body;
    const baileysUrl = getBaileysUrl();
    const apiKey = getBaileysApiKey();
    if (!baileysUrl || !apiKey) return NextResponse.json({ success: false, error: 'Gateway WhatsApp belum dikonfigurasi.' }, { status: 503 });

    if (action === 'send_message') {
      const jid = conversationId.replace(/^conv-/, '');
      const result = await postToBaileysWithRetry('/api/send-message', { to: jid, text, sender });
      if (!result.ok) {
        console.warn('[API send_message] Baileys returned error:', result.error);
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      return NextResponse.json({ success: true, data: result.data });
    }

    if (action === 'send_media') {
      const { base64Data, caption, mimetype, fileName, type } = body;
      const jid = conversationId.replace(/^conv-/, '');
      const result = await postToBaileysWithRetry('/api/send-media', { to: jid, base64Data, caption, mimetype, fileName, type });
      if (!result.ok) {
        console.warn('[API send_media] Baileys returned error:', result.error);
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      return NextResponse.json({ success: true, data: result.data });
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
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}
