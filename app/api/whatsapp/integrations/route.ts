import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import type {
  WhatsAppIntegrationSettings,
  RestApiKeyItem,
  OutboundWebhookConfig,
  TestWebhookResult,
  WebhookDeliveryLog
} from '@/domain/whatsappIntegration';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder_key';
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

const DEFAULT_SETTINGS: WhatsAppIntegrationSettings = {
  chatwoot: {
    isActive: Boolean(process.env.CHATWOOT_BASE_URL && process.env.CHATWOOT_API_TOKEN),
    baseUrl: process.env.CHATWOOT_BASE_URL || '',
    apiAccessToken: process.env.CHATWOOT_API_TOKEN || '',
    accountId: process.env.CHATWOOT_ACCOUNT_ID || '',
    inboxId: '',
    syncLabels: true,
    syncPrivateNotes: true,
    autoAssignOperator: true,
    status: process.env.CHATWOOT_BASE_URL && process.env.CHATWOOT_API_TOKEN ? 'CONFIGURED' : 'DISCONNECTED',
  },
  webhooks: [],
  apiKeys: [],
  telegramBridge: {
    isActive: false,
    botToken: '',
    chatId: '',
    channelName: '',
    notifyOnlyCriticalEmergency: true,
    includeMediaPreview: true,
    status: 'DISCONNECTED',
  },
  customAiGateway: {
    isActive: false,
    providerName: '',
    endpointUrl: '',
    apiKey: '',
    modelName: '',
    timeoutMs: 15000,
    fallbackToPuriBuiltin: true,
    status: 'DISCONNECTED',
  },
  simbgBridge: {
    isActive: false,
    endpointUrl: '',
    apiKey: '',
    syncPermohonanPbgSlf: false,
    autoSendWaNotificationOnStatusChange: false,
    status: 'DISCONNECTED',
  },
  updatedAt: new Date().toISOString(),
  updatedBy: 'Sistem',
};

const EMPTY_DELIVERY_LOGS: WebhookDeliveryLog[] = [];

