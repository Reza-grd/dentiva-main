import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { mockToast, mockGetLabs, mockCreateLab, mockUpdateLab } = vi.hoisted(() => ({
  mockToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
  mockGetLabs: vi.fn(),
  mockCreateLab: vi.fn(),
  mockUpdateLab: vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ userProfile: { id: 'u-1', clinic_id: 'cl-1', role: 'admin' } }),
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
      createLab: mockCreateLab,
      updateLab: mockUpdateLab,
    },
  };
});

import DentalLabsSettings from '../components/lab/DentalLabsSettings';

describe('B4-2 · DentalLabsSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetLabs.mockResolvedValue({
      success: true,
      data: [
        { id: 'lab-1', name: 'Lab Gigi Nusantara', contact_person: 'Hendra', phone: '+62 812-3456-7890', default_turnaround_days: 7, is_active: true },
      ],
    });
    mockCreateLab.mockResolvedValue({ success: true, data: { id: 'lab-2' } });
    mockUpdateLab.mockResolvedValue({ success: true, data: { id: 'lab-1', is_active: false } });
  });

  it('menampilkan daftar lab, memvalidasi format telepon, dan mendukung nonaktifkan', async () => {
    render(<DentalLabsSettings />);
    expect(await screen.findByText('Lab Gigi Nusantara')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tambah Lab/i }));
    const phoneInput = screen.getByPlaceholderText(/\+62 812/i);
    fireEvent.change(phoneInput, { target: { value: 'abc' } });

    expect(screen.getByRole('alert').textContent).toMatch(/Format telepon tidak valid/i);

    fireEvent.change(screen.getByPlaceholderText(/Lab Gigi Nusantara/i), { target: { value: 'Lab Prima' } });
    fireEvent.change(phoneInput, { target: { value: '+62 811-2233-4455' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan Lab/i }));

    await waitFor(() => {
      expect(mockCreateLab).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Lab Prima', phone: '+62 811-2233-4455' })
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Nonaktifkan/i }));
    await waitFor(() => {
      expect(mockUpdateLab).toHaveBeenCalledWith('lab-1', { is_active: false });
    });
  });
});
