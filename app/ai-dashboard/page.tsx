'use client';

// ============================================================
// 1. IMPORTS (terkelompok dan terurut sesuai aturan AGENTS.md)
// ============================================================
// a. React / Next.js core
import React, { useState, useEffect } from 'react';
import Image from 'next/image';

// b. Third-party libraries
import {
  Activity,
  Cpu,
  ShieldCheck,
  Zap,
  Server,
  Database,
  ArrowRight,
  RefreshCw,
  Send,
  AlertTriangle,
  Clock,
  Layers,
  Sparkles,
  CheckCircle2,
  FileText,
  Code2,
  MessageSquare,
  Scale,
  Bot,
} from 'lucide-react';

// c. Internal components
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { WhatsAppBotSettingsModal } from '@/components/whatsapp/WhatsAppBotSettingsModal';

// d. Domain types & constants
import type { AIProviderHealthStatus, AIOrchestratorResponse } from '@/domain/models';

// e. Utilities (terakhir)
import { cn } from '@/lib/utils';

// ============================================================
// 2. TYPES & INTERFACES
// ============================================================
interface ProviderCardInfo {
  id: string;
  name: string;
  model: string;
  role: string;
  icon: React.ReactNode;
  freeTier: string;
  defaultStatus: 'healthy' | 'degraded' | 'offline';
  defaultLatency: number;
}

