import { describe, it, expect, vi } from 'vitest';

vi.mock('../services/supabase.js', () => ({
  supabase: { from: vi.fn(), rpc: vi.fn() },
}));

import { buatSlipGajiPdf, buatSlipGajiSemuaPdf } from '../utils/payrollSlipPdf.js';

describe('payrollSlipPdf', () => {
  const run = {
    id: 'run-1',
    period_month: '2026-12-01',
    status: 'disetujui',
    grand_total_idr: 17880952,
  };

  const clinic = {
    nama_klinik: 'Klinik Gigi Dentiva Sehat',
    alamat: 'Jl. Sudirman No. 10, Jakarta',
    no_telepon: '021-5551234',
  };

  const itemDokter = {
    id: 'item-dok',
    staff_name_snapshot: 'drg. Wulan',
    staff_category_snapshot: 'dokter',
    compensation_scheme_snapshot: 'fee_plus_gaji',
    base_salary_idr: 5000000,
    fixed_allowance_idr: 500000,
    patient_count: 2,
    treatment_count: 3,
    total_fee_idr: 5340952,
    threshold_reached: true,
    manual_bonus_idr: 0,
    manual_deduction_idr: 0,
    net_payout_idr: 10840952,
    notes: 'Bonus kinerja baik',
  };

  const detailsDokter = [
    {
      id: 'd1',
      visit_date: '2026-12-05',
      treatment_name: 'Scaling',
      quantity: 1,
      harga_jual_net_idr: 450000,
      biaya_bahan_idr: 50000,
      biaya_lab_idr: 47619.05,
      biaya_overhead_idr: 100000,
      basis_fee_idr: 352380.95,
      modal_mode_applied: 'bahan_dan_lab',
      fee_type_applied: 'persen_net',
      fee_rate_applied: 40,
      fee_amount_idr: 140952,
    },
  ];

  it('membuat slip PDF tunggal dengan kop klinik dan tanpa data pasien', () => {
    const doc = buatSlipGajiPdf({
      item: itemDokter,
      details: detailsDokter,
      run,
      clinic,
    });
    expect(doc).toBeTruthy();
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
    const pdfStr = doc.output('datauristring');
    expect(pdfStr.startsWith('data:application/pdf')).toBe(true);
  });

  it('membuat slip PDF gabungan multi-staf (1 staf mulai halaman baru)', () => {
    const itemPerawat = {
      id: 'item-per',
      staff_name_snapshot: 'Perawat Dina',
      staff_category_snapshot: 'perawat',
      compensation_scheme_snapshot: 'fee_saja',
      base_salary_idr: 0,
      fixed_allowance_idr: 0,
      patient_count: 1,
      treatment_count: 2,
      total_fee_idr: 30000,
      threshold_reached: true,
      manual_bonus_idr: 0,
      manual_deduction_idr: 0,
      net_payout_idr: 30000,
    };

    const doc = buatSlipGajiSemuaPdf({
      items: [itemDokter, itemPerawat],
      detailsByItem: { 'item-dok': detailsDokter, 'item-per': [] },
      run,
      clinic,
    });
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(2);
  });
});
