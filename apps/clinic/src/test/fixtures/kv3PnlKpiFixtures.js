/**
 * Fixture resmi KV3 (Laporan Laba Rugi SSOT & 7 KPI Kesehatan Klinik).
 * Dipakai bersama oleh tes Vitest (`pnlKpiKv3.test.jsx`) dan verifikasi tangkapan layar.
 *
 * Verifikasi aritmetika manual (`KV3_PNL_APPROVED`, 2026-12-01 s/d 2026-12-31):
 * - Uang masuk (kas)         : 100.000.000
 * - Total tagihan (pembanding): 105.000.000 (selisih = 5.000.000)
 * - HPP Bahan (tindakan)     :   6.500.000
 * - HPP Lab Gigi             :   8.000.000
 * - Total HPP                :  14.500.000
 * - Laba Kotor               : 100.000.000 - 14.500.000 = 85.500.000 (85,50%)
 * - Jasa Medis Dokter        :  24.000.000
 * - Gaji & Tunjangan Tim     :  12.000.000
 * - Bonus & Penyesuaian      :   2.000.000
 * - Total SDM                :  38.000.000
 * - Sewa & Operasional       :  10.000.000 + 3.000.000 + 2.000.000 = 15.000.000
 * - Total Beban              :  14.500.000 + 38.000.000 + 15.000.000 = 67.500.000
 * - Laba Bersih Owner        :  85.500.000 - 38.000.000 - 15.000.000 = 32.500.000 (32,50%)
 *   Cek langsung             : 100.000.000 - 14.500.000 - 38.000.000 - 15.000.000 = 32.500.000 (COCOK)
 * - Memo anti hitung ganda   : Pembelian stok bahan 9.000.000 | Pengeluaran Gaji 40.000.000 | Order lab belum dicatat 1.500.000
 *
 * Verifikasi 7 KPI (`KV3_KPI_DEFAULT`):
 * 1. collection_ratio        : 100 / 105 = 95,24% (target >= 98% -> kuning)
 * 2. rasio_bahan             : 6,5 / 100 =  6,50% (target <=  8% -> hijau)
 * 3. rasio_lab               :   8 / 100 =  8,00% (target <= 10% -> hijau)
 * 4. rasio_sdm               :  38 / 100 = 38,00% (target <= 45% -> hijau)
 * 5. rasio_overhead          : 67,5/ 100 = 67,50% (target <= 65% -> kuning)
 * 6. case_acceptance         :   4 /   5 = 80,00% (target >= 80% -> hijau)
 * 7. komposisi_aging_lancar  :   5 /   5 =100,00% (target >= 75% -> hijau)
 */

const ACUAN_UMUM = 'Acuan umum klinik gigi, sesuaikan dengan skala dan karakter klinik Anda.';

export const KV3_PNL_APPROVED = {
  periode: {
    start_date: '2026-12-01',
    end_date: '2026-12-31',
  },
  pendapatan: {
    uang_masuk_idr: 100000000,
    total_tagihan_idr: 105000000,
    selisih_tagihan_vs_kas_idr: 5000000,
  },
  hpp: {
    bahan_idr: 6500000,
    basis_bahan: 'snapshot_tindakan',
    lab_gigi_idr: 8000000,
    total_hpp_idr: 14500000,
  },
  laba_kotor_idr: 85500000,
  laba_kotor_persen: 85.5,
  sdm: {
    jasa_medis_dokter_idr: 24000000,
    gaji_tim_idr: 12000000,
    bonus_penyesuaian_idr: 2000000,
    total_sdm_idr: 38000000,
    basis_sdm: 'payroll_disetujui',
    is_estimasi: false,
  },
  operasional: {
    total_operasional_idr: 15000000,
    per_kategori: [
      { kategori: 'Sewa Tempat', jumlah_idr: 10000000 },
      { kategori: 'Listrik & Air', jumlah_idr: 3000000 },
      { kategori: 'Pemasaran', jumlah_idr: 2000000 },
    ],
  },
  laba_bersih_owner_idr: 32500000,
  margin_bersih_persen: 32.5,
  memo: {
    pembelian_stok_bahan_idr: 9000000,
    pengeluaran_gaji_idr: 40000000,
    payroll_draft_idr: 0,
    order_lab_belum_dicatat_idr: 1500000,
  },
  catatan_basis: [
    'Pendapatan dihitung dari uang yang benar-benar sudah diterima klinik pada periode ini (basis kas), bukan sekadar total tagihan yang belum tentu lunas.',
    'Biaya bahan dihitung dari pemakaian bahan per tindakan yang dikerjakan pada periode ini (basis tindakan). Pembelian stok bahan di catatan pengeluaran ditampilkan terpisah sebagai informasi saja agar tidak dihitung dua kali.',
    'Biaya jasa dokter, gaji tim, dan bonus diambil dari daftar penggajian yang sudah disetujui. Catatan pengeluaran berkategori Gaji ditampilkan terpisah sebagai informasi saja agar tidak dihitung dua kali.',
    'Biaya laboratorium gigi diambil dari pengeluaran lab yang sudah tercatat. Order lab yang belum dicatat pembayarannya ditampilkan terpisah sebagai informasi tagihan berjalan.',
  ],
};

