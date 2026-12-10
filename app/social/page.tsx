'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { SocialKPI } from '@/components/social/SocialKPI';
import { UnifiedInbox } from '@/components/social/UnifiedInbox';
import { ConversationView } from '@/components/social/ConversationView';
import { AIAssistant } from '@/components/social/AIAssistant';
import { SocialAnalytics } from '@/components/social/SocialAnalytics';
import { SocialListeningFeed } from '@/components/social/SocialListeningFeed';
import {
  ShieldCheck,
  Radio,
  Video,
  Share2,
  FileText,
  BookOpen,
  TrendingUp,
  Inbox,
  BarChart3,
} from 'lucide-react';
import { ExecutiveBriefingModal } from '@/components/social/ExecutiveBriefingModal';
import { RAGSearchModal } from '@/components/social/RAGSearchModal';
import { TrendForecastModal } from '@/components/social/TrendForecastModal';
import { NativeGatewayModal } from '@/components/social/NativeGatewayModal';
import { cn } from '@/lib/utils';

type SocialTab = 'inbox' | 'monitoring';

export default function SocialMediaCommandCenter() {
  const [selectedMessage, setSelectedMessage] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<SocialTab>('inbox');
  const [isBriefingOpen, setIsBriefingOpen] = useState(false);
  const [isRagOpen, setIsRagOpen] = useState(false);
  const [isTrendOpen, setIsTrendOpen] = useState(false);
  const [isNativeOpen, setIsNativeOpen] = useState(false);

  return (
    <div className="flex flex-col space-y-5 pb-10 max-w-[1440px] mx-auto">
      {/* Compact Status Strip */}
      <div className="bg-white border border-slate-200 border-l-4 border-l-rose-600 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#2E7D32] text-[10px] font-bold">
            <Radio className="w-3 h-3" /> PSIC LIVE
          </span>
          <span className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold uppercase">
            Darurat SLA 2 Jam
          </span>
          <span className="text-xs font-semibold text-slate-800">
            Pantauan Jembatan Penghubung Cikajang (Bidang SDA &amp; Bina Marga)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsBriefingOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Laporan Darurat</span>
          </button>
          <Link
            href="/whatsapp"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold transition-colors"
          >
            <Share2 className="w-3.5 h-3.5 text-[#2E7D32]" />
            <span>WA Center</span>
          </Link>
          <Link
            href="/puri-meet"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F4C81] hover:bg-[#0B3A63] text-white text-xs font-semibold transition-colors"
          >
            <Video className="w-3.5 h-3.5" />
            <span>PURI Meet</span>
          </Link>
        </div>
      </div>

      {/* Focused Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2 tracking-tight">
            <span>Social Intelligence Center</span>
            <span className="text-[10px] bg-blue-50 text-[#0F4C81] border border-blue-200 px-2 py-0.5 rounded-full font-mono">
              Omnichannel
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Pusat interaksi media sosial &amp; pemantauan sentimen publik Dinas PUPR Kabupaten Garut
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsNativeOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#2E7D32] text-xs font-semibold border border-emerald-200 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Gateway Status</span>
          </button>
          <button
            onClick={() => setIsRagOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#0F4C81]" />
            <span>SOP RAG Search</span>
          </button>
          <button
            onClick={() => setIsTrendOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3A63] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <TrendingUp className="w-3.5 h-3.5 text-[#F4B400]" />
            <span>Trend Forecast</span>
          </button>
        </div>
      </div>

      {/* Focused Sub-Tabs (Mengurangi kepadatan 1 layar) */}
      <div className="flex items-center gap-4 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('inbox')}
          className={cn(
            'inline-flex items-center gap-2 pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer -mb-px',
            activeTab === 'inbox'
              ? 'border-[#0F4C81] text-[#0F4C81]'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          )}
        >
          <Inbox className="w-3.5 h-3.5" />
          <span>Kotak Masuk &amp; Asisten AI</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('monitoring')}
          className={cn(
            'inline-flex items-center gap-2 pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer -mb-px',
            activeTab === 'monitoring'
              ? 'border-[#0F4C81] text-[#0F4C81]'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          )}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>KPI Reputasi, Listening &amp; Analitik</span>
        </button>
      </div>

      {activeTab === 'inbox' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4">
            <UnifiedInbox onSelectMessage={setSelectedMessage} />
          </div>
          <div className="lg:col-span-5">
            <ConversationView message={selectedMessage} />
          </div>
          <div className="lg:col-span-3">
            <AIAssistant message={selectedMessage} />
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <SocialKPI />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8">
              <SocialListeningFeed />
            </div>
            <div className="lg:col-span-4">
              <SocialAnalytics />
            </div>
          </div>
        </div>
      )}

      <ExecutiveBriefingModal isOpen={isBriefingOpen} onClose={() => setIsBriefingOpen(false)} />
      <RAGSearchModal isOpen={isRagOpen} onClose={() => setIsRagOpen(false)} />
      <TrendForecastModal isOpen={isTrendOpen} onClose={() => setIsTrendOpen(false)} />
      <NativeGatewayModal isOpen={isNativeOpen} onClose={() => setIsNativeOpen(false)} />
    </div>
  );
}
