import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import PaymentForm from '../components/payment/PaymentForm';
import { pembayaranKunjungan, statusPembayaranKunjungan } from '../utils/pembayaranKunjungan';
import { deskripsiLogAudit } from '../utils/deskripsiLogAudit';
import { cariObatUntukPreset, DENTAL_PRESCRIPTION_PRESETS } from '../components/medical-record/PrescriptionEntry';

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
  visitObat: [],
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
  const createChain = (table) => {
    const rows = () => (table === 'visit_obat' ? mocks.visitObat : []);
    const chain = {
      select: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      order: vi.fn(() => Promise.resolve({ data: rows(), error: null })),
      then: (resolve) => resolve({ data: rows(), error: null }),
    };
    return chain;
  };
  return {
    supabase: {
      from: vi.fn((table) => createChain(table)),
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

// Temuan uji langsung produksi 23 Des 2026: T11 (resep luar stok), T12 (form kasir RM terkunci),
// T13 (status bayar kunjungan dibaca sebagai array), T14 (label Log Audit).

const visitDasar = (lain = {}) => ({
  id: 'visit-1',
  patient_id: 'pat-1',
  tanggal_kunjungan: '2026-12-23',
  status: 'completed',
  is_locked: true,
  patient: { id: 'pat-1', no_rm: 'RM-002', nama_lengkap: 'UJI Pasien', jaminan_kesehatan: 'Umum' },
  dokter: { full_name: 'drg. Uji' },
  treatments: [
    { id: 'vt-1', treatment: { id: 'treat-komposit', nama_treatment: 'Tambal Komposit' }, tooth_number: null, quantity: 1, harga_satuan: 300000, subtotal: 300000 },
  ],
  ...lain,
});

const renderForm = () => render(
  <MemoryRouter initialEntries={['/pembayaran/visit-1']}>
    <Routes>
      <Route path="/pembayaran/:visitId" element={<PaymentForm />} />
    </Routes>
  </MemoryRouter>
);

describe('T13: status pembayaran kunjungan (embed PostgREST objek tunggal)', () => {
  it('membaca bentuk objek maupun array', () => {
    expect(statusPembayaranKunjungan({ payments: { status_pembayaran: 'paid' } })).toBe('paid');
    expect(statusPembayaranKunjungan({ payments: [{ status_pembayaran: 'pending' }] })).toBe('pending');
    expect(pembayaranKunjungan({ payments: [] })).toBeNull();
    expect(pembayaranKunjungan({ payments: null })).toBeNull();
    expect(pembayaranKunjungan({})).toBeNull();
  });
});

describe('T14: keterangan Log Audit sesuai modul & aksi', () => {
  it('pembayaran, akun staf, kunjungan, dan akses RM diberi label yang tepat', () => {
    expect(deskripsiLogAudit({ module: 'payments', action: 'INSERT', visit_id: 'v' })).toBe('Pembayaran dicatat');
    expect(deskripsiLogAudit({ module: 'Payments', action: 'update', visit_id: 'v' })).toBe('Pembayaran diperbarui');
    expect(deskripsiLogAudit({ module: 'users', action: 'UPDATE' })).toMatch(/Akun staf diperbarui/);
    expect(deskripsiLogAudit({ module: 'visits', action: 'UPDATE', visit_id: 'v' })).toMatch(/Kunjungan/);
    expect(deskripsiLogAudit({ module: 'akses_rekam_medis', action: 'LIHAT', patient_id: 'p' })).toBe('Profil pasien dilihat');
    expect(deskripsiLogAudit({ module: 'akses_rekam_medis', action: 'LIHAT', visit_id: 'v' })).toBe('Detail rekam medis dilihat');
    expect(deskripsiLogAudit({ module: 'lainnya', action: 'DELETE' })).toBe('Data lainnya dihapus');
    expect(deskripsiLogAudit({})).toBe('Aktivitas sistem');
  });
});

describe('T11: preset resep mencocokkan stok klinik', () => {
  const amoks = DENTAL_PRESCRIPTION_PRESETS.find((p) => p.id === 'amoksisilin-500');
  const mefenamat = DENTAL_PRESCRIPTION_PRESETS.find((p) => p.id === 'asam-mefenamat-500');
  it('Amoksisilin cocok dengan "Amoxicillin 500 mg"; Asam Mefenamat tidak ada di stok', () => {
    const stok = [{ id: 'b-1', nama_obat: 'Amoxicillin 500 mg' }];
    expect(cariObatUntukPreset(amoks, stok)?.id).toBe('b-1');
    expect(cariObatUntukPreset(mefenamat, stok)).toBeNull();
  });
});

describe('T11/T12: form kasir untuk kunjungan selesai & RM terkunci', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.visitObat = [
      { id: 'vo-1', master_bahan_id: 'b-1', obat_id: 'b-1', nama_obat: 'Amoxicillin 500 mg', qty: 15, harga_satuan: 1000, subtotal: 15000 },
      { id: 'vo-2', master_bahan_id: null, obat_id: null, nama_obat: 'Asam Mefenamat 500 mg', qty: 10, harga_satuan: 0, subtotal: 0, sediaan: 'tablet', frekuensi: '3×1' },
    ];
    mocks.getVisitById.mockResolvedValue({ success: true, data: visitDasar() });
    mocks.getAllTreatments.mockResolvedValue({ success: true, data: [] });
    mocks.getPaymentByVisitId.mockResolvedValue({ success: true, data: null });
    mocks.saveVisitPayment.mockResolvedValue({ success: true, data: { id: 'pay-1' } });
    mocks.functionsInvoke.mockResolvedValue({ data: { results: [] }, error: null });
  });

  it('kolom gigi/qty/harga terkunci, tombol tambah disembunyikan, dan ada penjelasan', async () => {
    renderForm();
    await waitFor(() => expect(screen.getByText('Form Pembayaran')).toBeInTheDocument());
    await waitFor(() => expect(screen.getAllByPlaceholderText('No')).toHaveLength(1));
    expect(screen.getAllByPlaceholderText('No')[0]).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Tambah Perawatan/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Tambah Obat/i })).toBeNull();
    expect(screen.getByText(/sudah dikunci dokter/i)).toBeInTheDocument();
  });

  it('resep luar stok tampil terpisah dan tidak ikut dikirim ke kasir', async () => {
    renderForm();
    await waitFor(() => expect(screen.getByTestId('resep-luar')).toBeInTheDocument());
    expect(screen.getByTestId('resep-luar')).toHaveTextContent('Asam Mefenamat 500 mg');

    fireEvent.click(screen.getByRole('button', { name: /Simpan Pembayaran/i }));
    await waitFor(() => expect(mocks.saveVisitPayment).toHaveBeenCalledTimes(1));
    const [, tindakan, obat] = mocks.saveVisitPayment.mock.calls[0];
    expect(tindakan).toHaveLength(1);
    expect(obat.map((o) => o.nama_obat)).toEqual(['Amoxicillin 500 mg']);
  });

  it('kunjungan belum selesai & tidak terkunci: kasir tetap bisa menambah tindakan', async () => {
    mocks.getVisitById.mockResolvedValue({ success: true, data: visitDasar({ status: 'ongoing', is_locked: false, treatments: [] }) });
    mocks.visitObat = [];
    renderForm();
    await waitFor(() => expect(screen.getByRole('button', { name: /Tambah Perawatan/i })).toBeInTheDocument());
    expect(screen.queryByText(/tidak dapat diubah di kasir/i)).toBeNull();
  });
});
