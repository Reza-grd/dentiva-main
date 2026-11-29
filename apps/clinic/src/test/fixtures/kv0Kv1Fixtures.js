/**
 * Fixture resmi bersama untuk KV0 (Laporan Profitabilitas Agregat) &
 * KV1 (Tutup Kasir Harian + Piutang / AR Aging).
 *
 * Dipakai bersama oleh tes Vitest dan skrip tangkapan layar Playwright agar
 * seluruh angka, nama kolom kontrak RPC, dan konsistensi penjumlahan 100% identik.
 *
 * Verifikasi aritmetika KV0 (`report_profitability_summary`):
 * - Implan Gigi          : jual 18.000.000 | bahan 4.000.000 | ovh 1.000.000 | modal 5.000.000 | margin 13.000.000 (72,22%)
 * - Pemasangan Behel     : jual 15.000.000 | bahan 3.600.000 | ovh   900.000 | modal 4.500.000 | margin 10.500.000 (70,00%)
 * - Tambal Komposit      : jual  5.000.000 | bahan   800.000 | ovh   700.000 | modal 1.500.000 | margin  3.500.000 (70,00%)
 * - Scaling Ultrasonik   : jual  4.500.000 | bahan   600.000 | ovh   900.000 | modal 1.500.000 | margin  3.000.000 (66,67%)
 * - TOTAL (30 transaksi, 32 qty):
 *   pendapatan 42.500.000 | bahan 9.000.000 | ovh 3.500.000 | modal 12.500.000 | margin 30.000.000 (70,59%)
 *
 * Verifikasi aritmetika KV1 Kasir (`cashier_shifts` + `payment_receipts`):
 * - Kas awal: 500.000
 * - Penerimaan tunai hari shift: 1.200.000 + 450.000 = 1.650.000
 * - Kas diharapkan: 500.000 + 1.650.000 = 2.150.000
 * - Non-tunai per metode: transfer 2.500.000 + qris 850.000 + debit 600.000 + credit 0 + insurance 0 = 3.950.000
 * - Total uang masuk hari shift: 1.650.000 + 3.950.000 = 5.600.000
 *
 * Verifikasi aritmetika KV1 Piutang (`report_ar_aging`):
 * - Bucket 0-30  : 2 item = 500.000 + 1.200.000 = 1.700.000
 * - Bucket 31-60 : 1 item = 2.000.000
 * - Bucket 61-90 : 1 item = 1.500.000
 * - Bucket >90   : 1 item = 1.000.000
 * - TOTAL        : 5 item = 6.200.000 (tagihan 2.000.000 + cicilan 4.200.000)
 * - Collection ratio: 46.250.000 / 50.000.000 = 92,5%
 */

export const CLINIC_ID_KV = '00000000-0000-4000-8000-000000000201';

export const KV0_PROFITABILITY_SUMMARY = {
  periode: {
    start_date: '2026-11-01',
    end_date: '2026-11-30',
  },
  ringkasan: {
    total_transaksi: 30,
    total_kuantitas: 32,
    total_pendapatan_idr: 42500000,
    total_bahan_idr: 9000000,
    total_overhead_idr: 3500000,
    total_modal_idr: 12500000,
    total_margin_idr: 30000000,
    margin_persen: 70.59,
  },
  per_tindakan: [
    {
      treatment_id: 'tr-kv0-implan',
      nama_treatment: 'Implan Gigi',
      kategori: 'Bedah Mulut',
      jumlah_transaksi: 2,
      total_kuantitas: 2,
      total_harga_jual_idr: 18000000,
      total_bahan_idr: 4000000,
      total_overhead_idr: 1000000,
      total_modal_idr: 5000000,
      total_margin_idr: 13000000,
      margin_persen: 72.22,
    },
    {
      treatment_id: 'tr-kv0-behel',
      nama_treatment: 'Pemasangan Behel Metal',
      kategori: 'Ortodonti',
      jumlah_transaksi: 3,
      total_kuantitas: 3,
      total_harga_jual_idr: 15000000,
      total_bahan_idr: 3600000,
      total_overhead_idr: 900000,
      total_modal_idr: 4500000,
      total_margin_idr: 10500000,
      margin_persen: 70,
    },
    {
      treatment_id: 'tr-kv0-tambal',
      nama_treatment: 'Tambal Komposit',
      kategori: 'Konservasi',
      jumlah_transaksi: 10,
      total_kuantitas: 12,
      total_harga_jual_idr: 5000000,
      total_bahan_idr: 800000,
      total_overhead_idr: 700000,
      total_modal_idr: 1500000,
      total_margin_idr: 3500000,
      margin_persen: 70,
    },
    {
      treatment_id: 'tr-kv0-scaling',
      nama_treatment: 'Scaling Ultrasonik',
      kategori: 'Preventif',
      jumlah_transaksi: 15,
      total_kuantitas: 15,
      total_harga_jual_idr: 4500000,
      total_bahan_idr: 600000,
      total_overhead_idr: 900000,
      total_modal_idr: 1500000,
      total_margin_idr: 3000000,
      margin_persen: 66.67,
    },
  ],
};

