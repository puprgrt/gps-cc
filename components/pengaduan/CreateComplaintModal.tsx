'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, PlusCircle, Loader2 } from 'lucide-react';
import type { ComplaintTicket, ComplaintPriority, BidangPUPR } from '@/domain/models';
import { ENTRANCE_VARIANTS, getMinimalVariants } from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { AnimatedDialog } from '@/components/ui/animated-dialog';

interface CreateComplaintModalProps {
  isOpen: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (data: Partial<ComplaintTicket>) => Promise<boolean>;
}

const KECAMATAN_GARUT = [
  'Garut Kota', 'Tarogong Kidul', 'Tarogong Kaler', 'Samarang', 'Pasirwangi',
  'Bayongbong', 'Cilawu', 'Cikajang', 'Banyuresmi', 'Leles', 'Kadungora',
  'Cibatu', 'Kersamanah', 'Malangbong', 'Karangpawitan', 'Wanaraja', 'Pangatikan',
  'Sucinaraja', 'Cisurupan', 'Sukaresmi', 'Cigedug', 'Banjarwangi', 'Singajaya',
  'Peundeuy', 'Cihurip', 'Cikamat', 'Pakenjeng', 'Pamulihan', 'Bungbulang',
  'Mekarmukti', 'Carengceng', 'Talegong', 'Cisewu', 'Caringin', 'Cibalong',
  'Pameungpeuk', 'Cikelet'
];

const BIDANG_OPTIONS: { id: BidangPUPR; label: string }[] = [
  { id: 'BINA_MARGA', label: 'Bina Marga (Jalan & Jembatan)' },
  { id: 'SDA', label: 'Sumber Daya Air (SDA)' },
  { id: 'BANGUNAN_GEDUNG', label: 'Bangunan' },
  { id: 'AMPL', label: 'Air Minum & Penyehatan Lingkungan (AMPL)' },
  { id: 'PENATAAN_RUANG', label: 'Penataan Ruang' },
  { id: 'JASA_KONSTRUKSI', label: 'Jasa Konstruksi' },
  { id: 'SEKRETARIAT', label: 'Sekretariat' },
];

