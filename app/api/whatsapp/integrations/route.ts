import { NextRequest, NextResponse } from 'next/server';
import { requireApiRole, isConfiguredSecret } from '@/lib/routeAuth';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import type {
  WhatsAppIntegrationSettings,
  RestApiKeyItem,
  OutboundWebhookConfig,
  TestWebhookResult,
  WebhookDeliveryLog
} from '@/domain/whatsappIntegration';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseAdmin = supabaseUrl && supabaseServiceKey
  ? createClient(supabaseUrl, supabaseServiceKey, { auth: { autoRefreshToken: false, persistSession: false } })
  : null;

const DEFAULT_SETTINGS: WhatsAppIntegrationSettings = {
  chatwoot: {
    isActive: isConfiguredSecret(process.env.CHATWOOT_API_TOKEN),
    baseUrl: process.env.CHATWOOT_BASE_URL || 'https://app.chatwoot.com',
    apiAccessToken: isConfiguredSecret(process.env.CHATWOOT_API_TOKEN) ? process.env.CHATWOOT_API_TOKEN! : '',
    accountId: process.env.CHATWOOT_ACCOUNT_ID || '1',
    inboxId: '1',
    syncLabels: true,
    syncPrivateNotes: true,
    autoAssignOperator: true,
    status: isConfiguredSecret(process.env.CHATWOOT_API_TOKEN) ? 'CONFIGURED' : 'DISCONNECTED',
    lastSyncAt: undefined
  },
  webhooks: [
    {
      id: 'wh-n8n-garut',
      name: 'n8n Automation Engine PUPR',
      targetUrl: 'https://n8n.garutkab.go.id/webhook/whatsapp-inbound-pupr',
      secretToken: isConfiguredSecret(process.env.N8N_WEBHOOK_SECRET) ? process.env.N8N_WEBHOOK_SECRET! : '',
      events: ['message_received', 'critical_emergency_complaint', 'ai_routing_decision'],
      maxRetries: 3,
      timeoutSeconds: 10,
      isActive: isConfiguredSecret(process.env.N8N_WEBHOOK_SECRET),
      status: isConfiguredSecret(process.env.N8N_WEBHOOK_SECRET) ? 'CONFIGURED' : 'DISCONNECTED',
      totalDeliveries: 0,
      failedDeliveries: 0
    },
    {
      id: 'wh-lapor-sp4n',
      name: 'SP4N LAPOR & SIAP Garut Bridge',
      targetUrl: 'https://lapor.garutkab.go.id/api/v2/ingest/pupr-wa',
      secretToken: isConfiguredSecret(process.env.SP4N_WEBHOOK_SECRET) ? process.env.SP4N_WEBHOOK_SECRET! : '',
      events: ['critical_emergency_complaint', 'operator_handoff'],
      maxRetries: 5,
      timeoutSeconds: 15,
      isActive: isConfiguredSecret(process.env.SP4N_WEBHOOK_SECRET),
      status: isConfiguredSecret(process.env.SP4N_WEBHOOK_SECRET) ? 'CONFIGURED' : 'DISCONNECTED',
      totalDeliveries: 0,
      failedDeliveries: 0
    }
  ],
  apiKeys: [],
  telegramBridge: {
    isActive: isConfiguredSecret(process.env.TELEGRAM_BOT_TOKEN) && Boolean(process.env.TELEGRAM_CHAT_ID),
    botToken: isConfiguredSecret(process.env.TELEGRAM_BOT_TOKEN) ? process.env.TELEGRAM_BOT_TOKEN! : '',
    chatId: process.env.TELEGRAM_CHAT_ID || '',
    channelName: 'Tim Reaksi Cepat (TRC) PUPR Garut',
    notifyOnlyCriticalEmergency: true,
    includeMediaPreview: true,
    status: isConfiguredSecret(process.env.TELEGRAM_BOT_TOKEN) && Boolean(process.env.TELEGRAM_CHAT_ID) ? 'CONFIGURED' : 'DISCONNECTED',
    lastNotificationSentAt: undefined
  },
  customAiGateway: {
    isActive: false,
    providerName: 'Dify.ai / Custom FastAPI',
    endpointUrl: 'https://ai-orchestrator.garutkab.go.id/v1/chat-messages',
    apiKey: isConfiguredSecret(process.env.CUSTOM_AI_GATEWAY_API_KEY) ? process.env.CUSTOM_AI_GATEWAY_API_KEY! : '',
    modelName: 'qwen2.5-72b-garut-custom',
    timeoutMs: 15000,
    fallbackToPuriBuiltin: true,
    status: isConfiguredSecret(process.env.CUSTOM_AI_GATEWAY_API_KEY) ? 'CONFIGURED' : 'DISCONNECTED'
  },
  simbgBridge: {
    isActive: isConfiguredSecret(process.env.SIMBG_BRIDGE_API_KEY),
    endpointUrl: 'https://simbg.pu.go.id/api/garut-kab/v1/updates',
    apiKey: isConfiguredSecret(process.env.SIMBG_BRIDGE_API_KEY) ? process.env.SIMBG_BRIDGE_API_KEY! : '',
    syncPermohonanPbgSlf: true,
    autoSendWaNotificationOnStatusChange: true,
    status: isConfiguredSecret(process.env.SIMBG_BRIDGE_API_KEY) ? 'CONFIGURED' : 'DISCONNECTED',
    lastSyncAt: undefined
  },
  updatedAt: new Date().toISOString(),
  updatedBy: 'Admin Komando PUPR'
};

