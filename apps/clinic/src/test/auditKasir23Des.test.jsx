// Audit fungsional 23 Des 2026: ringkasan kasir (U1, U1b), saringan tanggal (U1c), pencarian pembayaran.
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  or: vi.fn(),
  gte: vi.fn(),
  lt: vi.fn(),
  eq: vi.fn(),
  searchPatients: vi.fn(),
  rows: [],
}));

vi.mock('../services/supabase.js', () => {
  const builder = () => {
    const q = {
      select: vi.fn(() => q),
      or: vi.fn((...a) => { mocks.or(...a); return q; }),
      eq: vi.fn((...a) => { mocks.eq(...a); return q; }),
      gte: vi.fn((...a) => { mocks.gte(...a); return q; }),
      lt: vi.fn((...a) => { mocks.lt(...a); return q; }),
      order: vi.fn(() => q),
      range: vi.fn(() => Promise.resolve({ data: mocks.rows, error: null, count: mocks.rows.length })),
    };
    return q;
  };
  return { supabase: { from: vi.fn(() => builder()), rpc: mocks.rpc } };
});

vi.mock('../services/encryptionService.js', () => ({
  encryptionService: { decryptBatch: vi.fn((arr) => Promise.resolve(arr)), encryptBatch: vi.fn((arr) => Promise.resolve(arr)) },
}));

vi.mock('../services/patientService.js', () => ({
  patientService: { searchPatients: mocks.searchPatients },
}));

import { paymentService, rentangTanggalPembayaran } from '../services/paymentService.js';

describe('U1c: rentang tanggal_pembayaran memakai tengah malam waktu klinik', () => {
  const sekarang = new Date(2026, 11, 23, 23, 59, 0); // 23 Des 2026 23.59 waktu perangkat

  it('Hari Ini = [00.00 hari ini, 00.00 besok)', () => {
    const { dari, sampai } = rentangTanggalPembayaran('today', sekarang);
    expect(new Date(dari).getTime()).toBe(new Date(2026, 11, 23, 0, 0, 0).getTime());
    expect(new Date(sampai).getTime()).toBe(new Date(2026, 11, 24, 0, 0, 0).getTime());
  });

  it('7 & 30 Hari Terakhir termasuk hari ini, Semua Waktu tanpa batas', () => {
    expect(new Date(rentangTanggalPembayaran('week', sekarang).dari).getTime()).toBe(new Date(2026, 11, 17).getTime());
    expect(new Date(rentangTanggalPembayaran('month', sekarang).dari).getTime()).toBe(new Date(2026, 10, 24).getTime());
    expect(rentangTanggalPembayaran('all', sekarang)).toEqual({ dari: null, sampai: null });
  });
});

describe('getAllPayments: daftar & ringkasan memakai saringan yang sama', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rows = [];
    mocks.rpc.mockResolvedValue({ data: { jumlah: 3, dibatalkan: 1, tagihan_aktif: '800000', diterima: '450000', piutang: '350000' }, error: null });
    mocks.searchPatients.mockResolvedValue({ success: true, data: [] });
  });

  it('ringkasan dari server (bukan halaman), tanggal pakai tanggal_pembayaran', async () => {
    const res = await paymentService.getAllPayments({ dateFilter: 'today', statusFilter: 'paid' });
    expect(res.ringkasan).toEqual({ jumlah: 3, dibatalkan: 1, tagihan_aktif: 800000, diterima: 450000, piutang: 350000 });
    expect(mocks.gte).toHaveBeenCalledWith('tanggal_pembayaran', expect.any(String));
    expect(mocks.lt).toHaveBeenCalledWith('tanggal_pembayaran', expect.any(String));
    const [nama, args] = mocks.rpc.mock.calls[0];
    expect(nama).toBe('ringkasan_pembayaran');
    expect(args.p_status).toBe('paid');
    expect(args.p_dari).toBe(mocks.gte.mock.calls[0][1]);
    expect(args.p_sampai).toBe(mocks.lt.mock.calls[0][1]);
  });

  it('pencarian nama/No. RM lewat daftar pasien → patient_id, nomor invoice tetap dicari', async () => {
    mocks.searchPatients.mockResolvedValue({ success: true, data: [{ id: 'p-1' }, { id: 'p-2' }, { id: 'p-1' }] });
    await paymentService.getAllPayments({ searchTerm: 'Siti' });
    expect(mocks.searchPatients).toHaveBeenCalledWith('Siti');
    expect(mocks.or).toHaveBeenCalledWith('invoice_number.ilike.%Siti%,patient_id.in.(p-1,p-2)');
    expect(mocks.rpc.mock.calls[0][1].p_patient_ids).toEqual(['p-1', 'p-2']);
    expect(mocks.rpc.mock.calls[0][1].p_invoice).toBe('Siti');
  });

  it('ringkasan gagal → null (kartu menampilkan tanda strip, bukan angka salah)', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'x' } });
    const res = await paymentService.getAllPayments({});
    expect(res.success).toBe(true);
    expect(res.ringkasan).toBeNull();
  });
});

describe('PaymentList: kartu memakai ringkasan server & tidak menyaring ulang', () => {
  it('menampilkan Rp800.000 tagihan, Rp450.000 diterima, Rp350.000 belum lunas; baris dari server tetap tampil', async () => {
    vi.resetModules();
    vi.doMock('../services/paymentService', () => ({
      paymentService: {
        getAllPayments: vi.fn().mockResolvedValue({
          success: true,
          count: 1,
          data: [{
            id: 'pay-1', invoice_number: 'INV-1', total_bayar: 450000, status_pembayaran: 'partial',
            metode_pembayaran: 'qris', tanggal_pembayaran: '2026-12-23T03:00:00Z', created_at: '2025-11-01T03:00:00Z',
            patient: { nama_lengkap: 'Siti', no_rm: 'RM-2026-0002' },
          }],
          ringkasan: { jumlah: 3, dibatalkan: 1, tagihan_aktif: 800000, diterima: 450000, piutang: 350000 },
        }),
      },
    }));
    vi.doMock('../services/cashierShiftService', () => ({
      cashierShiftService: { getShifts: vi.fn().mockResolvedValue({ success: true, data: [] }) },
    }));
    vi.doMock('../components/payment/CashierClosingModal', () => ({ default: () => null }));
    vi.doMock('../components/financial/AccountsReceivableTab', () => ({ default: () => null }));
    const { default: PaymentList } = await import('../components/payment/PaymentList');

    render(<MemoryRouter><PaymentList /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('INV-1')).toBeInTheDocument());
    const angka = (s) => s.replace(/\s/g, ' ');
    const teks = angka(document.body.textContent);
    expect(teks).toContain('Total Tagihan');
    expect(teks).toMatch(/Rp 800\.000/);
    expect(teks).toMatch(/Rp 450\.000/);
    expect(teks).toMatch(/Rp 350\.000/);
    expect(teks).toContain('1 dibatalkan');
    // Tanggal yang tampil = tanggal_pembayaran, bukan created_at.
    expect(teks).toContain('2026');
    expect(teks).not.toContain('Nov 2025');
  });
});
