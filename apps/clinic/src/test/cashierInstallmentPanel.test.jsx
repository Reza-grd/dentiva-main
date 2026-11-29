import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { mockToast, mockGetRencana, mockGetAllocations, mockBatalkanAlokasi } = vi.hoisted(() => ({
  mockToast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
  mockGetRencana: vi.fn(),
  mockGetAllocations: vi.fn(),
  mockBatalkanAlokasi: vi.fn(),
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => mockToast,
}));

vi.mock('../services/treatmentPlanCaseService', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    treatmentPlanCaseService: {
      ...actual.treatmentPlanCaseService,
      getRencanaUntukKasir: mockGetRencana,
      getInstallmentAllocations: mockGetAllocations,
      batalkanAlokasi: mockBatalkanAlokasi,
    },
  };
});

import CashierInstallmentPanel from '../components/treatment-plan/CashierInstallmentPanel';
import { gabungBiayaTambahan } from '../components/payment/PaymentForm';

describe('B3-4 · CashierInstallmentPanel (Kasir)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetRencana.mockResolvedValue({
      success: true,
      data: [
        {
          id: 'case-1',
          title: 'Behel Metal Rahang Atas',
          status: 'berjalan',
          payment_scheme: 'cicilan',
          total_agreed_idr: 6000000,
          total_paid_idr: 2000000,
          stages: [
            { id: 'st-1', stage_order: 1, title: 'Pemasangan Bracket', status: 'selesai', target_date: '2026-10-01' },
            { id: 'st-2', stage_order: 2, title: 'Kontrol & Ganti Karet', status: 'dijadwalkan', target_date: '2026-12-05' },
          ],
          installments: [
            { id: 'inst-1', installment_no: 1, label: 'DP / Termin 1', amount_due_idr: 2000000, amount_paid_idr: 2000000, due_date: '2026-10-01', status: 'lunas' },
            { id: 'inst-2', installment_no: 2, label: 'Termin 2', amount_due_idr: 2000000, amount_paid_idr: 0, due_date: '2026-12-05', status: 'belum_bayar' },
          ],
        },
      ],
    });
    mockGetAllocations.mockResolvedValue({
      success: true,
      data: [
        { id: 'alok-1', installment_id: 'inst-1', payment_id: 'pay-1', amount_idr: 2000000, created_at: '2026-10-01T10:00:00Z', voided_at: null, void_reason: null },
      ],
    });
    mockBatalkanAlokasi.mockResolvedValue({ success: true, data: { ok: true } });
  });

  it('menampilkan paket non-klinis dan meneruskan nominal termin ke tagihan', async () => {
    const onSelect = vi.fn();
    render(<CashierInstallmentPanel patientId="pat-1" onSelectInstallment={onSelect} />);

    expect(await screen.findByText('Behel Metal Rahang Atas')).toBeInTheDocument();
    expect(screen.getByText(/Tahap berikut: Kontrol & Ganti Karet/i)).toBeInTheDocument();

    const payBtn = screen.getByRole('button', { name: /Bayar Termin/i });
    fireEvent.click(payBtn);

    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        caseId: 'case-1',
        caseTitle: 'Behel Metal Rahang Atas',
        installmentId: 'inst-2',
        label: 'Termin 2',
        amountIdr: 2000000,
        sisaPaketSetelah: 2000000,
      })
    );
  });

  it('menampilkan banner galat & tombol Alokasikan ulang bila RPC gagal', async () => {
    const onRetry = vi.fn();
    render(
      <CashierInstallmentPanel
        patientId="pat-1"
        failedAllocation={{
          installmentId: 'inst-2',
          paymentId: 'pay-9',
          amountIdr: 2000000,
          label: 'Termin 2',
          error: 'Nominal melebihi biaya tambahan pembayaran',
        }}
        onRetryAllocation={onRetry}
      />
    );

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Nominal melebihi biaya tambahan pembayaran/i);

    fireEvent.click(screen.getByRole('button', { name: /Alokasikan ulang/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('menonaktifkan tombol Bayar Termin saat pembayaran sudah lunas/terkunci namun Alokasikan ulang tetap aktif (A1)', async () => {
    const onSelect = vi.fn();
    const onRetry = vi.fn();
    render(
      <CashierInstallmentPanel
        patientId="pat-1"
        isPaymentLocked
        onSelectInstallment={onSelect}
        failedAllocation={{
          installmentId: 'inst-2',
          paymentId: 'pay-paid-1',
          amountIdr: 2000000,
          label: 'Termin 2',
          error: 'Timeout jaringan saat alokasi',
        }}
        onRetryAllocation={onRetry}
      />
    );

    expect(
      await screen.findByText(/Pembayaran kunjungan ini sudah lunas\. Tagihkan termin pada kunjungan berikutnya\./i)
    ).toBeInTheDocument();

    const payBtn = screen.getByRole('button', { name: /Bayar Termin/i });
    expect(payBtn).toBeDisabled();
    fireEvent.click(payBtn);
    expect(onSelect).not.toHaveBeenCalled();

    const retryBtn = screen.getByRole('button', { name: /Alokasikan ulang/i });
    expect(retryBtn).not.toBeDisabled();
    fireEvent.click(retryBtn);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('memungkinkan batalkan alokasi dari riwayat dengan alasan wajib >= 5 karakter', async () => {
    render(<CashierInstallmentPanel patientId="pat-1" />);

    const histBtn = await screen.findByRole('button', { name: /Riwayat \(1\)/i });
    fireEvent.click(histBtn);

    const voidBtn = screen.getByRole('button', { name: /Batalkan alokasi/i });
    fireEvent.click(voidBtn);

    const reasonInput = screen.getByPlaceholderText(/Salah pilih termin/i);
    fireEvent.change(reasonInput, { target: { value: 'Salah input termin pasien' } });

    fireEvent.click(screen.getByRole('button', { name: /Konfirmasi Batalkan/i }));

    await waitFor(() => {
      expect(mockBatalkanAlokasi).toHaveBeenCalledWith({
        alokasiId: 'alok-1',
        alasan: 'Salah input termin pasien',
      });
    });
  });

  it('gabungBiayaTambahan menjaga biaya tambahan non-cicilan saat memilih dan melepas termin (A2)', () => {
    const dipilih = gabungBiayaTambahan(50000, 'Biaya administrasi', {
      caseTitle: 'Behel Metal',
      label: 'Termin 2',
      amountIdr: 1500000,
    });
    expect(dipilih.biaya_tambahan).toBe(1550000);
    expect(dipilih.keterangan_tambahan).toBe('Biaya administrasi; Cicilan Behel Metal — Termin 2');
    expect(dipilih.alokasi_termin_idr).toBe(1500000);

    const dibatalkan = gabungBiayaTambahan(50000, 'Biaya administrasi', null);
    expect(dibatalkan.biaya_tambahan).toBe(50000);
    expect(dibatalkan.keterangan_tambahan).toBe('Biaya administrasi');
    expect(dibatalkan.alokasi_termin_idr).toBe(0);
  });
});
