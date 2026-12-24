import React, { useState, useEffect, useCallback } from 'react';
import { terjemahkanGalat } from '../../utils/galatDatabase';
import {
  RefreshCw,
  SlidersHorizontal,
  Info,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  XCircle,
  MinusCircle,
  ChevronDown,
  ChevronRight,
  X,
} from 'lucide-react';
import StatCard from '../ui/StatCard';
import LoadingSpinner from '../common/LoadingSpinner';
import {
  pnlKpiService,
  AMBANG_KPI_DEFAULT,
  LABEL_BASIS_BAHAN,
  LABEL_BASIS_SDM,
} from '../../services/pnlKpiService';
import { formatRupiah, getTodayLocal } from '../../utils/dateUtils';

const formatPersen = (val) => {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
  return `${Number(val).toLocaleString('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  })}%`;
};

const pad2 = (n) => String(n).padStart(2, '0');

const hitungRentangPreset = (preset) => {
  const todayStr = getTodayLocal();
  const [y, m] = todayStr.split('-').map(Number);

  if (preset === 'bulan_lalu') {
    const prevYear = m === 1 ? y - 1 : y;
    const prevMonth = m === 1 ? 12 : m - 1;
    const lastDay = new Date(prevYear, prevMonth, 0).getDate();
    return {
      start: `${prevYear}-${pad2(prevMonth)}-01`,
      end: `${prevYear}-${pad2(prevMonth)}-${pad2(lastDay)}`,
    };
  }

  if (preset === 'kuartal_ini') {
    const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
    return {
      start: `${y}-${pad2(qStartMonth)}-01`,
      end: todayStr,
    };
  }

  return {
    start: `${y}-${pad2(m)}-01`,
    end: todayStr,
  };
};

const LAMPU_META = {
  hijau: {
    label: 'Sehat',
    icon: CheckCircle2,
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
    dotClass: 'bg-emerald-500',
  },
  kuning: {
    label: 'Perlu Perhatian',
    icon: AlertCircle,
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
    dotClass: 'bg-amber-500',
  },
  merah: {
    label: 'Waspada',
    icon: XCircle,
    badgeClass: 'bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30',
    dotClass: 'bg-red-500',
  },
  netral: {
    label: 'Belum Ada Data',
    icon: MinusCircle,
    badgeClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
    dotClass: 'bg-slate-400',
  },
};

const DAFTAR_FIELD_AMBANG = [
  { key: 'collection_ratio_min_pct', label: 'Rasio Uang Masuk (minimal %)' },
  { key: 'bahan_ratio_max_pct', label: 'Rasio Biaya Bahan (maksimal %)' },
  { key: 'lab_ratio_max_pct', label: 'Rasio Biaya Lab Gigi (maksimal %)' },
  { key: 'sdm_ratio_max_pct', label: 'Rasio Biaya Dokter & Tim (maksimal %)' },
  { key: 'overhead_ratio_max_pct', label: 'Rasio Total Beban Klinik (maksimal %)' },
  { key: 'case_acceptance_min_pct', label: 'Tingkat Persetujuan Paket (minimal %)' },
  { key: 'aging_lancar_min_pct', label: 'Piutang Lancar 0–30 Hari (minimal %)' },
];

/**
 * Tab Laba Rugi & KPI Klinik Gigi (KV3 · Modul C).
 * Khusus admin/owner, 100% agregat non-PHI, bahasa awam tanpa istilah teknis.
 */
