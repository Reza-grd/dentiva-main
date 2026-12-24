import React, { useState, useEffect, useCallback } from 'react';
import { terjemahkanGalat } from '../../utils/galatDatabase';
import {
  Clock,
  RefreshCw,
  MessageCircle,
  ShieldCheck,
  FileText,
  AlertTriangle,
} from 'lucide-react';
import StatCard from '../ui/StatCard';
import EmptyState from '../ui/EmptyState';
import LoadingSpinner from '../common/LoadingSpinner';
import { cashierShiftService } from '../../services/cashierShiftService';
import { useAuth } from '../../contexts/AuthContext';
import { useClinicSettings } from '../../contexts/ClinicSettingsContext';
import { formatDateID, formatRupiah, getTodayLocal } from '../../utils/dateUtils';
import { normalisasiNomorWa } from '../treatment-plan/DueInstallmentsWidget';

const BUCKET_META = [
  {
    key: '0-30',
    label: '0–30 Hari',
    keterangan: 'Lancar / baru jatuh tempo',
    barClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  },
  {
    key: '31-60',
    label: '31–60 Hari',
    keterangan: 'Perlu pengingat pertama',
    barClass: 'bg-amber-500',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  },
  {
    key: '61-90',
    label: '61–90 Hari',
    keterangan: 'Perlu tindak lanjut intensif',
    barClass: 'bg-orange-500',
    badgeClass: 'bg-orange-500/15 text-orange-700 dark:text-orange-400',
  },
  {
    key: '>90',
    label: '> 90 Hari',
    keterangan: 'Tunggakan lama',
    barClass: 'bg-red-600',
    badgeClass: 'bg-red-500/15 text-red-700 dark:text-red-400',
  },
];

const formatPersen = (val) =>
  `${(Number.isFinite(Number(val)) ? Number(val) : 0).toLocaleString('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  })}%`;

/**
 * Susun tautan wa.me manual untuk pengingat piutang/termin.
 * Sengaja tidak menyertakan diagnosis atau catatan medis pasien.
 */
