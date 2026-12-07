import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createHash, timingSafeEqual } from 'node:crypto';
import { validateApiRequest } from '@/lib/apiSecurity';
import { isConfiguredSecret } from '@/lib/routeAuth';

const BAILEYS_URL = process.env.BAILEYS_API_URL || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3001');
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseAdmin = supabaseUrl && supabaseServiceKey
  ? createClient(supabaseUrl, supabaseServiceKey, { auth: { autoRefreshToken: false, persistSession: false } })
  : null;

function matchesPlaintextApiKey(token: string, stored: string): boolean {
  const candidate = Buffer.from(token, 'utf8');
  const expected = Buffer.from(stored, 'utf8');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

const apiKeyRateLimits = new Map<string, { count: number; resetAt: number }>();

function matchesApiKey(token: string, storedHash: string): boolean {
  const candidate = createHash('sha256').update(token, 'utf8').digest();
  const expected = Buffer.from(storedHash, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}



async function updateApiKeyLastUsed(keyId: string) {
  if (!supabaseAdmin) return;
  try {
    const { data, error } = await supabaseAdmin
      .from('wa_integrations_settings')
      .select('settings_data')
      .eq('id', 'global')
      .maybeSingle();

    if (!error && data?.settings_data) {
      const settings = data.settings_data;
      const apiKeys = settings.apiKeys || [];
      const updatedKeys = apiKeys.map((k: any) => {
        if (k.id === keyId) {
          const { fullKey, ...safeKey } = k;
          return {
            ...safeKey,
            keyHash: k.keyHash || (typeof fullKey === 'string' ? createHash('sha256').update(fullKey, 'utf8').digest('hex') : undefined),
            lastUsedAt: new Date().toISOString(),
          };
        }
        return k;
      });

      await supabaseAdmin
        .from('wa_integrations_settings')
        .update({
          settings_data: { ...settings, apiKeys: updatedKeys },
          updated_at: new Date().toISOString()
        })
        .eq('id', 'global');
    }
  } catch (err) {
    console.warn('[API Send] Failed to update API key last used timestamp:', err);
  }
}

export async function POST(req: NextRequest) {
  try {
    // 1. Verify Authorization Header
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { success: false, error: 'Otorisasi gagal. Token Bearer diperlukan.' },
        { status: 401 }
      );
    }

    const token = authHeader.substring(7).trim();
    if (!token) {
      return NextResponse.json(
        { success: false, error: 'Otorisasi gagal. Token Bearer kosong.' },
        { status: 401 }
      );
    }

    let isValid = false;
    let tokenMeta: { id: string; name: string; role: string; allowedBidang: string[]; rateLimitPerMinute: number } | null = null;

    // Validate against hashed integration keys stored in Supabase.
    if (!supabaseAdmin) {
      return NextResponse.json({ success: false, error: 'Penyimpanan API key belum dikonfigurasi.' }, { status: 503 });
    }
    if (!isValid) {
      try {
        const { data, error } = await supabaseAdmin
          .from('wa_integrations_settings')
          .select('settings_data')
          .eq('id', 'global')
          .maybeSingle();

        if (!error && data?.settings_data) {
          const settings = data.settings_data;
          const apiKeys = settings.apiKeys || [];
          const matchedKey = apiKeys.find((k: any) =>
            k.isActive && (
              (typeof k.keyHash === 'string' && matchesApiKey(token, k.keyHash)) ||
              (!k.keyHash && typeof k.fullKey === 'string' && matchesPlaintextApiKey(token, k.fullKey))
            )
          );
          if (matchedKey) {
            isValid = true;
            tokenMeta = {
              id: matchedKey.id,
              name: matchedKey.name,
              role: matchedKey.role,
              allowedBidang: Array.isArray(matchedKey.allowedBidang) ? matchedKey.allowedBidang : ['ALL'],
              rateLimitPerMinute: Math.min(300, Math.max(1, Number(matchedKey.rateLimitPerMinute) || 60)),
            };
          }
        }
      } catch (dbErr) {
        console.error('[API Send] Gagal memvalidasi token dari database:', dbErr);
      }
    }

    if (!isValid || !tokenMeta) {
      return NextResponse.json(
        { success: false, error: 'Kunci API tidak valid atau telah dinonaktifkan.' },
        { status: 401 }
      );
    }

    if (!['full_access', 'send_only'].includes(tokenMeta.role)) {
      return NextResponse.json({ success: false, error: 'Kunci API hanya memiliki izin baca.' }, { status: 403 });
    }
    if (!BAILEYS_URL) return NextResponse.json({ success: false, error: 'Gateway WhatsApp belum dikonfigurasi.' }, { status: 503 });

    const now = Date.now();
    const rate = apiKeyRateLimits.get(tokenMeta.id);
    const nextRate = !rate || now > rate.resetAt
      ? { count: 1, resetAt: now + 60_000 }
      : { count: rate.count + 1, resetAt: rate.resetAt };
    apiKeyRateLimits.set(tokenMeta.id, nextRate);
    if (nextRate.count > tokenMeta.rateLimitPerMinute) {
      return NextResponse.json({ success: false, error: 'Batas request API key per menit terlampaui.' }, { status: 429 });
    }

    // 2. Validate request size and rate before processing the outbound message.
    const { errorResponse, payload } = await validateApiRequest(req, { rateLimitMaxRequests: 20, payloadLimitBytes: 32 * 1024 });
    if (errorResponse) return errorResponse;
    const body = payload || {};
    const { phone, message, gatewayType, bidang } = body;
    if (!tokenMeta.allowedBidang.includes('ALL') && (!bidang || !tokenMeta.allowedBidang.includes(bidang))) {
      return NextResponse.json({ success: false, error: 'API key tidak memiliki akses ke bidang tersebut.' }, { status: 403 });
    }

    if (typeof phone !== 'string' || typeof message !== 'string' || !phone.trim() || !message.trim() || message.length > 4096) {
      return NextResponse.json(
        { success: false, error: "Parameter 'phone' dan 'message' wajib diisi." },
        { status: 400 }
      );
    }

    // Format phone number (digits only, Indonesian formatting)
    let formattedPhone = String(phone).replace(/[^0-9]/g, '');
    if (formattedPhone.startsWith('0')) {
      formattedPhone = '62' + formattedPhone.slice(1);
    }

    if (formattedPhone.length < 9) {
      return NextResponse.json(
        { success: false, error: 'Format nomor telepon tidak valid.' },
        { status: 400 }
      );
    }

    // 3. Forward Message to Baileys Server
    try {
      const BAILEYS_API_KEY = process.env.BAILEYS_API_KEY?.trim();
      if (!isConfiguredSecret(BAILEYS_API_KEY)) {
        return NextResponse.json({ success: false, error: 'Gateway WhatsApp belum dikonfigurasi.' }, { status: 503 });
      }
      const response = await fetch(`${BAILEYS_URL}/api/send-message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-baileys-api-key': BAILEYS_API_KEY,
        },
        body: JSON.stringify({
          to: formattedPhone,
          text: message,
          sender: 'api_integration'
        })
      });

      const resData = await response.json().catch(() => ({}));

      if (response.ok) {
        // Update lastUsedAt timestamp in background
        updateApiKeyLastUsed(tokenMeta.id).catch(e =>
          console.error('[API Send] Error updating API Key last used timestamp:', e)
        );

        return NextResponse.json({
          success: true,
          message: 'Pesan berhasil dikirim via Baileys Gateway.',
          data: {
            phone: formattedPhone,
            messageId: resData.saved?.id || resData.data?.key?.id || `msg-${Date.now()}`,
            gateway: gatewayType || 'BAILEYS',
            authenticatedBy: tokenMeta.name,
            timestamp: new Date().toISOString()
          }
        });
      } else {
        return NextResponse.json(
          {
            success: false,
            error: resData.error || 'Server Baileys merespons dengan kesalahan.'
          },
          { status: response.status || 400 }
        );
      }
    } catch (err: any) {
      console.error('[API Send] Error calling Baileys server:', err);
      return NextResponse.json(
        {
          success: false,
          error: 'Tidak dapat menghubungi Baileys gateway server. Pastikan gateway aktif.'
        },
        { status: 503 }
      );
    }
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
