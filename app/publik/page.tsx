'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck,
  MapPin,
  PhoneCall,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { CommandCenterAssetRecord } from '@/lib/commandCenterAnalytics';

const DynamicInfrastructureMap = dynamic(
  () => import('@/components/command-center/InfrastructureLeafletMap'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[420px] w-full items-center justify-center bg-[#071326] text-xs font-mono text-slate-400">
        Memuat Peta Infrastruktur Garut...
      </div>
    ),
  }
);

interface PublicTicketDetail {
  id: string;
  ticket_number: string;
  title: string;
  description: string;
  category?: string;
  status: string;
  priority: string;
  department: string;
  district: string;
  location_text: string;
  reporter_name: string;
  reporter_phone_masked: string;
  created_at: string;
  sla_hours?: number;
  target_completion_at?: string;
  current_handler_level?: string;
  disposition_notes?: string;
  assigned_upt?: string;
  assigned_field_team?: string;
  is_sla_breached?: boolean;
  photo_url?: string;
  completion_proof?: {
    photo_url: string;
    submitted_at: string;
    notes?: string;
    verified_by_name?: string;
    verified_at?: string;
    approval_status?: string;
    official_notes?: string;
  } | null;
}

interface PublicPortalData {
  summary: {
    total_incidents: number;
    active_incidents: number;
    resolved_incidents: number;
    sla_compliance_rate: number;
    total_public_assets: number;
    total_public_packages: number;
  };
  assets: Array<{
    id: string;
    permanent_id: string;
    asset_code: string;
    name: string;
    category: string;
    asset_type: string;
    bidang: string;
    district: string;
    village: string;
    condition_status: string;
    damage_percentage: number;
    damage_category: string;
    current_valuation: number;
    geo_type: string;
    coordinates: unknown;
    photo_primary_url?: string;
    photo_before_url?: string;
    photo_after_url?: string;
    last_inspection_date?: string;
  }>;
  packages: Array<{
    id: string;
    package_code: string;
    name: string;
    bidang: string;
    fiscal_year: number;
    ceiling_amount: number;
    contract_amount: number;
    contractor_name: string;
    progress_physical: number;
    progress_financial: number;
    status: string;
    district: string;
    location_text: string;
    latitude?: number | null;
    longitude?: number | null;
  }>;
}

const GARUT_KECAMATAN_OPTIONS = [
  'Tarogong Kidul',
  'Tarogong Kaler',
  'Garut Kota',
  'Samarang',
  'Pasirwangi',
  'Cisurupan',
  'Sukaresmi',
  'Cikajang',
  'Cilawu',
  'Karangpawitan',
  'Wanaraja',
  'Sucinaraja',
  'Pangatikan',
  'Sukawening',
  'Karangtengah',
  'Banyuresmi',
  'Leuwigoong',
  'Cibatu',
  'Kersamanah',
  'Malangbong',
  'Balubur Limbangan',
  'Selaawi',
  'Cibiuk',
  'Kadungora',
  'Leles',
  'Bayongbong',
  'Cigedug',
  'Banjarwangi',
  'Singajaya',
  'Peundeuy',
  'Cihurip',
  'Cisompet',
  'Pakenjeng',
  'Pamulihan',
  'Bungbulang',
  'Mekarmukti',
  'Caringin',
  'Cidaun',
  'Cisewu',
  'Talegong',
  'Pameungpeuk',
  'Cibalong',
];

const BIDANG_OPTIONS = [
  { value: 'BINA_MARGA', label: 'Bina Marga (Jalan, Jembatan & Gorong-gorong)' },
  { value: 'SUMBER_DAYA_AIR', label: 'Sumber Daya Air (Irigasi, Bendung & Tanggul)' },
  { value: 'CIPTA_KARYA', label: 'Cipta Karya (Drainase Kota & Bangunan Gedung)' },
  { value: 'PERUMAHAN_KAWASAN_PERMUKIMAN', label: 'Perumahan & Permukiman (Sanitasi & Air Minum)' },
  { value: 'TATA_RUANG', label: 'Tata Ruang & Zonasi' },
];

function statusColor(status: string) {
  switch (status) {
    case 'SELESAI':
    case 'SELESAI_DISETUJUI':
      return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40';
    case 'MENUNGGU_PERSETUJUAN':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    case 'DALAM_PENGERJAAN':
      return 'bg-blue-500/20 text-blue-400 border-blue-500/40';
    case 'DISPOSISI':
      return 'bg-purple-500/20 text-purple-300 border-purple-500/40';
    default:
      return 'bg-slate-500/20 text-slate-300 border-slate-500/40';
  }
}