const SAMPLE_DELIVERY_LOGS: WebhookDeliveryLog[] = [];

function hashApiKey(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function maskSecret(value: unknown): string {
  return typeof value === 'string' && value.length > 0 ? '••••••••' : '';
}

function redactSettings(settings: WhatsAppIntegrationSettings): WhatsAppIntegrationSettings {
  return {
    ...settings,
    chatwoot: { ...settings.chatwoot, apiAccessToken: maskSecret(settings.chatwoot?.apiAccessToken) },
    webhooks: (settings.webhooks || []).map((webhook) => ({
      ...webhook,
      secretToken: maskSecret(webhook.secretToken),
      customHeaders: undefined,
    })),
    apiKeys: (settings.apiKeys || []).map(({ fullKey: _fullKey, keyHash: _keyHash, ...key }) => key),
    telegramBridge: { ...settings.telegramBridge, botToken: maskSecret(settings.telegramBridge?.botToken) },
    customAiGateway: { ...settings.customAiGateway, apiKey: maskSecret(settings.customAiGateway?.apiKey) },
    simbgBridge: { ...settings.simbgBridge, apiKey: maskSecret(settings.simbgBridge?.apiKey) },
  };
}

function preserveSecret(incoming: unknown, existing: unknown): string {
  if (typeof incoming === 'string' && incoming.trim() && incoming !== '••••••••') return incoming;
  return typeof existing === 'string' ? existing : '';
}

function preserveStoredSecrets(
  incoming: WhatsAppIntegrationSettings,
  existing: WhatsAppIntegrationSettings | null
): WhatsAppIntegrationSettings {
  if (!existing) return incoming;
  const existingWebhooks = new Map((existing.webhooks || []).map((item) => [item.id, item]));
  const existingKeys = new Map((existing.apiKeys || []).map((item) => [item.id, item]));
  return {
    ...incoming,
    chatwoot: {
      ...incoming.chatwoot,
      apiAccessToken: preserveSecret(incoming.chatwoot?.apiAccessToken, existing.chatwoot?.apiAccessToken),
    },
    webhooks: (incoming.webhooks || []).map((item) => {
      const previous = existingWebhooks.get(item.id);
      return {
        ...item,
        secretToken: preserveSecret(item.secretToken, previous?.secretToken),
        customHeaders: item.customHeaders || previous?.customHeaders,
      };
    }),
    apiKeys: (incoming.apiKeys || []).map((item) => ({
      ...item,
      fullKey: preserveSecret(item.fullKey, existingKeys.get(item.id)?.fullKey) || undefined,
      keyHash: item.keyHash || existingKeys.get(item.id)?.keyHash,
    })),
    telegramBridge: {
      ...incoming.telegramBridge,
      botToken: preserveSecret(incoming.telegramBridge?.botToken, existing.telegramBridge?.botToken),
    },
    customAiGateway: {
      ...incoming.customAiGateway,
      apiKey: preserveSecret(incoming.customAiGateway?.apiKey, existing.customAiGateway?.apiKey),
    },
    simbgBridge: {
      ...incoming.simbgBridge,
      apiKey: preserveSecret(incoming.simbgBridge?.apiKey, existing.simbgBridge?.apiKey),
    },
  };
}

function isAllowedIntegrationUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const allowedHosts = (process.env.GPSCC_WEBHOOK_ALLOWED_HOSTS || '')
      .split(',')
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      (!url.port || url.port === '443') &&
      allowedHosts.includes(url.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

export async function GET() {
  const access = await requireApiRole(['super_admin', 'admin']);
  if (access.response) return access.response;
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, error: 'Supabase service role belum dikonfigurasi.' }, { status: 503 });
  }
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
      // Fallback ke default settings
    }

    const summary = {
      totalActiveConnectors: [
        settings.chatwoot?.isActive,
        ...settings.webhooks.map((w: OutboundWebhookConfig) => w.isActive),
        settings.telegramBridge?.isActive,
        settings.simbgBridge?.isActive,
        settings.customAiGateway?.isActive
      ].filter(Boolean).length,
      totalWebhooksSent24h: 0,
      webhookSuccessRatePercent: 0,
      avgDeliveryLatencyMs: 0,
      activeApiKeysCount: settings.apiKeys.filter((k: RestApiKeyItem) => k.isActive).length,
      isChatwootConnected: settings.chatwoot?.isActive && settings.chatwoot?.status === 'CONNECTED',
      isTelegramBridgeActive: settings.telegramBridge?.isActive && settings.telegramBridge?.status === 'CONNECTED'
    };

    return NextResponse.json({
      success: true,
      settings: redactSettings(settings),
      summary,
      logs: SAMPLE_DELIVERY_LOGS
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const access = await requireApiRole(['super_admin', 'admin']);
  if (access.response) return access.response;
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, error: 'Supabase service role belum dikonfigurasi.' }, { status: 503 });
  }
  try {
    const body = await req.json();
    const action = body.action || 'save_settings';

    // 1. ACTION: Simpan Pengaturan
    if (action === 'save_settings') {
      const incomingSettings = {
        ...DEFAULT_SETTINGS,
        ...body.settings,
        updatedAt: new Date().toISOString()
      } as WhatsAppIntegrationSettings;
      let existingSettings: WhatsAppIntegrationSettings | null = null;
      const { data: existingRow } = await supabaseAdmin
        .from('wa_integrations_settings')
        .select('settings_data')
        .eq('id', 'global')
        .maybeSingle();
      if (existingRow?.settings_data) existingSettings = existingRow.settings_data as WhatsAppIntegrationSettings;
      const settingsWithSecrets = preserveStoredSecrets(incomingSettings, existingSettings);
      const settingsPayload: WhatsAppIntegrationSettings = {
        ...settingsWithSecrets,
        apiKeys: (settingsWithSecrets.apiKeys || []).map((item) => {
          const { fullKey, ...safeItem } = item;
          return { ...safeItem, keyHash: item.keyHash || (fullKey ? hashApiKey(fullKey) : undefined) };
        }),
      };

      try {
        const { error: saveError } = await supabaseAdmin
          .from('wa_integrations_settings')
          .upsert({
            id: 'global',
            settings_data: settingsPayload,
            updated_at: new Date().toISOString()
          }, { onConflict: 'id' });

        if (saveError) {
          console.error('[WA Integrations API] Failed to persist settings:', saveError);
          return NextResponse.json(
            { success: false, error: 'Pengaturan gagal disimpan ke database.' },
            { status: 500 }
          );
        }
      } catch (error) {
        console.error('[WA Integrations API] Unexpected persistence error:', error);
        return NextResponse.json(
          { success: false, error: 'Terjadi kesalahan saat menyimpan pengaturan.' },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: 'Pengaturan integrasi WhatsApp Center berhasil disimpan.',
        settings: redactSettings(settingsPayload)
      });
    }

    // 2. ACTION: Generate REST API Key Baru
    if (action === 'generate_api_key') {
      const { name, role, allowedBidang, rateLimitPerMinute } = body;
      const normalizedRole = role || 'full_access';
      const allowedDomains = ['SEKRETARIAT', 'PENATAAN_RUANG', 'BANGUNAN_GEDUNG', 'BINA_MARGA', 'SDA', 'AMPL', 'JASA_KONSTRUKSI'];
      const normalizedBidang = Array.isArray(allowedBidang)
        ? allowedBidang.filter((item: unknown) => item === 'ALL' || (typeof item === 'string' && allowedDomains.includes(item)))
        : ['ALL'];
      const normalizedRateLimit = Math.min(300, Math.max(1, Number(rateLimitPerMinute) || 60));
      if (Array.isArray(allowedBidang) && allowedBidang.length > 0 && normalizedBidang.length === 0) {
        return NextResponse.json({ success: false, error: 'Daftar bidang API key tidak valid.' }, { status: 400 });
      }
      if (typeof name !== 'string' || !name.trim() || name.length > 80) {
        return NextResponse.json({ success: false, error: 'Nama aplikasi/kunci wajib diisi dan maksimal 80 karakter.' }, { status: 400 });
      }
      if (!['full_access', 'send_only', 'read_only'].includes(normalizedRole)) {
        return NextResponse.json({ success: false, error: 'Role API key tidak valid.' }, { status: 400 });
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
        role: normalizedRole,
        allowedBidang: Array.isArray(allowedBidang) && allowedBidang.length === 0 ? ['ALL'] : normalizedBidang,
        rateLimitPerMinute: normalizedRateLimit,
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

      if (!targetUrl || typeof targetUrl !== 'string' || !isAllowedIntegrationUrl(targetUrl)) {
        return NextResponse.json({
          success: false,
          error: 'URL harus HTTPS dan host-nya harus terdaftar pada GPSCC_WEBHOOK_ALLOWED_HOSTS.'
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

      if (secretToken && !isConfiguredSecret(secretToken)) {
        return NextResponse.json({ success: false, error: 'Secret webhook harus acak dan minimal 24 karakter.' }, { status: 400 });
      }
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
          signal: controller.signal,
          redirect: 'error'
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
      let effectiveApiAccessToken = apiAccessToken;
      if (apiAccessToken === '••••••••' || !apiAccessToken) {
        const { data: stored } = await supabaseAdmin.from('wa_integrations_settings').select('settings_data').eq('id', 'global').maybeSingle();
        effectiveApiAccessToken = stored?.settings_data?.chatwoot?.apiAccessToken || '';
      }
      const cleanUrl = (baseUrl || 'https://app.chatwoot.com').replace(/\/+$/, '');
      const accId = accountId || '1';

      if (!isAllowedIntegrationUrl(cleanUrl)) {
        return NextResponse.json({ success: false, error: 'Host Chatwoot harus HTTPS dan terdaftar pada GPSCC_WEBHOOK_ALLOWED_HOSTS.' }, { status: 400 });
      }

      if (!isConfiguredSecret(effectiveApiAccessToken)) {
        return NextResponse.json({
          success: false,
          error: 'API Access Token Chatwoot wajib diisi untuk menguji koneksi.'
        }, { status: 400 });
      }

      try {
        const res = await fetch(`${cleanUrl}/api/v1/accounts/${accId}/inboxes`, {
          method: 'GET',
          redirect: 'error',
          signal: AbortSignal.timeout(10000),
          headers: {
            'api_access_token': effectiveApiAccessToken,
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
