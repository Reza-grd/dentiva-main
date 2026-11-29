import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { mockGetPhotosByCase } = vi.hoisted(() => ({
  mockGetPhotosByCase: vi.fn(),
}));

vi.mock('../services/treatmentPlanCaseService', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    treatmentPlanCaseService: {
      ...actual.treatmentPlanCaseService,
      getPhotosByCase: mockGetPhotosByCase,
    },
  };
});

vi.mock('../services/mediaService', () => ({
  mediaService: {
    getSignedUrl: vi.fn(),
  },
}));

vi.mock('../components/medical-record/BeforeAfterComparator', () => ({
  default: ({ onClose }) => (
    <div data-testid="mock-comparator">
      <span>Komparator Terbuka</span>
      <button type="button" onClick={onClose}>Tutup Komparator</button>
    </div>
  ),
}));

import TreatmentPlanTimeline from '../components/treatment-plan/TreatmentPlanTimeline';

describe('B3-3 · TreatmentPlanTimeline', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPhotosByCase.mockResolvedValue({
      success: true,
      data: [
        { id: 'ph-1', file_url: 'https://example.com/before.jpg', file_type: 'image/jpeg', clinical_phase: 'before', taken_at: '2026-10-01', case_label: 'Sebelum Behel' },
        { id: 'ph-2', file_url: 'https://example.com/after.jpg', file_type: 'image/jpeg', clinical_phase: 'after', taken_at: '2026-11-28', case_label: 'Kontrol Bulan 2' },
      ],
    });
  });

  it('menampilkan linimasa tahap, progres pembayaran, dan membuka komparator B2 saat klik Bandingkan', async () => {
    const paket = {
      id: 'case-1',
      patient_id: 'pat-1',
      title: 'Behel Metal Rahang Atas & Bawah',
      status: 'berjalan',
      total_agreed_idr: 6000000,
      stages: [
        { id: 's-1', stage_order: 1, title: 'Cetak Gigi & Scaling', status: 'selesai', target_date: '2026-10-01', completed_at: '2026-10-01' },
        { id: 's-2', stage_order: 2, title: 'Pemasangan Bracket', status: 'dijadwalkan', target_date: '2026-11-01', tooth_numbers: ['11', '21'] },
        { id: 's-3', stage_order: 3, title: 'Kontrol & Ganti Karet', status: 'rencana', target_date: '2026-12-01' },
      ],
      installments: [
        { id: 'i-1', installment_no: 1, label: 'DP / Termin 1', amount_due_idr: 3000000, amount_paid_idr: 3000000, status: 'lunas', due_date: '2026-10-01' },
        { id: 'i-2', installment_no: 2, label: 'Termin 2', amount_due_idr: 3000000, amount_paid_idr: 0, status: 'belum_bayar', due_date: '2026-11-01' },
      ],
    };

    render(<TreatmentPlanTimeline paket={paket} />);

    expect(screen.getByText('Cetak Gigi & Scaling')).toBeInTheDocument();
    expect(screen.getByText('Pemasangan Bracket')).toBeInTheDocument();
    expect(screen.getByText(/Progres Pembayaran \(50%\)/i)).toBeInTheDocument();

    const compareBtn = await screen.findByRole('button', { name: /Bandingkan/i });
    fireEvent.click(compareBtn);

    await waitFor(() => {
      expect(screen.getByTestId('mock-comparator')).toBeInTheDocument();
    });
  });
});
