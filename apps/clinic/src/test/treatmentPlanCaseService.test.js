import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockRpc, mockFrom } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockFrom: vi.fn(),
}));

vi.mock('../services/supabase.js', () => ({
  supabase: {
    rpc: mockRpc,
    from: mockFrom,
  },
}));

import {
  hitungSisa,
  bagiRataTermin,
  tambahBulanIso,
  treatmentPlanCaseService,
} from '../services/treatmentPlanCaseService.js';

describe('treatmentPlanCaseService — helper murni B3-1', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('bagiRataTermin membulatkan ke ribuan dan memasukkan selisih ke termin terakhir sehingga total persis sama', () => {
    const hasil = bagiRataTermin(10000000, 3, '2026-01-31', 1);
    expect(hasil).toHaveLength(3);
    expect(hasil[0].amount_due_idr).toBe(3333000);
    expect(hasil[1].amount_due_idr).toBe(3333000);
    expect(hasil[2].amount_due_idr).toBe(3334000);
    const total = hasil.reduce((acc, item) => acc + item.amount_due_idr, 0);
    expect(total).toBe(10000000);
    // Clamp tanggal akhir bulan: 31 Jan -> 28 Feb -> 31 Mar
    expect(hasil[0].due_date).toBe('2026-01-31');
    expect(hasil[1].due_date).toBe('2026-02-28');
    expect(hasil[2].due_date).toBe('2026-03-31');
    expect(hasil[0].label).toBe('DP / Termin 1');
    expect(hasil[2].label).toBe('Termin 3');
  });

  it('bagiRataTermin menangani 1 termin dan input tidak valid', () => {
    expect(bagiRataTermin(0, 3, '2026-05-01', 1)).toEqual([]);
    expect(bagiRataTermin(5000000, 0, '2026-05-01', 1)).toEqual([]);

    const satu = bagiRataTermin(2500000, 1, '2026-05-10', 2);
    expect(satu).toHaveLength(1);
    expect(satu[0]).toEqual({
      installment_no: 1,
      label: 'Pelunasan',
      amount_due_idr: 2500000,
      due_date: '2026-05-10',
    });
  });

  it('bagiRataTermin tetap menjaga total persis sama untuk nominal kecil', () => {
    const kecil = bagiRataTermin(2500, 3, '2026-06-01', 1);
    expect(kecil).toHaveLength(3);
    expect(kecil.every((t) => t.amount_due_idr > 0)).toBe(true);
    expect(kecil.reduce((s, t) => s + t.amount_due_idr, 0)).toBe(2500);
  });

  it('hitungSisa menghitung terbayar, sisa, persentase, dan ketidaksesuaian jadwal', () => {
    const paket = {
      total_agreed_idr: 9000000,
      installments: [
        { id: '1', amount_due_idr: 3000000, amount_paid_idr: 3000000, status: 'lunas' },
        { id: '2', amount_due_idr: 3000000, amount_paid_idr: 1500000, status: 'sebagian' },
        { id: '3', amount_due_idr: 2500000, amount_paid_idr: 0, status: 'belum_bayar' },
        { id: '4', amount_due_idr: 1000000, amount_paid_idr: 0, status: 'batal' },
      ],
    };
    const r = hitungSisa(paket);
    expect(r.totalAgreed).toBe(9000000);
    expect(r.totalPaid).toBe(4500000);
    expect(r.sisaPaket).toBe(4500000);
    expect(r.totalScheduled).toBe(8500000);
    expect(r.selisihJadwal).toBe(500000);
    expect(r.persenBayar).toBe(50);
    expect(r.isJadwalSesuai).toBe(false);
  });

  it('tambahBulanIso menangani pergantian tahun dan tahun kabisat', () => {
    expect(tambahBulanIso('2026-11-30', 3)).toBe('2027-02-28');
    expect(tambahBulanIso('2028-01-31', 1)).toBe('2028-02-29');
  });

  it('pemanggil RPC meneruskan parameter sesuai kontrak K3', async () => {
    mockRpc.mockResolvedValue({ data: { status: 'lunas', sisa_paket_idr: 0 }, error: null });

    const res = await treatmentPlanCaseService.bayarCicilan({
      installmentId: 'inst-1',
      paymentId: 'pay-1',
      amountIdr: 1500000,
    });

    expect(mockRpc).toHaveBeenCalledWith('bayar_cicilan_rencana', {
      p_installment_id: 'inst-1',
      p_payment_id: 'pay-1',
      p_amount_idr: 1500000,
    });
    expect(res.success).toBe(true);
    expect(res.data.status).toBe('lunas');
  });
});
