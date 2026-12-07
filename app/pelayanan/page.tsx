import Link from 'next/link';
import { ArrowUpRight, Bot, Building2, ClipboardCheck, MessageCircle, ShieldCheck } from 'lucide-react';

const services = [
  { title: 'PBG & Penilaian Bangunan', description: 'Akses pengajuan dan pemantauan penilaian bangunan gedung melalui SIPEKA.', href: '/sipeka', icon: Building2, tag: 'SIPEKA' },
  { title: 'Pengaduan Infrastruktur', description: 'Catat, telusuri, dan tindak lanjuti laporan jalan, jembatan, drainase, dan infrastruktur lainnya.', href: '/pengaduan', icon: MessageCircle, tag: 'Pengaduan' },
  { title: 'Survei Kepuasan Masyarakat', description: 'Buka formulir survei kepuasan masyarakat dan pantau pengaturannya melalui modul SPMS.', href: '/spms/survei', icon: ClipboardCheck, tag: 'SKM' },
  { title: 'Asisten Informasi PURI', description: 'Dapatkan informasi awal mengenai layanan dan kanal pelayanan Dinas PUPR Kabupaten Garut.', href: '/ai-cs', icon: Bot, tag: 'PURI AI' },
];

export default function PelayananPage() {
  return (
    <section className="mx-auto w-full max-w-6xl space-y-6 py-4">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#176B45]">Pemerintah Kabupaten Garut · Dinas PUPR</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#123B63] sm:text-3xl">Pusat Akses Pelayanan</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">Pilih kanal layanan yang tersedia. Setiap tautan membuka modul operasional terkait; layanan yang belum terintegrasi tidak ditampilkan sebagai formulir aktif.</p>
      </header>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {services.map((service) => {
          const Icon = service.icon;
          return (
            <Link key={service.href} href={service.href} className="group flex min-h-40 items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[#8AA997] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#123B63]">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EAF2ED] text-[#176B45]"><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2"><span className="text-sm font-bold text-slate-900">{service.title}</span><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">{service.tag}</span></span>
                <span className="mt-2 block text-xs leading-relaxed text-slate-600">{service.description}</span>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#123B63]">Buka layanan <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></span>
              </span>
            </Link>
          );
        })}
      </div>
      <p className="flex items-start gap-2 rounded-xl border border-[#D8E5DC] bg-[#F4F8F5] p-4 text-xs leading-relaxed text-slate-600"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#176B45]" /> Akses dan ketersediaan fitur mengikuti hak pengguna serta konfigurasi sistem.</p>
    </section>
  );
}