function PublicPortalContent() {
  const searchParams = useSearchParams();
  const initialTicket = searchParams.get('ticket') || '';

  const [ticketQuery, setTicketQuery] = useState(initialTicket);
  const [activeTicket, setActiveTicket] = useState<PublicTicketDetail | null>(null);
  const [searchingTicket, setSearchingTicket] = useState(false);
  const [ticketError, setTicketError] = useState<string | null>(null);

  const [portalData, setPortalData] = useState<PublicPortalData | null>(null);

  // Filter state for catalog
  const [catalogFilter, setCatalogFilter] = useState<'all' | 'assets' | 'packages'>('all');
  const [catalogSearch, setCatalogSearch] = useState('');

  // Complaint submission form state
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<{
    ticketNumber: string;
    message: string;
  } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [form, setForm] = useState({
    pelapor: '',
    nomorKontak: '',
    judul: '',
    deskripsi: '',
    bidang: 'BINA_MARGA',
    kecamatan: 'Tarogong Kidul',
    lokasi: '',
    fotoUrl: '',
    latitude: '' as string | number,
    longitude: '' as string | number,
  });

  // Fetch portal catalog on mount
  useEffect(() => {
    async function loadPortal() {
      try {
        const res = await fetch('/api/public/portal');
        if (res.ok) {
          const json = await res.json();
          if (json.success) {
            setPortalData(json);
          }
        }
      } catch (err) {
        console.error('Gagal memuat portal publik:', err);
      }
    }
    void loadPortal();
  }, []);

  // Search ticket function
  const handleSearchTicket = React.useCallback(async (ticketToSearch?: string) => {
    const code = (ticketToSearch || ticketQuery).trim();
    if (!code) return;

    setSearchingTicket(true);
    setTicketError(null);
    try {
      const res = await fetch(`/api/public/portal?ticket=${encodeURIComponent(code)}`);
      const json = await res.json();
      if (res.ok && json.success) {
        setActiveTicket(json.ticket);
        setTicketQuery(code);
      } else {
        setActiveTicket(null);
        setTicketError(json.error || 'Nomor tiket tidak ditemukan.');
      }
    } catch {
      setActiveTicket(null);
      setTicketError('Terjadi kesalahan jaringan saat mencari tiket.');
    } finally {
      setSearchingTicket(false);
    }
  }, [ticketQuery]);

  useEffect(() => {
    if (!initialTicket) return;
    const timer = setTimeout(() => {
      void handleSearchTicket(initialTicket);
    }, 0);
    return () => clearTimeout(timer);
  }, [initialTicket, handleSearchTicket]);

  // GPS auto-locate
  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolokasi tidak didukung oleh peramban Anda.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
        }));
      },
      (err) => {
        console.warn('Geolocation error:', err);
        alert('Gagal mendeteksi lokasi GPS. Pastikan izin lokasi aktif.');
      }
    );
  };

  // Submit complaint
  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    try {
      const res = await fetch('/api/public/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pelapor: form.pelapor,
          nomorKontak: form.nomorKontak,
          judul: form.judul,
          deskripsi: form.deskripsi,
          bidang: form.bidang,
          kecamatan: form.kecamatan,
          lokasi: form.lokasi || `${form.kecamatan}, Kabupaten Garut`,
          fotoUrl: form.fotoUrl || undefined,
          latitude: form.latitude ? Number(form.latitude) : null,
          longitude: form.longitude ? Number(form.longitude) : null,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        setSubmitSuccess({
          ticketNumber: json.ticket_number,
          message: json.message,
        });
        setTicketQuery(json.ticket_number);
        void handleSearchTicket(json.ticket_number);
        // Reset form
        setForm({
          pelapor: '',
          nomorKontak: '',
          judul: '',
          deskripsi: '',
          bidang: 'BINA_MARGA',
          kecamatan: 'Tarogong Kidul',
          lokasi: '',
          fotoUrl: '',
          latitude: '',
          longitude: '',
        });
      } else {
        setSubmitError(json.error || 'Gagal mengirimkan pengaduan.');
      }
    } catch {
      setSubmitError('Terjadi kesalahan jaringan saat mengirimkan pengaduan.');
    } finally {
      setSubmitting(false);
    }
  };

  const portalAssets = portalData?.assets;
  const portalPackages = portalData?.packages;

  // Convert publishable assets to map format
  const mapAssets: CommandCenterAssetRecord[] = useMemo(() => {
    if (!portalAssets) return [];
    return portalAssets.map((a) => {
      let lat = -7.22;
      let lng = 107.9;
      if (
        Array.isArray(a.coordinates) &&
        a.coordinates.length >= 2 &&
        typeof a.coordinates[0] === 'number'
      ) {
        lng = a.coordinates[0];
        lat = a.coordinates[1];
      }
      return {
        id: a.id,
        asset_code: a.asset_code,
        name: a.name,
        category: a.category,
        asset_type: a.asset_type,
        bidang: a.bidang,
        district: a.district,
        village: a.village,
        latitude: lat,
        longitude: lng,
        geometry_type: a.geo_type,
        geojson:
          a.geo_type !== 'Point' && a.coordinates
            ? { type: a.geo_type, coordinates: a.coordinates }
            : null,
        condition: a.condition_status,
        updated_at: a.last_inspection_date,
      };
    });
  }, [portalAssets]);

  // Filter catalog cards
  const filteredAssets = useMemo(() => {
    if (!portalAssets) return [];
    if (catalogFilter === 'packages') return [];
    return portalAssets.filter((a) => {
      const q = catalogSearch.toLowerCase();
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.asset_code.toLowerCase().includes(q) ||
        a.district.toLowerCase().includes(q)
      );
    });
  }, [portalAssets, catalogFilter, catalogSearch]);

  const filteredPackages = useMemo(() => {
    if (!portalPackages) return [];
    if (catalogFilter === 'assets') return [];
    return portalPackages.filter((p) => {
      const q = catalogSearch.toLowerCase();
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.package_code.toLowerCase().includes(q) ||
        p.contractor_name.toLowerCase().includes(q) ||
        p.district.toLowerCase().includes(q)
      );
    });
  }, [portalPackages, catalogFilter, catalogSearch]);

  return (
    <div className="min-h-screen bg-[#071326] text-slate-100 antialiased selection:bg-[#F4B400] selection:text-[#071326]">
      {/* Top Identity Banner */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#0F4C81] via-[#F4B400] to-[#10B981]" />

      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-[#0B1A30]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#0F4C81] to-[#0A3359] border border-amber-400/40 text-[#F4B400] shadow-md">
              <ShieldCheck size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black tracking-wider text-[#F4B400] uppercase">
                  Pemerintah Kabupaten Garut
                </span>
                <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.2 font-mono text-[9px] font-bold text-amber-300">
                  PORTAL PUBLIK
                </span>
              </div>
              <h1 className="text-sm font-extrabold text-white sm:text-base">
                Dinas Pekerjaan Umum & Penataan Ruang
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <a
              href="#lacak-tiket"
              className="hidden rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white md:inline-block"
            >
              Lacak Pengaduan
            </a>
            <a
              href="#buat-pengaduan"
              className="hidden rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white md:inline-block"
            >
              Lapor Kerusakan
            </a>
            <a
              href="#katalog-infrastruktur"
              className="hidden rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white md:inline-block"
            >
              Katalog & Peta
            </a>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
            >
              <span>Akses Internal</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800 bg-gradient-to-b from-[#0B1A30] via-[#091527] to-[#071326] px-4 py-12 sm:px-6 sm:py-16">
        <div className="pointer-events-none absolute -right-20 -top-20 h-96 w-96 rounded-full bg-[#0F4C81]/20 blur-3xl" />
        <div className="pointer-events-none absolute -left-20 bottom-0 h-80 w-80 rounded-full bg-[#F4B400]/10 blur-3xl" />

        <div className="mx-auto max-w-5xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-[#F4B400]">
            <Sparkles size={14} />
            <span>Transparansi Infrastruktur & Layanan Cepat Tanggap PUPR Garut</span>
          </div>

          <h2 className="mt-4 text-2xl font-black tracking-tight text-white sm:text-4xl lg:text-5xl">
            Satu Pintu Informasi Infrastruktur & Pengaduan Warga Garut
          </h2>

          <p className="mx-auto mt-4 max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Pantau progres perbaikan jalan, jembatan, irigasi, dan drainase secara langsung. Lacak
            status penanganan pengaduan Anda secara transparan dari tingkat pimpinan, bidang teknis,
            hingga petugas lapangan UPT.
          </p>

          {/* Quick Stats Banner */}
          {portalData?.summary && (
            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-center">
                <p className="text-[11px] font-bold text-slate-400">Total Pengaduan</p>
                <p className="mt-1 font-mono text-xl font-black text-white sm:text-2xl tabular-nums">
                  {portalData.summary.total_incidents}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-center">
                <p className="text-[11px] font-bold text-slate-400">Pekerjaan Selesai</p>
                <p className="mt-1 font-mono text-xl font-black text-emerald-400 sm:text-2xl tabular-nums">
                  {portalData.summary.resolved_incidents}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-center">
                <p className="text-[11px] font-bold text-slate-400">Kepatuhan SLA</p>
                <p className="mt-1 font-mono text-xl font-black text-[#F4B400] sm:text-2xl tabular-nums">
                  {portalData.summary.sla_compliance_rate.toFixed(1)}%
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-center">
                <p className="text-[11px] font-bold text-slate-400">Aset Publik Terdata</p>
                <p className="mt-1 font-mono text-xl font-black text-blue-400 sm:text-2xl tabular-nums">
                  {portalData.summary.total_public_assets}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Main Container */}
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 space-y-12">
        {/* SECTION 1: LACAK STATUS PENGADUAN */}
        <section id="lacak-tiket" className="scroll-mt-20">
          <div className="rounded-2xl border border-slate-800 bg-[#0B1A30] p-6 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
              <div>
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#F4B400]">
                  Layanan Mandiri Warga
                </span>
                <h3 className="text-lg font-black text-white sm:text-xl">
                  Lacak Status Pengaduan Infrastruktur
                </h3>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Clock size={14} className="text-amber-400" />
                <span>Terhubung langsung ke Command Center Dinas PUPR Garut</span>
              </div>
            </div>

            {/* Ticket Search Bar */}
            <div className="mt-6">
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search
                    size={18}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={ticketQuery}
                    onChange={(e) => setTicketQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && void handleSearchTicket()}
                    placeholder="Masukkan Nomor Tiket (contoh: TKT-20261210-024 atau TKT-20261210-025)..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/90 py-3 pl-11 pr-4 text-sm font-mono text-white placeholder-slate-500 focus:border-[#F4B400] focus:outline-none focus:ring-1 focus:ring-[#F4B400]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleSearchTicket()}
                  disabled={searchingTicket || !ticketQuery.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F4C81] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#155d9e] disabled:opacity-50"
                >
                  <Search size={16} />
                  <span>{searchingTicket ? 'Mencari...' : 'Periksa Tiket'}</span>
                </button>
              </div>

              {/* Sample Ticket Chips */}
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-400">Contoh tiket aktif untuk diuji:</span>
                {['TKT-20261210-024', 'TKT-20261210-025', 'TKT-20261208-011'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setTicketQuery(c);
                      void handleSearchTicket(c);
                    }}
                    className="rounded border border-slate-700 bg-slate-800/80 px-2 py-0.5 font-mono text-amber-300 hover:border-amber-400 hover:bg-slate-700"
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {/* Error Message */}
            {ticketError && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs font-medium text-rose-300">
                <AlertCircle size={16} className="shrink-0 text-rose-400" />
                <span>{ticketError}</span>
              </div>
            )}

            {/* Ticket Result Display */}
            {activeTicket && (
              <div className="mt-6 rounded-xl border border-slate-700/80 bg-slate-900/90 p-5 space-y-6">
                {/* Result Header */}
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-lg font-black text-[#F4B400]">
                        {activeTicket.ticket_number}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-xs font-bold ${statusColor(
                          activeTicket.status
                        )}`}
                      >
                        {(activeTicket.status || 'DIPROSES').replace(/_/g, ' ')}
                      </span>
                    </div>
                    <h4 className="mt-1 text-base font-bold text-white">{activeTicket.title}</h4>
                    <p className="mt-1 text-xs text-slate-400">
                      Pelapor: <span className="text-slate-300">{activeTicket.reporter_name}</span>{' '}
                      · Kontak Terverifikasi: {activeTicket.reporter_phone_masked}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="rounded-lg border border-slate-800 bg-black/40 p-2">
                      <QRCodeSVG
                        value={`https://pupr.garutkab.go.id/publik?ticket=${activeTicket.ticket_number}`}
                        size={64}
                        bgColor="#000000"
                        fgColor="#F4B400"
                        level="M"
                      />
                    </div>
                  </div>
                </div>

                {/* Tracking Milestones / Disposition Stage */}
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Posisi Penanganan Berjenjang
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {[
                      { level: 'PIMPINAN', label: '1. Pimpinan Kadis/Sekdis' },
                      { level: 'SEKRETARIAT', label: '2. Sekretariat Dinas' },
                      { level: 'BIDANG', label: '3. Bidang Teknis PUPR' },
                      { level: 'UPT', label: '4. Kantor UPT Wilayah' },
                      { level: 'TIM_LAPANGAN', label: '5. Tim Lapangan & Mandor' },
                    ].map((step, idx) => {
                      const levels = ['PIMPINAN', 'SEKRETARIAT', 'BIDANG', 'UPT', 'TIM_LAPANGAN'];
                      const currentIdx = levels.indexOf(activeTicket.current_handler_level || 'BIDANG');
                      const isPast = idx < currentIdx;
                      const isCurrent = idx === currentIdx;

                      return (
                        <div
                          key={step.level}
                          className={`rounded-lg border p-2.5 text-center text-xs ${
                            isCurrent
                              ? 'border-[#F4B400] bg-[#F4B400]/15 font-bold text-[#F4B400]'
                              : isPast
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                : 'border-slate-800 bg-slate-900/50 text-slate-500'
                          }`}
                        >
                          <p className="text-[10px]">{step.label}</p>
                          <p className="mt-1 font-semibold">
                            {isCurrent ? 'Aktif Menangani' : isPast ? 'Telah Disposisi' : 'Tahap Berikutnya'}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-lg border border-slate-800 bg-[#071326] p-3">
                    <p className="text-[11px] font-bold text-slate-400">Lokasi Kejadian</p>
                    <p className="mt-1 text-xs font-semibold text-slate-200">
                      {activeTicket.location_text}
                    </p>
                    <p className="text-[11px] text-amber-300">Kecamatan {activeTicket.district}</p>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#071326] p-3">
                    <p className="text-[11px] font-bold text-slate-400">Penugasan UPT & Lapangan</p>
                    <p className="mt-1 text-xs font-semibold text-slate-200">
                      {activeTicket.assigned_upt || 'UPT Wilayah Terkait'}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Regu: {activeTicket.assigned_field_team || 'Tim Reaksi Cepat'}
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#071326] p-3">
                    <p className="text-[11px] font-bold text-slate-400">Target Waktu (SLA)</p>
                    <p className="mt-1 text-xs font-semibold text-slate-200">
                      {activeTicket.sla_hours ? `${activeTicket.sla_hours} Jam Penyelesaian` : 'Sesuai SOP'}
                    </p>
                    <p
                      className={`text-[11px] font-bold ${
                        activeTicket.is_sla_breached ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {activeTicket.is_sla_breached
                        ? 'ESKALASI OTOMATIS: Terlambat'
                        : 'Sesuai Standar Pelayanan (On-Track)'}
                    </p>
                  </div>
                </div>

                {/* Description */}
                <div className="rounded-lg border border-slate-800 bg-[#071326] p-3.5">
                  <p className="text-[11px] font-bold text-slate-400">Rincian Laporan:</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {activeTicket.description}
                  </p>
                </div>

                {/* Official Completion Proof Gate (If available) */}
                {activeTicket.completion_proof && (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-4">
                    <div className="flex items-center gap-2 border-b border-emerald-500/30 pb-2">
                      <FileCheck className="text-emerald-400" size={18} />
                      <h5 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                        Bukti Penyelesaian Lapangan & Verifikasi Pejabat Berwenang
                      </h5>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <p className="text-[11px] font-bold text-slate-400">
                          Foto Hasil Pekerjaan di Lapangan:
                        </p>
                        <div className="mt-1.5 overflow-hidden rounded-lg border border-slate-700 bg-black">
                          <img
                            src={activeTicket.completion_proof.photo_url}
                            alt="Bukti Pekerjaan Selesai"
                            className="h-44 w-full object-cover"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src =
                                '/simaset-uploads/sample-jalan-after.svg';
                            }}
                          />
                        </div>
                      </div>

                      <div className="space-y-2 text-xs">
                        <div>
                          <span className="text-slate-400">Status Persetujuan: </span>
                          <span className="font-bold text-emerald-400">
                            {activeTicket.completion_proof.approval_status || 'DISETUJUI RESMI'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">Pejabat Verifikator: </span>
                          <span className="font-semibold text-slate-200">
                            {activeTicket.completion_proof.verified_by_name ||
                              'Kepala Seksi / Pejabat Pembuat Komitmen'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">Waktu Verifikasi: </span>
                          <span className="font-mono text-slate-300">
                            {activeTicket.completion_proof.verified_at
                              ? new Date(activeTicket.completion_proof.verified_at).toLocaleString(
                                  'id-ID'
                                )
                              : '-'}
                          </span>
                        </div>
                        {activeTicket.completion_proof.official_notes && (
                          <div className="rounded border border-emerald-500/20 bg-emerald-900/30 p-2 text-emerald-200">
                            <span className="font-bold">Catatan Pejabat: </span>
                            {activeTicket.completion_proof.official_notes}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* SECTION 2: FORM PENGADUAN WARGA */}
        <section id="buat-pengaduan" className="scroll-mt-20">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Info Box */}
            <div className="rounded-2xl border border-slate-800 bg-[#0B1A30] p-6 lg:col-span-1 space-y-4">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#F4B400]">
                Partisipasi Publik
              </span>
              <h3 className="text-lg font-black text-white">Lapor Kerusakan Infrastruktur</h3>
              <p className="text-xs leading-relaxed text-slate-300">
                Warga Kabupaten Garut dapat melaporkan langsung kerusakan jalan, jembatan amblas,
                saluran irigasi jebol, atau genangan air perkotaan.
              </p>

              <div className="space-y-3 pt-2 text-xs text-slate-300">
                <div className="flex items-start gap-2.5">
                  <div className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-blue-500/20 text-blue-400">
                    <PhoneCall size={13} />
                  </div>
                  <div>
                    <p className="font-bold text-white">Notifikasi WhatsApp Otomatis</p>
                    <p className="text-slate-400">
                      Anda akan menerima tanda terima dan pembaruan berkala langsung ke nomor WhatsApp
                      Anda.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-emerald-500/20 text-emerald-400">
                    <ShieldCheck size={13} />
                  </div>
                  <div>
                    <p className="font-bold text-white">SLA Terukur & Pasti</p>
                    <p className="text-slate-400">
                      Setiap laporan memiliki target batas waktu penanganan (SLA) dengan eskalasi
                      otomatis jika terlambat.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-amber-500/20 text-amber-400">
                    <Sparkles size={13} />
                  </div>
                  <div>
                    <p className="font-bold text-white">Penyambungan ke SIMASET</p>
                    <p className="text-slate-400">
                      Laporan kerusakan otomatis dikaitkan dengan identitas aset permanen untuk
                      perencanaan anggaran pemeliharaan.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Complaint Form */}
            <div className="rounded-2xl border border-slate-800 bg-[#0B1A30] p-6 lg:col-span-2">
              <h4 className="text-base font-bold text-white">Formulir Laporan Pengaduan Warga</h4>

              {submitSuccess && (
                <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs space-y-2">
                  <div className="flex items-center gap-2 font-bold text-emerald-400">
                    <CheckCircle2 size={16} />
                    <span>Laporan Berhasil Diterima!</span>
                  </div>
                  <p className="text-slate-200">{submitSuccess.message}</p>
                  <div className="inline-flex items-center gap-2 rounded bg-black/40 px-3 py-1 font-mono text-sm font-black text-[#F4B400]">
                    Nomor Tiket Anda: {submitSuccess.ticketNumber}
                  </div>
                  <p className="text-slate-400">
                    Silakan gunakan nomor tiket di atas pada kotak pencarian di atas untuk memantau
                    perkembangan pekerjaan.
                  </p>
                </div>
              )}

              {submitError && (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                  <AlertCircle size={15} className="shrink-0 text-rose-400" />
                  <span>{submitError}</span>
                </div>
              )}

              <form onSubmit={handleSubmitComplaint} className="mt-4 space-y-4 text-xs">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block font-bold text-slate-300">Nama Lengkap Pelapor *</label>
                    <input
                      type="text"
                      required
                      value={form.pelapor}
                      onChange={(e) => setForm({ ...form, pelapor: e.target.value })}
                      placeholder="Contoh: Ahmad Hidayat"
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white placeholder-slate-500 focus:border-[#F4B400] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-300">Nomor WhatsApp Aktif *</label>
                    <input
                      type="tel"
                      required
                      value={form.nomorKontak}
                      onChange={(e) => setForm({ ...form, nomorKontak: e.target.value })}
                      placeholder="Contoh: 081234567890"
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white placeholder-slate-500 focus:border-[#F4B400] focus:outline-none font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block font-bold text-slate-300">Kategori Infrastruktur *</label>
                    <select
                      value={form.bidang}
                      onChange={(e) => setForm({ ...form, bidang: e.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-[#F4B400] focus:outline-none"
                    >
                      {BIDANG_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-300">Kecamatan Lokasi *</label>
                    <select
                      value={form.kecamatan}
                      onChange={(e) => setForm({ ...form, kecamatan: e.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-[#F4B400] focus:outline-none"
                    >
                      {GARUT_KECAMATAN_OPTIONS.map((kec) => (
                        <option key={kec} value={kec}>
                          {kec}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-300">
                    Alamat Detail / Titik Patokan *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.lokasi}
                    onChange={(e) => setForm({ ...form, lokasi: e.target.value })}
                    placeholder="Contoh: Jl. Raya Samarang Km 4 depan Pasar Simpang, Desa Tarogong"
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white placeholder-slate-500 focus:border-[#F4B400] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-300">Judul Pengaduan *</label>
                  <input
                    type="text"
                    required
                    value={form.judul}
                    onChange={(e) => setForm({ ...form, judul: e.target.value })}
                    placeholder="Contoh: Lubang Menganga Sedalam 20cm di Lajur Kiri Samarang"
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white placeholder-slate-500 focus:border-[#F4B400] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-300">
                    Rincian Kerusakan & Dampak Terhadap Warga *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={form.deskripsi}
                    onChange={(e) => setForm({ ...form, deskripsi: e.target.value })}
                    placeholder="Jelaskan kondisi kerusakan secara detail, potensi bahaya kecelakaan, atau dampaknya terhadap warga..."
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white placeholder-slate-500 focus:border-[#F4B400] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block font-bold text-slate-300">
                      Link / URL Foto Bukti Lapangan
                    </label>
                    <input
                      type="url"
                      value={form.fotoUrl}
                      onChange={(e) => setForm({ ...form, fotoUrl: e.target.value })}
                      placeholder="https://... atau upload foto"
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white placeholder-slate-500 focus:border-[#F4B400] focus:outline-none font-mono"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-slate-300">Koordinat GPS (Opsional)</label>
                      <button
                        type="button"
                        onClick={handleGetLocation}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F4B400] hover:underline"
                      >
                        <MapPin size={12} />
                        <span>Deteksi Lokasi Saya</span>
                      </button>
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="any"
                        placeholder="Latitude"
                        value={form.latitude}
                        onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white placeholder-slate-500 focus:border-[#F4B400] focus:outline-none font-mono text-[11px]"
                      />
                      <input
                        type="number"
                        step="any"
                        placeholder="Longitude"
                        value={form.longitude}
                        onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white placeholder-slate-500 focus:border-[#F4B400] focus:outline-none font-mono text-[11px]"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0F4C81] to-[#155d9e] px-6 py-3 text-sm font-bold text-white transition hover:opacity-95 disabled:opacity-50"
                  >
                    <Send size={15} />
                    <span>{submitting ? 'Mengirimkan...' : 'Kirim Laporan Pengaduan'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>

        {/* SECTION 3: PETA & KATALOG INFRASTRUKTUR PUBLIK */}
        <section id="katalog-infrastruktur" className="scroll-mt-20">
          <div className="rounded-2xl border border-slate-800 bg-[#0B1A30] p-6 shadow-xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#F4B400]">
                  Peta Spasial & Informasi Terbuka
                </span>
                <h3 className="text-lg font-black text-white sm:text-xl">
                  Peta Sebaran Aset & Proyek Pekerjaan Garut
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  Transparansi data aset infrastruktur jalan, jembatan, irigasi, dan progres paket
                  pekerjaan fisik tahun anggaran berjalan.
                </p>
              </div>

              {/* View Switchers */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setCatalogFilter('all')}
                    className={`rounded-md px-3 py-1 font-bold transition ${
                      catalogFilter === 'all'
                        ? 'bg-[#0F4C81] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Semua ({portalData?.assets?.length || 0 + (portalData?.packages?.length || 0)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatalogFilter('assets')}
                    className={`rounded-md px-3 py-1 font-bold transition ${
                      catalogFilter === 'assets'
                        ? 'bg-[#0F4C81] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Aset SIMASET ({portalData?.assets?.length || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatalogFilter('packages')}
                    className={`rounded-md px-3 py-1 font-bold transition ${
                      catalogFilter === 'packages'
                        ? 'bg-[#0F4C81] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Paket Pekerjaan ({portalData?.packages?.length || 0})
                  </button>
                </div>
              </div>
            </div>

            {/* Interactive GIS Map */}
            <div className="overflow-hidden rounded-xl border border-slate-700/80">
              <DynamicInfrastructureMap
                assets={mapAssets}
                incidents={[]}
                cameras={[]}
                height="460px"
              />
            </div>

            {/* Search in Catalog */}
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Cari nama ruas jalan, kode aset, kontraktor, atau kecamatan..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-[#F4B400] focus:outline-none"
                />
              </div>
            </div>

            {/* Cards Grid: Assets & Packages */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {/* Assets Cards */}
              {filteredAssets.map((asset) => (
                <div
                  key={asset.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 transition hover:border-amber-400/50 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded bg-[#0F4C81]/25 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-300">
                        {asset.asset_code}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                          asset.condition_status === 'BAIK'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : asset.condition_status === 'RUSAK_RINGAN'
                              ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                              : asset.condition_status === 'RUSAK_SEDANG'
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                        }`}
                      >
                        {(asset.condition_status || 'BAIK').replace(/_/g, ' ')}
                      </span>
                    </div>

                    <h4 className="text-xs font-bold text-white line-clamp-2">{asset.name}</h4>
                    <p className="text-[11px] text-slate-400">
                      Kecamatan {asset.district} · {asset.category || 'Infrastruktur'}
                    </p>

                    <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono">
                      <span>Kerusakan: {asset.damage_percentage ?? 0}%</span>
                      <span>Valuasi: Rp {((asset.current_valuation || 0) / 1e6).toFixed(0)} Jt</span>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between">
                    <Link
                      href={`/aset/${asset.asset_code}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#F4B400] hover:underline"
                    >
                      <Eye size={12} />
                      <span>Paspor Digital Aset</span>
                    </Link>
                    <span className="font-mono text-[10px] text-slate-500">{asset.geo_type}</span>
                  </div>
                </div>
              ))}

              {/* Packages Cards */}
              {filteredPackages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 transition hover:border-emerald-400/50 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                        {pkg.package_code}
                      </span>
                      <span className="rounded border border-slate-700 bg-black/40 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                        TA {pkg.fiscal_year}
                      </span>
                    </div>

                    <h4 className="text-xs font-bold text-white line-clamp-2">{pkg.name}</h4>
                    <p className="text-[11px] text-slate-400">
                      Penyedia: <span className="text-slate-200">{pkg.contractor_name}</span> ·{' '}
                      {pkg.district}
                    </p>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">Fisik:</span>
                        <span className="font-mono font-bold text-emerald-400">
                          {pkg.progress_physical}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full bg-emerald-500 transition-all"
                          style={{ width: `${Math.min(100, pkg.progress_physical)}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span>Nilai Kontrak:</span>
                      <span className="font-bold text-white">
                        Rp {(pkg.contract_amount / 1e6).toFixed(0)} Jt
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between">
                    <span className="text-[10px] text-slate-400">Bidang: {pkg.bidang}</span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      {pkg.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {filteredAssets.length === 0 && filteredPackages.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">
                Tidak ada data aset atau paket pekerjaan yang cocok dengan pencarian Anda.
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 bg-[#0B1A30] py-8 text-xs text-slate-400">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-bold text-white">Dinas Pekerjaan Umum dan Penataan Ruang</p>
            <p className="text-slate-500">Pemerintah Kabupaten Garut, Provinsi Jawa Barat</p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <Link href="/command-center" className="text-[#F4B400] hover:underline">
              GPS Command Center
            </Link>
            <Link href="/login" className="hover:text-white">
              Login Petugas
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function PublicPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#071326] text-xs font-mono text-slate-300">
          Memuat Portal Publik Garut...
        </div>
      }
    >
      <PublicPortalContent />
    </Suspense>
  );
}
