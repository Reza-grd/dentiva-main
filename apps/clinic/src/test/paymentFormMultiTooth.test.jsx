import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import PaymentForm, {
  normalizeToothNumber,
  findDuplicateTreatment,
  formatDuplicateTreatmentMessage,
} from '../components/payment/PaymentForm';

const mocks = vi.hoisted(() => ({
  getVisitById: vi.fn(),
  getAllTreatments: vi.fn(),
  getPaymentByVisitId: vi.fn(),
  saveVisitPayment: vi.fn(),
  functionsInvoke: vi.fn(),
  toastWarning: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
}));

vi.mock('../services/visitService', () => ({
  visitService: {
    getVisitById: mocks.getVisitById,
  },
}));

vi.mock('../services/treatmentService', () => ({
  treatmentService: {
    getAllTreatments: mocks.getAllTreatments,
  },
}));

vi.mock('../services/paymentService', () => ({
  paymentService: {
    getPaymentByVisitId: mocks.getPaymentByVisitId,
    saveVisitPayment: mocks.saveVisitPayment,
  },
}));

vi.mock('../services/supabase', () => {
  const createChain = () => {
    const chain = {
      select: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      order: vi.fn(() => Promise.resolve({ data: [], error: null })),
      then: (resolve) => resolve({ data: [], error: null }),
    };
    return chain;
  };
  return {
    supabase: {
      from: vi.fn(() => createChain()),
      functions: {
        invoke: mocks.functionsInvoke,
      },
    },
  };
});

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    userProfile: { id: 'kasir-1', role: 'resepsionis', full_name: 'Kasir Uji' },
  }),
}));

vi.mock('../contexts/PermissionsContext', () => ({
  usePermission: () => ({
    hasFeature: () => false,
  }),
}));

vi.mock('../contexts/ClinicSettingsContext', () => ({
  useClinicSettings: () => ({
    settings: {
      clinic_name: 'Klinik Gigi Uji',
      clinic_address: 'Jl. Uji No. 1',
      clinic_phone: '08123456789',
    },
  }),
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => ({
    warning: mocks.toastWarning,
    success: mocks.toastSuccess,
    error: mocks.toastError,
    info: mocks.toastInfo,
    showToast: vi.fn(),
  }),
}));

vi.mock('../components/treatment-plan/CashierInstallmentPanel', () => ({
  default: () => null,
}));

vi.mock('../services/treatmentPlanCaseService', () => ({
  treatmentPlanCaseService: { bayarCicilan: vi.fn() },
}));

vi.mock('../services/cashierShiftService', () => ({
  cashierShiftService: { klaimTerminTagihan: vi.fn() },
}));