export const KV0_PROFITABILITY_EMPTY = {
  periode: {
    start_date: '2026-10-01',
    end_date: '2026-10-31',
  },
  ringkasan: {
    total_transaksi: 0,
    total_kuantitas: 0,
    total_pendapatan_idr: 0,
    total_bahan_idr: 0,
    total_overhead_idr: 0,
    total_modal_idr: 0,
    total_margin_idr: 0,
    margin_persen: 0,
  },
  per_tindakan: [],
};

export const KV1_OPEN_SHIFT = {
  id: 'shift-kv1-20261129',
  clinic_id: CLINIC_ID_KV,
  shift_date: '2026-11-29',
  opened_by: 'user-resepsionis-1',
  opened_at: '2026-11-29T01:00:00Z',
  closed_by: null,
  closed_at: null,
  opening_cash_idr: 500000,
  expected_cash_idr: 2150000,
  actual_cash_idr: null,
  variance_idr: null,
  expected_non_tunai_per_metode: {
    transfer: 2500000,
    qris: 850000,
    debit: 600000,
    credit: 0,
    insurance: 0,
  },
  status: 'buka',
  notes: 'Kas awal shift pagi',
};

export const KV1_PAYMENT_RECEIPTS_TODAY = [
  {
    id: 'rcpt-kv1-1',
    clinic_id: CLINIC_ID_KV,
    payment_id: 'pay-kv1-1',
    amount_idr: 1200000,
    metode_pembayaran: 'cash',
    source: 'kasir',
    received_at: '2026-11-29T02:15:00Z',
  },
  {
    id: 'rcpt-kv1-2',
    clinic_id: CLINIC_ID_KV,
    payment_id: 'pay-kv1-2',
    amount_idr: 450000,
    metode_pembayaran: 'cash',
    source: 'kasir',
    received_at: '2026-11-29T04:30:00Z',
  },
  {
    id: 'rcpt-kv1-3',
    clinic_id: CLINIC_ID_KV,
    payment_id: 'pay-kv1-3',
    amount_idr: 2500000,
    metode_pembayaran: 'transfer',
    source: 'kasir',
    received_at: '2026-11-29T05:00:00Z',
  },
  {
    id: 'rcpt-kv1-4',
    clinic_id: CLINIC_ID_KV,
    payment_id: 'pay-kv1-4',
    amount_idr: 850000,
    metode_pembayaran: 'qris',
    source: 'kasir',
    received_at: '2026-11-29T06:20:00Z',
  },
  {
    id: 'rcpt-kv1-5',
    clinic_id: CLINIC_ID_KV,
    payment_id: 'pay-kv1-5',
    amount_idr: 600000,
    metode_pembayaran: 'debit',
    source: 'kasir',
    received_at: '2026-11-29T07:45:00Z',
  },
];

export const KV1_SHIFT_LIVE_SUMMARY = {
  shift_date: '2026-11-29',
  cash_receipts_idr: 1650000,
  expected_cash_idr: 2150000,
  expected_non_tunai_per_metode: {
    transfer: 2500000,
    qris: 850000,
    debit: 600000,
    credit: 0,
    insurance: 0,
  },
  total_non_tunai_idr: 3950000,
  total_penerimaan_idr: 5600000,
};

export const KV1_CLOSED_SHIFT_HISTORY = [
  {
    id: 'shift-kv1-20261128',
    clinic_id: CLINIC_ID_KV,
    shift_date: '2026-11-28',
    opened_by: 'user-resepsionis-1',
    opened_at: '2026-11-28T01:00:00Z',
    closed_by: 'user-resepsionis-1',
    closed_at: '2026-11-28T10:30:00Z',
    opening_cash_idr: 500000,
    expected_cash_idr: 1800000,
    actual_cash_idr: 1800000,
    variance_idr: 0,
    expected_non_tunai_per_metode: {
      transfer: 1500000,
      qris: 450000,
      debit: 0,
      credit: 0,
      insurance: 0,
    },
    status: 'ditutup',
    notes: 'Kas cocok seluruhnya',
  },
];

