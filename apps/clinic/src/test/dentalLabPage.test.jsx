import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { mockToast, mockGetOrders, mockGetPeringatan, mockUbahStatus, mockGetLogs } = vi.hoisted(() => ({
  mockToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
  mockGetOrders: vi.fn(),
  mockGetPeringatan: vi.fn(),
  mockUbahStatus: vi.fn(),
  mockGetLogs: vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ userProfile: { id: 'doc-1', clinic_id: 'cl-1', role: 'dokter' } }),
}));

vi.mock('../contexts/ClinicSettingsContext', () => ({
  useClinicSettings: () => ({ settings: { clinic_name: 'Klinik Senyum' } }),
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
      getOrders: mockGetOrders,
      getOrderPeringatan: mockGetPeringatan,
      ubahStatusOrder: mockUbahStatus,
      getOrderLogs: mockGetLogs,
    },
  };
});

import DentalLabPage from '../components/lab/DentalLabPage';
import LabAlertsWidget from '../components/lab/LabAlertsWidget';

describe('B4-5 · DentalLabPage & LabAlertsWidget', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetOrders.mockResolvedValue({
      success: true,
      data: [
        {
          id: 'o-1',
          order_number: 'LAB-202611-001',
          patient_id: 'pat-1',
          status: 'try_in',
          prosthesis_type: 'crown',
          tooth_numbers: ['11'],
          material: 'Zirconia Monolithic',
          shade_guide: 'A2',
          estimated_ready_date: '2026-11-25',
          lab_cost_idr: 1200000,
          lab: { id: 'l-1', name: 'Lab Nusantara', phone: '+62 812-3456-7890' },
          patient: { id: 'pat-1', nama_lengkap: 'Budi Santoso', no_rm: 'RM-001' },
          next_visit: { id: 'v-1', tanggal_kunjungan: '2026-11-30' },
        },
      ],
    });
    mockGetPeringatan.mockResolvedValue({
      success: true,
      data: [
        {
          order_id: 'o-1',
          order_number: 'LAB-202611-001',
          lab_name: 'Lab Nusantara',
          status: 'dikirim',
          estimated_ready_date: '2026-11-25',
          next_visit_date: '2026-11-30',
          terlambat: true,
          kritis: true,
        },
      ],
    });
    mockUbahStatus.mockResolvedValue({ success: true, data: { id: 'o-1', status: 'revisi' } });
    mockGetLogs.mockResolvedValue({ success: true, data: [] });
  });

  it('menampilkan badge Kritis dan membuka dialog alasan saat klik Revisi', async () => {
    render(<DentalLabPage />);
    expect(await screen.findByText('LAB-202611-001')).toBeInTheDocument();
    expect(screen.getByText('Kritis')).toBeInTheDocument();

    // Klik transisi Revisi → dialog alasan muncul
    const revButtons = screen.getAllByRole('button', { name: /Revisi/i });
    const actionBtn = revButtons[revButtons.length - 1];
    fireEvent.click(actionBtn);

    const reasonInput = screen.getByPlaceholderText(/Warna terlalu gelap/i);
    fireEvent.change(reasonInput, { target: { value: 'Minta perbaikan warna A1' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan Status/i }));

    await waitFor(() => {
      expect(mockUbahStatus).toHaveBeenCalledWith({
        orderId: 'o-1',
        status: 'revisi',
        catatan: 'Minta perbaikan warna A1',
      });
    });
  });

  it('LabAlertsWidget menampilkan peringatan kritis untuk dasbor resepsionis', async () => {
    render(
      <MemoryRouter>
        <LabAlertsWidget />
      </MemoryRouter>
    );
    expect(await screen.findByText('LAB-202611-001')).toBeInTheDocument();
    expect(screen.getByText('Kritis')).toBeInTheDocument();
  });
});
