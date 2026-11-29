import { describe, it, expect, vi } from 'vitest';

vi.mock('../services/supabase.js', () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(),
  },
}));

import {
  pratinjauFee,
  getFeeBasisLabel,
  validasiProfilKompensasi,
  validasiAturanFee,
  normalizePeriodMonth,
  formatRupiahPayroll,
} from '../services/payrollService.js';

describe('payrollService — pratinjauFee (skenario angka K5)', () => {
  // Data mock persis sesuai komentar atas supabase/tests/agent/fase4-penggajian.test.mjs
  const V1 = 'visit-1';
  const V2 = 'visit-2';
  const T_SC = 'treat-scaling';
  const T_IM = 'treat-implan';
  const T_OR = 'treat-orto';

  // V1 lunas, diskon 10% (1.050.000 dari gross 10.500.000), order lab 1.000.000
  const barisV1 = [
    {
      visit_id: V1,
      visit_treatment_id: 'vt-1',
      visit_date: '2026-12-05',
      treatment_id: T_SC,
      treatment_name: 'Scaling',
      treatment_category: 'Periodonti',
      quantity: 1,
      subtotal: 500000,
      invoice_diskon: 1050000,
      invoice_gross: 10500000,
      biaya_bahan_idr: 50000,
      biaya_overhead_idr: 100000,
      visit_lab_total_idr: 1000000,
    },
    {
      visit_id: V1,
      visit_treatment_id: 'vt-2',
      visit_date: '2026-12-05',
      treatment_id: T_IM,
      treatment_name: 'Implan Gigi',
      treatment_category: 'Bedah',
      quantity: 1,
      subtotal: 10000000,
      invoice_diskon: 1050000,
      invoice_gross: 10500000,
      biaya_bahan_idr: 2000000,
      biaya_overhead_idr: 500000,
      visit_lab_total_idr: 1000000,
    },
  ];

  // V2 lunas: Ortodonti 2.000.000 (tanpa snapshot modal)
  const barisV2 = [
    {
      visit_id: V2,
      visit_treatment_id: 'vt-3',
      visit_date: '2026-12-10',
      treatment_id: T_OR,
      treatment_name: 'Pemasangan Behel',
      treatment_category: 'Ortodonti',
      quantity: 1,
      subtotal: 2000000,
      invoice_diskon: 0,
      invoice_gross: 2000000,
      biaya_bahan_idr: 0,
      biaya_overhead_idr: 0,
      visit_lab_total_idr: 0,
    },
  ];

  const profilDokter = {
    id: 'p-dok',
    full_name: 'drg. Wulan',
    staff_category: 'dokter',
    compensation_scheme: 'fee_plus_gaji',
    base_salary_idr: 5000000,
    fixed_allowance_idr: 500000,
    modal_deduction_mode: 'bahan_dan_lab',
    default_fee_type: 'persen_net',
    default_fee_value: 40,
    min_revenue_threshold_idr: 0,
  };

  const aturanDokter = [
    {
      staff_profile_id: 'p-dok',
      treatment_id: null,
      treatment_category: 'ortodonti',
      fee_type: 'persen_net',
      fee_value: 35,
      modal_deduction_mode: null,
    },
    {
      staff_profile_id: 'p-dok',
      treatment_id: T_IM,
      treatment_category: null,
      fee_type: 'persen_net',
      fee_value: 50,
      modal_deduction_mode: 'bruto',
    },
  ];

  const profilPerawat = {
    id: 'p-per',
    full_name: 'Perawat Dina',
    staff_category: 'perawat',
    compensation_scheme: 'fee_saja',
    base_salary_idr: 1000000, // harus diabaikan karena fee_saja
    fixed_allowance_idr: 0,
    modal_deduction_mode: 'bahan_dan_lab',
    default_fee_type: 'nominal_per_tindakan',
    default_fee_value: 15000,
    min_revenue_threshold_idr: 0,
  };

  const profilResepsionis = {
    id: 'p-res',
    full_name: 'Tari',
    staff_category: 'resepsionis',
    compensation_scheme: 'fee_plus_gaji',
    base_salary_idr: 3000000,
    fixed_allowance_idr: 0,
    modal_deduction_mode: 'bruto',
    default_fee_type: 'nominal_per_pasien',
    default_fee_value: 5000,
    min_revenue_threshold_idr: 0,
  };

  const profilManajer = {
    id: 'p-man',
    full_name: 'Manajer Budi',
    staff_category: 'manajer',
    compensation_scheme: 'gaji_saja',
    base_salary_idr: 4000000,
    fixed_allowance_idr: 0,
    modal_deduction_mode: 'bruto',
    default_fee_type: 'persen_net',
    default_fee_value: 0,
    min_revenue_threshold_idr: 0,
  };

  it('menghasilkan angka identik dengan tes backend K5 (dokter 5.340.952, perawat 30.000, resepsionis 3.010.000, total 17.880.952)', () => {
    const dok = pratinjauFee([...barisV1, ...barisV2], profilDokter, aturanDokter);
    const per = pratinjauFee(barisV1, profilPerawat, []);
    const res = pratinjauFee([...barisV1, ...barisV2], profilResepsionis, []);
    const man = pratinjauFee([...barisV1, ...barisV2], profilManajer, []);

    expect(dok.is_preview).toBe(true);
    expect(dok.total_fee_idr).toBe(5340952);
    expect(dok.base_salary_idr + dok.fixed_allowance_idr).toBe(5500000);
    expect(dok.net_payout_idr).toBe(10840952);
    expect(dok.patient_count).toBe(2);
    expect(dok.treatment_count).toBe(3);
    expect(dok.gross_revenue_idr).toBe(11450000);

    const sc = dok.details.find((d) => d.treatment_name === 'Scaling');
    expect(sc.harga_jual_net_idr).toBe(450000);
    expect(sc.biaya_lab_idr).toBe(47619.05);
    expect(sc.basis_fee_idr).toBe(352380.95);
    expect(sc.fee_amount_idr).toBe(140952);

    const im = dok.details.find((d) => d.treatment_name === 'Implan Gigi');
    expect(im.fee_amount_idr).toBe(4500000);

    const or = dok.details.find((d) => d.treatment_name === 'Pemasangan Behel');
    expect(or.fee_amount_idr).toBe(700000);

    // Perawat: fee_saja mengabaikan gaji pokok
    expect(per.base_salary_idr).toBe(0);
    expect(per.total_fee_idr).toBe(30000);
    expect(per.net_payout_idr).toBe(30000);

    // Resepsionis: gaji 3jt + 5rb x 2 pasien
    expect(res.total_fee_idr).toBe(10000);
    expect(res.net_payout_idr).toBe(3010000);
    expect(res.details.filter((d) => d.treatment_name === 'Per pasien')).toHaveLength(2);

    // Manajer: gaji_saja
    expect(man.total_fee_idr).toBe(0);
    expect(man.net_payout_idr).toBe(4000000);

    const grandTotal = dok.net_payout_idr + per.net_payout_idr + res.net_payout_idr + man.net_payout_idr;
    expect(grandTotal).toBe(17880952);
  });

  it('menjadikan fee 0 dan threshold_reached = false bila omzet di bawah ambang minimum', () => {
    const dokAmbang = pratinjauFee(
      barisV2,
      { ...profilDokter, min_revenue_threshold_idr: 5000000 },
      aturanDokter
    );
    expect(dokAmbang.threshold_reached).toBe(false);
    expect(dokAmbang.total_fee_idr).toBe(0);
    expect(dokAmbang.net_payout_idr).toBe(5500000);
  });

  it('mendukung label Basis: uang masuk (aman saat fee_basis belum ada maupun sudah ada)', () => {
    expect(getFeeBasisLabel(undefined)).toBe('Basis: uang masuk');
    expect(getFeeBasisLabel({})).toBe('Basis: uang masuk');
    expect(getFeeBasisLabel({ fee_basis: 'uang_masuk' })).toBe('Basis: uang masuk');
    expect(getFeeBasisLabel({ fee_basis: 'cash_basis' })).toBe('Basis: uang masuk');
  });

  it('memvalidasi profil kompensasi dan aturan override dengan benar', () => {
    expect(
      validasiProfilKompensasi({
        full_name: 'drg. A',
        staff_category: 'dokter',
        compensation_scheme: 'fee_plus_gaji',
        default_fee_type: 'persen_net',
        default_fee_value: 105,
      })
    ).toMatch(/100%/);

    expect(
      validasiAturanFee({
        treatment_id: 't1',
        treatment_category: 'Bedah',
        fee_type: 'persen_net',
        fee_value: 50,
      })
    ).toMatch(/tepat satu/i);

    expect(
      validasiAturanFee({
        treatment_id: null,
        treatment_category: 'Ortodonti',
        fee_type: 'persen_net',
        fee_value: 120,
      })
    ).toMatch(/100%/);

    expect(normalizePeriodMonth('2026-12')).toBe('2026-12-01');
    expect(formatRupiahPayroll(5340952)).toContain('5.340.952');
  });
});