export async function GET() {
  try {
    // Cek di Supabase jika ada record wa_integrations_settings
    let settings = DEFAULT_SETTINGS;
    try {
      const { data, error } = await supabaseAdmin
        .from('wa_integrations_settings')
        .select('settings_data')
        .eq('id', 'global')
        .maybeSingle();

      if (!error && data?.settings_data) {
        settings = data.settings_data;
      }
    } catch {
      // Fallback ke default settings kosong tanpa data palsu
    }

    const webhooksList = Array.isArray(settings.webhooks) ? settings.webhooks : [];
    const apiKeysList = Array.isArray(settings.apiKeys) ? settings.apiKeys : [];
    const totalDeliveriesSum = webhooksList.reduce(
      (acc: number, w: OutboundWebhookConfig) => acc + (w.totalDeliveries || 0),
      0
    );
    const failedDeliveriesSum = webhooksList.reduce(
      (acc: number, w: OutboundWebhookConfig) => acc + (w.failedDeliveries || 0),
      0
    );

    const summary = {
      totalActiveConnectors: [
        settings.chatwoot?.isActive,
        ...webhooksList.map((w: OutboundWebhookConfig) => w.isActive),
        settings.telegramBridge?.isActive,
        settings.simbgBridge?.isActive,
        settings.customAiGateway?.isActive
      ].filter(Boolean).length,
      totalWebhooksSent24h: totalDeliveriesSum,
      webhookSuccessRatePercent:
        totalDeliveriesSum > 0
          ? Number((((totalDeliveriesSum - failedDeliveriesSum) / totalDeliveriesSum) * 100).toFixed(1))
          : 0,
      avgDeliveryLatencyMs: 0,
      activeApiKeysCount: apiKeysList.filter((k: RestApiKeyItem) => k.isActive).length,
      isChatwootConnected: settings.chatwoot?.isActive && settings.chatwoot?.status === 'CONNECTED',
      isTelegramBridgeActive: settings.telegramBridge?.isActive && settings.telegramBridge?.status === 'CONNECTED'
    };

    return NextResponse.json({
      success: true,
      settings,
      summary,
      logs: EMPTY_DELIVERY_LOGS
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body.action || 'save_settings';

    // 1. ACTION: Simpan Pengaturan
    if (action === 'save_settings') {
      const settingsPayload: WhatsAppIntegrationSettings = {
        ...DEFAULT_SETTINGS,
        ...body.settings,
        updatedAt: new Date().toISOString()
      };

      try {
        await supabaseAdmin
          .from('wa_integrations_settings')
          .upsert({
            id: 'global',
            settings_data: settingsPayload,
            updated_at: new Date().toISOString()
          }, { onConflict: 'id' });
      } catch (e) {
        console.warn('[WA Integrations API] Table wa_integrations_settings might not exist yet, keeping in memory/response:', e);
      }

      return NextResponse.json({
        success: true,
        message: 'Pengaturan integrasi WhatsApp Center berhasil disimpan.',
        settings: settingsPayload
      });
    }

    // 2. ACTION: Generate REST API Key Baru
    if (action === 'generate_api_key') {
      const { name, role, allowedBidang, rateLimitPerMinute } = body;
      if (!name) {
        return NextResponse.json({ success: false, error: 'Nama aplikasi/kunci wajib diisi.' }, { status: 400 });
      }

      const randomSecret = crypto.randomBytes(24).toString('hex');
      const prefix = `pupr_${(name || 'app').toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 10)}`;
      const fullKey = `${prefix}_${randomSecret}`;
      const maskedKey = `${prefix}_••••••••••••${randomSecret.slice(-4)}`;

      const newKeyItem: RestApiKeyItem = {
        id: `key-${Date.now()}`,
        name,
        keyPrefix: prefix,
        maskedKey,
        fullKey, // Return once to client
        role: role || 'full_access',
        allowedBidang: allowedBidang || ['ALL'],
        rateLimitPerMinute: Number(rateLimitPerMinute) || 60,
        isActive: true,
        createdAt: new Date().toISOString()
      };

      return NextResponse.json({
        success: true,
        message: 'Kunci API baru berhasil dibuat. Pastikan menyalinnya sekarang.',
        apiKey: newKeyItem
      });
    }

    // 3. ACTION: Uji Coba Webhook Keluar (Test Webhook Simulator)
    if (action === 'test_webhook') {
      const { targetUrl, event, secretToken, sampleMessageText } = body;

      if (!targetUrl || typeof targetUrl !== 'string' || !targetUrl.startsWith('http')) {
        return NextResponse.json({
          success: false,
          error: 'URL Webhook tujuan tidak valid (harus diawali http:// atau https://).'
        }, { status: 400 });
      }

      const startTime = Date.now();
      const testPayload = {
        event: event || 'message_received',
        specVersion: '2.0',
        timestamp: new Date().toISOString(),
        channel: 'WHATSAPP_BAILEYS_GARUT',
        data: {
          messageId: `test_msg_${Date.now()}`,
          senderPhone: '+6281234567890',
          senderName: 'Warga Garut (Uji Coba Integrasi)',
          text: sampleMessageText || 'Uji coba koneksi webhook dari WhatsApp Command Center Dinas PUPR Garut.',
          bidangClassification: 'BINA_MARGA',
          priority: 'TINGGI',
          confidenceScore: 98
        }
      };

      const payloadString = JSON.stringify(testPayload);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'User-Agent': 'Garut-Public-Service-Command-Center-Webhook/2.0',
        'X-PUPR-Event': event || 'message_received',
        'X-PUPR-Delivery': `dlv_${Date.now()}`
      };

      if (secretToken) {
        const hmac = crypto.createHmac('sha256', secretToken);
        const signature = hmac.update(payloadString).digest('hex');
        headers['X-PUPR-Signature'] = `sha256=${signature}`;
      }

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 12000); // 12s timeout

        const response = await fetch(targetUrl, {
          method: 'POST',
          headers,
          body: payloadString,
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        const latencyMs = Date.now() - startTime;
        const responseText = await response.text();

        const responseHeadersRecord: Record<string, string> = {};
        response.headers.forEach((val, key) => {
          responseHeadersRecord[key] = val;
        });

        const testResult: TestWebhookResult = {
          success: response.ok,
          httpStatus: response.status,
          latencyMs,
          responseHeaders: responseHeadersRecord,
          responseBody: responseText.slice(0, 1000), // Max 1000 chars for preview
          testedAt: new Date().toISOString()
        };

        return NextResponse.json({
          success: true,
          result: testResult
        });
      } catch (fetchErr: unknown) {
        const latencyMs = Date.now() - startTime;
        const errMsg = fetchErr instanceof Error ? fetchErr.message : 'Gagal mengirim HTTP request';

        const testResult: TestWebhookResult = {
          success: false,
          httpStatus: 0,
          latencyMs,
          responseHeaders: {},
          responseBody: '',
          errorMessage: errMsg,
          testedAt: new Date().toISOString()
        };

        return NextResponse.json({
          success: false,
          result: testResult,
          error: `Koneksi gagal: ${errMsg}`
        });
      }
    }

    // 4. ACTION: Test Koneksi Chatwoot
    if (action === 'test_chatwoot') {
      const { baseUrl, apiAccessToken, accountId } = body;
      const cleanUrl = (baseUrl || 'https://app.chatwoot.com').replace(/\/+$/, '');
      const accId = accountId || '1';

      if (!apiAccessToken) {
        return NextResponse.json({
          success: false,
          error: 'API Access Token Chatwoot wajib diisi untuk menguji koneksi.'
        }, { status: 400 });
      }

      try {
        const res = await fetch(`${cleanUrl}/api/v1/accounts/${accId}/inboxes`, {
          method: 'GET',
          headers: {
            'api_access_token': apiAccessToken,
            'Content-Type': 'application/json'
          }
        });

        if (res.ok) {
          const inboxes = await res.json();
          return NextResponse.json({
            success: true,
            message: `Koneksi Chatwoot Berhasil! Ditemukan ${Array.isArray(inboxes) ? inboxes.length : 'beberapa'} Inbox aktif.`,
            data: inboxes
          });
        }

        return NextResponse.json({
          success: false,
          error: `Chatwoot merespons dengan kode HTTP ${res.status}: ${res.statusText}. Pastikan Token & ID Akun valid.`
        });
      } catch (err: unknown) {
        return NextResponse.json({
          success: false,
          error: `Gagal menghubungi server Chatwoot: ${err instanceof Error ? err.message : 'Koneksi timeout'}`
        });
      }
    }

    return NextResponse.json({ success: false, error: 'Aksi tidak dikenali' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