// ============================================================
// 3. COMPONENT DEFINITION
// ============================================================
export default function AIOrchestratorDashboard() {
  // a. Local state
  const [activeTab, setActiveTab] = useState<string>('health');
  const [isLoadingHealth, setIsLoadingHealth] = useState<boolean>(false);
  const [healthList, setHealthList] = useState<AIProviderHealthStatus[]>([]);
  const [realMetrics, setRealMetrics] = useState<{
    totalRequests: number;
    cacheHits: number;
    cloudRequests: number;
    localRequests: number;
    cacheRatio: string;
    cloudRatio: string;
    localRatio: string;
    accuracy: string;
    avgLatency: number;
  }>({
    totalRequests: 0,
    cacheHits: 0,
    cloudRequests: 0,
    localRequests: 0,
    cacheRatio: '0.0',
    cloudRatio: '0.0',
    localRatio: '0.0',
    accuracy: '0.0',
    avgLatency: 0,
  });

  // Comprehensive AI Settings state
  const [aiSettings, setAiSettings] = useState<Record<string, any>>({
    GEMINI: { provider: 'GEMINI', name: 'Google Gemini AI', model: 'gemini-3.6-flash', isActive: true, temperature: 0.5 },
    NVIDIA: { provider: 'NVIDIA', name: 'NVIDIA NIM AI Cloud', model: 'nvidia/nemotron-3.5-super-vl-120b-a12b', isActive: true, temperature: 0.5 },
    KIMI: { provider: 'KIMI', name: 'Kimi AI Global (Moonshot)', model: 'kimi-k2.6', isActive: true, temperature: 0.6 },
    LOCAL: { provider: 'LOCAL', name: 'Local AI (Ollama / On-Premise)', model: 'qwen2.5:7b', isActive: true, temperature: 0.5 },
  });
  const [isSavingSettings, setIsSavingSettings] = useState<boolean>(false);
  const [settingsSuccessMsg, setSettingsSuccessMsg] = useState<string | null>(null);
  
  // Simulator state
  const [simInput, setSimInput] = useState<string>('');
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [simResult, setSimResult] = useState<AIOrchestratorResponse | null>(null);
  const [simError, setSimError] = useState<string | null>(null);

  // b. Providers reference data (dynamically linked to AI Settings)
  const providersInfo: ProviderCardInfo[] = [
    {
      id: 'GEMINI',
      name: 'Google Gemini',
      model: aiSettings.GEMINI?.model || 'gemini-3.6-flash',
      role: 'AI Utama: PDF Besar, Vision & RAG',
      icon: <Cpu className="h-5 w-5 text-[#0F4C81]" />,
      freeTier: 'Ya (Konteks Sangat Panjang)',
      defaultStatus: aiSettings.GEMINI?.isActive === false ? 'offline' : 'healthy',
      defaultLatency: 0,
    },
    {
      id: 'NVIDIA',
      name: 'NVIDIA NIM AI Cloud',
      model: aiSettings.NVIDIA?.model || 'nvidia/nemotron-3.5-super-vl-120b-a12b',
      role: 'Pelayanan Warga, Penalaran & Vision Cloud',
      icon: <Sparkles className="h-5 w-5 text-[#2E7D32]" />,
      freeTier: 'NVIDIA NIM API Cloud (High Throughput)',
      defaultStatus: aiSettings.NVIDIA?.isActive === false ? 'offline' : 'healthy',
      defaultLatency: 0,
    },
    {
      id: 'KIMI',
      name: 'Kimi AI Global (Moonshot)',
      model: aiSettings.KIMI?.model || 'kimi-k2.6',
      role: 'Analisis Teknis, Penalaran & Kapasitas Besar',
      icon: <Code2 className="h-5 w-5 text-purple-700" />,
      freeTier: 'Ya (Kapasitas Tinggi & Penalaran)',
      defaultStatus: aiSettings.KIMI?.isActive === false ? 'offline' : 'healthy',
      defaultLatency: 0,
    },
    {
      id: 'LOCAL',
      name: 'Local AI Cluster (Ollama)',
      model: aiSettings.LOCAL?.model || 'qwen2.5:7b',
      role: 'Ultimate Fallback 100% Uptime (Offline)',
      icon: <Server className="h-5 w-5 text-teal-700" />,
      freeTier: '100% Open Weight (Zero Cloud Cost)',
      defaultStatus: aiSettings.LOCAL?.isActive === false ? 'offline' : 'healthy',
      defaultLatency: 0,
    },
    {
      id: 'CACHE',
      name: 'PURI Cache Engine',
      model: 'L1 Semantic & Exact Memory',
      role: '0-Token FAQ Instant Reply',
      icon: <Database className="h-5 w-5 text-amber-700" />,
      freeTier: '0 Token AI (< 5ms Latency)',
      defaultStatus: 'healthy',
      defaultLatency: 0,
    },
  ];

  // c. Effects
  useEffect(() => {
    handleRefreshHealth();
    handleLoadSettings();
  }, []);

  async function handleLoadSettings() {
    try {
      const res = await fetch('/api/ai/settings');
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          setAiSettings(json.data);
        }
      }
    } catch {
      // Fallback default
    }
  };

  const handleSaveAllSettings = async () => {
    setIsSavingSettings(true);
    setSettingsSuccessMsg(null);
    try {
      const res = await fetch('/api/ai/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(aiSettings),
      });
      const json = await res.json();
      if (json.success) {
        setSettingsSuccessMsg('Pengaturan semua model AI berhasil disimpan dan langsung aktif di sistem!');
        setTimeout(() => setSettingsSuccessMsg(null), 5000);
      }
    } catch {
      // ignore
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleSettingChange = (provider: string, field: string, value: any) => {
    setAiSettings((prev) => ({
      ...prev,
      [provider]: {
        ...prev[provider],
        [field]: value,
      },
    }));
  };

  // d. Event handlers
  async function handleRefreshHealth() {
    setIsLoadingHealth(true);
    try {
      const [resStatus, resCost] = await Promise.all([
        fetch('/api/ai-orchestrator/status'),
        fetch('/api/ai-orchestrator/cost'),
      ]);
      if (resStatus.ok) {
        const json = await resStatus.json();
        if (json.success && Array.isArray(json.data)) {
          setHealthList(json.data as AIProviderHealthStatus[]);
        }
      }
      if (resCost.ok) {
        const jsonCost = await resCost.json();
        if (jsonCost.success && jsonCost.data?.totals) {
          setRealMetrics(jsonCost.data.totals);
        }
      }
    } catch {
      // Fallback silent
    } finally {
      setIsLoadingHealth(false);
    }
  };

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simInput.trim()) return;

    setIsSimulating(true);
    setSimResult(null);
    setSimError(null);

    try {
      const res = await fetch('/api/ai-orchestrator/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: simInput }),
      });

      const json = await res.json();
      if (json.success && json.data) {
        setSimResult(json.data as AIOrchestratorResponse);
        // Automatically refresh real-time metrics after simulation runs
        handleRefreshHealth();
      } else {
        setSimError(json.error || 'Terjadi kesalahan eksekusi simulasi');
      }
    } catch (err: unknown) {
      setSimError(err instanceof Error ? err.message : 'Gagal menghubungi server');
    } finally {
      setIsSimulating(false);
    }
  };

  const getProviderLatency = (id: string, _defaultVal: number) => {
    const found = healthList.find((h) => h.provider === id);
    if (found) return `${found.latencyMs} ms`;
    return id === 'CACHE' ? '< 5 ms' : 'Belum dicek';
  };

  const getProviderStatusBadge = (id: string) => {
    const found = healthList.find((h) => h.provider === id);
    const status = found ? found.status : (id === 'CACHE' ? 'healthy' : 'offline');
    if (status === 'healthy') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-[#2E7D32] border border-emerald-500/20">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          Optimal
        </span>
      );
    }
    if (status === 'degraded') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700 border border-amber-500/20">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          Degraded
        </span>
      );
    }
    if (status === 'billing_exhausted') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-700 border border-rose-500/30">
          <span className="h-2 w-2 rounded-full bg-rose-400" />
          Saldo / Credit Habis
        </span>
      );
    }
    if (status === 'auth_error') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-1 text-xs font-semibold text-rose-700 border border-red-500/30">
          <span className="h-2 w-2 rounded-full bg-red-400" />
          Auth / API Key Error
        </span>
      );
    }
    if (status === 'circuit_open') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/15 px-2.5 py-1 text-xs font-semibold text-orange-700 border border-orange-500/30">
          <span className="h-2 w-2 rounded-full bg-orange-400" />
          Cooldown (Circuit Open)
        </span>
      );
    }
    if (status === 'rate_limited') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-700 border border-amber-500/30">
          <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
          ⚡ Quota Limit (429)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/10 px-2.5 py-1 text-xs font-medium text-rose-700 border border-red-500/20">
        <span className="h-2 w-2 rounded-full bg-red-500" />
        Offline (Fallback Ready)
      </span>
    );
  };

  // e. Render
  return (
    <div className="max-w-[1440px] mx-auto text-slate-900 space-y-6 pb-10">
      {/* HEADER HERO SECTION */}
      <div className="relative overflow-hidden rounded-2xl bg-white border-t-4 border-t-[#0F4C81] border border-slate-200 p-6 md:p-8 shadow-2xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />
        
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-blue-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#0F4C81] border border-blue-500/20">
              <Sparkles className="h-3.5 w-3.5" />
              PURI 2026 AI Architecture • Free-Tier & Local Open-Weight
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900">
              PURI Multi-Modal AI Orchestrator
            </h1>
            <p className="text-sm md:text-base text-slate-700 leading-relaxed">
              Sistem Kendali Kecerdasan Buatan Pelayanan Umum & Informasi PUPR Kabupaten Garut.
              Menggabungkan <strong>Google Gemini, NVIDIA NIM AI Cloud, Kimi, dan Open-Weight Lokal (Qwen/Llama)</strong> melalui
              <em> Hierarchical AI Routing Engine 6-Tier</em> dan <em>0-Token Cache</em> untuk pelayanan 24/7 tanpa batas.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button
              onClick={handleRefreshHealth}
              disabled={isLoadingHealth}
              variant="outline"
              className="bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200 shadow-sm"
            >
              <RefreshCw className={cn('h-4 w-4 mr-2', isLoadingHealth && 'animate-spin')} />
              Periksa Status Kesehatan
            </Button>
          </div>
        </div>
      </div>

      {/* 4 TOP SUMMARY METRICS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-white border-slate-200 shadow-md">
          <CardHeader className="pb-2">
            <CardDescription className="text-slate-500 flex items-center justify-between">
              Total Permohonan AI
              <MessageSquare className="h-4 w-4 text-[#0F4C81]" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-slate-900">
              {Number(realMetrics.totalRequests ?? 0).toLocaleString()}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-[#2E7D32] font-medium">
              {Number(realMetrics.totalRequests ?? 0) > 0
                ? 'Terdistribusi otomatis lintas engine'
                : 'Belum ada permintaan AI pada sesi ini'}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200 shadow-md">
          <CardHeader className="pb-2">
            <CardDescription className="text-slate-500 flex items-center justify-between">
              0-Token Cache Hit Ratio
              <Database className="h-4 w-4 text-amber-700" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-amber-700">
              {String(realMetrics.cacheRatio ?? '0.0').replace(/%$/, '')}%
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-slate-500">
              {Number(realMetrics.cacheHits ?? 0).toLocaleString()} FAQ dijawab langsung (<span className="text-[#2E7D32] font-semibold">0 Token Cost</span>)
            </p>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200 shadow-md">
          <CardHeader className="pb-2">
            <CardDescription className="text-slate-500 flex items-center justify-between">
              Akurasi 6-Tier Routing
              <Layers className="h-4 w-4 text-purple-700" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-slate-900">
              {String(realMetrics.accuracy ?? '0.0').replace(/%$/, '')}%
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-[#2E7D32] font-medium">
              Bidang → Layanan → Intent → Prioritas
            </p>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200 shadow-md">
          <CardHeader className="pb-2">
            <CardDescription className="text-slate-500 flex items-center justify-between">
              Kesiapan Engine Aktif
              <ShieldCheck className="h-4 w-4 text-[#2E7D32]" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-[#2E7D32]">
              {healthList.length > 0
                ? `${healthList.filter((h) => h.status === 'healthy').length}/${healthList.length} Engine`
                : 'Siap'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-slate-500">
              Cloud Multi-Provider + Local Ollama Fallback
            </p>
          </CardContent>
        </Card>
      </div>

      {/* TABS INTERACTIVE SECTION */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col w-full space-y-6">
        <TabsList className="flex flex-wrap items-center justify-start gap-2 bg-white border border-slate-200 p-1.5 rounded-xl w-full">
          <TabsTrigger value="health" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white rounded-lg px-4 py-2 text-sm font-medium transition-all flex items-center cursor-pointer">
            <Activity className="h-4 w-4 mr-2" />
            AI Health Monitor
          </TabsTrigger>
          <TabsTrigger value="cost" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white rounded-lg px-4 py-2 text-sm font-medium transition-all flex items-center cursor-pointer">
            <Zap className="h-4 w-4 mr-2" />
            Cost & Task Routing
          </TabsTrigger>
          <TabsTrigger value="simulator" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white rounded-lg px-4 py-2 text-sm font-medium transition-all flex items-center cursor-pointer">
            <Send className="h-4 w-4 mr-2" />
            Simulator 6-Tier PURI
          </TabsTrigger>
          <TabsTrigger value="settings" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white rounded-lg px-4 py-2 text-sm font-medium transition-all flex items-center cursor-pointer">
            ⚙️ Pengaturan Model AI (All Engines)
          </TabsTrigger>
          <TabsTrigger value="bot" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white rounded-lg px-4 py-2 text-sm font-medium transition-all flex items-center cursor-pointer border border-emerald-500/20 bg-emerald-500/5 text-[#2E7D32]">
            <Image src="/puri.png" alt="PURI" width={16} height={16} className="w-4 h-4 mr-2 rounded-full object-contain shrink-0" />
            Bot AI WhatsApp & Menu (Integrated)
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: AI HEALTH MONITOR */}
        <TabsContent value="health" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {providersInfo.map((prov) => (
              <Card key={prov.id} className="bg-white border-slate-200 hover:border-slate-200 transition-all">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-lg bg-slate-100 border border-slate-200">
                        {prov.icon}
                      </div>
                      <div>
                        <CardTitle className="text-base font-bold text-slate-900">
                          {prov.name}
                        </CardTitle>
                        <p className="text-xs text-slate-500">{prov.model}</p>
                      </div>
                    </div>
                    {getProviderStatusBadge(prov.id)}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between text-xs text-slate-700 py-1.5 border-t border-slate-200">
                    <span>Peran Spesialis</span>
                    <span className="font-semibold text-slate-800">{prov.role}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-700 py-1.5 border-t border-slate-200">
                    <span>Lisensi & Kuota</span>
                    <span className="font-semibold text-[#2E7D32]">{prov.freeTier}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-700 py-1.5 border-t border-slate-200">
                    <span>Waktu Tanggap (Latency)</span>
                    <span className="font-mono font-semibold text-[#0F4C81]">
                      {getProviderLatency(prov.id, prov.defaultLatency)}
                    </span>
                  </div>
                  {(() => {
                    const healthEntry = healthList.find((h) => h.provider === prov.id);
                    if (!healthEntry?.error) return null;
                    return (
                      <div className="rounded-lg bg-red-500/10 border border-red-500/20 px-2.5 py-2 text-[11px] text-rose-700 break-words">
                        <span className="font-semibold">Diagnostik: </span>
                        {healthEntry.error.slice(0, 160)}
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* TAB 2: COST & TASK ROUTING */}
        <TabsContent value="cost" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="bg-white border-slate-200">
              <CardHeader>
                <CardTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Zap className="h-5 w-5 text-amber-700" />
                  Smart Task Distribution (Pemilihan Model)
                </CardTitle>
                <CardDescription className="text-slate-500">
                  Pembagian beban kerja sesuai kompetensi ke 4 engine AI &amp; Cache Engine
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {[
                  {
                    label: '0-Token Cache Engine (FAQ & Exact Memory)',
                    percentage: Number.parseFloat(String(realMetrics.cacheRatio ?? '0')) || 0,
                    color: 'bg-amber-500',
                  },
                  {
                    label: 'Cloud AI Engines (Gemini / NVIDIA NIM / Kimi)',
                    percentage: Number.parseFloat(String(realMetrics.cloudRatio ?? '0')) || 0,
                    color: 'bg-blue-500',
                  },
                  {
                    label: 'Fallback Lokal Open-Weight (Ollama)',
                    percentage: Number.parseFloat(String(realMetrics.localRatio ?? '0')) || 0,
                    color: 'bg-teal-500',
                  },
                ].map((item, idx) => (
                  <div key={idx} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                      <span>{item.label}</span>
                      <span className="font-mono font-bold text-slate-900">{item.percentage.toFixed(1)}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div className={cn('h-full rounded-full transition-all duration-500', item.color)} style={{ width: `${Math.min(100, item.percentage)}%` }} />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="bg-white border-slate-200">
              <CardHeader>
                <CardTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Database className="h-5 w-5 text-[#2E7D32]" />
                  Efisiensi Kuota & Circuit Breaker Fallback
                </CardTitle>
                <CardDescription className="text-slate-500">
                  Perbandingan konsumsi token API vs penghematan RAG First
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Total Permohonan Tercatat</span>
                    <span className="font-bold text-slate-900">
                      {Number(realMetrics.totalRequests ?? 0).toLocaleString()} Permohonan
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Dijawab dari Cache (0 Token AI)</span>
                    <span className="font-bold text-amber-700">
                      {Number(realMetrics.cacheHits ?? 0).toLocaleString()} Permohonan ({String(realMetrics.cacheRatio ?? '0.0').replace(/%$/, '')}%)
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Dijawab Model Cloud Free Tier</span>
                    <span className="font-bold text-[#2E7D32]">
                      {Number(realMetrics.cloudRequests ?? 0).toLocaleString()} Permohonan ({String(realMetrics.cloudRatio ?? '0.0').replace(/%$/, '')}%)
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Fallback ke Local AI (Ollama)</span>
                    <span className="font-bold text-[#0F4C81]">
                      {Number(realMetrics.localRequests ?? 0).toLocaleString()} Permohonan ({String(realMetrics.localRatio ?? '0.0').replace(/%$/, '')}%)
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/20 text-xs text-[#0F4C81] flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#0F4C81] shrink-0" />
                  <span>
                    Strategi <strong>No-Exploit</strong> mematuhi batas kuota masing-masing penyedia sekaligus menjaga layanan Dinas PUPR tetap aktif 24/7.
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 3: SIMULATOR 6-TIER PURI ROUTING */}
        <TabsContent value="simulator" className="space-y-6">
          <Card className="bg-white border-slate-200">
            <CardHeader>
              <CardTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Send className="h-5 w-5 text-[#0F4C81]" />
                Simulator Uji Coba PURI AI Orchestrator
              </CardTitle>
              <CardDescription className="text-slate-500">
                Ketik pertanyaan atau laporan warga untuk menguji pemilihan model & klasifikasi 6-Tier secara langsung
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <form onSubmit={handleRunSimulation} className="flex flex-col sm:flex-row gap-3">
                <Input
                  value={simInput}
                  onChange={(e) => setSimInput(e.target.value)}
                  placeholder="Ketik pertanyaan warga atau laporan infrastruktur untuk diuji..."
                  className="flex-1 bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-500 h-11"
                />
                <Button
                  type="submit"
                  disabled={isSimulating}
                  className="bg-blue-600 hover:bg-blue-500 text-white font-semibold h-11 px-6 shadow-md"
                >
                  {isSimulating ? (
                    <>
                      <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                      Menganalisis...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 mr-2" />
                      Eksekusi AI
                    </>
                  )}
                </Button>
              </form>

              {/* SIMULATION RESULT DISPLAY */}
              {simError && (
                <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-rose-700 flex items-center gap-3">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-rose-700" />
                  <span>{simError}</span>
                </div>
              )}

              {simResult && (
                <div className="space-y-6 animate-in fade-in duration-300">
                  {/* METADATA BAR */}
                  <div className="flex flex-wrap items-center gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <Badge variant="outline" className="bg-blue-500/10 text-[#0F4C81] border-blue-500/30 px-3 py-1">
                      Provider: <strong>{simResult.providerUsed}</strong>
                    </Badge>
                    <Badge variant="outline" className="bg-purple-500/10 text-purple-700 border-purple-500/30 px-3 py-1">
                      Model: <strong>{simResult.modelName}</strong>
                    </Badge>
                    <Badge variant="outline" className="bg-emerald-500/10 text-[#2E7D32] border-emerald-500/30 px-3 py-1">
                      Confidence: <strong>{simResult.confidenceScore}%</strong>
                    </Badge>
                    <Badge variant="outline" className="bg-amber-500/10 text-amber-700 border-amber-500/30 px-3 py-1">
                      Latency: <strong>{simResult.executionTimeMs} ms</strong>
                    </Badge>
                    {simResult.isFromCache && (
                      <Badge className="bg-amber-500 text-black font-bold">
                        0-Token Cache Hit!
                      </Badge>
                    )}
                  </div>

                  {/* 6-TIER HIERARCHICAL ROUTING ENGINE CARDS */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                      <Layers className="h-4 w-4 text-[#0F4C81]" />
                      Hasil Klasifikasi 6-Tier (PURI Standards)
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                        <span className="text-[10px] uppercase text-slate-500">1. Bidang PUPR</span>
                        <p className="text-xs font-bold text-[#0F4C81]">
                          {simResult.routingDecision?.primaryBidang || 'SEKRETARIAT'}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                        <span className="text-[10px] uppercase text-slate-500">2. Layanan</span>
                        <p className="text-xs font-bold text-slate-900">
                          {simResult.routingDecision?.layanan || 'Informasi Publik'}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                        <span className="text-[10px] uppercase text-slate-500">3. Intent</span>
                        <p className="text-xs font-bold text-purple-700">
                          {simResult.routingDecision?.intent || 'INFORMASI'}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                        <span className="text-[10px] uppercase text-slate-500">4. Prioritas</span>
                        <p className="text-xs font-bold text-amber-700">
                          {simResult.routingDecision?.prioritas || 'NORMAL'}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                        <span className="text-[10px] uppercase text-slate-500">5. Operator</span>
                        <p className="text-xs font-bold text-[#2E7D32]">
                          {simResult.routingDecision?.assignedOperatorId || 'OP-SEK-01'}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                        <span className="text-[10px] uppercase text-slate-500">6. SLA Waktu</span>
                        <p className="text-xs font-bold text-rose-700">
                          {simResult.routingDecision?.slaDuration || '15 Menit'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* AI RESPONSE BOX */}
                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <span className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                        <span>Draf Jawaban Resmi Warga (</span>
                        <Image src="/puri.png" alt="PURI" width={14} height={14} className="w-3.5 h-3.5 rounded-full object-contain inline-block" />
                        <span>PURI)</span>
                      </span>
                      <span className="text-xs text-slate-500">
                        {simResult.routingDecision?.draftResponse?.knowledgeBaseSource || 'Knowledge Base PUPR Garut'}
                      </span>
                    </div>
                    <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed font-sans">
                      {simResult.text}
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: PENGATURAN SEMUA MODEL AI KOMPREHENSIF */}
        <TabsContent value="settings" className="space-y-6">
          <Card className="bg-white border-slate-200 shadow-xl">
            <CardHeader className="border-b border-slate-200 pb-4">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <CardTitle className="text-xl font-bold text-slate-900 flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-[#0F4C81]" />
                    Pengaturan Terpusat Model Semua AI (PURI 2026)
                  </CardTitle>
                  <CardDescription className="text-slate-500 mt-1">
                    Konfigurasi model AI, status aktif, dan temperatur di bawah ini terintegrasi 100% secara real-time ke dalam PURI Multi-Model Orchestrator dan WhatsApp Bot.
                  </CardDescription>
                </div>
                <Button
                  onClick={handleSaveAllSettings}
                  disabled={isSavingSettings}
                  className="bg-blue-600 hover:bg-blue-500 text-white font-medium shadow-lg px-6"
                >
                  {isSavingSettings ? (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                      Simpan Pengaturan Model AI
                    </>
                  )}
                </Button>
              </div>

              {settingsSuccessMsg && (
                <div className="mt-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[#2E7D32] text-sm flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#2E7D32] shrink-0" />
                  {settingsSuccessMsg}
                </div>
              )}
            </CardHeader>
            <CardContent className="pt-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {/* GEMINI CARD */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 hover:border-blue-500/30 transition-all">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Cpu className="h-5 w-5 text-[#0F4C81]" />
                      <span className="font-bold text-slate-900 text-base">Google Gemini AI</span>
                    </div>
                    <label className="inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={aiSettings.GEMINI?.isActive ?? true}
                        onChange={(e) => handleSettingChange('GEMINI', 'isActive', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600 relative"></div>
                    </label>
                  </div>
                  <p className="text-xs text-slate-500">
                    Spesialis membaca PDF besar, Vision RAG, dan konteks dokumen PUPR.
                  </p>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-700">Model Gemini (Active):</label>
                    <select
                      value={aiSettings.GEMINI?.model || 'gemini-3.6-flash'}
                      onChange={(e) => handleSettingChange('GEMINI', 'model', e.target.value)}
                      className="w-full bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                    >
                      <option value="gemini-3.6-flash">gemini-3.6-flash (Recommended Utama)</option>
                      <option value="gemini-3.5-flash">gemini-3.5-flash (Stabil & Cepat)</option>
                      <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Hemat Token)</option>
                      <option value="gemini-flash-latest">gemini-flash-latest (Auto Latest)</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs text-slate-700">
                      <span>Temperature (Kreativitas)</span>
                      <span className="font-mono text-[#0F4C81]">{aiSettings.GEMINI?.temperature ?? 0.5}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.1"
                      value={aiSettings.GEMINI?.temperature ?? 0.5}
                      onChange={(e) => handleSettingChange('GEMINI', 'temperature', parseFloat(e.target.value))}
                      className="w-full accent-blue-500"
                    />
                  </div>
                </div>

                {/* NVIDIA NIM CARD */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 hover:border-emerald-500/30 transition-all">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-5 w-5 text-[#2E7D32]" />
                      <span className="font-bold text-slate-900 text-base">NVIDIA NIM AI Cloud</span>
                    </div>
                    <label className="inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={aiSettings.NVIDIA?.isActive ?? true}
                        onChange={(e) => handleSettingChange('NVIDIA', 'isActive', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600 relative"></div>
                    </label>
                  </div>
                  <p className="text-xs text-slate-500">
                    Inference NVIDIA NIM AI Cloud untuk pelayanan warga, penalaran regulasi, &amp; analisis teknis.
                  </p>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-700">Model NVIDIA NIM (Active):</label>
                    <select
                      value={aiSettings.NVIDIA?.model || 'nvidia/nemotron-3.5-super-vl-120b-a12b'}
                      onChange={(e) => handleSettingChange('NVIDIA', 'model', e.target.value)}
                      className="w-full bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-emerald-500"
                    >
                      <option value="nvidia/nemotron-3.5-super-vl-120b-a12b">nvidia/nemotron-3.5-super-vl-120b-a12b (Rekomendasi Utama)</option>
                      <option value="nvidia/nemotron-3.5-lightning-30b-a3b">nvidia/nemotron-3.5-lightning-30b-a3b (Cepat & Ringan)</option>
                      <option value="nvidia/nemotron-3.5-bolt-e4b">nvidia/nemotron-3.5-bolt-e4b (Ultra Fast)</option>
                      <option value="nvidia/nemotron-3-nano-omni-30b-a3b-reasoning">nvidia/nemotron-3-nano-omni-30b-a3b-reasoning (Reasoning)</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs text-slate-700">
                      <span>Temperature (Kreativitas)</span>
                      <span className="font-mono text-[#2E7D32]">{aiSettings.NVIDIA?.temperature ?? 0.5}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.1"
                      value={aiSettings.NVIDIA?.temperature ?? 0.5}
                      onChange={(e) => handleSettingChange('NVIDIA', 'temperature', parseFloat(e.target.value))}
                      className="w-full accent-emerald-500"
                    />
                  </div>
                </div>

                {/* KIMI CARD */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 hover:border-purple-500/30 transition-all">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Code2 className="h-5 w-5 text-purple-700" />
                      <span className="font-bold text-slate-900 text-base">Kimi AI Global (Moonshot)</span>
                    </div>
                    <label className="inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={aiSettings.KIMI?.isActive ?? true}
                        onChange={(e) => handleSettingChange('KIMI', 'isActive', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600 relative"></div>
                    </label>
                  </div>
                  <p className="text-xs text-slate-500">
                    Spesialis penalaran panjang, kapasitas token besar, dan analisis teknis PUPR.
                  </p>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-700">Model Kimi (Active):</label>
                    <select
                      value={aiSettings.KIMI?.model || 'kimi-k2.6'}
                      onChange={(e) => handleSettingChange('KIMI', 'model', e.target.value)}
                      className="w-full bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-purple-500"
                    >
                      <option value="kimi-k2.6">kimi-k2.6 (Flagship General & Technical)</option>
                      <option value="kimi-k3">kimi-k3 (Extended Reasoning)</option>
                      <option value="kimi-k3.1-pro">kimi-k3.1-pro (High Precision)</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs text-slate-700">
                      <span>Temperature (Kreativitas)</span>
                      <span className="font-mono text-purple-700">{aiSettings.KIMI?.temperature ?? 0.6}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.1"
                      value={aiSettings.KIMI?.temperature ?? 0.6}
                      onChange={(e) => handleSettingChange('KIMI', 'temperature', parseFloat(e.target.value))}
                      className="w-full accent-purple-500"
                    />
                  </div>
                </div>

                {/* LOCAL AI CARD */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 hover:border-teal-500/30 transition-all">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Server className="h-5 w-5 text-teal-700" />
                      <span className="font-bold text-slate-900 text-base">Local AI (Ollama)</span>
                    </div>
                    <label className="inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={aiSettings.LOCAL?.isActive ?? true}
                        onChange={(e) => handleSettingChange('LOCAL', 'isActive', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-teal-600 relative"></div>
                    </label>
                  </div>
                  <p className="text-xs text-slate-500">
                    Ultimate Zero-Cloud Fallback Engine (100% Offline Tanpa Biaya Cloud).
                  </p>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-700">Model Lokal Open-Weight:</label>
                    <select
                      value={aiSettings.LOCAL?.model || 'qwen2.5:7b'}
                      onChange={(e) => handleSettingChange('LOCAL', 'model', e.target.value)}
                      className="w-full bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-teal-500"
                    >
                      <option value="qwen2.5:7b">Qwen 2.5 7B (Rekomendasi Bahasa Indonesia)</option>
                      <option value="gemma2:9b">Google Gemma 2 9B (Multimodal & Ringan)</option>
                      <option value="llama3:8b">Meta Llama 3 8B (General Knowledge)</option>
                      <option value="deepseek-r1:7b">DeepSeek R1 7B Local (Offline Reasoning)</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs text-slate-700">
                      <span>Temperature (Kreativitas)</span>
                      <span className="font-mono text-teal-700">{aiSettings.LOCAL?.temperature ?? 0.5}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.1"
                      value={aiSettings.LOCAL?.temperature ?? 0.5}
                      onChange={(e) => handleSettingChange('LOCAL', 'temperature', parseFloat(e.target.value))}
                      className="w-full accent-teal-500"
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: WHATSAPP BOT AI & MENU INTEGRATION */}
        <TabsContent value="bot" className="space-y-6">
          <Card className="bg-white border-slate-200 shadow-xl">
            <CardHeader>
              <CardTitle className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <Bot className="h-6 w-6 text-[#2E7D32]" />
                Integrasi & Pengaturan Bot AI WhatsApp PURI
              </CardTitle>
              <CardDescription className="text-slate-500">
                Kelola status aktif, sistem prompt (guardrails), menu interaktif, kata kunci otomatis, dan mesin AI Orchestrator untuk layanan chat WhatsApp warga 24/7.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <WhatsAppBotSettingsModal />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
