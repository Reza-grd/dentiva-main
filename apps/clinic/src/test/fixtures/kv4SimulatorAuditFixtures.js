/**
 * Fixture resmi bersama untuk KV4 (Simulator Keuangan/Skema Gaji & Audit Acak 5 Rekam Medis).
 *
 * Verifikasi aritmetika Simulator (Sedang = Rp 60.000.000, bahan 8% = 4.800.000, lab 10% = 6.000.000,
 * operasional tetap = 18.000.000, basis modal bahan_dan_lab = 49.200.000):
 * - Skema A (Bagi Hasil 40%, gaji 0):
 *   * Fee/Pendapatan Dokter = 40% × 49.200.000 = 19.680.000
 *   * Laba Owner = 60.000.000 - 4.800.000 - 6.000.000 - 18.000.000 - 19.680.000 = 11.520.000
 * - Skema B (Gaji Rp 5 jt + Tier 25%/35% di 45 jt):
 *   * Fee Dokter = 25% × 45.000.000 (11.250.000) + 35% × 4.200.000 (1.470.000) = 12.720.000
 *   * Pendapatan Dokter = 5.000.000 + 12.720.000 = 17.720.000
 *   * Laba Owner = 60.000.000 - 4.800.000 - 6.000.000 - 18.000.000 - 17.720.000 = 13.480.000
 *   * Selisih Laba Owner (B - A) = +1.960.000
 *
 * Verifikasi aritmetika Audit 5 RM (2026-12-01, selaras dengan kv4-simulator-audit.test.mjs):
 * - 5 sampel: Audit 1 selesai (4/4 = 100), Audit 2 selesai (3/4 = 75, consent = false), 3 draft
 * - Rata-rata skor selesai = (100 + 75) / 2 = 87,50
 * - Kepatuhan: Diagnosis 100%, Consent 50%, Rencana 100%, Dokumentasi 100%
 */

export const KV4_SIMULATOR_DEFAULT_ASSUMPTIONS = {
  omzetSepi: 42000000,
  omzetSedang: 60000000,
  omzetRame: 84000000,
  rasioBahanPct: 8,
  rasioLabPct: 10,
  biayaTetapIdr: 18000000,
};

export const KV4_SIMULATOR_SCHEMES = {
  skemaA: {
    nama: 'Bagi Hasil 40%',
    gajiPokokIdr: 0,
    modePotongModal: 'bahan_dan_lab',
    tipeFee: 'persen_datar',
    persenDatar: 40,
    batasTierIdr: 45000000,
    rateTier1: 25,
    rateTier2: 35,
  },
  skemaB: {
    nama: 'Gaji Rp 5 jt + Tier 25%/35%',
    gajiPokokIdr: 5000000,
    modePotongModal: 'bahan_dan_lab',
    tipeFee: 'tier_progresif',
    persenDatar: 40,
    batasTierIdr: 45000000,
    rateTier1: 25,
    rateTier2: 35,
  },
};

export const KV4_AUDIT_PJ_RESULT = {
  period_month: '2026-12-01',
  sudah_ada: true,
  jumlah_dipilih: 5,
  items: [
    {
      id: 'audit-kv4-1',
      period_month: '2026-12-01',
      visit_id: 'vis-kv4-1',
      tanggal_kunjungan: '2026-12-03',
      nama_pasien: 'Nadia Putri',
      no_rm: 'RM-2026-101',
      dokter_id: 'dok-lain-1',
      nama_dokter: 'drg. Bima Pratama',
      checklist: {
        diagnosis_sesuai_tindakan: true,
        consent_tindakan_berisiko: true,
        rencana_disetujui_pasien: true,
        dokumentasi_lengkap: true,
      },
      skor: 100,
      catatan: 'Dokumentasi SOAP dan informed consent lengkap.',
      status: 'selesai',
      completed_at: '2026-12-20T03:00:00Z',
    },
    {
      id: 'audit-kv4-2',
      period_month: '2026-12-01',
      visit_id: 'vis-kv4-2',
      tanggal_kunjungan: '2026-12-06',
      nama_pasien: 'Fajar Nugroho',
      no_rm: 'RM-2026-108',
      dokter_id: 'dok-lain-1',
      nama_dokter: 'drg. Bima Pratama',
      checklist: {
        diagnosis_sesuai_tindakan: true,
        consent_tindakan_berisiko: false,
        rencana_disetujui_pasien: true,
        dokumentasi_lengkap: true,
      },
      skor: 75,
      catatan: 'Form consent ekstraksi perlu dilengkapi tanda tangan saksi.',
      status: 'selesai',
      completed_at: '2026-12-20T03:20:00Z',
    },
    {
      id: 'audit-kv4-3',
      period_month: '2026-12-01',
      visit_id: 'vis-kv4-3',
      tanggal_kunjungan: '2026-12-10',
      nama_pasien: 'Sinta Dewi',
      no_rm: 'RM-2026-114',
      dokter_id: 'dok-lain-2',
      nama_dokter: 'drg. Hendra Wijaya',
      checklist: {
        diagnosis_sesuai_tindakan: null,
        consent_tindakan_berisiko: null,
        rencana_disetujui_pasien: null,
        dokumentasi_lengkap: null,
      },
      skor: null,
      catatan: null,
      status: 'draft',
      completed_at: null,
    },
    {
      id: 'audit-kv4-4',
      period_month: '2026-12-01',
      visit_id: 'vis-kv4-4',
      tanggal_kunjungan: '2026-12-14',
      nama_pasien: 'Rizky Ramadhan',
      no_rm: 'RM-2026-122',
      dokter_id: 'dok-lain-2',
      nama_dokter: 'drg. Hendra Wijaya',
      checklist: {
        diagnosis_sesuai_tindakan: null,
        consent_tindakan_berisiko: null,
        rencana_disetujui_pasien: null,
        dokumentasi_lengkap: null,
      },
      skor: null,
      catatan: null,
      status: 'draft',
      completed_at: null,
    },
    {
      id: 'audit-kv4-5',
      period_month: '2026-12-01',
      visit_id: 'vis-kv4-5',
      tanggal_kunjungan: '2026-12-18',
      nama_pasien: 'Lestari Wulandari',
      no_rm: 'RM-2026-130',
      dokter_id: 'dok-lain-1',
      nama_dokter: 'drg. Bima Pratama',
      checklist: {
        diagnosis_sesuai_tindakan: null,
        consent_tindakan_berisiko: null,
        rencana_disetujui_pasien: null,
        dokumentasi_lengkap: null,
      },
      skor: null,
      catatan: null,
      status: 'draft',
      completed_at: null,
    },
  ],
};

export const KV4_AUDIT_ADMIN_SUMMARY = {
  rentang_bulan: 6,
  dari_bulan: '2026-07-01',
  sampai_bulan: '2026-12-01',
  bulanan: [
    {
      period_month: '2026-12-01',
      jumlah_sampel: 5,
      jumlah_selesai: 2,
      rata_rata_skor: 87.5,
      kepatuhan_diagnosis_pct: 100,
      kepatuhan_consent_pct: 50,
      kepatuhan_rencana_pct: 100,
      kepatuhan_dokumentasi_pct: 100,
    },
    {
      period_month: '2026-11-01',
      jumlah_sampel: 5,
      jumlah_selesai: 5,
      rata_rata_skor: 95,
      kepatuhan_diagnosis_pct: 100,
      kepatuhan_consent_pct: 80,
      kepatuhan_rencana_pct: 100,
      kepatuhan_dokumentasi_pct: 100,
    },
  ],
};