export function buatTautanPengingatPiutangWa(item, namaKlinik = 'Klinik Gigi') {
  const sapaan = item?.nama_pasien ? `Halo Bapak/Ibu ${item.nama_pasien},` : 'Halo Bapak/Ibu,';
  const jenis = item?.sumber === 'cicilan' ? 'termin pembayaran' : 'tagihan';
  const pesan = [
    sapaan,
    `Kami dari ${namaKlinik} mengingatkan ${jenis} (${item?.referensi || 'Administrasi Klinik'}) tertanggal ${formatDateID(item?.tanggal_acuan)}.`,
    `Sisa yang belum dilunasi sebesar ${formatRupiah(item?.sisa_piutang_idr)}.`,
    'Silakan menghubungi resepsionis kami untuk konfirmasi atau informasi metode pembayaran. Terima kasih.',
  ].join('\n');

  const nomor = normalisasiNomorWa(item?.no_wa || '');
  const encoded = encodeURIComponent(pesan);
  return nomor ? `https://wa.me/${nomor}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/**
 * Tab Piutang (AR Aging) KV1.
 * - Admin: hanya angka agregat (4 bucket, total piutang, collection ratio) tanpa PHI.
 * - Resepsionis: angka agregat + daftar tagihan/termin menunggak dengan tombol "Kirim pengingat WA".
 */
export default function AccountsReceivableTab({ role: propRole, initialAsOf } = {}) {
  const auth = useAuth?.() || {};
  const clinicSettingsCtx = useClinicSettings?.() || {};
  const userRole = propRole || auth.userProfile?.role || 'admin';
  const isResepsionis = userRole === 'resepsionis';
  const namaKlinik = (clinicSettingsCtx.settings?.clinic_name || '').trim() || 'Dentiva Dental Clinic';

  const [asOf, setAsOf] = useState(initialAsOf || getTodayLocal());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [report, setReport] = useState(null);
  const [selectedBucket, setSelectedBucket] = useState('all');

  const loadArAging = useCallback(async () => {
    setLoading(true);
    setError('');
    const res = await cashierShiftService.getArAging(asOf);
    if (res.success && res.data) {
      setReport(res.data);
    } else {
      setReport(null);
      setError(res.error || 'Gagal memuat laporan umur piutang.');
    }
    setLoading(false);
  }, [asOf]);

  useEffect(() => {
    loadArAging();
  }, [loadArAging]);

  const ringkasan = report?.ringkasan || {
    total_piutang_idr: 0,
    total_piutang_tagihan_idr: 0,
    total_piutang_cicilan_idr: 0,
    jumlah_item: 0,
    total_tagihan_periode_idr: 0,
    total_uang_masuk_periode_idr: 0,
    collection_ratio_persen: 0,
  };

  const buckets = report?.buckets || {
    '0-30': { jumlah: 0, total_idr: 0 },
    '31-60': { jumlah: 0, total_idr: 0 },
    '61-90': { jumlah: 0, total_idr: 0 },
    '>90': { jumlah: 0, total_idr: 0 },
  };

  const daftarPiutang = isResepsionis && Array.isArray(report?.daftar_piutang)
    ? report.daftar_piutang
    : [];

  const filteredDaftar = selectedBucket === 'all'
    ? daftarPiutang
    : daftarPiutang.filter((item) => item.bucket === selectedBucket);

  const totalBucketAmount = BUCKET_META.reduce(
    (sum, b) => sum + (Number(buckets[b.key]?.total_idr) || 0),
    0
  );
  const totalBucketCount = BUCKET_META.reduce(
    (sum, b) => sum + (Number(buckets[b.key]?.jumlah) || 0),
    0
  );
  const piutangLama = (Number(buckets['61-90']?.total_idr) || 0) + (Number(buckets['>90']?.total_idr) || 0);

  const collectionTone =
    ringkasan.collection_ratio_persen >= 95
      ? 'baik'
      : ringkasan.collection_ratio_persen >= 80
        ? 'waspada'
        : 'bahaya';

  return (
    <div className="space-y-6">
      {/* Header & Filter Tanggal Acuan */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-text-primary">Umur Piutang (AR Aging)</h2>
          <p className="text-sm text-text-muted mt-0.5">
            Pantau tagihan belum lunas, termin cicilan jatuh tempo, dan rasio penagihan periode berjalan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="ar-as-of-date" className="text-xs font-medium text-text-muted">
            Per tanggal
          </label>
          <input
            id="ar-as-of-date"
            aria-label="Per tanggal"
            type="date"
            value={asOf}
            onChange={(e) => setAsOf(e.target.value)}
            className="rounded-xl border border-border bg-card px-3 py-2 text-sm text-text-primary"
          />
          <button
            type="button"
            onClick={loadArAging}
            aria-label="Muat ulang laporan piutang"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-sm text-text-primary hover:bg-background transition-colors"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">Muat ulang</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-16">
          <LoadingSpinner bentuk="isi" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} />
            <span>{terjemahkanGalat(error)}</span>
          </div>
          <button
            type="button"
            onClick={loadArAging}
            className="shrink-0 rounded-lg border border-red-300 dark:border-red-800 px-3 py-1 text-xs font-medium hover:bg-red-100 dark:hover:bg-red-900/40"
          >
            Coba lagi
          </button>
        </div>
      ) : (
        <>
          {/* Kartu Ringkasan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Total Piutang"
              value={formatRupiah(ringkasan.total_piutang_idr)}
              tone={ringkasan.total_piutang_idr > 0 ? 'waspada' : 'baik'}
              hint={`Tagihan ${formatRupiah(ringkasan.total_piutang_tagihan_idr)} · Cicilan ${formatRupiah(ringkasan.total_piutang_cicilan_idr)}`}
            />
            <StatCard
              label="Item Menunggak"
              value={`${ringkasan.jumlah_item} item`}
              hint={`Per ${formatDateID(report?.as_of || asOf)}`}
            />
            <StatCard
              label="Collection Ratio"
              value={formatPersen(ringkasan.collection_ratio_persen)}
              tone={collectionTone}
              hint={`Masuk ${formatRupiah(ringkasan.total_uang_masuk_periode_idr)} / ${formatRupiah(ringkasan.total_tagihan_periode_idr)}`}
            />
            <StatCard
              label="Tunggakan > 60 Hari"
              value={formatRupiah(piutangLama)}
              tone={piutangLama > 0 ? 'bahaya' : 'baik'}
              hint={`${(buckets['61-90']?.jumlah || 0) + (buckets['>90']?.jumlah || 0)} item perlu prioritas`}
            />
          </div>

          {/* 4 Bucket Umur Piutang */}
          <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-text-primary flex items-center gap-2">
                  <Clock size={17} className="text-accent-primary" />
                  Distribusi 4 Bucket Umur Piutang
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  Dihitung dari tanggal tagihan / jatuh tempo termin sampai dengan {formatDateID(report?.as_of || asOf)}.
                </p>
              </div>
              <div className="text-xs font-medium text-text-muted tabular-nums">
                Total {totalBucketCount} item · {formatRupiah(totalBucketAmount)}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {BUCKET_META.map((b) => {
                const dataBucket = buckets[b.key] || { jumlah: 0, total_idr: 0 };
                const porsi =
                  ringkasan.total_piutang_idr > 0
                    ? (dataBucket.total_idr / ringkasan.total_piutang_idr) * 100
                    : 0;

                return (
                  <div
                    key={b.key}
                    data-testid={`ar-bucket-${b.key}`}
                    className="rounded-xl border border-border bg-background/50 p-4 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${b.badgeClass}`}>
                        {b.label}
                      </span>
                      <span className="text-xs text-text-muted tabular-nums">
                        {dataBucket.jumlah} item
                      </span>
                    </div>
                    <div>
                      <div className="text-lg font-semibold text-text-primary tabular-nums">
                        {formatRupiah(dataBucket.total_idr)}
                      </div>
                      <div className="text-xs text-text-muted mt-0.5">{b.keterangan}</div>
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-text-muted mb-1 tabular-nums">
                        <span>Porsi piutang</span>
                        <span>{formatPersen(porsi)}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-border overflow-hidden" aria-hidden="true">
                        <div
                          className={`h-full rounded-full ${b.barClass}`}
                          style={{ width: `${Math.min(100, porsi)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Privasi Admin vs Daftar Penagihan Resepsionis */}
          {!isResepsionis ? (
            <div className="rounded-xl border border-border bg-background/60 px-4 py-3.5 text-xs text-text-muted flex items-start gap-2.5">
              <ShieldCheck size={16} className="text-accent-primary shrink-0 mt-0.5" />
              <span>
                Tampilan Admin hanya menyajikan angka agregat umur piutang dan rasio penagihan tanpa nama pasien,
                nomor kontak, atau informasi klinis (kepatuhan privasi data pasien). Penagihan per pasien dilakukan
                oleh tim Resepsionis.
              </span>
            </div>
          ) : (
            <section className="rounded-2xl border border-border bg-card overflow-hidden">
              <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-text-primary">
                    Daftar Tagihan & Termin Menunggak
                  </h3>
                  <p className="text-xs text-text-muted">
                    Kirim pengingat pembayaran manual via WhatsApp (tanpa informasi diagnosis medis).
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter bucket umur piutang">
                  {[{ key: 'all', label: 'Semua' }, ...BUCKET_META].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setSelectedBucket(opt.key)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                        selectedBucket === opt.key
                          ? 'bg-accent-primary text-white border-transparent'
                          : 'bg-background text-text-muted border-border hover:text-text-primary'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredDaftar.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    compact
                    icon={FileText}
                    title="Tidak ada piutang menunggak pada filter ini"
                    description="Semua tagihan dan termin jatuh tempo pada kategori umur ini sudah lunas."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-background/60 border-b border-border text-xs text-text-muted">
                      <tr>
                        <th className="px-4 py-3 text-left font-medium">Pasien</th>
                        <th className="px-3 py-3 text-left font-medium">Referensi</th>
                        <th className="px-3 py-3 text-left font-medium">Umur</th>
                        <th className="px-3 py-3 text-right font-medium">Total / Terbayar</th>
                        <th className="px-3 py-3 text-right font-medium">Sisa Piutang</th>
                        <th className="px-4 py-3 text-right font-medium">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border tabular-nums">
                      {filteredDaftar.map((item) => {
                        const meta = BUCKET_META.find((b) => b.key === item.bucket) || BUCKET_META[0];
                        const waUrl = buatTautanPengingatPiutangWa(item, namaKlinik);

                        return (
                          <tr
                            key={`${item.sumber}-${item.ref_id}`}
                            className="hover:bg-background/40 transition-colors"
                          >
                            <td className="px-4 py-3">
                              <div className="font-medium text-text-primary">
                                {item.nama_pasien || 'Pasien'}
                              </div>
                              <div className="text-xs text-text-muted">{item.no_rm || '-'}</div>
                            </td>
                            <td className="px-3 py-3">
                              <div className="font-medium text-text-primary">{item.referensi}</div>
                              <div className="text-xs text-text-muted">
                                {item.sumber === 'cicilan' ? 'Cicilan Paket' : 'Tagihan Kunjungan'} ·{' '}
                                {formatDateID(item.tanggal_acuan)}
                              </div>
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${meta.badgeClass}`}>
                                {item.umur_hari} hari ({item.bucket})
                              </span>
                            </td>
                            <td className="px-3 py-3 text-right whitespace-nowrap">
                              <div className="text-text-primary">{formatRupiah(item.total_tagihan_idr)}</div>
                              <div className="text-xs text-text-muted">
                                Dibayar {formatRupiah(item.sudah_bayar_idr)}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-right font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
                              {formatRupiah(item.sisa_piutang_idr)}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                              >
                                <MessageCircle size={13} />
                                Kirim pengingat WA
                              </a>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
