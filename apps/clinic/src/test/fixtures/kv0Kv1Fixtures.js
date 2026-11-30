/**
 * Fixture resmi bersama untuk KV0 (Laporan Profitabilitas Agregat) &
 * KV1 (Tutup Kasir Harian Multi-Shift F3 + Piutang / AR Aging).
 *
 * Selaras 100% dengan panduan Agen D (`docs/tim/penyelidikan/fixture-kv0-kv1.md`).
 * Dipakai bersama oleh tes Vitest dan skrip tangkapan layar Playwright agar
 * seluruh angka, nama kolom kontrak RPC, dan konsistensi penjumlahan identik.
 *
 * Verifikasi aritmetika KV0 (`report_profitability_summary`, 2026-12-01 s/d 2026-12-31):
 * - Crown Zirconia     : 1 trx, 1 qty | jual 3.000.000 | bahan 600.000 | ovh 150.000 | modal   750.000 | margin 2.250.000 (75,00%)
 * - Tambal Komposit    : 2 trx, 3 qty | jual 1.200.000 | bahan 180.000 | ovh 120.000 | modal   300.000 | margin   900.000 (75,00%)
 * - Scaling Ultrasonik : 2 trx, 2 qty | jual   700.000 | bahan  50.000 | ovh  90.000 | modal   140.000 | margin   560.000 (80,00%)
 * - Cabut Gigi Dewasa  : 1 trx, 1 qty | jual   500.000 | bahan  50.000 | ovh  75.000 | modal   125.000 | margin   375.000 (75,00%)
 * - TOTAL              : 6 trx, 7 qty | jual 5.400.000 | bahan 880.000 | ovh 435.000 | modal 1.315.000 | margin 4.085.000 (75,65%)
 *
 * Verifikasi aritmetika KV1A Kasir (2026-12-20, Multi-Shift F3 per jendela shift):
 * - Shift Sore Aktif (14:15–21:00 WIB):
 *   * Kas awal: 300.000
 *   * Penerimaan tunai jendela shift: 450.000 + 200.000 - 200.000 = 450.000
 *   * Kas diharapkan: 300.000 + 450.000 = 750.000
 *   * Non-tunai per metode: transfer 0 + qris 250.000 + debit 1.500.000 + credit 600.000 + insurance 1.000.000 = 3.350.000
 *   * Total uang masuk shift sore: 450.000 + 3.350.000 = 3.800.000
 * - Shift Pagi Ditutup (08:00–14:00 WIB):
 *   * Kas awal 500.000 + tunai 850.000 = diharapkan 1.350.000 | aktual 1.350.000 | selisih 0
 *
 * Verifikasi aritmetika KV1B Piutang (`report_ar_aging`, as_of 2026-12-20):
 * - Bucket 0-30  : 2 item = 1.200.000 + 1.500.000 = 2.700.000 (33,75%)
 * - Bucket 31-60 : 2 item = 1.000.000 + 1.500.000 = 2.500.000 (31,25%)
 * - Bucket 61-90 : 1 item = 1.200.000 (15,00%)
 * - Bucket >90   : 1 item = 1.600.000 (20,00%)
 * - TOTAL        : 6 item = 8.000.000 (tagihan 3.400.000 + cicilan 4.600.000)
 * - Collection ratio Des: 8.800.000 / 10.000.000 = 88,00%
 */

export const CLINIC_ID_KV = '00000000-0000-4000-8000-000000000201';

export const KV0_PROFITABILITY_SUMMARY = {
  periode: {
    start_date: '2026-12-01',
    end_date: '2026-12-31',
  },
  ringkasan: {
    total_transaksi: 6,
    total_kuantitas: 7,
    total_pendapatan_idr: 5400000,
    total_bahan_idr: 880000,
    total_overhead_idr: 435000,
    total_modal_idr: 1315000,
    total_margin_idr: 4085000,
    margin_persen: 75.65,
  },
  per_tindakan: [
    {
      treatment_id: 'tr-kv0-crown',
      nama_treatment: 'Crown Zirconia',
      kategori: 'Prostodonti',
      jumlah_transaksi: 1,
      total_kuantitas: 1,
      total_harga_jual_idr: 3000000,
      total_bahan_idr: 600000,
      total_overhead_idr: 150000,
      total_modal_idr: 750000,
      total_margin_idr: 2250000,
      margin_persen: 75,
    },
    {
      treatment_id: 'tr-kv0-tambal',
      nama_treatment: 'Tambal Komposit',
      kategori: 'Konservasi',
      jumlah_transaksi: 2,
      total_kuantitas: 3,
      total_harga_jual_idr: 1200000,
      total_bahan_idr: 180000,
      total_overhead_idr: 120000,
      total_modal_idr: 300000,
      total_margin_idr: 900000,
      margin_persen: 75,
    },
    {
      treatment_id: 'tr-kv0-scaling',
      nama_treatment: 'Scaling Ultrasonik',
      kategori: 'Preventif',
      jumlah_transaksi: 2,
      total_kuantitas: 2,
      total_harga_jual_idr: 700000,
      total_bahan_idr: 50000,
      total_overhead_idr: 90000,
      total_modal_idr: 140000,
      total_margin_idr: 560000,
      margin_persen: 80,
    },
    {
      treatment_id: 'tr-kv0-cabut',
      nama_treatment: 'Cabut Gigi Dewasa',
      kategori: 'Bedah Mulut',
      jumlah_transaksi: 1,
      total_kuantitas: 1,
      total_harga_jual_idr: 500000,
      total_bahan_idr: 50000,
      total_overhead_idr: 75000,
      total_modal_idr: 125000,
      total_margin_idr: 375000,
      margin_persen: 75,
    },
  ],
};

