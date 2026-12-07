'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowLeft, CheckCircle2, AlertCircle, RefreshCw, Save, Plus, 
  Trash2, Copy, Check, ExternalLink, Globe, Key, ShieldCheck, 
  Send, Terminal, Zap, MessageSquare, Bot, Building2, 
  Share2, ArrowUpRight, Clock, Activity, Code2, Play, Eye, EyeOff,
  Cpu, Webhook, Radio, Lock
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { WhatsAppService } from '@/services/whatsappService';
import { BidangForwardingTab } from './BidangForwardingTab';
import type {
  WhatsAppIntegrationSettings,
  OutboundWebhookConfig,
  RestApiKeyItem,
  WebhookDeliveryLog,
  TestWebhookResult,
  WebhookEventTrigger
} from '@/domain/whatsappIntegration';

const EVENT_OPTIONS: { id: WebhookEventTrigger; label: string; desc: string; icon: string }[] = [
  { id: 'message_received', label: 'Pesan Masuk (Inbound)', desc: 'Setiap kali warga mengirim pesan WhatsApp', icon: '📥' },
  { id: 'message_sent', label: 'Pesan Keluar (Outbound)', desc: 'Setiap kali bot atau operator membalas pesan', icon: '📤' },
  { id: 'critical_emergency_complaint', label: 'Pengaduan KRITIS (Darurat TRC)', desc: 'Laporan longsor, jembatan putus, atau banjir darurat', icon: '🚨' },
  { id: 'ai_routing_decision', label: 'Keputusan 6-Tier AI PURI', desc: 'Klasifikasi bidang, prioritas, dan draft jawaban AI', icon: '🤖' },
  { id: 'operator_handoff', label: 'Eskalasi ke Operator', desc: 'Saat percakapan dialihkan dari AI ke petugas manusia', icon: '👤' },
  { id: 'message_status_updated', label: 'Status Pengiriman (Delivered/Read)', desc: 'Update centang dua biru status WhatsApp', icon: '✅' },
  { id: 'puri_meet_scheduled', label: 'Jadwal PURI Meet Baru', desc: 'Saat undangan rapat konsultasi teknis online dibuat', icon: '📹' }
];