export function CreateComplaintModal({
  isOpen,
  isSubmitting,
  onClose,
  onSubmit,
}: CreateComplaintModalProps) {
  const { isMinimal } = useMotionPreferences();
  const [pelapor, setPelapor] = useState('');
  const [nomorKontak, setNomorKontak] = useState('');
  const [lokasi, setLokasi] = useState('');
  const [kecamatan, setKecamatan] = useState('Garut Kota');
  const [bidang, setBidang] = useState<BidangPUPR>('BINA_MARGA');
  const [kategori, setKategori] = useState('Kerusakan Jalan');
  const [prioritas, setPrioritas] = useState<ComplaintPriority>('NORMAL');
  const [judul, setJudul] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [assignedOperator, setAssignedOperator] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const errorVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.fadeUp)
    : ENTRANCE_VARIANTS.fadeUp;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!pelapor.trim() || !lokasi.trim() || !judul.trim()) {
      setFormError('Nama pelapor, lokasi, dan judul pengaduan wajib diisi.');
      return;
    }

    const selectedBidangObj = BIDANG_OPTIONS.find((b) => b.id === bidang);

    const payload: Partial<ComplaintTicket> = {
      pelapor: pelapor.trim(),
      nomorKontak: nomorKontak.trim(),
      lokasi: lokasi.trim(),
      kecamatan,
      bidang,
      bidangLabel: selectedBidangObj?.label || bidang,
      kategori: kategori.trim() || 'Pengaduan Layanan',
      prioritas,
      judul: judul.trim(),
      deskripsi: deskripsi.trim() || judul.trim(),
      assignedOperator: assignedOperator.trim() || 'Operator Command Center',
      source: 'MANUAL',
    };

    const success = await onSubmit(payload);
    if (success) {
      setPelapor('');
      setNomorKontak('');
      setLokasi('');
      setJudul('');
      setDeskripsi('');
      setAssignedOperator('');
      onClose();
    }
  };

  return (
    <AnimatedDialog
      open={isOpen}
      onClose={isSubmitting ? undefined : onClose}
      closeOnBackdrop={!isSubmitting}
      closeOnEscape={!isSubmitting}
      ariaLabel="Catat Pengaduan Warga Baru"
      zIndexClass="z-50"
      panelClassName="my-auto w-full max-w-2xl"
    >
      <div className="bg-white w-full p-6 rounded-2xl border border-slate-200 shadow-xl relative max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Tutup modal pengaduan"
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 mb-1">
          <PlusCircle className="w-5 h-5 text-[#0F4C81]" />
          <h2 className="text-base font-bold text-slate-900">Catat Pengaduan Warga Baru</h2>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          Pendaftaran tiket pengaduan manual oleh operator Dinas PUPR Kabupaten Garut.
        </p>

        <AnimatePresence>
          {formError && (
            <motion.div
              key={formError}
              variants={errorVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="p-3 mb-4 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700"
            >
              {formError}
            </motion.div>
          )}
        </AnimatePresence>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Nama Pelapor <span className="text-rose-600">*</span>
              </label>
              <input
                required
                value={pelapor}
                onChange={(e) => setPelapor(e.target.value)}
                placeholder="Contoh: Bpk. Kurnia / Warga RW 05"
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 outline-none focus:bg-white focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Nomor Kontak / WhatsApp
              </label>
              <input
                value={nomorKontak}
                onChange={(e) => setNomorKontak(e.target.value)}
                placeholder="Contoh: 081234567890"
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 outline-none focus:bg-white focus:border-[#0F4C81]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Lokasi Detail <span className="text-rose-600">*</span>
              </label>
              <input
                required
                value={lokasi}
                onChange={(e) => setLokasi(e.target.value)}
                placeholder="Contoh: Jl. Pembangunan No. 12, Kp. Sukaregang"
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 outline-none focus:bg-white focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Kecamatan
              </label>
              <select
                value={kecamatan}
                onChange={(e) => setKecamatan(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 outline-none focus:bg-white focus:border-[#0F4C81] cursor-pointer"
              >
                {KECAMATAN_GARUT.map((kec) => (
                  <option key={kec} value={kec}>
                    {kec}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Bidang PUPR
              </label>
              <select
                value={bidang}
                onChange={(e) => {
                  const b = e.target.value as BidangPUPR;
                  setBidang(b);
                  if (b === 'BINA_MARGA') setKategori('Kerusakan Jalan');
                  else if (b === 'SDA') setKategori('Sungai & Pengendalian Banjir');
                  else if (b === 'BANGUNAN_GEDUNG') setKategori('Bangunan / PBG');
                  else if (b === 'AMPL') setKategori('Drainase & Sanitasi');
                  else if (b === 'PENATAAN_RUANG') setKategori('Tata Ruang / KRK');
                }}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 outline-none focus:bg-white focus:border-[#0F4C81] cursor-pointer"
              >
                {BIDANG_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Kategori Permasalahan
              </label>
              <input
                value={kategori}
                onChange={(e) => setKategori(e.target.value)}
                placeholder="Contoh: Kerusakan Jalan, Irigasi"
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 outline-none focus:bg-white focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Tingkat Prioritas
              </label>
              <select
                value={prioritas}
                onChange={(e) => setPrioritas(e.target.value as ComplaintPriority)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 outline-none focus:bg-white focus:border-[#0F4C81] cursor-pointer"
              >
                <option value="NORMAL">NORMAL</option>
                <option value="TINGGI">TINGGI</option>
                <option value="KRITIS">KRITIS (Darurat)</option>
                <option value="RENDAH">RENDAH</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Judul Pengaduan <span className="text-rose-600">*</span>
            </label>
            <input
              required
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Contoh: Jalan Ambles Rawan Kecelakaan di Dekat Jembatan"
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 outline-none focus:bg-white focus:border-[#0F4C81]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Keterangan / Rincian Pengaduan
            </label>
            <textarea
              rows={3}
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              placeholder="Jelaskan kondisi kronologi kerusakan atau permohonan penanganan..."
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-900 outline-none focus:bg-white focus:border-[#0F4C81] resize-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Petugas / Operator yang Ditugaskan
            </label>
            <input
              value={assignedOperator}
              onChange={(e) => setAssignedOperator(e.target.value)}
              placeholder="Contoh: TRC Bina Marga / Tim OP Irigasi SDA"
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 outline-none focus:bg-white focus:border-[#0F4C81]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold transition-all active:scale-95 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-1.5 px-5 py-2 bg-[#0F4C81] hover:bg-[#0B3A63] disabled:opacity-50 text-white font-bold rounded-lg transition-all active:scale-95 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Mendaftarkan...
                </>
              ) : (
                <>
                  <PlusCircle className="w-3.5 h-3.5" /> Daftarkan Tiket
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </AnimatedDialog>
  );
}