export const KV3_KPI_DEFAULT = {
  periode: {
    start_date: '2026-12-01',
    end_date: '2026-12-31',
  },
  ambang: {
    collection_ratio_min_pct: 98,
    bahan_ratio_max_pct: 8,
    lab_ratio_max_pct: 10,
    sdm_ratio_max_pct: 45,
    overhead_ratio_max_pct: 65,
    case_acceptance_min_pct: 80,
    aging_lancar_min_pct: 75,
  },
  indikator: [
    {
      kode: 'collection_ratio',
      label: 'Rasio Uang Masuk',
      nilai_persen: 95.24,
      target_persen: 98,
      arah: 'min',
      status_lampu: 'kuning',
      penjelasan: 'Persentase uang yang berhasil diterima dibandingkan total tagihan periode ini.',
      catatan_acuan: ACUAN_UMUM,
    },
    {
      kode: 'rasio_bahan',
      label: 'Rasio Biaya Bahan',
      nilai_persen: 6.5,
      target_persen: 8,
      arah: 'max',
      status_lampu: 'hijau',
      penjelasan: 'Persentase biaya bahan habis pakai terhadap total uang masuk klinik.',
      catatan_acuan: ACUAN_UMUM,
    },
    {
      kode: 'rasio_lab',
      label: 'Rasio Biaya Lab Gigi',
      nilai_persen: 8,
      target_persen: 10,
      arah: 'max',
      status_lampu: 'hijau',
      penjelasan: 'Persentase biaya laboratorium gigi terhadap total uang masuk klinik.',
      catatan_acuan: ACUAN_UMUM,
    },
    {
      kode: 'rasio_sdm',
      label: 'Rasio Biaya Dokter & Tim',
      nilai_persen: 38,
      target_persen: 45,
      arah: 'max',
      status_lampu: 'hijau',
      penjelasan: 'Persentase jasa dokter, gaji tim, dan bonus terhadap total uang masuk klinik.',
      catatan_acuan: ACUAN_UMUM,
    },
    {
      kode: 'rasio_overhead',
      label: 'Rasio Total Beban Klinik',
      nilai_persen: 67.5,
      target_persen: 65,
      arah: 'max',
      status_lampu: 'kuning',
      penjelasan: 'Persentase seluruh beban klinik (bahan, lab, dokter & tim, serta sewa dan operasional) terhadap total uang masuk.',
      catatan_acuan: ACUAN_UMUM,
    },
    {
      kode: 'case_acceptance',
      label: 'Tingkat Persetujuan Paket',
      nilai_persen: 80,
      target_persen: 80,
      arah: 'min',
      status_lampu: 'hijau',
      penjelasan: 'Persentase rencana perawatan bertahap yang disetujui pasien dari seluruh rencana yang ditawarkan.',
      catatan_acuan: ACUAN_UMUM,
    },
    {
      kode: 'komposisi_aging_lancar',
      label: 'Piutang Lancar (0–30 Hari)',
      nilai_persen: 100,
      target_persen: 75,
      arah: 'min',
      status_lampu: 'hijau',
      penjelasan: 'Porsi piutang yang umurnya masih 0–30 hari dibanding seluruh piutang berjalan.',
      catatan_acuan: ACUAN_UMUM,
    },
  ],
  ringkasan_paket: {
    ditawarkan: 5,
    disetujui: 4,
  },
  ringkasan_piutang: {
    total_piutang_idr: 5000000,
    lancar_0_30_idr: 5000000,
  },
  is_sdm_estimasi: false,
};

/**
 * Skenario sekunder: biaya bahan dari pengeluaran stok & SDM masih perkiraan draf penggajian.
 * Aritmetika: 30.000.000 - 3.000.000 - 12.000.000 - 4.000.000 = 11.000.000 (36,67%).
 */
export const KV3_PNL_ESTIMASI_DRAFT = {
  periode: {
    start_date: '2026-12-01',
    end_date: '2026-12-15',
  },
  pendapatan: {
    uang_masuk_idr: 30000000,
    total_tagihan_idr: 30000000,
    selisih_tagihan_vs_kas_idr: 0,
  },
  hpp: {
    bahan_idr: 3000000,
    basis_bahan: 'pengeluaran_stok',
    lab_gigi_idr: 0,
    total_hpp_idr: 3000000,
  },
  laba_kotor_idr: 27000000,
  laba_kotor_persen: 90,
  sdm: {
    jasa_medis_dokter_idr: 8000000,
    gaji_tim_idr: 4000000,
    bonus_penyesuaian_idr: 0,
    total_sdm_idr: 12000000,
    basis_sdm: 'estimasi_payroll_draft',
    is_estimasi: true,
  },
  operasional: {
    total_operasional_idr: 4000000,
    per_kategori: [{ kategori: 'Sewa Tempat', jumlah_idr: 4000000 }],
  },
  laba_bersih_owner_idr: 11000000,
  margin_bersih_persen: 36.67,
  memo: {
    pembelian_stok_bahan_idr: 0,
    pengeluaran_gaji_idr: 0,
    payroll_draft_idr: 0,
    order_lab_belum_dicatat_idr: 0,
  },
  catatan_basis: [
    'Pendapatan dihitung dari uang yang benar-benar sudah diterima klinik pada periode ini (basis kas), bukan sekadar total tagihan yang belum tentu lunas.',
    'Belum ada catatan pemakaian bahan per tindakan pada periode ini, sehingga biaya bahan diambil dari catatan pembelian bahan di pengeluaran.',
    'Biaya jasa dokter dan gaji tim masih berupa perkiraan dari draf penggajian yang belum disetujui.',
  ],
};
