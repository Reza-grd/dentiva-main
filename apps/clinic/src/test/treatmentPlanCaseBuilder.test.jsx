import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { mockToast, mockUpdateStage } = vi.hoisted(() => ({
  mockToast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
  mockUpdateStage: vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    userProfile: { id: 'doc-1', clinic_id: 'clinic-1', role: 'dokter', full_name: 'drg. Rina' },
  }),
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => mockToast,
}));

vi.mock('../services/treatmentService', () => ({
  treatmentService: {
    getAllTreatments: vi.fn().mockResolvedValue({
      success: true,
      data: [{ id: 'tr-1', nama_treatment: 'Pemasangan Bracket', harga_dasar: 3000000 }],
    }),
  },
}));

vi.mock('../services/consentService', () => ({
  consentService: {
    getConsentSummary: vi.fn().mockResolvedValue({
      success: true,
      data: [{ id: 'cons-1', treatment_name: 'Ortodonti Behel', signed_at: '2026-11-29T10:00:00Z' }],
    }),
  },
}));

vi.mock('../services/treatmentPlanCaseService', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    treatmentPlanCaseService: {
      ...actual.treatmentPlanCaseService,
      createCase: vi.fn().mockResolvedValue({ success: true, data: { id: 'case-1' } }),
      updateStage: mockUpdateStage,
    },
  };
});

import TreatmentPlanCaseBuilder from '../components/treatment-plan/TreatmentPlanCaseBuilder';
import CompleteStageOfferModal from '../components/treatment-plan/CompleteStageOfferModal';

describe('B3-2 · TreatmentPlanCaseBuilder & CompleteStageOfferModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateStage.mockResolvedValue({ success: true, data: { id: 'st-1', status: 'selesai' } });
  });

  it('menghasilkan termin bagi rata dan menampilkan peringatan bila total termin melebihi nilai paket', async () => {
    render(<TreatmentPlanCaseBuilder patientId="pat-1" />);

    const titleInput = screen.getByPlaceholderText(/Perawatan Behel/i);
    fireEvent.change(titleInput, { target: { value: 'Behel Metal Lengkap' } });

    // Isi estimasi total 9.000.000
    const numberInputs = screen.getAllByRole('spinbutton');
    fireEvent.change(numberInputs[0], { target: { value: '9000000' } });

    // Klik generator bagi rata 3x
    const genBtn = screen.getByRole('button', { name: /Bagi Rata 3x/i });
    fireEvent.click(genBtn);

    expect(screen.getByDisplayValue('DP / Termin 1')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Termin 3')).toBeInTheDocument();

    // Ubah nominal termin 1 menjadi 5.000.000 sehingga total > 9.000.000
    const amountInputs = screen.getAllByDisplayValue('3000000');
    fireEvent.change(amountInputs[0], { target: { value: '5000000' } });

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/melebihi/i);
  });

  it('menyembunyikan tombol Hapus bila paket sudah menerima pembayaran', () => {
    render(
      <TreatmentPlanCaseBuilder
        patientId="pat-1"
        existingCase={{
          id: 'case-paid',
          title: 'Implan Gigi 36',
          category: 'implan',
          status: 'berjalan',
          total_estimated_idr: 12000000,
          discount_idr: 0,
          payment_scheme: 'cicilan',
          stages: [],
          installments: [
            { id: 'i-1', installment_no: 1, label: 'DP', amount_due_idr: 6000000, amount_paid_idr: 6000000, status: 'lunas' },
          ],
        }}
      />
    );

    expect(screen.queryByRole('button', { name: /^Hapus$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Batalkan Paket/i })).toBeInTheDocument();
  });

  it('CompleteStageOfferModal menandai tahap selesai dengan visit_id', async () => {
    const onClose = vi.fn();
    render(
      <CompleteStageOfferModal
        isOpen
        visitId="visit-99"
        activeCases={[
          {
            id: 'case-1',
            title: 'Behel Metal',
            stages: [
              { id: 'st-1', stage_order: 1, title: 'Cetak & Pemasangan', status: 'dijadwalkan', target_date: '2026-12-01' },
            ],
          },
        ]}
        onClose={onClose}
      />
    );

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);

    const submitBtn = screen.getByRole('button', { name: /Tandai Selesai \(1\)/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockUpdateStage).toHaveBeenCalledWith('st-1', {
        status: 'selesai',
        visit_id: 'visit-99',
      });
    });
    expect(onClose).toHaveBeenCalled();
  });
});