export const KV0_PROFITABILITY_EMPTY = {
  periode: {
    start_date: '2026-11-01',
    end_date: '2026-11-30',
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

// Shift Sore Aktif (2026-12-20, 14:15 WIB = 07:15 UTC) — murni per jendela shift (F3)
export const KV1_OPEN_SHIFT = {
  id: 'shift-kv1-20261220-sore',
  clinic_id: CLINIC_ID_KV,
  shift_date: '2026-12-20',
  opened_by: 'user-resepsionis-1',
  opened_at: '2026-12-20T07:15:00Z',
  closed_by: null,
  closed_at: null,
  opening_cash_idr: 300000,
  expected_cash_idr: 750000,
  actual_cash_idr: null,
  variance_idr: null,
  expected_non_tunai_per_metode: {
    transfer: 0,
    qris: 250000,
    debit: 1500000,
    credit: 600000,
    insurance: 1000000,
  },
  status: 'buka',
  notes: 'Kas awal shift sore',
};

// Daftar payment_receipts dalam jendela Shift Sore (14:15–21:00 WIB)
export const KV1_PAYMENT_RECEIPTS_TODAY = [
  {
    id: 'rcpt-kv1-5',
    clinic_id: CLINIC_ID_KV,
    payment_id: 'pay-kv1-02',
    amount_idr: 1500000,
    metode_pembayaran: 'debit',
    source: 'kasir',
    received_at: '2026-12-20T08:00:00Z', // 15:00 WIB
  },
  {
    id: 'rcpt-kv1-6',
    clinic_id: CLINIC_ID_KV,
    payment_id: 'pay-kv1-05',
    amount_idr: 450000,
    metode_pembayaran: 'cash',
    source: 'kasir',
    received_at: '2026-12-20T09:20:00Z', // 16:20 WIB
  },
  {
    id: 'rcpt-kv1-7',
    clinic_id: CLINIC_ID_KV,
    payment_id: 'pay-kv1-06',
    amount_idr: 250000,
    metode_pembayaran: 'qris',
    source: 'kasir',
    received_at: '2026-12-20T10:10:00Z', // 17:10 WIB
  },
  {
    id: 'rcpt-kv1-8a',
    clinic_id: CLINIC_ID_KV,
    payment_id: 'pay-kv1-07',
    amount_idr: 200000,
    metode_pembayaran: 'cash',
    source: 'kasir',
    received_at: '2026-12-20T11:00:00Z', // 18:00 WIB
  },
  {
    id: 'rcpt-kv1-8b',
    clinic_id: CLINIC_ID_KV,
    payment_id: 'pay-kv1-07',
    amount_idr: -200000,
    metode_pembayaran: 'cash',
    source: 'koreksi',
    received_at: '2026-12-20T11:15:00Z', // 18:15 WIB (pembatalan P-07)
  },
  {
    id: 'rcpt-kv1-9',
    clinic_id: CLINIC_ID_KV,
    payment_id: 'pay-kv1-08',
    amount_idr: 600000,
    metode_pembayaran: 'credit',
    source: 'kasir',
    received_at: '2026-12-20T12:30:00Z', // 19:30 WIB
  },
  {
    id: 'rcpt-kv1-10',
    clinic_id: CLINIC_ID_KV,
    payment_id: 'pay-kv1-09',
    amount_idr: 1000000,
    metode_pembayaran: 'insurance',
    source: 'kasir',
    received_at: '2026-12-20T13:15:00Z', // 20:15 WIB
  },
];

export const KV1_SHIFT_LIVE_SUMMARY = {
  shift_date: '2026-12-20',
  cash_receipts_idr: 450000,
  expected_cash_idr: 750000,
  expected_non_tunai_per_metode: {
    transfer: 0,
    qris: 250000,
    debit: 1500000,
    credit: 600000,
    insurance: 1000000,
  },
  total_non_tunai_idr: 3350000,
  total_penerimaan_idr: 3800000,
};

// Riwayat Shift Pagi Ditutup (2026-12-20, 08:00–14:00 WIB)
export const KV1_CLOSED_SHIFT_HISTORY = [
  {
    id: 'shift-kv1-20261220-pagi',
    clinic_id: CLINIC_ID_KV,
    shift_date: '2026-12-20',
    opened_by: 'user-resepsionis-1',
    opened_at: '2026-12-20T01:00:00Z',
    closed_by: 'user-resepsionis-1',
    closed_at: '2026-12-20T07:00:00Z',
    opening_cash_idr: 500000,
    expected_cash_idr: 1350000,
    actual_cash_idr: 1350000,
    variance_idr: 0,
    expected_non_tunai_per_metode: {
      transfer: 1500000,
      qris: 400000,
      debit: 0,
      credit: 0,
      insurance: 0,
    },
    status: 'ditutup',
    notes: 'Shift pagi cocok seluruhnya',
  },
];

const KV1_AR_RINGKASAN = {
  total_piutang_idr: 8000000,
  total_piutang_tagihan_idr: 3400000,
  total_piutang_cicilan_idr: 4600000,
  jumlah_item: 6,
  total_tagihan_periode_idr: 10000000,
  total_uang_masuk_periode_idr: 8800000,
  collection_ratio_persen: 88,
};

const KV1_AR_BUCKETS = {
  '0-30': { jumlah: 2, total_idr: 2700000 },
  '31-60': { jumlah: 2, total_idr: 2500000 },
  '61-90': { jumlah: 1, total_idr: 1200000 },
  '>90': { jumlah: 1, total_idr: 1600000 },
};

export const KV1_AR_DAFTAR_PIUTANG = [
  {
    sumber: 'cicilan',
    ref_id: 'inst-kv1-6',
    patient_id: 'pat-kv1-6',
    nama_pasien: 'Rina Marlina',
    no_rm: 'RM-2026-006',
    no_wa: '081234567890',
    referensi: 'Paket Veneer 6 Gigi - Termin 1',
    tanggal_acuan: '2026-09-01',
    umur_hari: 110,
    bucket: '>90',
    total_tagihan_idr: 1600000,
    sudah_bayar_idr: 0,
    sisa_piutang_idr: 1600000,
  },
  {
    sumber: 'tagihan',
    ref_id: 'pay-kv1-ar-5',
    patient_id: 'pat-kv1-5',
    nama_pasien: 'Budi Santoso',
    no_rm: 'RM-2026-005',
    no_wa: '081298765432',
    referensi: 'INV-202610-002',
    tanggal_acuan: '2026-10-06',
    umur_hari: 75,
    bucket: '61-90',
    total_tagihan_idr: 1800000,
    sudah_bayar_idr: 600000,
    sisa_piutang_idr: 1200000,
  },
  {
    sumber: 'cicilan',
    ref_id: 'inst-kv1-4',
    patient_id: 'pat-kv1-4',
    nama_pasien: 'Siti Rahayu',
    no_rm: 'RM-2026-004',
    no_wa: '085611223344',
    referensi: 'Paket Implan Gigi - Termin 1',
    tanggal_acuan: '2026-10-31',
    umur_hari: 50,
    bucket: '31-60',
    total_tagihan_idr: 2500000,
    sudah_bayar_idr: 1000000,
    sisa_piutang_idr: 1500000,
  },
  {
    sumber: 'tagihan',
    ref_id: 'pay-kv1-ar-3',
    patient_id: 'pat-kv1-3',
    nama_pasien: 'Hendra Kusuma',
    no_rm: 'RM-2026-003',
    no_wa: '081344556677',
    referensi: 'INV-202611-004',
    tanggal_acuan: '2026-11-05',
    umur_hari: 45,
    bucket: '31-60',
    total_tagihan_idr: 1000000,
    sudah_bayar_idr: 0,
    sisa_piutang_idr: 1000000,
  },
  {
    sumber: 'cicilan',
    ref_id: 'inst-kv1-2',
    patient_id: 'pat-kv1-2',
    nama_pasien: 'Dewi Lestari',
    no_rm: 'RM-2026-002',
    no_wa: '087899001122',
    referensi: 'Paket Behel Metal - Termin 2',
    tanggal_acuan: '2026-12-05',
    umur_hari: 15,
    bucket: '0-30',
    total_tagihan_idr: 1500000,
    sudah_bayar_idr: 0,
    sisa_piutang_idr: 1500000,
  },
  {
    sumber: 'tagihan',
    ref_id: 'pay-kv1-ar-1',
    patient_id: 'pat-kv1-1',
    nama_pasien: 'Andi Wijaya',
    no_rm: 'RM-2026-001',
    no_wa: '081355667788',
    referensi: 'INV-202612-010',
    tanggal_acuan: '2026-12-10',
    umur_hari: 10,
    bucket: '0-30',
    total_tagihan_idr: 2000000,
    sudah_bayar_idr: 800000,
    sisa_piutang_idr: 1200000,
  },
];

export const KV1_AR_AGING_ADMIN = {
  as_of: '2026-12-20',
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
  as_of: '2026-12-20',
  ringkasan: { ...KV1_AR_RINGKASAN },
  buckets: {
    '0-30': { ...KV1_AR_BUCKETS['0-30'] },
    '31-60': { ...KV1_AR_BUCKETS['31-60'] },
    '61-90': { ...KV1_AR_BUCKETS['61-90'] },
    '>90': { ...KV1_AR_BUCKETS['>90'] },
  },
  daftar_piutang: KV1_AR_DAFTAR_PIUTANG,
};
