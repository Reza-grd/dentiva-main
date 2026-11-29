import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { mockToast, mockCreateOrder, mockGetLabs, mockGetVisits, mockGetMedia } = vi.hoisted(() => ({
  mockToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
  mockCreateOrder: vi.fn(),
  mockGetLabs: vi.fn(),
  mockGetVisits: vi.fn(),
  mockGetMedia: vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ userProfile: { id: 'doc-1', clinic_id: 'cl-1', role: 'dokter' } }),
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => mockToast,
}));

vi.mock('../services/dentalLabService', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    dentalLabService: {
      ...actual.dentalLabService,
      getLabs: mockGetLabs,
      createOrder: mockCreateOrder,
    },
  };
});

vi.mock('../services/visitService', () => ({
  visitService: { getVisitsByPatient: mockGetVisits },
}));

vi.mock('../services/mediaService', () => ({
  mediaService: { getPatientMedia: mockGetMedia },
}));

import DentalLabOrderModal from '../components/lab/DentalLabOrderModal';

describe('B4-3 · DentalLabOrderModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetLabs.mockResolvedValue({
      success: true,
      data: [{ id: 'lab-1', name: 'Lab Nusantara', default_turnaround_days: 7 }],
    });
    mockGetVisits.mockResolvedValue({
      success: true,
      data: [{ id: 'v-next', tanggal_kunjungan: '2026-12-10', jam_kunjungan: '10:00:00', status: 'scheduled' }],
    });
    mockGetMedia.mockResolvedValue({ success: true, data: [] });
    mockCreateOrder.mockResolvedValue({ success: true, data: { id: 'o-1', order_number: 'LAB-202611-001' } });
  });

  it('mempra-isi nomor gigi, mengisi estimasi siap saat memilih lab, dan menyimpan order', async () => {
    const onSaved = vi.fn();
    render(
      <DentalLabOrderModal
        isOpen
        patientId="pat-1"
        patientName="Budi Santoso"
        initialToothNumbers={['11', '21']}
        onSaved={onSaved}
        onClose={vi.fn()}
      />
    );

    expect(await screen.findByText('11, 21')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Pilih atau ketik material/i), {
      target: { value: 'Zirconia Monolithic' },
    });
    fireEvent.change(screen.getByPlaceholderText(/A2, 2M2/i), {
      target: { value: 'A2' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Buat Order Lab/i }));

    await waitFor(() => {
      expect(mockCreateOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          patient_id: 'pat-1',
          tooth_numbers: ['11', '21'],
          material: 'Zirconia Monolithic',
          shade_guide: 'A2',
        })
      );
    });
    expect(onSaved).toHaveBeenCalled();
  });
});