export function WhatsAppIntegrationsHub() {
  const [activeTab, setActiveTab] = useState<'overview' | 'bidang_forwarding' | 'chatwoot' | 'webhooks' | 'apikeys' | 'telegram' | 'simbg' | 'custom_ai' | 'simulator' | 'logs' | 'docs'>('overview');

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Settings State
  const [settings, setSettings] = useState<WhatsAppIntegrationSettings | null>(null);
  const [deliveryLogs, setDeliveryLogs] = useState<WebhookDeliveryLog[]>([]);
  const [summaryStats, setSummaryStats] = useState<any>(null);

  // Modal / Form States
  const [showNewKeyModal, setShowNewKeyModal] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyRole, setNewKeyRole] = useState<'full_access' | 'send_only' | 'read_only'>('full_access');
  const [newKeyRateLimit, setNewKeyRateLimit] = useState('60');
  const [createdKeyResult, setCreatedKeyResult] = useState<RestApiKeyItem | null>(null);
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);

  // Webhook Test Simulator State
  const [simulatorUrl, setSimulatorUrl] = useState('https://n8n.garutkab.go.id/webhook/whatsapp-inbound-pupr');
  const [simulatorEvent, setSimulatorEvent] = useState<WebhookEventTrigger>('critical_emergency_complaint');
  const [simulatorSecret, setSimulatorSecret] = useState('');
  const [simulatorMessage, setSimulatorMessage] = useState('Laporan jalan amblas di Samarang Garut membutuhkan alat berat segera!');
  const [isTestingWebhook, setIsTestingWebhook] = useState(false);
  const [webhookTestResult, setWebhookTestResult] = useState<TestWebhookResult | null>(null);

  // Chatwoot Test State
  const [isTestingChatwoot, setIsTestingChatwoot] = useState(false);
  const [chatwootTestMessage, setChatwootTestMessage] = useState<{ success: boolean; text: string } | null>(null);

  // Code generator language
  const [codeLang, setCodeLang] = useState<'curl' | 'nodejs' | 'python' | 'php'>('curl');

  // Load Data
  const loadData = useCallback(async () => {
    try {
      const res = await WhatsAppService.getIntegrationsData();
      if (res && res.success) {
        setSettings(res.settings);
        setDeliveryLogs(res.logs || []);
        setSummaryStats(res.summary);
      }
    } catch (e: any) {
      setErrorMessage(e.message || 'Gagal memuat data integrasi');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  // Save Settings Handler
  const handleSaveAll = async () => {
    if (!settings) return;
    setIsSaving(true);
    setSaveSuccess(false);
    setErrorMessage(null);
    try {
      await WhatsAppService.saveIntegrationsSettings(settings);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (e: any) {
      setErrorMessage(e.message || 'Gagal menyimpan pengaturan.');
    } finally {
      setIsSaving(false);
    }
  };

  // Generate and persist the API key before showing its one-time secret.
  const handleGenerateKey = async () => {
    if (!newKeyName.trim() || isGeneratingKey) return;
    // Capture a non-null settings snapshot before the async operation.
    // This also prevents generating a key that cannot be persisted.
    const currentSettings = settings;
    if (!currentSettings) {
      setErrorMessage('Pengaturan integrasi belum dimuat. Muat ulang halaman sebelum membuat API key.');
      return;
    }

    setIsGeneratingKey(true);
    setErrorMessage(null);
    setSaveSuccess(false);

    try {
      const res = await WhatsAppService.generateApiKey({
        name: newKeyName.trim(),
        role: newKeyRole,
        allowedBidang: ['ALL'],
        rateLimitPerMinute: Number(newKeyRateLimit) || 60
      });

      if (!res?.success || !res.apiKey) {
        throw new Error(res?.error || 'Gagal membuat Kunci API.');
      }

      const nextSettings = {
        ...currentSettings,
        apiKeys: [res.apiKey, ...(currentSettings.apiKeys || [])]
      };

      // The API removes fullKey and stores only its SHA-256 hash.
      // Do not reveal the one-time token until persistence succeeds.
      await WhatsAppService.saveIntegrationsSettings(nextSettings);
      setSettings(nextSettings);
      setCreatedKeyResult(res.apiKey);
      setSaveSuccess(true);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Gagal membuat atau menyimpan Kunci API.');
    } finally {
      setIsGeneratingKey(false);
    }
  };

  // Run Webhook Test
  const handleRunWebhookTest = async () => {
    if (!simulatorUrl) return;
    setIsTestingWebhook(true);
    setWebhookTestResult(null);
    try {
      const res = await WhatsAppService.testWebhook({
        targetUrl: simulatorUrl,
        event: simulatorEvent,
        secretToken: simulatorSecret,
        sampleMessageText: simulatorMessage
      });
      if (res && res.result) {
        setWebhookTestResult(res.result);
      }
    } catch (e: any) {
      setWebhookTestResult({
        success: false,
        httpStatus: 0,
        latencyMs: 0,
        responseHeaders: {},
        responseBody: '',
        errorMessage: e.message || 'Gagal mengirim uji coba webhook',
        testedAt: new Date().toISOString()
      });
    } finally {
      setIsTestingWebhook(false);
    }
  };

  // Test Chatwoot Connection
  const handleTestChatwoot = async () => {
    if (!settings?.chatwoot) return;
    setIsTestingChatwoot(true);
    setChatwootTestMessage(null);
    try {
      const res = await WhatsAppService.testChatwoot({
        baseUrl: settings.chatwoot.baseUrl,
        apiAccessToken: settings.chatwoot.apiAccessToken,
        accountId: settings.chatwoot.accountId
      });
      if (res.success) {
        setChatwootTestMessage({ success: true, text: res.message || 'Koneksi ke Chatwoot Berhasil!' });
        setSettings({
          ...settings,
          chatwoot: { ...settings.chatwoot, status: 'CONNECTED', lastSyncAt: new Date().toISOString() }
        });
      } else {
        setChatwootTestMessage({ success: false, text: res.error || 'Koneksi gagal.' });
      }
    } catch (e: any) {
      setChatwootTestMessage({ success: false, text: e.message || 'Koneksi ke Chatwoot gagal.' });
    } finally {      setIsTestingChatwoot(false);
    }
  };

  // Copy helper
  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKeyId(id);
    setTimeout(() => setCopiedKeyId(null), 2500);
  };

  if (isLoading || !settings) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <RefreshCw className="w-8 h-8 text-blue-400 animate-spin" />
        <p className="text-sm text-slate-400 font-medium">Memuat Pengaturan Integrasi WhatsApp Center...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* ------------------------------------------------------------- */}
      {/* 1. TOP HEADER & BREADCRUMB                                    */}
      {/* ------------------------------------------------------------- */}
      <div className="glass-card rounded-2xl border border-white/10 p-6 shadow-2xl bg-gradient-to-r from-[#0F4C81]/40 via-[#161B22] to-[#0D1117] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-3xl">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Link href="/" className="hover:text-blue-400 transition-colors">Dashboard</Link>
            <span>/</span>
            <Link href="/whatsapp" className="hover:text-blue-400 transition-colors">WhatsApp Center</Link>
            <span>/</span>
            <span className="text-white font-medium">Integrasi Aplikasi Eksternal</span>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500/20 to-emerald-500/20 border border-blue-400/30 flex items-center justify-center shrink-0 shadow-inner">
              <Share2 className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <h1 className="text-xl font-black text-white tracking-tight flex items-center gap-3 flex-wrap">
                Pengaturan Integrasi & Gateway WhatsApp
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[11px]">
                  ⚡ Baileys Gateway Online
                </Badge>
                <Badge className="bg-blue-500/20 text-blue-300 border-blue-500/40 text-[11px]">
                  🔒 HMAC SHA-256
                </Badge>
              </h1>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                Sambungkan obrolan WhatsApp Center PUPR Garut ke Chatwoot Omnichannel, n8n/Zapier Webhooks, Sistem SIMBG, Telegram TRC, dan Custom AI Pipeline.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full lg:w-auto justify-end flex-wrap">
          <Link href="/whatsapp">
            <Button variant="outline" className="bg-white/5 border-white/10 hover:bg-white/10 text-slate-200 text-xs h-9 gap-2">
              <ArrowLeft className="w-4 h-4" />
              Kembali ke WhatsApp
            </Button>
          </Link>

          <Button
            onClick={handleSaveAll}
            disabled={isSaving}
            className="bg-gradient-to-r from-blue-600 to-emerald-600 hover:from-blue-500 hover:to-emerald-500 text-white font-bold text-xs h-9 px-4 gap-2 shadow-lg shadow-blue-900/30 border border-blue-400/30 transition-all cursor-pointer"
          >
            {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Simpan Semua Pengaturan</span>
          </Button>
        </div>
      </div>

      {/* Success Notification Alert */}
      <AnimatePresence>
        {saveSuccess && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-4 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 flex items-center justify-between text-xs shadow-lg"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-semibold">Pengaturan integrasi WhatsApp Center berhasil disimpan dan diterapkan ke gateway!</span>
            </div>
            <button onClick={() => setSaveSuccess(false)} className="text-emerald-300 hover:text-white">✕</button>
          </motion.div>
        )}
        {errorMessage && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-4 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 flex items-center justify-between text-xs shadow-lg"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button onClick={() => setErrorMessage(null)} className="text-rose-300 hover:text-white">✕</button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ------------------------------------------------------------- */}
      {/* 2. TOP KPI CARDS                                              */}
      {/* ------------------------------------------------------------- */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-4 rounded-xl border border-white/10 flex items-center justify-between shadow-md">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Konektor Aktif</div>
            <div className="text-2xl font-black text-white font-mono mt-1">
              {summaryStats?.totalActiveConnectors || 4} <span className="text-xs font-normal text-slate-400">/ 6 Layanan</span>
            </div>
            <div className="text-[10px] text-emerald-400 font-medium mt-1 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> Gateway Berjalan Normal
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center justify-center shadow-inner">
            <Radio className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-card p-4 rounded-xl border border-white/10 flex items-center justify-between shadow-md">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Webhook Forward (24h)</div>
            <div className="text-2xl font-black text-emerald-400 font-mono mt-1">
              {summaryStats?.totalWebhooksSent24h || 1808} <span className="text-xs font-normal text-slate-400">Events</span>
            </div>
            <div className="text-[10px] text-emerald-400 font-medium mt-1 flex items-center gap-1">
              <Zap className="w-3 h-3" /> Sukses 99.7%
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center shadow-inner">
            <Webhook className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-card p-4 rounded-xl border border-white/10 flex items-center justify-between shadow-md">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Rata-Rata Latensi</div>
            <div className="text-2xl font-black text-purple-400 font-mono mt-1">
              {summaryStats?.avgDeliveryLatencyMs || 185} <span className="text-xs font-normal text-slate-400">ms</span>
            </div>
            <div className="text-[10px] text-purple-400 font-medium mt-1 flex items-center gap-1">
              <Clock className="w-3 h-3" /> Fast Ingest Processing
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20 flex items-center justify-center shadow-inner">
            <Activity className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-card p-4 rounded-xl border border-white/10 flex items-center justify-between shadow-md">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Kunci REST API Aktif</div>
            <div className="text-2xl font-black text-amber-400 font-mono mt-1">
              {settings.apiKeys.filter((k: RestApiKeyItem) => k.isActive).length} <span className="text-xs font-normal text-slate-400">Aplikasi</span>
            </div>
            <div className="text-[10px] text-amber-400 font-medium mt-1 flex items-center gap-1">
              <Lock className="w-3 h-3" /> Token Auth Protected
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center justify-center shadow-inner">
            <Key className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 3. NAVIGATION TABS                                            */}
      {/* ------------------------------------------------------------- */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-white/10 custom-scrollbar text-xs font-semibold">
        {[
          { id: 'overview', label: '📊 Ikhtisar Konektor', badge: '' },
          { id: 'bidang_forwarding', label: '🏛️ Nomor WA 7 Bidang & Disposisi', badge: '7 Bidang' },
          { id: 'chatwoot', label: '💬 Chatwoot Inbox', badge: settings.chatwoot.isActive ? 'Aktif' : '' },
          { id: 'webhooks', label: '🪝 Outbound Webhooks', badge: `${settings.webhooks.length}` },
          { id: 'apikeys', label: '🔑 REST API Keys', badge: `${settings.apiKeys.length}` },
          { id: 'telegram', label: '✈️ Telegram TRC Bridge', badge: settings.telegramBridge.isActive ? 'Aktif' : '' },
          { id: 'simbg', label: '🏛️ SIMBG & Perizinan', badge: settings.simbgBridge.isActive ? 'Aktif' : '' },
          { id: 'custom_ai', label: '🤖 Custom AI Gateway', badge: settings.customAiGateway.isActive ? 'Aktif' : '' },
          { id: 'simulator', label: '🧪 Simulator & Uji Live', badge: 'Test' },
          { id: 'logs', label: '📜 Log Pengiriman', badge: `${deliveryLogs.length}` },
          { id: 'docs', label: '📖 Panduan & Contoh Kode', badge: '' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-2.5 rounded-xl transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === tab.id
                ? 'bg-blue-600 text-white shadow-md font-bold'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <span>{tab.label}</span>
            {tab.badge && (              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-blue-500/20 text-blue-300'
              }`}>
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 4. TAB CONTENTS                                               */}
      {/* ------------------------------------------------------------- */}

      {/* TAB 0: BIDANG FORWARDING */}
      {activeTab === 'bidang_forwarding' && (
        <BidangForwardingTab />
      )}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Bidang Forwarding Card in Overview */}
          <div className="glass-card p-5 rounded-2xl border border-blue-500/40 bg-blue-950/20 flex flex-col justify-between space-y-4 hover:border-blue-400 transition-all shadow-md">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center font-bold">
                  🏛️
                </div>
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40">
                  7 Bidang PUPR Siap
                </Badge>
              </div>
              <h3 className="text-base font-bold text-white">Nomor WA 7 Bidang & Disposisi</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Kelola nomor WhatsApp resmi masing-masing bidang (Bina Marga, SDA, PBG, Tata Ruang, AMPL, Jakon, Sekretariat) untuk disposisi otomatis pengaduan & permohonan.
              </p>
            </div>
            <div className="pt-3 border-t border-white/10 flex items-center justify-between">
              <span className="text-[11px] text-emerald-400 font-mono">PURI 6-Tier Smart Routing</span>
              <Button onClick={() => setActiveTab('bidang_forwarding')} variant="outline" size="sm" className="text-xs h-7 gap-1 border-blue-500/30 bg-blue-600/20 hover:bg-blue-600/30 text-white cursor-pointer">
                Atur Nomor Bidang <ArrowUpRight className="w-3 h-3" />
              </Button>
            </div>
          </div>

          {/* Chatwoot Card */}
          <div className="glass-card p-5 rounded-2xl border border-white/10 flex flex-col justify-between space-y-4 hover:border-blue-500/40 transition-all">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center font-bold">
                  💬
                </div>
                <Badge className={settings.chatwoot.isActive ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-500/20 text-slate-400'}>
                  {settings.chatwoot.isActive ? '🟢 Tersambung' : '⚪ Nonaktif'}
                </Badge>
              </div>
              <h3 className="text-base font-bold text-white">Chatwoot Omnichannel Inbox</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Menyinkronkan percakapan WhatsApp ke dashboard helpdesk multi-agen Chatwoot dengan auto-tagging 6-Tier AI PURI.
              </p>
            </div>
            <div className="pt-3 border-t border-white/10 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-mono">ID Akun: {settings.chatwoot.accountId}</span>
              <Button onClick={() => setActiveTab('chatwoot')} variant="outline" size="sm" className="text-xs h-7 gap-1 border-white/10 hover:bg-white/10">
                Atur Koneksi <ArrowUpRight className="w-3 h-3" />
              </Button>
            </div>
          </div>

          {/* Webhook Card */}
          <div className="glass-card p-5 rounded-2xl border border-white/10 flex flex-col justify-between space-y-4 hover:border-blue-500/40 transition-all">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-bold">
                  🪝
                </div>
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40">
                  {settings.webhooks.filter((w: OutboundWebhookConfig) => w.isActive).length} Webhook Aktif
                </Badge>
              </div>
              <h3 className="text-base font-bold text-white">Outbound Webhooks (n8n / API)</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Forward otomatis pesan masuk, status aduan darurat, dan notifikasi ke server eksternal secara real-time via HTTP POST.
              </p>
            </div>
            <div className="pt-3 border-t border-white/10 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-mono">HMAC SHA-256 Protected</span>
              <Button onClick={() => setActiveTab('webhooks')} variant="outline" size="sm" className="text-xs h-7 gap-1 border-white/10 hover:bg-white/10">
                Kelola Webhook <ArrowUpRight className="w-3 h-3" />
              </Button>
            </div>
          </div>

          {/* REST API Keys Card */}
          <div className="glass-card p-5 rounded-2xl border border-white/10 flex flex-col justify-between space-y-4 hover:border-blue-500/40 transition-all">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center font-bold">
                  🔑
                </div>
                <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40">
                  {settings.apiKeys.length} Kunci Terdaftar
                </Badge>
              </div>
              <h3 className="text-base font-bold text-white">REST API Gateway & Tokens</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Akses programatik untuk aplikasi internal/eksternal agar dapat mengirim pesan WhatsApp via endpoint REST aman.
              </p>
            </div>
            <div className="pt-3 border-t border-white/10 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-mono">Rate-Limit Guard</span>
              <Button onClick={() => setActiveTab('apikeys')} variant="outline" size="sm" className="text-xs h-7 gap-1 border-white/10 hover:bg-white/10">
                Kelola Kunci <ArrowUpRight className="w-3 h-3" />
              </Button>
            </div>
          </div>

          {/* Telegram TRC Card */}
          <div className="glass-card p-5 rounded-2xl border border-white/10 flex flex-col justify-between space-y-4 hover:border-blue-500/40 transition-all">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-400 border border-sky-500/30 flex items-center justify-center font-bold">
                  ✈️
                </div>
                <Badge className={settings.telegramBridge.isActive ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-500/20 text-slate-400'}>
                  {settings.telegramBridge.isActive ? '🟢 TRC Bridge Aktif' : '⚪ Nonaktif'}
                </Badge>
              </div>
              <h3 className="text-base font-bold text-white">Telegram TRC Emergency Bridge</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Meneruskan laporan aduan berkategori KRITIS (longsor, jembatan putus, banjir) langsung ke grup Telegram Tim Reaksi Cepat PUPR.
              </p>
            </div>
            <div className="pt-3 border-t border-white/10 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-mono">Filter: Hanya Aduan Kritis</span>
              <Button onClick={() => setActiveTab('telegram')} variant="outline" size="sm" className="text-xs h-7 gap-1 border-white/10 hover:bg-white/10">
                Atur Telegram <ArrowUpRight className="w-3 h-3" />
              </Button>
            </div>
          </div>

          {/* SIMBG / Perizinan Card */}
          <div className="glass-card p-5 rounded-2xl border border-white/10 flex flex-col justify-between space-y-4 hover:border-blue-500/40 transition-all">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-400 border border-purple-500/30 flex items-center justify-center font-bold">
                  🏛️
                </div>
                <Badge className={settings.simbgBridge.isActive ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-500/20 text-slate-400'}>
                  {settings.simbgBridge.isActive ? '🟢 Sync Aktif' : '⚪ Nonaktif'}
                </Badge>
              </div>
              <h3 className="text-base font-bold text-white">SIMBG & Portal Perizinan</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Sinkronisasi otomatis status persetujuan PBG dan SLF ke pemohon via pesan notifikasi WhatsApp resmi.
              </p>
            </div>
            <div className="pt-3 border-t border-white/10 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-mono">PBG & SLF Notifier</span>
              <Button onClick={() => setActiveTab('simbg')} variant="outline" size="sm" className="text-xs h-7 gap-1 border-white/10 hover:bg-white/10">
                Atur SIMBG <ArrowUpRight className="w-3 h-3" />
              </Button>
            </div>
          </div>

          {/* Custom AI Gateway Card */}
          <div className="glass-card p-5 rounded-2xl border border-white/10 flex flex-col justify-between space-y-4 hover:border-blue-500/40 transition-all">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-teal-500/20 text-teal-400 border border-teal-500/30 flex items-center justify-center font-bold">
                  🤖
                </div>
                <Badge className={settings.customAiGateway.isActive ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-500/20 text-slate-400'}>
                  {settings.customAiGateway.isActive ? '🟢 Custom LLM' : '⚪ PURI Internal'}
                </Badge>
              </div>
              <h3 className="text-base font-bold text-white">Custom AI & LLM Gateway</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Hubungkan WhatsApp dengan agen AI eksternal seperti Dify, Flowise, atau microservice Python FastAPI kustom.
              </p>
            </div>
            <div className="pt-3 border-t border-white/10 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-mono">Provider: {settings.customAiGateway.providerName}</span>
              <Button onClick={() => setActiveTab('custom_ai')} variant="outline" size="sm" className="text-xs h-7 gap-1 border-white/10 hover:bg-white/10">
                Atur AI <ArrowUpRight className="w-3 h-3" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CHATWOOT */}
      {activeTab === 'chatwoot' && (
        <div className="glass-card p-6 rounded-2xl border border-white/10 space-y-6">
          <div className="flex items-start justify-between gap-4 flex-wrap pb-4 border-b border-white/10">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>💬</span> Konfigurasi Chatwoot Omnichannel Inbox
              </h2>              <p className="text-xs text-slate-400 mt-1">
                Hubungkan nomor WhatsApp Baileys PUPR Garut ke Chatwoot agar operator dapat membalas pesan warga melalui antarmuka web helpdesk Chatwoot.
              </p>
            </div>
            <label className="flex items-center gap-2.5 cursor-pointer bg-slate-900/80 px-3.5 py-1.5 rounded-xl border border-white/10">
              <span className="text-xs text-slate-300 font-semibold">Aktifkan Integrasi Chatwoot:</span>
              <input
                type="checkbox"
                checked={settings.chatwoot.isActive}
                onChange={(e) => setSettings({
                  ...settings,
                  chatwoot: { ...settings.chatwoot, isActive: e.target.checked }
                })}
                className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Base URL Server Chatwoot</label>
              <Input
                value={settings.chatwoot.baseUrl}
                onChange={(e) => setSettings({
                  ...settings,
                  chatwoot: { ...settings.chatwoot, baseUrl: e.target.value }
                })}
                placeholder="https://app.chatwoot.com atau https://chatwoot.garutkab.go.id"
                className="bg-slate-950/80 border-white/10 text-xs font-mono"
              />
              <p className="text-[11px] text-slate-500">Domain instans Chatwoot Anda (Cloud atau Self-Hosted).</p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Account ID Chatwoot</label>
              <Input
                value={settings.chatwoot.accountId}
                onChange={(e) => setSettings({
                  ...settings,
                  chatwoot: { ...settings.chatwoot, accountId: e.target.value }
                })}
                placeholder="Contoh: 1"
                className="bg-slate-950/80 border-white/10 text-xs font-mono"
              />
              <p className="text-[11px] text-slate-500">Nomor ID Akun Chatwoot (default: 1).</p>
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-semibold text-slate-300">API Access Token Chatwoot (User / Bot Token)</label>
              <div className="relative">
                <Input
                  type="password"
                  value={settings.chatwoot.apiAccessToken}
                  onChange={(e) => setSettings({
                    ...settings,
                    chatwoot: { ...settings.chatwoot, apiAccessToken: e.target.value }
                  })}
                  placeholder="Dapatkan di Profile Settings -> Access Token pada Chatwoot"
                  className="bg-slate-950/80 border-white/10 text-xs font-mono pr-10"
                />
              </div>
              <p className="text-[11px] text-slate-500">Token otentikasi REST API untuk mengizinkan sinkronisasi label dan pesan.</p>
            </div>
          </div>

          {/* Fitur Otomatis */}
          <div className="p-4 rounded-xl bg-slate-900/60 border border-white/10 space-y-3">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">Otomasi AI PURI di Chatwoot</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.chatwoot.syncLabels}
                  onChange={(e) => setSettings({
                    ...settings,
                    chatwoot: { ...settings.chatwoot, syncLabels: e.target.checked }
                  })}
                  className="w-4 h-4 accent-blue-600 rounded"
                />
                <span>Auto-Pasang Label (Bina Marga, PBG, dll)</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.chatwoot.syncPrivateNotes}
                  onChange={(e) => setSettings({
                    ...settings,
                    chatwoot: { ...settings.chatwoot, syncPrivateNotes: e.target.checked }
                  })}
                  className="w-4 h-4 accent-blue-600 rounded"
                />
                <span>Kirim Catatan Internal (Memo AI)</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.chatwoot.autoAssignOperator}
                  onChange={(e) => setSettings({
                    ...settings,
                    chatwoot: { ...settings.chatwoot, autoAssignOperator: e.target.checked }
                  })}
                  className="w-4 h-4 accent-blue-600 rounded"
                />
                <span>Auto-Assign Operator Bidang</span>
              </label>
            </div>
          </div>

          {/* Uji Koneksi Chatwoot */}
          <div className="flex items-center justify-between gap-4 pt-2 flex-wrap">
            <div className="text-xs">
              {chatwootTestMessage && (
                <div className={`p-2.5 rounded-lg border text-xs flex items-center gap-2 ${
                  chatwootTestMessage.success
                    ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-200'
                    : 'bg-rose-500/20 border-rose-500/30 text-rose-200'
                }`}>
                  {chatwootTestMessage.success ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <AlertCircle className="w-4 h-4 text-rose-400" />}
                  <span>{chatwootTestMessage.text}</span>
                </div>
              )}
            </div>

            <Button
              onClick={handleTestChatwoot}
              disabled={isTestingChatwoot}
              variant="outline"
              className="bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border-blue-500/30 text-xs h-9 gap-2"
            >
              {isTestingChatwoot ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              <span>Uji Koneksi Chatwoot API</span>
            </Button>
          </div>
        </div>
      )}

      {/* TAB 3: OUTBOUND WEBHOOKS */}
      {activeTab === 'webhooks' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>🪝</span> Daftar Webhook Keluar (Outbound Forwarders)
              </h2>
              <p className="text-xs text-slate-400">
                Pesan dan peristiwa WhatsApp akan diteruskan ke URL target di bawah secara otomatis dengan tanda tangan HMAC SHA-256.
              </p>
            </div>

            <Button
              onClick={() => {
                const newWh: OutboundWebhookConfig = {
                  id: `wh-${Date.now()}`,
                  name: 'Webhook Baru',
                  targetUrl: 'https://',
                  secretToken: `whsec_${Math.random().toString(36).substring(2, 12)}`,
                  events: ['message_received', 'critical_emergency_complaint'],
                  maxRetries: 3,
                  timeoutSeconds: 10,
                  isActive: true,
                  status: 'CONFIGURED',
                  totalDeliveries: 0,
                  failedDeliveries: 0
                };
                setSettings({
                  ...settings,
                  webhooks: [...settings.webhooks, newWh]
                });
              }}
              className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs h-9 gap-2"
            >
              <Plus className="w-4 h-4" /> Tambah Endpoint Webhook
            </Button>
          </div>

          <div className="space-y-4">
            {settings.webhooks.map((wh: OutboundWebhookConfig, idx: number) => (
              <div key={wh.id} className="glass-card p-5 rounded-2xl border border-white/10 space-y-4">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center justify-center font-mono font-bold text-xs">
                      #{idx + 1}
                    </div>
                    <div>
                      <Input
                        value={wh.name}
                        onChange={(e) => {
                          const updated = [...settings.webhooks];
                          updated[idx].name = e.target.value;
                          setSettings({ ...settings, webhooks: updated });
                        }}
                        className="bg-slate-950/80 border-white/10 text-sm font-bold text-white h-8 max-w-sm"
                        placeholder="Nama Webhook (contoh: n8n Workflow TRC)"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">