describe('PaymentForm — tindakan sama pada gigi berbeda', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getVisitById.mockResolvedValue({
      success: true,
      data: {
        id: 'visit-1',
        patient_id: 'pat-1',
        tanggal_kunjungan: '2026-12-03',
        patient: {
          id: 'pat-1',
          no_rm: 'RM-001',
          nama_lengkap: 'Budi Santoso',
          jaminan_kesehatan: 'Umum',
        },
        dokter: { full_name: 'drg. Sari' },
        treatments: [],
      },
    });
    mocks.getAllTreatments.mockResolvedValue({
      success: true,
      data: [
        {
          id: 'treat-komposit',
          kode_treatment: 'T-01',
          nama_treatment: 'Penambalan Komposit',
          harga_dasar: 350000,
        },
      ],
    });
    mocks.getPaymentByVisitId.mockResolvedValue({ success: true, data: null });
    mocks.saveVisitPayment.mockResolvedValue({ success: true, data: { id: 'pay-1' } });
    mocks.functionsInvoke.mockResolvedValue({ data: { results: [] }, error: null });
  });

  it('helper duplikat membedakan gigi berbeda dan mendeteksi gigi sama (termasuk spasi/kosong)', () => {
    expect(normalizeToothNumber(' 16 ')).toBe('16');
    expect(normalizeToothNumber(null)).toBe('');
    expect(normalizeToothNumber(undefined)).toBe('');

    const rows = [
      { treatment_id: 'treat-komposit', tooth_number: 16 },
      { treatment_id: 'treat-komposit', tooth_number: 26 },
    ];

    expect(findDuplicateTreatment(rows, 'treat-komposit', 36)).toBeNull();
    expect(findDuplicateTreatment(rows, 'treat-komposit', '16')).toEqual(rows[0]);
    expect(findDuplicateTreatment(rows, 'treat-komposit', 16, 0)).toBeNull();
    expect(formatDuplicateTreatmentMessage(16)).toBe('Tindakan ini sudah ditambahkan untuk gigi 16');
  });

  it('mengizinkan 2 baris Penambalan Komposit untuk gigi 16 dan 26, menolak duplikat gigi sama, dan menyimpan total yang benar', async () => {
    render(
      <MemoryRouter initialEntries={['/pembayaran/visit-1']}>
        <Routes>
          <Route path="/pembayaran/:visitId" element={<PaymentForm />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Form Pembayaran')).toBeInTheDocument();
    });

    // Tambah baris pertama: Penambalan Komposit -> isi gigi 16
    fireEvent.click(screen.getByRole('button', { name: /Tambah Perawatan/i }));
    fireEvent.click(screen.getByRole('button', { name: /Penambalan Komposit/i }));

    const toothInputsFirst = screen.getAllByPlaceholderText('No');
    expect(toothInputsFirst).toHaveLength(1);
    fireEvent.change(toothInputsFirst[0], { target: { value: '16' } });

    // Tambah baris kedua: Penambalan Komposit -> isi gigi 26
    fireEvent.click(screen.getByRole('button', { name: /Tambah Perawatan/i }));
    fireEvent.click(screen.getByRole('button', { name: /Penambalan Komposit/i }));

    const toothInputsSecond = screen.getAllByPlaceholderText('No');
    expect(toothInputsSecond).toHaveLength(2);
    fireEvent.change(toothInputsSecond[1], { target: { value: '26' } });

    // Coba ubah baris kedua menjadi gigi 16 (duplikat persis) -> harus ditolak dengan menyebut nomor gigi
    fireEvent.change(toothInputsSecond[1], { target: { value: '16' } });
    expect(mocks.toastWarning).toHaveBeenCalledWith('Tindakan ini sudah ditambahkan untuk gigi 16');
    expect(toothInputsSecond[1].value).toBe('26');

    // Simpan pembayaran dan verifikasi 2 baris terpisah + total 700.000
    fireEvent.click(screen.getByRole('button', { name: /Simpan Pembayaran/i }));

    await waitFor(() => {
      expect(mocks.saveVisitPayment).toHaveBeenCalledTimes(1);
    });

    const [calledVisitId, calledTreatments, , calledPayment] = mocks.saveVisitPayment.mock.calls[0];
    expect(calledVisitId).toBe('visit-1');
    expect(calledTreatments).toHaveLength(2);
    expect(calledTreatments[0]).toMatchObject({
      treatment_id: 'treat-komposit',
      nama_treatment: 'Penambalan Komposit',
      tooth_number: 16,
      quantity: 1,
      harga_satuan: 350000,
      subtotal: 350000,
    });
    expect(calledTreatments[1]).toMatchObject({
      treatment_id: 'treat-komposit',
      nama_treatment: 'Penambalan Komposit',
      tooth_number: 26,
      quantity: 1,
      harga_satuan: 350000,
      subtotal: 350000,
    });
    expect(calledTreatments[0]).not.toHaveProperty('_rowKey');
    expect(calledTreatments[1]).not.toHaveProperty('_rowKey');
    expect(calledPayment.jumlah_bayar).toBe(700000);
  });
});
