/* eslint-disable @next/next/no-img-element */
'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useWhatsApp } from '@/hooks/useWhatsApp';
import { WhatsAppQrModal } from './WhatsAppQrModal';
import { WhatsAppFrontLogin } from './WhatsAppFrontLogin';
import { WhatsAppRightQrPanel } from './WhatsAppRightQrPanel';
import { WhatsAppLogViewer } from './WhatsAppLogViewer';
import { PrivateMediaUrl } from './PrivateMediaUrl';
import { ForwardToBidangModal } from './ForwardToBidangModal';
import { BidangForwardingTab } from './integrasi/BidangForwardingTab';
import { WhatsAppBotSettingsModal } from './WhatsAppBotSettingsModal';
import { ChatFormattingToolbar } from '@/components/chat/ChatFormattingToolbar';
import type { BidangPUPR } from '@/domain/aiRouting';
import { Badge } from '@/components/ui/badge';
import { 
  QrCode, MessageSquare, Terminal, RefreshCw, Phone, CheckCircle, 
  Clock, Search, Filter, Send, Paperclip, Smile, Image as ImageIcon, 
  FileText, User, MapPin, Star, Bot, Sparkles, UserCheck, 
  ArrowUpRight, ArrowDownRight, MoreVertical, Bookmark, Share2, 
  Tag, Plus, ShieldCheck, X, Activity, Layers, CornerDownRight, Check, ChevronLeft,
  Download, Eye, ExternalLink, Film, Mic, Building2
} from 'lucide-react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'motion/react';
import { Area, AreaChart, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import {
  ENTRANCE_VARIANTS,
  TRANSITION_PRESETS,
  getMinimalVariants,
  resolveTransition,
} from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { AnimatedNumber } from '@/components/motion/AnimatedNumber';
import { StaggerGroup, StaggerItem, StatusIndicator } from '@/components/motion/MotionPrimitives';
import { MorphingPanel } from '@/components/ui/morphing-panel';
import { AnimatedDialog } from '@/components/ui/animated-dialog';

const BIDANG_PUPR_LIST = [
  { id: 'ALL', label: 'Semua Bidang', badge: '🏛️ Semua', color: 'bg-slate-500/20 text-slate-700 border-slate-500/30' },
  { id: 'BINA_MARGA', label: 'Bina Marga', badge: '🛣️ Bina Marga', color: 'bg-amber-500/20 text-amber-700 border-amber-500/30' },
  { id: 'SDA', label: 'SDA (Irigasi)', badge: '💧 SDA', color: 'bg-blue-500/20 text-[#0F4C81] border-blue-500/30' },
  { id: 'BANGUNAN_GEDUNG', label: 'Bangunan', badge: '🏢 Bangunan', color: 'bg-emerald-500/20 text-[#2E7D32] border-emerald-500/30' },
  { id: 'PENATAAN_RUANG', label: 'Penataan Ruang', badge: '🗺️ Penataan Ruang', color: 'bg-purple-500/20 text-purple-700 border-purple-500/30' },
  { id: 'AMPL', label: 'AMPL (SPAM)', badge: '🚰 AMPL', color: 'bg-cyan-500/20 text-sky-700 border-cyan-500/30' },
  { id: 'JASA_KONSTRUKSI', label: 'Jasa Konstruksi', badge: '🏗️ Jasa Konstruksi', color: 'bg-indigo-500/20 text-[#0F4C81] border-indigo-500/30' },
  { id: 'SEKRETARIAT', label: 'Sekretariat', badge: '📋 Sekretariat', color: 'bg-slate-500/20 text-slate-700 border-slate-500/30' },
];

const PURI_SMART_LABELS = [
  { name: 'PBG', color: 'bg-emerald-500', badgeColor: 'bg-emerald-500/20 text-[#2E7D32] border-emerald-500/40', bidang: 'Bangunan' },
  { name: 'SLF', color: 'bg-blue-500', badgeColor: 'bg-blue-500/20 text-[#0F4C81] border-blue-500/40', bidang: 'Bangunan' },
  { name: 'KRK', color: 'bg-amber-500', badgeColor: 'bg-amber-500/20 text-amber-700 border-amber-500/40', bidang: 'Penataan Ruang' },
  { name: 'PKKPR', color: 'bg-purple-500', badgeColor: 'bg-purple-500/20 text-purple-700 border-purple-500/40', bidang: 'Penataan Ruang' },
  { name: 'Siteplan', color: 'bg-violet-500', badgeColor: 'bg-violet-500/20 text-violet-300 border-violet-500/40', bidang: 'Penataan Ruang' },
  { name: 'Jalan', color: 'bg-amber-500', badgeColor: 'bg-amber-500/20 text-amber-700 border-amber-500/40', bidang: 'Bina Marga' },
  { name: 'Jembatan', color: 'bg-orange-500', badgeColor: 'bg-orange-500/20 text-orange-700 border-orange-500/40', bidang: 'Bina Marga' },
  { name: 'Drainase', color: 'bg-cyan-500', badgeColor: 'bg-cyan-500/20 text-sky-700 border-cyan-500/40', bidang: 'SDA' },
  { name: 'Irigasi', color: 'bg-sky-500', badgeColor: 'bg-sky-500/20 text-sky-700 border-sky-500/40', bidang: 'SDA' },
  { name: 'SPAM', color: 'bg-teal-500', badgeColor: 'bg-teal-500/20 text-teal-700 border-teal-500/40', bidang: 'AMPL' },
  { name: 'Sanitasi', color: 'bg-cyan-600', badgeColor: 'bg-cyan-600/20 text-sky-700 border-cyan-600/40', bidang: 'AMPL' },
  { name: 'Jasa Konstruksi', color: 'bg-indigo-500', badgeColor: 'bg-indigo-500/20 text-[#0F4C81] border-indigo-500/40', bidang: 'Jasa Konstruksi' },
  { name: 'Administrasi', color: 'bg-slate-400', badgeColor: 'bg-slate-400/20 text-slate-700 border-slate-400/40', bidang: 'Sekretariat' },
  { name: 'Pengaduan', color: 'bg-rose-500', badgeColor: 'bg-rose-500/20 text-rose-700 border-rose-500/40', bidang: 'Umum' },
  { name: 'Informasi', color: 'bg-slate-400', badgeColor: 'bg-slate-400/20 text-slate-700 border-slate-400/40', bidang: 'Umum' },
  { name: 'Kritis', color: 'bg-rose-600', badgeColor: 'bg-rose-600/20 text-rose-700 border-rose-600/40', bidang: 'Darurat' },
];

interface QuickResponseTemplate {
  id: string;
  title: string;
  badge: string;
  color: string;
  text: string;
}

const PUPR_QUICK_RESPONSES: QuickResponseTemplate[] = [
  {
    id: 'salam',
    title: 'Salam & Perkenalan',
    badge: 'Salam',
    color: 'bg-emerald-500/20 text-[#2E7D32] border-emerald-500/30',
    text: `Halo Selamat Siang 🙏,\nPerkenalkan saya Petugas Layanan Dinas Pekerjaan Umum dan Penataan Ruang (PUPR) Kabupaten Garut. Ada yang dapat kami bantu terkait permohonan PBG/SLF, Tata Ruang, atau pelaporan infrastruktur?`
  },
  {
    id: 'syarat-pbg',
    title: 'Persyaratan PBG (SIMBG)',
    badge: 'PBG',
    color: 'bg-blue-500/20 text-[#0F4C81] border-blue-500/30',
    text: `🏢 *Persyaratan Persetujuan Bangunan Gedung (PBG)*:\n\n1. Dokumen Identitas (KTP & NPWP Pemohon)\n2. Bukti Kepemilikan Tanah (SHM / HGB / Akta Jual Beli)\n3. Kesesuaian Tata Ruang (KRK / PKKPR)\n4. Dokumen Rencana Teknis (Gambar Arsitektur, Struktur, & Utiliti buatan perencana berlisensi)\n\n📌 Pendaftaran dilakukan secara online melalui portal resmi: https://simbg.pu.go.id`
  },
  {
    id: 'syarat-slf',
    title: 'Persyaratan SLF',
    badge: 'SLF',
    color: 'bg-cyan-500/20 text-sky-700 border-cyan-500/30',
    text: `🏢 *Persyaratan Sertifikat Laik Fungsi (SLF)*:\n\n1. KTP & NPWP Pemohon\n2. Dokumen PBG / IMB terdahulu\n3. Laporan Pengkajian Teknis Bangunan Eksisting (oleh Pengkaji Teknis bersertifikat)\n4. As-Built Drawings & Bukti Pemeliharaan\n\n📌 Diajukan via portal resmi SIMBG: https://simbg.pu.go.id`
  },
  {
    id: 'syarat-krk',
    title: 'Persyaratan KRK / PKKPR',
    badge: 'KRK',
    color: 'bg-amber-500/20 text-amber-700 border-amber-500/30',
    text: `🗺️ *Persyaratan Keterangan Rencana Kabupaten (KRK) / PKKPR*:\n\n1. Surat Permohonan Resmi\n2. Fotokopi KTP & NPWP\n3. Fotokopi Bukti Kepemilikan Tanah (SHM/HGB) beserta koordinat bidang tanah (Polygon / SHP)\n4. Bukti bayar PBB tahun berjalan\n\n📌 Silakan berkonsultasi langsung dengan Bidang Penataan Ruang Dinas PUPR Garut atau melalui Mal Pelayanan Publik (MPP) Garut.`
  },
  {
    id: 'alamat-jam',
    title: 'Alamat & Jam Kerja',
    badge: 'Info Kantor',
    color: 'bg-purple-500/20 text-purple-700 border-purple-500/30',
    text: `🏛️ *Kantor Dinas PUPR Kabupaten Garut*\n\n• *Alamat:* Jl. Prof. KH. Cecep Syarifudin No. 117, Sukagalih, Kec. Tarogong Kidul, Kabupaten Garut, Jawa Barat 44151\n• *Jam Kerja:* Senin - Jumat (08:00 - 15:30 WIB)\n• *Website:* https://pupr.garutkab.go.id\n\nSilakan datang pada jam operasional kerja untuk konsultasi tatap muka.`
  },
  {
    id: 'laporan-trc',
    title: 'Konfirmasi Laporan TRC (Jalan/SDA)',
    badge: 'TRC Darurat',
    color: 'bg-rose-500/20 text-rose-700 border-rose-500/30',
    text: `🚨 *Laporan Pengaduan Diterima*\n\nTerima kasih atas laporan Anda. Tim Unit Reaksi Cepat (URC) Dinas PUPR Kabupaten Garut telah menerima detail lokasi kejadian dan sedang melakukan penjadwalan survei lapangan.\n\nKami akan menginformasikan perkembangan penanganan melalui obrolan ini.`
  },
  {
    id: 'panduan-status',
    title: 'Panduan Cek Status Tiket',
    badge: 'Cek Status',
    color: 'bg-teal-500/20 text-teal-700 border-teal-500/30',
    text: `🔍 *Cara Pengecekan Status Permohonan / Tiket*\n\nAnda dapat mengecek progres permohonan kapan saja dengan mengetik:\n*CEK STATUS [Nomor Registrasi]*\n\nContoh:\n• *CEK STATUS PBG-2026-00123*\n• *CEK STATUS PURI-882190*\n\nSistem AI PURI akan otomatis menampilkan progres dokumen Anda secara real-time.`
  },
  {
    id: 'penutupan-tiket',
    title: 'Penutupan Tiket & Terima Kasih',
    badge: 'Selesai',
    color: 'bg-slate-400/20 text-slate-700 border-slate-400/30',
    text: `🙏 *Sesi Layanan Selesai*\n\nTerima kasih telah menghubungi layanan Dinas PUPR Kabupaten Garut. Semoga informasi yang kami berikan bermanfaat.\n\nApabila ada kendala atau pertanyaan lain di kemudian hari, jangan ragu untuk menghubungi kami kembali. Selamat beraktivitas!`
  }
];

export function WhatsAppDashboard() {
  const router = useRouter();
  const { isMinimal } = useMotionPreferences();
  const alertVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.fadeUp)
    : ENTRANCE_VARIANTS.fadeUp;
  const bubbleVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.messageBubble)
    : ENTRANCE_VARIANTS.messageBubble;
  const dropdownVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.fadeUp)
    : ENTRANCE_VARIANTS.fadeUp;
  const { 
    connectionStatus, 
    conversations, 
    activeConversationId, 
    setActiveConversationId,
    operators,
    logs,
    sendMessage,
    sendMedia,
    addInternalNote,
    applyAiSuggestedReply,
    refreshConnection,
    setShowQrModal,
    connect,
    pairingMode,
    setPairingMode,
    regenerateBaileysQr,
    confirmAuthentication,
    disconnect,
    updateConversationStatus,
    startNewConversation,
    error: whatsappError,
  } = useWhatsApp();

  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [newChatPhone, setNewChatPhone] = useState('');
  const [newChatName, setNewChatName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | 'pending' | 'ai' | 'operator' | 'resolved'>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [filterBidang, setFilterBidang] = useState<string>('ALL');
  const [replyMode, setReplyMode] = useState<'reply' | 'internal_note'>('reply');
  const [messageText, setMessageText] = useState('');
  const [internalNoteText, setInternalNoteText] = useState('');
  const [dateFilter, setDateFilter] = useState('Hari Ini');
  const [mobileTab, setMobileTab] = useState<'list' | 'chat' | 'info'>('chat');
  const [rightPanelTab, setRightPanelTab] = useState<'info' | 'qr' | 'logs'>('info');
  const [dashboardView, setDashboardView] = useState<'chats' | 'bidang_forwarding' | 'bot_settings' | 'logs'>('chats');
  const [showQuickTemplates, setShowQuickTemplates] = useState(false);
  const [showForwardModal, setShowForwardModal] = useState(false);

  const activeConversation = conversations.find((c) => c.id === activeConversationId) || conversations[0];


  // Filtering conversations using PURI 6-Tier rules (Bidang, Smart Labels, Status)
  const filteredConversations = conversations.filter((conv) => {
    const matchesQuery = 
      conv.contactName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      conv.contactNumber.includes(searchQuery) ||
      conv.lastMessage.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesFilter = 
      filterCategory === 'all' ? true :
      filterCategory === 'pending' ? conv.status === 'pending' :
      filterCategory === 'ai' ? conv.status === 'bot_handling' :
      filterCategory === 'operator' ? conv.status === 'active' :
      conv.status === 'resolved';

    const matchesTag = selectedTag ? 
      conv.category === selectedTag || 
      conv.tags?.includes(selectedTag) || 
      conv.smartLabels?.includes(selectedTag) : true;

    const matchesBidang = filterBidang === 'ALL' ? true :
      Array.isArray(conv.bidang) 
        ? conv.bidang.includes(filterBidang) 
        : conv.bidang === filterBidang;

    return matchesQuery && matchesFilter && matchesTag && matchesBidang;
  });

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim() || !activeConversation) return;
    sendMessage(activeConversation.id, messageText, 'operator');
    setMessageText('');
  };

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const replyTextareaRef = React.useRef<HTMLTextAreaElement>(null);
  const [isUploading, setIsUploading] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeConversation) return;
    try {
      setIsUploading(true);
      await sendMedia(activeConversation.id, file, `File: ${file.name}`);
    } catch (error) {
      console.error('Failed to upload', error);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveInternalNote = () => {
    if (!internalNoteText.trim() || !activeConversation) return;
    addInternalNote(activeConversation.id, internalNoteText);
    setInternalNoteText('');
  };

  // Analytics Donut Chart Data
  const donutData = [
    { name: 'AI', value: 108, color: '#2E7D32' },
    { name: 'Operator', value: 34, color: '#0F4C81' },
    { name: 'Belum Dibalas', value: 14, color: '#F6B100' },
  ];

  // Real Analytics Data based on `conversations`
  const totalChatCount = conversations.length;
  const pendingCount = conversations.filter(c => c.status === 'pending').length;
  const aiCount = conversations.filter(c => c.status === 'bot_handling').length;
  const operatorCount = conversations.filter(c => c.status === 'active' || c.status === 'resolved').length;
  
  // Keep sparkline visual mock data for now, but update the big numbers
  const totalChatSpark = [110, 115, 118, 122, 126, 124, 126.5];
  const pendingSpark = [90, 88, 85, 82, 80, 79, 78];
  const aiSpark = [650, 700, 740, 780, 810, 830, 856];
  const operatorSpark = [290, 295, 305, 312, 320, 328, 331];
  const responseTimeSpark = [3.5, 3.2, 3.0, 2.8, 2.6, 2.5, 2.34];

  // Render Front QR Gateway when not logged in / not connected
  if (connectionStatus?.status !== 'connected') {
    return (
      <div className="space-y-5 pb-8">
        <WhatsAppFrontLogin 
          connectionStatus={connectionStatus}
          pairingMode={pairingMode}
          setPairingMode={setPairingMode}
          regenerateBaileysQr={regenerateBaileysQr}
          confirmAuthentication={confirmAuthentication}
          connect={connect}
          refreshConnection={refreshConnection}
          logs={logs}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-8">
      <AnimatePresence>
        {whatsappError && (
          <motion.div
            key={whatsappError}
            variants={alertVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="rounded-xl border border-rose-500/40 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 flex items-center justify-between gap-3"
          >
            <span>⚠️ {whatsappError}</span>
          </motion.div>
        )}
      </AnimatePresence>
      {/* ------------------------------------------------------------- */}
      {/* 1. SLEEK SMART FRONT OFFICE HEADER BAR                         */}
      {/* ------------------------------------------------------------- */}
      <div className="glass-card rounded-2xl border border-slate-200 p-4 shadow-xl bg-white border-t-4 border-t-[#0F4C81] flex flex-col xl:flex-row items-start xl:items-center justify-between gap-3.5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500/20 to-blue-500/20 border border-emerald-500/30 flex items-center justify-center shrink-0 shadow-inner p-1.5 overflow-hidden">
            <img src="/favicon.ico" alt="PURI" className="w-full h-full object-contain" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-extrabold text-slate-900 tracking-tight">
                Smart Front Office — WhatsApp Center PUPR Garut
              </h1>
              <StatusIndicator statusKey="wa-online">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-[#2E7D32] border border-emerald-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  24/7 ONLINE
                </span>
              </StatusIndicator>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/20 text-[#0F4C81] border border-blue-500/30">
                ⚡ 6-Tier AI Routing
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Pusat pelayanan obrolan publik & aduan infrastruktur terintegrasi PURI Multi-Model AI Orchestrator.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {/* Server Connection Pill */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="text-slate-700 font-mono text-[11px]">
              {connectionStatus?.phoneNumber || '+62 812-3456-7890'}
            </span>
            <button
              onClick={() => {
                setShowQrModal(true);
                connect('qr');
                setRightPanelTab('qr');
                setMobileTab('info');
              }}
              className="text-[10px] text-[#2E7D32] font-bold hover:underline ml-1"
            >
              [QR]
            </button>
          </div>

          {/* Refresh Button */}
          <button
            onClick={refreshConnection}
            className="p-2 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
            title="Refresh Status Server"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {/* WhatsApp Integrations Settings Button */}
          <button
            onClick={() => router.push('/whatsapp/integrasi')}
            className="px-3.5 py-2 rounded-lg text-xs font-bold bg-[#0F4C81] hover:bg-[#0B3A63] text-white transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Buka Pengaturan Integrasi & Gateway WhatsApp Center"
          >
            <Share2 className="w-3.5 h-3.5 text-[#F4B400]" />
            <span>Integrasi Eksternal</span>
            <ExternalLink className="w-3.5 h-3.5 text-blue-100" />
          </button>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 2. CLEAN MINIMAL 4-CARD STATUS BAR (BERSIH & ELEGAN)           */}
      {/* ------------------------------------------------------------- */}
      <StaggerGroup className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StaggerItem>
          <div className="glass-card glass-card-interactive p-4 border border-slate-200 flex items-center justify-between h-full">
            <div>
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">TOTAL ANTREAN CHAT</div>
              <div className="text-xl font-extrabold text-slate-900 font-mono mt-0.5 tabular-nums">
                <AnimatedNumber value={totalChatCount} />
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#0F4C81] border border-blue-200 flex items-center justify-center">
              <MessageSquare className="w-4 h-4" />
            </div>
          </div>
        </StaggerItem>

        <StaggerItem>
          <div className="glass-card glass-card-interactive p-4 border border-slate-200 flex items-center justify-between h-full">
            <div>
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">DIJAWAB OTOMATIS AI PURI</div>
              <div className="text-xl font-extrabold text-[#2E7D32] font-mono mt-0.5 tabular-nums">
                <AnimatedNumber value={aiCount} />
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-[#2E7D32] border border-emerald-200 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
        </StaggerItem>

        <StaggerItem>
          <div className="glass-card glass-card-interactive p-4 border border-slate-200 flex items-center justify-between h-full">
            <div>
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">DITANGANI OPERATOR</div>
              <div className="text-xl font-extrabold text-sky-700 font-mono mt-0.5 tabular-nums">
                <AnimatedNumber value={operatorCount} />
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
        </StaggerItem>

        <StaggerItem>
          <div className="glass-card glass-card-interactive p-4 border border-slate-200 flex items-center justify-between h-full">
            <div>
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">RATA-RATA RESPON SLA</div>
              <div className="text-xl font-extrabold text-[#0F4C81] font-mono mt-0.5">2m 34s</div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
        </StaggerItem>
      </StaggerGroup>

      {/* ------------------------------------------------------------- */}
      {/* 3. SLEEK SEGMENTED VIEW SWITCHER                               */}
      {/* ------------------------------------------------------------- */}
      <div className="flex items-center justify-between bg-white border border-slate-200 p-1.5 rounded-xl text-xs shadow-2xs overflow-x-auto">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setDashboardView('chats')}
            className={`relative py-1.5 px-3.5 rounded-lg font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              dashboardView === 'chats'
                ? 'text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            {dashboardView === 'chats' && (
              <motion.span
                layoutId={isMinimal ? undefined : 'wa-dashboard-view-pill'}
                transition={resolveTransition(TRANSITION_PRESETS.morph, isMinimal)}
                className="absolute inset-0 rounded-lg bg-[#0F4C81]"
              />
            )}
            <MessageSquare className="relative z-10 w-3.5 h-3.5" />
            <span className="relative z-10">Ruang Percakapan</span>
            <span className={`relative z-10 px-1.5 py-0.2 text-[10px] rounded font-mono font-bold ${
              dashboardView === 'chats' ? 'bg-white/20 text-white' : 'bg-emerald-50 text-[#2E7D32]'
            }`}>
              {filteredConversations.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDashboardView('bidang_forwarding')}
            className={`relative py-1.5 px-3.5 rounded-lg font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              dashboardView === 'bidang_forwarding'
                ? 'text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            {dashboardView === 'bidang_forwarding' && (
              <motion.span
                layoutId={isMinimal ? undefined : 'wa-dashboard-view-pill'}
                transition={resolveTransition(TRANSITION_PRESETS.morph, isMinimal)}
                className="absolute inset-0 rounded-lg bg-[#0F4C81]"
              />
            )}
            <Building2 className="relative z-10 w-3.5 h-3.5" />
            <span className="relative z-10">Nomor WA 7 Bidang &amp; Disposisi</span>
            <span className={`relative z-10 px-1.5 py-0.2 text-[10px] rounded font-mono font-bold ${
              dashboardView === 'bidang_forwarding' ? 'bg-white/20 text-white' : 'bg-blue-50 text-[#0F4C81]'
            }`}>
              7 Bidang
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDashboardView('bot_settings')}
            className={`relative py-1.5 px-3.5 rounded-lg font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              dashboardView === 'bot_settings'
                ? 'text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            {dashboardView === 'bot_settings' && (
              <motion.span
                layoutId={isMinimal ? undefined : 'wa-dashboard-view-pill'}
                transition={resolveTransition(TRANSITION_PRESETS.morph, isMinimal)}
                className="absolute inset-0 rounded-lg bg-[#2E7D32]"
              />
            )}
            <Bot className="relative z-10 w-3.5 h-3.5" />
            <span className="relative z-10">Pengaturan Bot PURI</span>
          </button>

          <button
            type="button"
            onClick={() => setDashboardView('logs')}
            className={`relative py-1.5 px-3.5 rounded-lg font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              dashboardView === 'logs'
                ? 'text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            {dashboardView === 'logs' && (
              <motion.span
                layoutId={isMinimal ? undefined : 'wa-dashboard-view-pill'}
                transition={resolveTransition(TRANSITION_PRESETS.morph, isMinimal)}
                className="absolute inset-0 rounded-lg bg-[#0F4C81]"
              />
            )}
            <Terminal className="relative z-10 w-3.5 h-3.5" />
            <span className="relative z-10">Terminal Log</span>
            <span className="relative z-10 w-2 h-2 rounded-full bg-emerald-400" />
          </button>
        </div>

        <div className="hidden lg:flex items-center gap-2 text-[11px] text-slate-500 px-3 font-mono">
          <Activity className="w-3.5 h-3.5 text-[#2E7D32]" />
          <span>Baileys MD: <strong>v6.7.8</strong></span>
        </div>
      </div>

      <MorphingPanel activeKey={dashboardView} variant="fadeOnly">
      {dashboardView === 'bidang_forwarding' ? (
        /* Tab Nomor WA 7 Bidang */
        <div className="space-y-4">
          <BidangForwardingTab />
        </div>
      ) : dashboardView === 'bot_settings' ? (
        /* Tab Pengaturan Bot PURI */
        <div className="space-y-4">
          <WhatsAppBotSettingsModal onBack={() => setDashboardView('chats')} />
        </div>
      ) : dashboardView === 'logs' ? (
        /* Full-width Log Viewer View */
        <div>
          <WhatsAppLogViewer />
        </div>
      ) : (
        /* 3-Column Command Center Chat View */
        <div>
          {/* Mobile Screen Segmented Navigation (xl:hidden) */}
          <div className="xl:hidden flex items-center justify-between bg-slate-50 border border-slate-200 p-1 rounded-xl text-xs shadow-md mb-3">
            <button
              onClick={() => setMobileTab('list')}
              className={`flex-1 py-2 px-2 rounded-lg font-bold flex items-center justify-center gap-1.5 transition-all text-xs ${
                mobileTab === 'list'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Daftar Chat</span>
              <span className="text-[10px] bg-white/20 px-1.5 py-0.2 rounded-full font-mono">{filteredConversations.length}</span>
            </button>

            <button
              onClick={() => setMobileTab('chat')}
              className={`flex-1 py-2 px-2 rounded-lg font-bold flex items-center justify-center gap-1.5 transition-all text-xs ${
                mobileTab === 'chat'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>Ruang Chat</span>
            </button>

            <button
              onClick={() => setMobileTab('info')}
              className={`flex-1 py-2 px-2 rounded-lg font-bold flex items-center justify-center gap-1.5 transition-all text-xs ${
                mobileTab === 'info'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Info & AI</span>
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">

        {/* =========================================================== */}
        {/* COLUMN 1: CONVERSATION LIST (3 Cols)                       */}
        {/* =========================================================== */}
        <div className={`xl:col-span-3 glass-card rounded-2xl border border-slate-200 overflow-hidden shadow-card flex-col h-[720px] ${mobileTab === 'list' ? 'flex' : 'hidden xl:flex'}`}>
          {/* List Header */}
          <div className="p-3.5 border-b border-slate-200 bg-slate-50 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-[#2E7D32]" />
                DAFTAR PERCAKAPAN
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewChatModal(true)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition-all flex items-center gap-1.5 cursor-pointer shadow-md shadow-emerald-950/40 border border-emerald-400/30 active:scale-95"
                  title="Mulai Kirim Pesan ke Nomor Baru"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[3]" />
                  <span>+ Chat Baru</span>
                </button>
                <span className="text-[10px] bg-emerald-500/10 text-[#2E7D32] px-2 py-0.5 rounded-full border border-emerald-500/20 font-mono font-bold">
                  {conversations.length}
                </span>
              </div>
            </div>

            {/* Search Box */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
                placeholder="Cari kontak atau pesan..."
                className="w-full bg-white border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            {/* Status Filter Tabs */}
            <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-[10px]">
              <button
                onClick={() => setFilterCategory('all')}
                className={`py-1 rounded font-medium transition-colors ${filterCategory === 'all' ? 'bg-[#0F4C81] text-white font-bold' : 'text-slate-600 hover:text-slate-900'}`}
              >
                Semua
              </button>
              <button
                onClick={() => setFilterCategory('pending')}
                className={`py-1 rounded font-medium transition-colors ${filterCategory === 'pending' ? 'bg-amber-600 text-white font-bold' : 'text-slate-600 hover:text-slate-900'}`}
              >
                Belum
              </button>
              <button
                onClick={() => setFilterCategory('ai')}
                className={`py-1 rounded font-medium transition-colors ${filterCategory === 'ai' ? 'bg-[#2E7D32] text-white font-bold' : 'text-slate-600 hover:text-slate-900'}`}
              >
                AI
              </button>
              <button
                onClick={() => setFilterCategory('operator')}
                className={`py-1 rounded font-medium transition-colors ${filterCategory === 'operator' ? 'bg-sky-700 text-white font-bold' : 'text-slate-600 hover:text-slate-900'}`}
              >
                Operator
              </button>
            </div>

            {/* Filter Bidang PUPR (Ringkas & Bersih) */}
            <div className="flex items-center gap-2">
              <select
                value={filterBidang}
                onChange={(e) => setFilterBidang(e.target.value)}
                aria-label="Filter Bidang PUPR"
                className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-slate-700 focus:outline-none focus:border-[#0F4C81]"
              >
                {BIDANG_PUPR_LIST.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.badge}
                  </option>
                ))}
              </select>
              {selectedTag && (
                <button
                  type="button"
                  onClick={() => setSelectedTag(null)}
                  className="text-[10px] px-2 py-1 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] border border-[#0F4C81]/25 font-semibold whitespace-nowrap cursor-pointer"
                  title="Hapus filter label"
                >
                  #{selectedTag} ×
                </button>
              )}
            </div>
          </div>

          {/* Conversation Cards Scroll Area */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-200 scrollbar-thin">
            {filteredConversations.map((conv) => {
              const isSelected = conv.id === activeConversationId;
              return (
                <div
                  key={conv.id}
                  onClick={() => {
                    setActiveConversationId(conv.id);
                    setMobileTab('chat');
                  }}
                  className={`p-3 transition-colors cursor-pointer flex items-start gap-3 relative ${
                    isSelected ? 'bg-[#0F4C81]/[0.06] border-l-4 border-l-[#0F4C81]' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="relative shrink-0">
                    <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 font-bold text-xs">
                      {conv.contactName.startsWith('+') ? <User className="w-4 h-4 text-[#0F4C81]" /> : conv.contactName.charAt(0)}
                    </div>
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white"></span>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <h4 className="text-xs font-semibold text-slate-900 truncate">{conv.contactName}</h4>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(conv.timestamp)}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-700 truncate leading-tight mb-1.5">
                      {conv.lastMessage}
                    </p>

                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1 flex-wrap">
                          {conv.status === 'pending' && (
                            <span className="text-[9px] bg-amber-500/20 text-amber-700 border border-amber-500/30 px-1.5 py-0.2 rounded font-medium">
                              Belum Dibalas
                            </span>
                          )}
                          {conv.status === 'bot_handling' && (
                            <span className="text-[9px] bg-emerald-500/20 text-[#2E7D32] border border-emerald-500/30 px-1.5 py-0.2 rounded font-medium">
                              AI Menjawab
                            </span>
                          )}
                          {conv.status === 'active' && (
                            <span className="text-[9px] bg-sky-500/20 text-sky-700 border border-sky-500/30 px-1.5 py-0.2 rounded font-medium">
                              Operator
                            </span>
                          )}
                          {conv.status === 'resolved' && (
                            <span className="text-[9px] bg-slate-500/20 text-slate-700 border border-slate-500/30 px-1.5 py-0.2 rounded font-medium">
                              Selesai
                            </span>
                          )}

                          {/* PURI Priority / Emergency badge */}
                          {conv.prioritas === 'KRITIS' && (
                            <span className="text-[9px] bg-rose-500/30 text-rose-700 border border-rose-500/50 px-1.5 py-0.2 rounded font-bold flex items-center gap-0.5">
                              ⚡ KRITIS
                            </span>
                          )}

                          {/* Bidang Badge */}
                          {conv.bidang && (
                            <span className="text-[9px] bg-[#0F4C81]/10 text-[#0F4C81] border border-[#0F4C81]/20 px-1.5 py-0.5 rounded font-semibold truncate max-w-[120px]">
                              {Array.isArray(conv.bidang) ? conv.bidang.join(' + ') : conv.bidang}
                            </span>
                          )}
                        </div>

                        {conv.unreadCount > 0 && (
                          <span className="w-4 h-4 rounded-full bg-rose-500 text-white flex items-center justify-center text-[10px] font-bold">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* =========================================================== */}
        {/* COLUMN 2: EXECUTIVE SMART CHAT CONSOLE (5 Cols)             */}
        {/* =========================================================== */}
        <div className={`xl:col-span-5 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm flex-col h-[720px] ${mobileTab === 'chat' ? 'flex' : 'hidden xl:flex'}`}>
          {activeConversation ? (
            <>
              {/* 1. CLEAN CHAT HEADER */}
              <div className="flex flex-col shrink-0">
                {/* ROW 1: PRIMARY TOPBAR */}
                <div className="px-4 py-3 border-b border-slate-200 bg-white flex items-center justify-between gap-3">
                  {/* Left: Avatar, Contact Name & Location */}
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      onClick={() => setMobileTab('list')}
                      className="xl:hidden p-1.5 bg-[#0F4C81]/10 hover:bg-[#0F4C81]/15 text-[#0F4C81] rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                      title="Kembali ke Daftar Percakapan"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span className="hidden sm:inline">Daftar</span>
                    </button>

                    {/* Avatar */}
                    <div className="relative w-9 h-9 rounded-xl bg-[#0F4C81]/10 border border-[#0F4C81]/20 flex items-center justify-center text-[#0F4C81] font-bold text-xs shrink-0">
                      <User className="w-4 h-4 text-[#0F4C81]" />
                      <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white" title="WhatsApp Aktif" />
                    </div>

                    {/* Name + Ticket Tag + Location */}
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 truncate max-w-[180px] sm:max-w-[240px]">
                          {activeConversation.contactName}
                        </h3>
                        <span className="text-[10px] px-1.5 py-0.5 rounded font-mono font-semibold bg-slate-100 text-[#0F4C81] border border-slate-200 shrink-0">
                          #{activeConversation.id.slice(-8).toUpperCase()}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <MapPin className="w-3 h-3 text-[#2E7D32] shrink-0" />
                        <span className="truncate max-w-[180px]">{activeConversation.location || 'Kabupaten Garut'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Action Toolbar */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => setMobileTab('info')}
                      className="xl:hidden px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-[#2E7D32] border border-emerald-200 rounded-xl text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Info</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextStatus = activeConversation.status === 'bot_handling' ? 'active' : 'bot_handling';
                        updateConversationStatus(activeConversation.id, nextStatus);
                      }}
                      className={`px-2.5 py-1.5 border rounded-xl text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        activeConversation.status === 'bot_handling'
                          ? 'bg-emerald-50 hover:bg-emerald-100 text-[#2E7D32] border-emerald-200'
                          : 'bg-[#0F4C81]/10 hover:bg-[#0F4C81]/15 text-[#0F4C81] border-[#0F4C81]/25'
                      }`}
                      title="Toggle antara penanganan AI PURI dan Operator Manusia"
                    >
                      {activeConversation.status === 'bot_handling' ? 'AI PURI' : 'Operator'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReplyMode(replyMode === 'internal_note' ? 'reply' : 'internal_note')}
                      className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-[11px] font-semibold text-slate-700 hidden sm:flex items-center gap-1 transition-colors cursor-pointer"
                      title="Catatan Internal Tim"
                    >
                      Catatan
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowForwardModal(true)}
                      className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl text-[11px] font-semibold text-[#2E7D32] flex items-center gap-1.5 transition-colors cursor-pointer"
                      title="Disposisi pengaduan ke nomor WhatsApp Bidang PUPR"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Disposisi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateConversationStatus(activeConversation.id, 'resolved')}
                      className="px-2.5 py-1.5 bg-[#0F4C81] hover:bg-[#0B3B65] text-white rounded-xl text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                      title="Tandai Selesai"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Selesai</span>
                    </button>
                  </div>
                </div>

                {/* ROW 2: CLEAN ROUTING SUMMARY BAR */}
                <div className="px-4 py-2 bg-[#F8FAFC] border-b border-slate-200 flex items-center justify-between gap-2 overflow-x-auto text-[11px] no-scrollbar">
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-[10px] px-2 py-0.5 rounded-md font-semibold border whitespace-nowrap ${
                      activeConversation.status === 'pending' ? 'bg-amber-50 text-amber-800 border-amber-200' :
                      activeConversation.status === 'active' ? 'bg-[#0F4C81]/10 text-[#0F4C81] border-[#0F4C81]/20' :
                      activeConversation.status === 'bot_handling' ? 'bg-emerald-50 text-[#2E7D32] border-emerald-200' :
                      'bg-slate-100 text-slate-700 border-slate-200'
                    }`}>
                      {activeConversation.status === 'pending' ? 'Menunggu Balasan' :
                       activeConversation.status === 'active' ? 'Mode Operator' :
                       activeConversation.status === 'bot_handling' ? 'Ditangani AI PURI' : 'Selesai'}
                    </span>

                    <span className="text-[10px] px-2 py-0.5 rounded-md font-semibold bg-white text-[#0F4C81] border border-slate-200 whitespace-nowrap">
                      {Array.isArray(activeConversation.bidang) ? activeConversation.bidang.join(' + ') : (activeConversation.bidang || 'Umum')}
                    </span>

                    <span className={`text-[10px] px-2 py-0.5 rounded-md font-semibold border whitespace-nowrap ${
                      activeConversation.prioritas === 'KRITIS'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : activeConversation.prioritas === 'TINGGI'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-emerald-50 text-[#2E7D32] border-emerald-200'
                    }`}>
                      {activeConversation.prioritas || 'NORMAL'}
                    </span>

                    <span className="text-slate-500 whitespace-nowrap">
                      Layanan: <strong className="text-slate-800 font-semibold">{activeConversation.layanan || 'Pelayanan PUPR'}</strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* 2. CHAT STREAM CANVAS */}
              <div className="flex-1 p-4 sm:p-5 overflow-y-auto space-y-3.5 bg-[#F4F6F9] scrollbar-thin relative">
                {/* Status Separator */}
                <div className="flex items-center justify-center my-1">
                  <span className="text-[10px] font-semibold text-slate-500 bg-white border border-slate-200 px-3 py-1 rounded-full shadow-xs">
                    Riwayat Percakapan WhatsApp Resmi PUPR Garut
                  </span>
                </div>

                {/* Message Bubbles Stream */}
                {activeConversation.messages && activeConversation.messages.length > 0 ? (
                  activeConversation.messages.map((msg) => {
                    const isUser = msg.sender === 'user';
                    const isBot = msg.sender === 'bot';
                    return (
                      <motion.div
                        key={msg.id}
                        variants={bubbleVariants}
                        initial="hidden"
                        animate="visible"
                        className={`flex flex-col ${isUser ? 'items-start' : 'items-end'}`}
                      >
                        <div
                          className={`max-w-[85%] sm:max-w-[78%] p-3.5 rounded-2xl text-xs leading-relaxed shadow-xs border ${
                            isUser
                              ? 'bg-white border-slate-200 text-slate-800 rounded-tl-sm'
                              : isBot
                              ? 'bg-emerald-50/90 border-emerald-200 text-slate-800 rounded-tr-sm'
                              : 'bg-[#0F4C81]/[0.07] border-[#0F4C81]/25 text-slate-900 rounded-tr-sm'
                          }`}
                        >
                          {/* Header Identity for Bot AI / Operator */}
                          {!isUser && (
                            <div className="flex items-center justify-between gap-3 text-[10px] font-bold mb-1.5 border-b border-slate-200/80 pb-1">
                              <span className="flex items-center gap-1.5">
                                {isBot ? (
                                  <>
                                    <img src="/favicon.ico" alt="PURI" className="w-3.5 h-3.5 object-contain" />
                                    <span className="text-[#2E7D32]">Asisten AI PURI</span>
                                  </>
                                ) : (
                                  <>
                                    <User className="w-3.5 h-3.5 text-[#0F4C81]" />
                                    <span className="text-[#0F4C81]">{msg.senderName || 'Operator PUPR Garut'}</span>
                                  </>
                                )}
                              </span>
                              <span className="text-[9px] font-medium text-slate-500">
                                {isBot ? 'Otomatis' : 'Resmi'}
                              </span>
                            </div>
                          )}

                          {/* Image Media Attachment Card */}
                          {msg.type === 'image' && (
                            <div className="mb-2.5 rounded-xl overflow-hidden border border-slate-200 shadow-xs bg-slate-100 group relative">
                              <PrivateMediaUrl
                                storagePath={msg.metadata?.storagePath}
                                fallbackUrl={msg.metadata?.fileUrl || msg.attachments?.[0]?.url || undefined}
                              >
                                {(mediaUrl, isLoading) => mediaUrl ? (
                                  <div className="relative">
                                    <img
                                      src={mediaUrl}
                                      alt={msg.metadata?.fileName || 'Foto Laporan Warga'}
                                      className="w-full max-h-60 object-cover rounded-t-lg transition-transform group-hover:scale-105"
                                    />
                                    <a
                                      href={mediaUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="absolute bottom-2 right-2 px-3 py-1.5 bg-slate-900/80 hover:bg-slate-900 text-white rounded-xl text-[10px] font-bold flex items-center gap-1.5 backdrop-blur-sm transition-colors"
                                    >
                                      <Eye className="w-3.5 h-3.5 text-sky-300" /> Buka Foto
                                    </a>
                                  </div>
                                ) : (
                                  <div className="p-5 flex items-center justify-center text-slate-500 gap-2 bg-slate-50">
                                    <ImageIcon className="w-6 h-6 text-[#0F4C81]" />
                                    <span>{isLoading ? 'Memuat lampiran…' : '[Lampiran Foto]'}</span>
                                  </div>
                                )}
                              </PrivateMediaUrl>
                            </div>
                          )}

                          {/* Document PDF/Docx Attachment Card */}
                          {msg.type === 'document' && (
                            <div className={`flex items-center gap-3 p-3 rounded-xl border mb-2.5 shadow-inner ${
                              isUser 
                                ? 'bg-slate-50 border-slate-200 text-slate-900' 
                                : 'bg-slate-100 border-slate-200 text-slate-900'
                            }`}>
                              <div className="p-2.5 rounded-lg shrink-0 bg-rose-500/20 text-rose-700 border border-rose-500/30">
                                <FileText className="w-6 h-6" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-bold truncate leading-snug">
                                  {msg.metadata?.fileName || msg.attachments?.[0]?.name || msg.text || 'Dokumen_Permohonan.pdf'}
                                </p>
                                <span className="text-[10px] font-mono text-slate-500 block mt-0.5">
                                  {msg.metadata?.mimetype || 'PDF / Dokumen Resmi PUPR'} 
                                  {msg.metadata?.size ? ` • ${(msg.metadata.size / (1024 * 1024)).toFixed(1)} MB` : ''}
                                </span>
                              </div>
                              <PrivateMediaUrl
                                storagePath={msg.metadata?.storagePath}
                                fallbackUrl={msg.metadata?.fileUrl || msg.attachments?.[0]?.url || undefined}
                              >
                                {(mediaUrl, isLoading) => mediaUrl ? (
                                  <a
                                    href={mediaUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="px-3.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 transition-all shrink-0 bg-blue-600 hover:bg-blue-500 text-white shadow-sm"
                                  >
                                    <Download className="w-3.5 h-3.5" /> Buka
                                  </a>
                                ) : isLoading ? (
                                  <span className="text-[10px] text-slate-500">Memuat…</span>
                                ) : null}
                              </PrivateMediaUrl>
                            </div>
                          )}

                          {/* Video Attachment Card */}
                          {msg.type === 'video' && (
                            <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-100 border border-slate-200 mb-2.5">
                              <div className="p-2.5 bg-purple-500/20 text-purple-700 rounded-lg shrink-0 border border-purple-500/30">
                                <Film className="w-6 h-6" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-bold text-slate-900 truncate">Lampiran Video Rekaman</p>
                                <span className="text-[10px] text-slate-500">Video HD • {msg.metadata?.seconds || 30} detik</span>
                              </div>
                            </div>
                          )}

                          {/* Audio / Voice Note Card */}
                          {msg.type === 'audio' && (
                            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-100 border border-slate-200 mb-2.5">
                              <div className="p-2 bg-emerald-500/20 text-[#2E7D32] rounded-full shrink-0 border border-emerald-500/30">
                                <Mic className="w-5 h-5" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-slate-900">Pesan Suara (Voice Note)</p>
                                <span className="text-[10px] text-slate-500">{msg.metadata?.seconds || 12} detik</span>
                              </div>
                            </div>
                          )}

                          {/* Message Text / Caption */}
                          {msg.text && (
                            <p className="whitespace-pre-line leading-relaxed text-xs">
                              {msg.type === 'document' && msg.metadata?.caption ? msg.metadata.caption : msg.text}
                            </p>
                          )}

                          {/* Timestamp & Delivery Status */}
                          <div
                            className={`text-[9px] mt-2 flex items-center justify-end gap-1 font-mono ${
                              isUser ? 'text-slate-500' : 'text-[#2E7D32]/80'
                            }`}
                          >
                            <span>
                              {new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(msg.timestamp)}
                            </span>
                            {!isUser && <Check className="w-3.5 h-3.5 text-[#2E7D32]" />}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })
                ) : (
                  <div className="text-center py-16 text-slate-500 text-xs">
                    Belum ada riwayat pesan untuk percakapan ini.
                  </div>
                )}
              </div>

              {/* 3. CLEAN COMPOSER (BOTTOM REPLY BAR) */}
              <div className="p-3.5 border-t border-slate-200 bg-white shrink-0 space-y-2.5">
                {/* Mode Switcher Tabs */}
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setReplyMode('reply')}
                      className={`px-3 py-1 rounded-lg font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                        replyMode === 'reply'
                          ? 'bg-[#0F4C81]/10 text-[#0F4C81] border border-[#0F4C81]/25'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      Balas Pesan Warga
                    </button>
                    <button
                      type="button"
                      onClick={() => setReplyMode('internal_note')}
                      className={`px-3 py-1 rounded-lg font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                        replyMode === 'internal_note'
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      Catatan Internal Tim
                    </button>
                  </div>

                  <span className="text-[10px] text-slate-500 hidden sm:inline">
                    <strong>Enter</strong> = Baris baru • <strong>Ctrl+Enter</strong> untuk kirim
                  </span>
                </div>

                {replyMode === 'reply' ? (
                  <form onSubmit={handleSendMessage} className="space-y-2.5 relative">
                    <AnimatePresence>
                    {showQuickTemplates && (
                      <motion.div
                        key="quick-templates"
                        variants={dropdownVariants}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        className="absolute bottom-full left-0 mb-2 w-full bg-white border border-slate-200 rounded-2xl p-3 shadow-xl z-50 max-h-64 overflow-y-auto"
                      >
                        <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200">
                          <span className="text-xs font-bold text-purple-700 flex items-center gap-1.5">
                            ⚡ Balasan Cepat (Template Resmi PUPR Garut)
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowQuickTemplates(false)}
                            className="text-slate-500 hover:text-slate-900 text-xs px-2 py-0.5 rounded bg-slate-50 cursor-pointer"
                          >
                            Tutup
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {PUPR_QUICK_RESPONSES.map((tpl) => (
                            <div
                              key={tpl.id}
                              onClick={() => {
                                setMessageText(tpl.text);
                                setShowQuickTemplates(false);
                              }}
                              className="p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 hover:border-purple-500/40 cursor-pointer transition-all flex flex-col gap-1 text-left group"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-slate-900 group-hover:text-purple-700">
                                  {tpl.title}
                                </span>
                                <span className={`text-[9px] px-1.5 py-0.5 rounded border font-mono ${tpl.color}`}>
                                  {tpl.badge}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-500 line-clamp-2 leading-relaxed">
                                {tpl.text}
                              </p>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                    </AnimatePresence>
                    <ChatFormattingToolbar
                      value={messageText}
                      onChange={setMessageText}
                      textareaRef={replyTextareaRef}
                    />
                    <textarea
                      ref={replyTextareaRef}
                      value={messageText}
                      onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setMessageText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                          e.preventDefault();
                          handleSendMessage(e);
                        }
                      }}
                      placeholder="Ketik balasan resmi untuk pengadu / pemohon... (Enter untuk baris baru)"
                      rows={3}
                      className="w-full bg-[#F8FAFC] border border-slate-200 rounded-xl p-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#0F4C81] focus:ring-2 focus:ring-[#0F4C81]/15 transition-all resize-y min-h-[72px] leading-relaxed"
                    />
                    <div className="flex items-center justify-between pt-0.5">
                      <div className="flex items-center gap-2 text-slate-600">
                        <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" />
                        <button 
                          type="button" 
                          onClick={() => fileInputRef.current?.click()} 
                          className="p-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors flex items-center gap-1 text-[11px] font-semibold text-slate-700 cursor-pointer"
                          title="Lampirkan Dokumen/File"
                        >
                          <Paperclip className="w-3.5 h-3.5 text-[#0F4C81]" />
                          <span className="hidden md:inline">Lampiran</span>
                        </button>
                        <button 
                          type="button" 
                          onClick={() => fileInputRef.current?.click()} 
                          className="p-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors flex items-center gap-1 text-[11px] font-semibold text-slate-700 cursor-pointer"
                          title="Kirim Foto"
                        >
                          <ImageIcon className="w-3.5 h-3.5 text-[#2E7D32]" />
                          <span className="hidden md:inline">Foto</span>
                        </button>
                        <button 
                          type="button" 
                          onClick={() => setShowQuickTemplates(!showQuickTemplates)}
                          className="p-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-[#0F4C81] border border-slate-200 transition-colors flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                          title="Gunakan Template Cepat"
                        >
                          Template
                        </button>
                      </div>

                      <button
                        type="submit"
                        disabled={!messageText.trim() || isUploading}
                        className="px-5 py-2 bg-[#0F4C81] hover:bg-[#0B3B65] disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isUploading ? 'Mengunggah...' : 'Kirim Balasan'}</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-2.5">
                    <textarea
                      value={internalNoteText}
                      onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setInternalNoteText(e.target.value)}
                      placeholder="Tulis catatan internal untuk koordinasi tim operasional (Rahasia)..."
                      rows={2}
                      className="w-full bg-amber-50/70 border border-amber-200 rounded-xl p-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-400 resize-none leading-relaxed"
                    />
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] text-amber-800 flex items-center gap-1 font-medium">
                        Catatan ini tersimpan internal dan tidak dikirim ke WhatsApp warga
                      </span>
                      <button
                        type="button"
                        onClick={handleSaveInternalNote}
                        disabled={!internalNoteText.trim()}
                        className="px-5 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm"
                      >
                        Simpan Catatan
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-slate-500 text-xs space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-500">
                <User className="w-6 h-6" />
              </div>
              <p className="font-semibold text-slate-500">Pilih percakapan dari daftar antrean di sebelah kiri.</p>
              <span className="text-[11px] text-slate-500">
                PURI 6-Tier Smart Routing Siap Menganalisis Percakapan Masuk
              </span>
            </div>
          )}
        </div>

        {/* =========================================================== */}
        {/* COLUMN 3: SIDE PANELS & AI CENTER (4 Cols)                 */}
        {/* =========================================================== */}
        <div className={`xl:col-span-4 space-y-4 ${mobileTab === 'info' ? 'block' : 'hidden xl:block'}`}>

          {/* Right Panel Header Sub-Tabs */}
          <div className="flex items-center p-1 bg-slate-50 border border-slate-200 rounded-xl text-xs shadow-md">
            <button
              onClick={() => setRightPanelTab('info')}
              className={`flex-1 py-2 px-2 rounded-lg font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                rightPanelTab === 'info'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>Info Kontak</span>
            </button>

            <button
              onClick={() => setRightPanelTab('qr')}
              className={`flex-1 py-2 px-2 rounded-lg font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                rightPanelTab === 'qr'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <QrCode className="w-3.5 h-3.5 text-[#2E7D32]" />
              <span>Kode QR</span>
            </button>

            <button
              onClick={() => setRightPanelTab('logs')}
              className={`flex-1 py-2 px-2 rounded-lg font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                rightPanelTab === 'logs'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Terminal className="w-3.5 h-3.5 text-purple-700" />
              <span>Log Stream</span>
            </button>
          </div>

          <MorphingPanel activeKey={rightPanelTab} variant="fadeOnly">
          {rightPanelTab === 'qr' ? (
            /* Render QR & Link Code Panel directly in right tab without modal */
            <WhatsAppRightQrPanel />
          ) : rightPanelTab === 'logs' ? (
            /* Render Baileys Terminal Log Stream in Right Column */
            <WhatsAppLogViewer />
          ) : (
            <>
              {/* Panel 1: INFORMASI KONTAK */}
              <div className="glass-card p-4 rounded-2xl border border-slate-200 shadow-card space-y-3">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-2 flex items-center justify-between">
                  <span>INFORMASI KONTAK</span>
                  <User className="w-3.5 h-3.5 text-[#0F4C81]" />
                </h3>

                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
                    <User className="w-6 h-6 text-[#2E7D32]" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{activeConversation?.contactName || '-'}</h4>
                    <p className="text-xs text-slate-500">{activeConversation?.location || 'Garut, Jawa Barat'}</p>
                    <p className="text-[10px] text-slate-500">Bergabung: {activeConversation?.joinedDate || '14/05/2024 10:10'}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs border-t border-slate-200 pt-2 text-slate-700">
                  <div><span className="text-slate-500">Sumber:</span> WhatsApp</div>
                  <div><span className="text-slate-500">Total Chat:</span> {activeConversation?.totalChatCount || 3}</div>
                </div>

                <button className="w-full py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 transition-colors">
                  LIHAT PROFIL LENGKAP
                </button>
              </div>

              {/* Panel 2: AI SUGGESTED REPLY */}
              <div className="glass-card p-4 rounded-2xl border border-emerald-500/30 bg-emerald-50 shadow-card space-y-3">
                <div className="flex items-center justify-between border-b border-emerald-500/20 pb-2">
                  <div className="flex items-center gap-1.5 text-[#2E7D32] font-bold text-xs uppercase tracking-wider">
                    <Sparkles className="w-4 h-4" /> AI SUGGESTED REPLY
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => router.push('/ai-dashboard')}
                      className="px-2.5 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-[#2E7D32] border border-emerald-500/30 rounded text-[10px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                      title="Buka AI Center untuk mengatur Model AI Bot dan System Prompt"
                    >
                      <img src="/favicon.ico" alt="PURI" className="w-3 h-3 object-contain" />
                      <span>AI Center</span>
                    </button>
                    <button
                      onClick={() => activeConversation && applyAiSuggestedReply(activeConversation.id)}
                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-[10px] font-bold transition-colors cursor-pointer"
                    >
                      Gunakan
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-800 leading-relaxed bg-slate-100 p-2.5 rounded-lg border border-slate-200 font-mono whitespace-pre-line max-h-36 overflow-y-auto">
                  {activeConversation?.aiSuggestedReply?.text || 'Waalaikumsalam, terima kasih telah menghubungi Dinas PUPR Kabupaten Garut.'}
                </p>

                <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1">
                  <span>Confidence Score: <strong className="text-[#2E7D32]">{activeConversation?.aiSuggestedReply?.confidence || 95}%</strong></span>
                  <RefreshCw className="w-3 h-3 text-slate-500 cursor-pointer hover:rotate-180 transition-transform" />
                </div>
              </div>

              {/* Panel 3: STATISTIK HARI INI & AKTIVITAS OPERATOR Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Donut Stats */}
                <div className="glass-card p-3.5 rounded-xl border border-slate-200 shadow-card flex flex-col justify-between">
                  <h4 className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-2">STATISTIK HARI INI</h4>
                  <div className="h-28 w-full relative flex items-center justify-center min-w-0 min-h-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                      <PieChart>
                        <Pie data={donutData} innerRadius={28} outerRadius={42} paddingAngle={3} dataKey="value" isAnimationActive={!isMinimal}>
                          {donutData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute text-center">
                      <span className="text-xs font-bold text-slate-900 block leading-none">156</span>
                      <span className="text-[8px] text-slate-500">Total Chat</span>
                    </div>
                  </div>
                  <div className="space-y-1 text-[10px] text-slate-700 mt-1">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-600"></span> AI</span>
                      <span>108 (69%)</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-600"></span> Operator</span>
                      <span>34 (22%)</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500"></span> Belum Dibalas</span>
                      <span>14 (9%)</span>
                    </div>
                  </div>
                </div>

                {/* Operator Activity */}
                <div className="glass-card p-3.5 rounded-xl border border-slate-200 shadow-card flex flex-col justify-between">
                  <h4 className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-2">AKTIVITAS OPERATOR</h4>
                  <div className="space-y-2 overflow-y-auto max-h-32 text-xs scrollbar-none">
                    {operators.map((op) => (
                      <div key={op.id} className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-800 truncate max-w-[90px]">{op.name}</span>
                        <span className={`text-[9px] font-medium ${
                          op.status === 'online' ? 'text-[#2E7D32]' :
                          op.status === 'busy' ? 'text-[#2E7D32]/80' : 'text-slate-500'
                        }`}>
                          {op.status === 'online' ? 'Online' : op.status === 'busy' ? 'Membalas chat' : 'Offline'}
                        </span>
                      </div>
                    ))}
                  </div>
                  <button className="mt-2 text-[10px] font-semibold text-[#0F4C81] hover:underline text-left">
                    LIHAT SEMUA OPERATOR
                  </button>
                </div>
              </div>

              {/* Panel 4: AI SMART ROUTING ENGINE (PURI 6-TIER) & SISTEM LABELING */}
              <div className="glass-card p-4 rounded-xl border border-blue-500/30 bg-white border-t-4 border-t-[#0F4C81] shadow-card space-y-3">
                <div className="flex items-center justify-between border-b border-blue-500/20 pb-2">
                  <div className="flex items-center gap-1.5 text-[#0F4C81] font-bold text-xs uppercase tracking-wider">
                    <ShieldCheck className="w-4 h-4 text-[#2E7D32]" /> AI ROUTING ENGINE (PURI 6-TIER)
                  </div>
                  <span className="text-[9px] bg-emerald-500/20 text-[#2E7D32] border border-emerald-500/40 px-2 py-0.5 rounded-full font-bold">
                    Aktif • 99% Akurat
                  </span>
                </div>

                {/* 6-Tier Hierarchical Decision Card for Active Conversation */}
                {activeConversation && (
                  <div className="p-2.5 rounded-lg bg-slate-100 border border-slate-200 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 text-[10px] font-bold uppercase">1. Bidang PUPR</span>
                      <span className="text-[#0F4C81] font-bold bg-[#0F4C81]/10 px-2 py-0.5 rounded text-[10px] border border-[#0F4C81]/20">
                        {Array.isArray(activeConversation.bidang) ? activeConversation.bidang.join(' + ') : (activeConversation.bidang || 'Umum')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 text-[10px] font-bold uppercase">2. Layanan</span>
                      <span className="text-sky-700 font-medium text-[11px] truncate max-w-[150px]">
                        {activeConversation.layanan || 'Pelayanan Umum'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 text-[10px] font-bold uppercase">3. Intent / Permohonan</span>
                      <span className="text-[#2E7D32] font-semibold text-[11px]">
                        {activeConversation.intent || 'INFORMASI'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 text-[10px] font-bold uppercase">4. Prioritas & SLA</span>
                      <div className="flex items-center gap-1">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                          activeConversation.prioritas === 'KRITIS' ? 'bg-rose-500/30 text-rose-700 border border-rose-500' :
                          activeConversation.prioritas === 'TINGGI' ? 'bg-amber-500/20 text-amber-700' :
                          'bg-emerald-500/20 text-[#2E7D32]'
                        }`}>
                          {activeConversation.prioritas || 'NORMAL'}
                        </span>
                        <span className="text-[10px] text-slate-700 bg-slate-50 px-1.5 py-0.5 rounded">
                          SLA: {activeConversation.sla || '1 Hari'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 text-[10px] font-bold uppercase">5. Operator Bidang</span>
                      <span className="text-slate-900 font-medium text-[11px]">
                        {activeConversation.assignedOperator || 'PURI AI Front Office'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-200 pt-1.5">
                      <span className="text-slate-500 text-[10px] font-bold uppercase">6. AI Confidence</span>
                      <span className="text-[#2E7D32] font-bold text-[11px] flex items-center gap-1">
                        ✓ {activeConversation.confidenceScore || 98}% (Lolos Validasi)
                      </span>
                    </div>
                  </div>
                )}

                {/* SMART LABELS LIST & FILTER ENGINE */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11px] font-bold text-slate-900 uppercase tracking-wider">
                      DAFTAR LABEL PURI (16 KLASIFIKASI)
                    </h4>
                    {selectedTag && (
                      <button 
                        onClick={() => setSelectedTag(null)} 
                        className="text-[9px] text-rose-700 hover:underline font-semibold"
                      >
                        Reset Filter #{selectedTag}
                      </button>
                    )}
                  </div>
                  
                  <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto scrollbar-thin pr-1">
                    {PURI_SMART_LABELS.map((lbl) => {
                      const isActiveFilter = selectedTag === lbl.name;
                      const count = conversations.filter(c => c.category === lbl.name || c.tags?.includes(lbl.name) || c.smartLabels?.includes(lbl.name)).length;
                      return (
                        <button
                          key={lbl.name}
                          onClick={() => setSelectedTag(isActiveFilter ? null : lbl.name)}
                          className={`flex items-center justify-between p-1.5 rounded-lg border text-left transition-all ${
                            isActiveFilter
                              ? 'bg-[#0F4C81]/10 border-[#0F4C81] text-[#0F4C81] shadow-xs font-bold'
                              : 'bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`w-2 h-2 rounded-full ${lbl.color} shrink-0`}></span>
                            <span className="text-[11px] truncate">{lbl.name}</span>
                          </div>
                          <span className="text-[9px] font-mono bg-slate-100 px-1.5 py-0.2 rounded text-slate-600">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 text-[10px] text-slate-500 border-t border-slate-200">
                  <span>Klik label untuk memfilter daftar percakapan</span>
                  <button 
                    onClick={() => {
                      setFilterBidang('ALL');
                      setSelectedTag(null);
                    }}
                    className="text-[#0F4C81] hover:underline font-semibold"
                  >
                    Reset Semua
                  </button>
                </div>
              </div>
            </>
          )}
          </MorphingPanel>

        </div>
      </div>
      </div>
      )}
      </MorphingPanel>

      {/* MODAL MULAI CHAT BARU */}
      <AnimatedDialog
        open={showNewChatModal}
        onClose={() => setShowNewChatModal(false)}
        ariaLabel="Mulai Kirim Pesan ke Nomor Baru"
        zIndexClass="z-50"
        panelClassName="my-auto w-full max-w-md"
      >
          <div className="glass-panel p-5 sm:p-6 rounded-2xl border border-slate-200 w-full max-h-[90vh] overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#2E7D32]" />
                Mulai Kirim Pesan ke Nomor Baru
              </h3>
              <button
                type="button"
                onClick={() => setShowNewChatModal(false)}
                aria-label="Tutup modal chat baru"
                className="text-slate-500 hover:text-slate-900 p-1 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={(e) => {
              e.preventDefault();
              if (!newChatPhone.trim()) return;
              startNewConversation(newChatPhone, newChatName);
              setShowNewChatModal(false);
              setNewChatPhone('');
              setNewChatName('');
              setMobileTab('chat');
            }} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Nomor WhatsApp Tujuan *
                </label>
                <input
                  type="text"
                  required
                  value={newChatPhone}
                  onChange={(e) => setNewChatPhone(e.target.value)}
                  placeholder="Contoh: 081234567890 atau 6281234567890"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Bisa dimulai dari 08... atau 628... (otomatis dinormalisasi).
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Nama Kontak (Opsional)
                </label>
                <input
                  type="text"
                  value={newChatName}
                  onChange={(e) => setNewChatName(e.target.value)}
                  placeholder="Contoh: Bapak Irvan / Pemohon PBG"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewChatModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-900 bg-slate-50 cursor-pointer transition-transform active:scale-95"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg flex items-center gap-1.5 cursor-pointer transition-transform active:scale-95"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Mulai Percakapan</span>
                </button>
              </div>
            </form>
          </div>
      </AnimatedDialog>

      {/* FORWARD KE BIDANG MODAL */}
      {activeConversation && (
        <ForwardToBidangModal
          isOpen={showForwardModal}
          onClose={() => setShowForwardModal(false)}
          onSuccess={() => {
            // Berhasil forward
          }}
          initialData={{
            type: activeConversation.category === 'PENGADUAN' ? 'PENGADUAN' : 'PERMOHONAN',
            bidang: (activeConversation.bidang as BidangPUPR) || 'BINA_MARGA',
            ticketNumber: `WA-${activeConversation.id.slice(-6).toUpperCase()}`,
            conversationId: activeConversation.id,
            pelaporName: activeConversation.contactName,
            pelaporPhone: activeConversation.contactNumber,
            lokasi: activeConversation.location || 'Kabupaten Garut',
            layanan: activeConversation.layanan || 'Pelayanan PUPR',
            judul: activeConversation.lastMessage ? activeConversation.lastMessage.slice(0, 80) : 'Laporan dari Chat WhatsApp Warga',
            deskripsi: activeConversation.lastMessage || '-',
            prioritas: activeConversation.prioritas || 'NORMAL'
          }}
        />
      )}

      {/* QR CODE POPUP MODAL */}
      <WhatsAppQrModal />
    </div>
  );
}

// Sparkline KPI Subcomponent
function KpiCard({ 
  title, 
  value, 
  trend, 
  trendType, 
  data, 
  color 
}: { 
  title: string; 
  value: string; 
  trend: string; 
  trendType: 'up' | 'down'; 
  data: number[]; 
  color: string;
}) {
  const chartData = data.map((val, i) => ({ name: i, value: val }));
  const sanitizedId = title.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();

  return (
    <div className="glass-card p-3.5 rounded-xl border border-slate-200 flex flex-col justify-between shadow-card relative overflow-hidden">
      <div>
        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{title}</span>
        <div className="flex items-baseline justify-between mt-1">
          <span className="text-xl font-bold text-slate-900 font-mono">{value}</span>
          <span className={`text-[10px] font-bold flex items-center ${trendType === 'up' ? 'text-[#2E7D32]' : 'text-amber-700'}`}>
            {trendType === 'up' ? '▲' : '▼'} {trend}
          </span>
        </div>
        <span className="text-[9px] text-slate-500">dari kemarin</span>
      </div>

      <div className="h-8 mt-2 -mx-2 -mb-2 min-w-0 min-h-0">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
          <AreaChart data={chartData}>
            <defs>
              <linearGradient id={`kpi-grad-${sanitizedId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={color} stopOpacity={0.4}/>
                <stop offset="95%" stopColor={color} stopOpacity={0}/>
              </linearGradient>
            </defs>
            <Area 
              type="monotone" 
              dataKey="value" 
              stroke={color} 
              fillOpacity={1} 
              fill={`url(#kpi-grad-${sanitizedId})`} 
              strokeWidth={1.5}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