const KV1_AR_RINGKASAN = {
  total_piutang_idr: 6200000,
  total_piutang_tagihan_idr: 2000000,
  total_piutang_cicilan_idr: 4200000,
  jumlah_item: 5,
  total_tagihan_periode_idr: 50000000,
  total_uang_masuk_periode_idr: 46250000,
  collection_ratio_persen: 92.5,
};

const KV1_AR_BUCKETS = {
  '0-30': { jumlah: 2, total_idr: 1700000 },
  '31-60': { jumlah: 1, total_idr: 2000000 },
  '61-90': { jumlah: 1, total_idr: 1500000 },
  '>90': { jumlah: 1, total_idr: 1000000 },
};

export const KV1_AR_DAFTAR_PIUTANG = [
  {
    sumber: 'cicilan',
    ref_id: 'inst-kv1-1',
    patient_id: 'pat-kv1-1',
    nama_pasien: 'Rina Marlina',
    no_rm: 'RM-2026-001',
    no_wa: '081234567890',
    referensi: 'Paket Behel Metal - Termin 1',
    tanggal_acuan: '2026-08-16',
    umur_hari: 105,
    bucket: '>90',
    total_tagihan_idr: 1500000,
    sudah_bayar_idr: 500000,
    sisa_piutang_idr: 1000000,
  },
  {
    sumber: 'tagihan',
    ref_id: 'pay-kv1-ar-1',
    patient_id: 'pat-kv1-2',
    nama_pasien: 'Budi Santoso',
    no_rm: 'RM-2026-014',
    no_wa: '081298765432',
    referensi: 'INV-2026-0918',
    tanggal_acuan: '2026-09-18',
    umur_hari: 72,
    bucket: '61-90',
    total_tagihan_idr: 2500000,
    sudah_bayar_idr: 1000000,
    sisa_piutang_idr: 1500000,
  },
  {
    sumber: 'cicilan',
    ref_id: 'inst-kv1-2',
    patient_id: 'pat-kv1-3',
    nama_pasien: 'Siti Rahayu',
    no_rm: 'RM-2026-022',
    no_wa: '085611223344',
    referensi: 'Paket Implan Molar - Termin 2',
    tanggal_acuan: '2026-10-16',
    umur_hari: 44,
    bucket: '31-60',
    total_tagihan_idr: 3000000,
    sudah_bayar_idr: 1000000,
    sisa_piutang_idr: 2000000,
  },
  {
    sumber: 'tagihan',
    ref_id: 'pay-kv1-ar-2',
    patient_id: 'pat-kv1-4',
    nama_pasien: 'Andi Wijaya',
    no_rm: 'RM-2026-031',
    no_wa: '081355667788',
    referensi: 'INV-2026-1115',
    tanggal_acuan: '2026-11-15',
    umur_hari: 14,
    bucket: '0-30',
    total_tagihan_idr: 950000,
    sudah_bayar_idr: 450000,
    sisa_piutang_idr: 500000,
  },
  {
    sumber: 'cicilan',
    ref_id: 'inst-kv1-3',
    patient_id: 'pat-kv1-5',
    nama_pasien: 'Dewi Lestari',
    no_rm: 'RM-2026-045',
    no_wa: '087899001122',
    referensi: 'Paket Veneer Anterior - Termin 1',
    tanggal_acuan: '2026-11-24',
    umur_hari: 5,
    bucket: '0-30',
    total_tagihan_idr: 1200000,
    sudah_bayar_idr: 0,
    sisa_piutang_idr: 1200000,
  },
];

export const KV1_AR_AGING_ADMIN = {
  as_of: '2026-11-29',
  ringkasan: { ...KV1_AR_RINGKASAN },
  buckets: {
    '0-30': { ...KV1_AR_BUCKETS['0-30'] },
    '31-60': { ...KV1_AR_BUCKETS['31-60'] },
    '61-90': { ...KV1_AR_BUCKETS['61-90'] },
    '>90': { ...KV1_AR_BUCKETS['>90'] },
  },
  daftar_piutang: [],
};

export const KV1_AR_AGING_RESEPSIONIS = {
  as_of: '2026-11-29',
  ringkasan: { ...KV1_AR_RINGKASAN },
  buckets: {
    '0-30': { ...KV1_AR_BUCKETS['0-30'] },
    '31-60': { ...KV1_AR_BUCKETS['31-60'] },
    '61-90': { ...KV1_AR_BUCKETS['61-90'] },
    '>90': { ...KV1_AR_BUCKETS['>90'] },
  },
  daftar_piutang: KV1_AR_DAFTAR_PIUTANG,
};