export default function LabaRugiKpiTab({ initialStartDate, initialEndDate } = {}) {
  const defaultRange = hitungRentangPreset('bulan_ini');
  const [startDate, setStartDate] = useState(initialStartDate || defaultRange.start);
  const [endDate, setEndDate] = useState(initialEndDate || defaultRange.end);
  const [presetAktif, setPresetAktif] = useState(initialStartDate ? 'kustom' : 'bulan_ini');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pnl, setPnl] = useState(null);
  const [kpi, setKpi] = useState(null);
  const [opexTerbuka, setOpexTerbuka] = useState(true);

  // Modal pengaturan ambang KPI
  const [modalAmbangTerbuka, setModalAmbangTerbuka] = useState(false);
  const [formAmbang, setFormAmbang] = useState({ ...AMBANG_KPI_DEFAULT });
  const [savingAmbang, setSavingAmbang] = useState(false);
  const [errorAmbang, setErrorAmbang] = useState('');
  const [pesanSuksesAmbang, setPesanSuksesAmbang] = useState('');

  const muatLaporan = useCallback(async () => {
    if (startDate && endDate && startDate > endDate) {
      setError('Tanggal mulai tidak boleh lebih besar dari tanggal akhir.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    const res = await pnlKpiService.getPnlAndKpi(startDate, endDate);
    if (res.success && res.data) {
      setPnl(res.data.pnl);
      setKpi(res.data.kpi);
      if (res.data.kpi?.ambang) {
        setFormAmbang({ ...AMBANG_KPI_DEFAULT, ...res.data.kpi.ambang });
      }
    } else {
      setPnl(null);
      setKpi(null);
      setError(res.error || 'Gagal memuat laporan laba rugi dan KPI.');
    }
    setLoading(false);
  }, [startDate, endDate]);

  useEffect(() => {
    muatLaporan();
  }, [muatLaporan]);

  useEffect(() => {
    if (!modalAmbangTerbuka) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setModalAmbangTerbuka(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalAmbangTerbuka]);

  const pilihPreset = (preset) => {
    const r = hitungRentangPreset(preset);
    setPresetAktif(preset);
    setStartDate(r.start);
    setEndDate(r.end);
  };

  const handleSimpanAmbang = async (e) => {
    e.preventDefault();
    setErrorAmbang('');
    setPesanSuksesAmbang('');

    for (const f of DAFTAR_FIELD_AMBANG) {
      const val = Number(formAmbang[f.key]);
      if (!Number.isFinite(val) || val < 0 || val > 100) {
        setErrorAmbang(`Nilai "${f.label}" harus berada antara 0 sampai 100.`);
        return;
      }
    }

    setSavingAmbang(true);
    const res = await pnlKpiService.simpanAmbangKpi(formAmbang);
    setSavingAmbang(false);
    if (!res.success) {
      setErrorAmbang(res.error || 'Gagal menyimpan ambang KPI.');
      return;
    }
    setPesanSuksesAmbang('Target indikator kesehatan klinik berhasil diperbarui.');
    setModalAmbangTerbuka(false);
    await muatLaporan();
  };

  const pendapatan = pnl?.pendapatan || {
    uang_masuk_idr: 0,
    total_tagihan_idr: 0,
    selisih_tagihan_vs_kas_idr: 0,
  };
  const hpp = pnl?.hpp || {
    bahan_idr: 0,
    basis_bahan: 'kosong',
    lab_gigi_idr: 0,
    total_hpp_idr: 0,
  };
  const sdm = pnl?.sdm || {
    jasa_medis_dokter_idr: 0,
    gaji_tim_idr: 0,
    bonus_penyesuaian_idr: 0,
    total_sdm_idr: 0,
    basis_sdm: 'kosong',
    is_estimasi: false,
  };
  const operasional = pnl?.operasional || {
    total_operasional_idr: 0,
    per_kategori: [],
  };
  const memo = pnl?.memo || {
    pembelian_stok_bahan_idr: 0,
    pengeluaran_gaji_idr: 0,
    payroll_draft_idr: 0,
    order_lab_belum_dicatat_idr: 0,
  };

  const totalBebanKlinik =
    (Number(hpp.total_hpp_idr) || 0)
    + (Number(sdm.total_sdm_idr) || 0)
    + (Number(operasional.total_operasional_idr) || 0);

  const labaKotor = Number(pnl?.laba_kotor_idr) || 0;
  const labaBersih = Number(pnl?.laba_bersih_owner_idr) || 0;
  const labelBasisBahan = LABEL_BASIS_BAHAN[hpp.basis_bahan] || LABEL_BASIS_BAHAN.kosong;
  const labelBasisSdm = LABEL_BASIS_SDM[sdm.basis_sdm] || LABEL_BASIS_SDM.kosong;
  const indikatorList = Array.isArray(kpi?.indikator) ? kpi.indikator : [];

  return (
    <div className="space-y-6">
      {/* Header & Pemilih Periode */}
      <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-text-primary">Laporan Laba Rugi & Indikator Klinik</h2>
            <p className="text-xs sm:text-sm text-text-muted mt-0.5">
              Ringkasan keuntungan bersih pemilik klinik dan 7 indikator kesehatan usaha berbasis uang yang benar-benar diterima.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setErrorAmbang('');
                setModalAmbangTerbuka(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium bg-bg-secondary text-text-primary border border-border hover:border-accent-primary transition-colors"
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              Atur Target Indikator
            </button>
            <button
              type="button"
              onClick={muatLaporan}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium bg-accent-primary text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
              Muat Ulang
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-2 border-t border-border">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Pilihan cepat periode">
            {[
              { id: 'bulan_ini', label: 'Bulan Ini' },
              { id: 'bulan_lalu', label: 'Bulan Lalu' },
              { id: 'kuartal_ini', label: 'Kuartal Ini' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => pilihPreset(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  presetAktif === p.id
                    ? 'bg-accent-primary/15 text-accent-primary border-accent-primary/40'
                    : 'bg-bg-secondary text-text-muted border-border hover:text-text-primary'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex flex-col gap-1 text-xs text-text-muted">
              <span>Dari tanggal</span>
              <input
                type="date"
                aria-label="Dari tanggal"
                value={startDate}
                onChange={(e) => {
                  setPresetAktif('kustom');
                  setStartDate(e.target.value);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-bg-secondary border border-border text-xs sm:text-sm text-text-primary"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-text-muted">
              <span>Sampai tanggal</span>
              <input
                type="date"
                aria-label="Sampai tanggal"
                value={endDate}
                onChange={(e) => {
                  setPresetAktif('kustom');
                  setEndDate(e.target.value);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-bg-secondary border border-border text-xs sm:text-sm text-text-primary"
              />
            </label>
          </div>
        </div>
      </div>

      {pesanSuksesAmbang && (
        <div role="status" className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-sm">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>{pesanSuksesAmbang}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-center gap-2 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 text-sm">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{terjemahkanGalat(error)}</span>
        </div>
      )}

      {loading ? (
        <div className="py-16 flex justify-center">
          <LoadingSpinner bentuk="isi" />
        </div>
      ) : pnl && (
        <>
          {/* Ringkasan Basis Perhitungan (Bahasa Awam) */}
          <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <Info size={16} className="text-accent-primary shrink-0" aria-hidden="true" />
                <span>Basis Perhitungan Laporan</span>
              </div>
              {sdm.is_estimasi && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                  <AlertTriangle size={13} aria-hidden="true" />
                  Perkiraan (belum disetujui)
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                Uang masuk = kas
              </span>
              <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20">
                {labelBasisBahan}
              </span>
              <span className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                sdm.is_estimasi
                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'
                  : 'bg-[var(--color-accent)]/10 text-[var(--color-accent)] border-[var(--color-accent)]/20'
              }`}>
                {labelBasisSdm}
              </span>
            </div>

            {Array.isArray(pnl.catatan_basis) && pnl.catatan_basis.length > 0 && (
              <ul className="space-y-1 text-xs text-text-muted list-disc pl-5">
                {pnl.catatan_basis.map((kalimat, idx) => (
                  <li key={idx}>{kalimat}</li>
                ))}
              </ul>
            )}
          </div>

          {/* 4 Kartu Ringkasan Utama */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label="Uang Masuk (Kas)"
              value={formatRupiah(pendapatan.uang_masuk_idr)}
              hint={`Pembanding tagihan: ${formatRupiah(pendapatan.total_tagihan_idr)}`}
              tone="baik"
            />
            <StatCard
              label="Laba Kotor"
              value={formatRupiah(labaKotor)}
              hint={`Margin kotor: ${formatPersen(pnl.laba_kotor_persen)}`}
            />
            <StatCard
              label="Total Beban Klinik"
              value={formatRupiah(totalBebanKlinik)}
              hint="Bahan + lab + dokter & tim + operasional"
            />
            <StatCard
              label="Laba Bersih Owner"
              value={formatRupiah(labaBersih)}
              hint={`Margin bersih: ${formatPersen(pnl.margin_bersih_persen)}`}
              tone={labaBersih >= 0 ? 'baik' : 'bahaya'}
            />
          </div>

          {/* Tabel Laba Rugi Berjenjang */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-border flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-bold text-text-primary">Rincian Laba Rugi Berjenjang</h3>
              <span className="text-xs text-text-muted">
                {pnl.periode?.start_date} s/d {pnl.periode?.end_date}
              </span>
            </div>

            <div className="divide-y divide-border text-sm">
              {/* Pendapatan */}
              <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 bg-emerald-500/5">
                <div>
                  <div className="font-semibold text-text-primary">Uang Masuk (Basis Kas)</div>
                  <div className="text-xs text-text-muted">
                    Pembanding total tagihan periode ini: {formatRupiah(pendapatan.total_tagihan_idr)}
                    {Number(pendapatan.selisih_tagihan_vs_kas_idr) !== 0
                      ? ` (selisih ${formatRupiah(pendapatan.selisih_tagihan_vs_kas_idr)})`
                      : ''}
                  </div>
                </div>
                <div className="font-bold text-emerald-700 dark:text-emerald-400 text-right whitespace-nowrap">
                  {formatRupiah(pendapatan.uang_masuk_idr)}
                </div>
              </div>

              {/* HPP */}
              <div className="px-4 sm:px-5 py-3 space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Biaya Langsung Tindakan
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="text-text-primary">
                    (-) Biaya Bahan Habis Pakai
                    <span className="ml-2 text-xs text-text-muted">({labelBasisBahan})</span>
                  </div>
                  <div className="font-medium text-text-primary whitespace-nowrap">
                    -{formatRupiah(hpp.bahan_idr)}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="text-text-primary">(-) Biaya Laboratorium Gigi</div>
                  <div className="font-medium text-text-primary whitespace-nowrap">
                    -{formatRupiah(hpp.lab_gigi_idr)}
                  </div>
                </div>
              </div>

              {/* Laba Kotor */}
              <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 bg-bg-secondary/60">
                <div className="font-bold text-text-primary">
                  = Laba Kotor
                  <span className="ml-2 text-xs font-normal text-text-muted">
                    ({formatPersen(pnl.laba_kotor_persen)} dari uang masuk)
                  </span>
                </div>
                <div className="font-bold text-text-primary whitespace-nowrap">
                  {formatRupiah(labaKotor)}
                </div>
              </div>

              {/* Biaya Dokter & Tim */}
              <div className="px-4 sm:px-5 py-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                    Biaya Dokter & Tim ({labelBasisSdm})
                  </span>
                  {sdm.is_estimasi && (
                    <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                      Perkiraan (belum disetujui)
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="text-text-primary">(-) Jasa Medis Dokter</div>
                  <div className="font-medium text-text-primary whitespace-nowrap">
                    -{formatRupiah(sdm.jasa_medis_dokter_idr)}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="text-text-primary">(-) Gaji & Tunjangan Tim</div>
                  <div className="font-medium text-text-primary whitespace-nowrap">
                    -{formatRupiah(sdm.gaji_tim_idr)}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="text-text-primary">(-) Bonus & Penyesuaian</div>
                  <div className="font-medium text-text-primary whitespace-nowrap">
                    -{formatRupiah(sdm.bonus_penyesuaian_idr)}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 pt-1 border-t border-border/60 font-semibold">
                  <div className="text-text-primary">Subtotal Biaya Dokter & Tim</div>
                  <div className="text-text-primary whitespace-nowrap">
                    -{formatRupiah(sdm.total_sdm_idr)}
                  </div>
                </div>
              </div>

              {/* Sewa & Biaya Operasional */}
              <div className="px-4 sm:px-5 py-3 space-y-2">
                <button
                  type="button"
                  onClick={() => setOpexTerbuka((v) => !v)}
                  className="w-full flex items-center justify-between gap-3 text-left"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold text-text-primary">
                    {opexTerbuka ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                    (-) Sewa & Biaya Operasional
                  </span>
                  <span className="font-semibold text-text-primary whitespace-nowrap">
                    -{formatRupiah(operasional.total_operasional_idr)}
                  </span>
                </button>
                {opexTerbuka && (
                  <div className="pl-5 space-y-1.5 pt-1">
                    {Array.isArray(operasional.per_kategori) && operasional.per_kategori.length > 0 ? (
                      operasional.per_kategori.map((item) => (
                        <div key={item.kategori} className="flex items-center justify-between gap-3 text-xs sm:text-sm text-text-muted">
                          <span>{item.kategori}</span>
                          <span className="whitespace-nowrap">-{formatRupiah(item.jumlah_idr)}</span>
                        </div>
                      ))
                    ) : (
                      <div className="text-xs text-text-muted">Tidak ada biaya operasional lain pada periode ini.</div>
                    )}
                  </div>
                )}
              </div>

              {/* Laba Bersih Owner */}
              <div className={`px-4 sm:px-5 py-4 flex items-center justify-between gap-3 ${
                labaBersih >= 0 ? 'bg-emerald-500/10' : 'bg-red-500/10'
              }`}>
                <div>
                  <div className="text-base font-bold text-text-primary">= Laba Bersih Owner</div>
                  <div className="text-xs text-text-muted">
                    Margin bersih: {formatPersen(pnl.margin_bersih_persen)} dari uang masuk
                  </div>
                </div>
                <div className={`text-lg font-extrabold whitespace-nowrap ${
                  labaBersih >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}>
                  {formatRupiah(labaBersih)}
                </div>
              </div>
            </div>
          </div>

          {/* Memo Informasi Anti Hitung Ganda */}
          <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-text-primary">
                Catatan Informasi (Tidak Dihitung Dua Kali)
              </h3>
              <p className="text-xs text-text-muted mt-0.5">
                Pos di bawah ini sengaja dikeluarkan dari biaya operasional karena nilainya sudah diwakili oleh sumber utama di atas atau belum dicatat pembayarannya.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-bg-secondary border border-border">
                <div className="text-xs text-text-muted">Memo: Pembelian stok bahan</div>
                <div className="text-base font-bold text-text-primary mt-1">
                  {formatRupiah(memo.pembelian_stok_bahan_idr)}
                </div>
                <div className="text-xs text-text-muted mt-1">
                  Dikeluarkan dari biaya operasional agar tidak dobel dengan biaya bahan per tindakan.
                </div>
              </div>
              <div className="p-3 rounded-xl bg-bg-secondary border border-border">
                <div className="text-xs text-text-muted">Memo: Pengeluaran Gaji</div>
                <div className="text-base font-bold text-text-primary mt-1">
                  {formatRupiah(memo.pengeluaran_gaji_idr)}
                </div>
                <div className="text-xs text-text-muted mt-1">
                  Dikeluarkan dari biaya operasional karena sudah diwakili daftar penggajian disetujui.
                </div>
              </div>
              <div className="p-3 rounded-xl bg-bg-secondary border border-border">
                <div className="text-xs text-text-muted">Memo: Order lab belum dicatat</div>
                <div className="text-base font-bold text-text-primary mt-1">
                  {formatRupiah(memo.order_lab_belum_dicatat_idr)}
                </div>
                <div className="text-xs text-text-muted mt-1">
                  Tagihan lab berjalan yang belum dicatat sebagai pengeluaran lunas.
                </div>
              </div>
            </div>
            {Number(memo.payroll_draft_idr) > 0 && (
              <div className="text-xs text-text-muted">
                Catatan tambahan — Perkiraan draf penggajian (belum disetujui):{' '}
                <strong className="text-text-primary">{formatRupiah(memo.payroll_draft_idr)}</strong>.
              </div>
            )}
          </div>

          {/* 7 Kartu Indikator Kesehatan Klinik (KPI) */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-text-primary">
                  7 Indikator Kesehatan Klinik Gigi
                </h3>
                <p className="text-xs text-text-muted">
                  Acuan umum klinik gigi — target tiap indikator dapat disesuaikan dengan karakter klinik Anda.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {indikatorList.map((item) => {
                const meta = LAMPU_META[item.status_lampu] || LAMPU_META.netral;
                const LampuIcon = meta.icon;
                const simbolTarget = item.arah === 'min' ? '≥' : '≤';
                return (
                  <div
                    key={item.kode}
                    data-testid={`kpi-card-${item.kode}`}
                    className="bg-card border border-border rounded-2xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-sm text-text-primary">{item.label}</div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border shrink-0 ${meta.badgeClass}`}
                        >
                          <LampuIcon size={12} aria-hidden="true" />
                          {meta.label}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-extrabold text-text-primary">
                          {formatPersen(item.nilai_persen)}
                        </span>
                        <span className="text-xs text-text-muted">
                          Target {simbolTarget} {formatPersen(item.target_persen)}
                        </span>
                      </div>
                      <p className="text-xs text-text-muted leading-relaxed">{item.penjelasan}</p>
                    </div>
                    <p className="text-[11px] text-text-muted pt-2 border-t border-border/60 italic">
                      {item.catatan_acuan}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Modal Pengaturan Ambang KPI */}
      {modalAmbangTerbuka && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-modal-ambang-kpi"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <h3 id="judul-modal-ambang-kpi" className="text-base font-bold text-text-primary">
                Atur Target Indikator Kesehatan Klinik
              </h3>
              <button
                type="button"
                aria-label="Tutup modal target indikator"
                onClick={() => setModalAmbangTerbuka(false)}
                className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-secondary"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-text-muted">
              Sesuaikan batas persentase (0–100%) untuk menentukan status lampu indikator klinik Anda.
            </p>

            {errorAmbang && (
              <div role="alert" className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 text-xs">
                {errorAmbang}
              </div>
            )}

            <form onSubmit={handleSimpanAmbang} className="space-y-3">
              {DAFTAR_FIELD_AMBANG.map((f) => (
                <label key={f.key} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-text-primary">{f.label}</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    aria-label={f.label}
                    value={formAmbang[f.key] ?? ''}
                    onChange={(e) =>
                      setFormAmbang((prev) => ({
                        ...prev,
                        [f.key]: e.target.value,
                      }))
                    }
                    className="w-24 px-2.5 py-1.5 rounded-lg bg-bg-secondary border border-border text-right text-sm text-text-primary"
                  />
                </label>
              ))}

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setFormAmbang({ ...AMBANG_KPI_DEFAULT })}
                  className="px-3 py-2 rounded-xl text-xs font-medium text-text-muted hover:text-text-primary bg-bg-secondary border border-border"
                >
                  Reset Acuan Umum
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalAmbangTerbuka(false)}
                    className="px-3 py-2 rounded-xl text-xs sm:text-sm font-medium bg-bg-secondary text-text-primary border border-border"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingAmbang}
                    className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-accent-primary text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {savingAmbang ? 'Menyimpan…' : 'Simpan Target'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
