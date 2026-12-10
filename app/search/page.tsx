'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Search,
  ArrowRight,
  MessageSquare,
  Bot,
  BarChart3,
  MapPin,
  AlertTriangle,
  Clock,
  Users,
  BookOpen,
  Layers,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';

interface SearchResultItem {
  id: string;
  title: string;
  category: string;
  description: string;
  href: string;
  icon: React.ElementType;
  badgeText?: string;
  badgeVariant?: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
}

const ALL_SEARCH_ITEMS: SearchResultItem[] = [
  {
    id: 'wa-1',
    title: 'WhatsApp Business API & Bot Auto-Response',
    category: 'WhatsApp',
    description: 'Pusat kontrol pesan WhatsApp, integrasi bot otomatis, QR code login, dan eskalasi operator.',
    href: '/whatsapp',
    icon: MessageSquare,
    badgeText: 'Live Feed',
    badgeVariant: 'success',
  },
  {
    id: 'ai-1',
    title: 'AI Customer Service Agent',
    category: 'AI CS',
    description: 'Layanan percakapan cerdas berbasis AI untuk menjawab pertanyaan warga Garut 24/7.',
    href: '/ai-cs',
    icon: Bot,
    badgeText: 'Active',
    badgeVariant: 'info',
  },
  {
    id: 'dash-1',
    title: 'Analisis Smart Executive Dashboard',
    category: 'Analisis',
    description: 'Metrik agregat kepuasan publik, statistik SLA harian, dan ringkasan eksekutif.',
    href: '/analisis',
    icon: BarChart3,
    badgeText: 'Analytics',
    badgeVariant: 'info',
  },
  {
    id: 'gis-1',
    title: 'Peta Geospasial & GIS Pemkab Garut',
    category: 'GIS',
    description: 'Pemetaan titik lokasi pengaduan warga, fasilitas umum, dan infrastruktur wilayah Garut.',
    href: '/gis',
    icon: MapPin,
    badgeText: 'Geospatial',
    badgeVariant: 'warning',
  },
  {
    id: 'pengaduan-1',
    title: 'Pusat Pengaduan & Laporan Warga',
    category: 'Pengaduan',
    description: 'Daftar tiket masuk pengaduan warga terkait perizinan, infrastruktur, dan layanan publik.',
    href: '/pengaduan',
    icon: AlertTriangle,
    badgeText: 'Prioritas',
    badgeVariant: 'danger',
  },
  {
    id: 'sla-1',
    title: 'Monitoring SLA & Respons Time',
    category: 'SLA',
    description: 'Laporan kepatuhan batas waktu penanganan (SLA) per bidang teknis Dinas PUPR.',
    href: '/sla',
    icon: Clock,
    badgeText: '98.2% SLA',
    badgeVariant: 'success',
  },
  {
    id: 'pegawai-1',
    title: 'Manajemen Petugas & Operator CS',
    category: 'Pegawai',
    description: 'Status kehadiran operator, beban kerja tiket, dan performa penanganan petugas.',
    href: '/pegawai',
    icon: Users,
    badgeText: 'Staffing',
    badgeVariant: 'neutral',
  },
  {
    id: 'kb-1',
    title: 'Knowledge Base & Dokumen Regulasi',
    category: 'Knowledge Base',
    description: 'Basis pengetahuan dokumen SOP, peraturan bupati, dan panduan layanan publik.',
    href: '/kb',
    icon: BookOpen,
    badgeText: '12.350 Docs',
    badgeVariant: 'info',
  },
];

function SearchContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryParam = searchParams?.get('q') || '';

  const [searchTerm, setSearchTerm] = useState(queryParam);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [prevQuery, setPrevQuery] = useState(queryParam);

  if (queryParam !== prevQuery) {
    setPrevQuery(queryParam);
    setSearchTerm(queryParam);
  }

  const categories = ['All', ...Array.from(new Set(ALL_SEARCH_ITEMS.map((item) => item.category)))];

  const filteredResults = ALL_SEARCH_ITEMS.filter((item) => {
    const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
    const matchesQuery =
      !searchTerm ||
      item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.category.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCategory && matchesQuery;
  });

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchTerm(val);
    if (val.trim()) {
      router.replace(`/search?q=${encodeURIComponent(val.trim())}`, { scroll: false });
    } else {
      router.replace('/search', { scroll: false });
    }
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto pb-10">
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Search className="w-5 h-5 text-[#0F4C81]" />
          Pencarian Modul Command Center
        </h1>
        <p className="text-xs text-slate-500">
          Cari modul layanan publik, tiket pengaduan, atau basis pengetahuan di lingkungan Dinas PUPR Garut.
        </p>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={searchTerm}
          onChange={handleSearchChange}
          placeholder="Ketik kata kunci pencarian (misal: WhatsApp, AI, Pengaduan, GIS)..."
          className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#0F4C81] shadow-2xs"
        />
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              selectedCategory === cat
                ? 'bg-[#0F4C81] text-white'
                : 'bg-white text-slate-600 hover:text-[#0F4C81] border border-slate-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500 border-b border-slate-200 pb-2.5">
        <span>
          Menampilkan <strong className="text-slate-900">{filteredResults.length}</strong> hasil
          {searchTerm && (
            <>
              {' '}
              untuk &quot;<span className="text-[#0F4C81] font-medium">{searchTerm}</span>&quot;
            </>
          )}
        </span>
        <span>Indeks Siap</span>
      </div>

      {filteredResults.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredResults.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.id}
                href={item.href}
                className="group glass-card p-5 hover:border-[#0F4C81]/40 transition-all flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-lg bg-blue-50 text-[#0F4C81] border border-blue-100">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        {item.category}
                      </span>
                    </div>
                    {item.badgeText && <Badge variant={item.badgeVariant || 'info'}>{item.badgeText}</Badge>}
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#0F4C81] transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
                </div>

                <div className="flex items-center text-xs text-[#0F4C81] font-semibold group-hover:translate-x-1 transition-transform">
                  Buka Modul <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="glass-card p-10 text-center space-y-3">
          <Layers className="w-9 h-9 text-slate-400 mx-auto" />
          <h3 className="text-base font-bold text-slate-900">Hasil Tidak Ditemukan</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Tidak ada modul atau layanan yang cocok dengan pencarian &quot;{searchTerm}&quot;.
          </p>
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center h-[45vh] text-slate-500 text-sm">
          Memuat hasil pencarian...
        </div>
      }
    >
      <SearchContent />
    </Suspense>
  );
}
