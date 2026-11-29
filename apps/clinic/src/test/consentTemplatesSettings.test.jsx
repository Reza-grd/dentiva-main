import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ConsentTemplatesSettings from '../components/settings/ConsentTemplatesSettings';

const mocks = vi.hoisted(() => ({
  getTemplates: vi.fn(),
  createTemplate: vi.fn(),
  updateTemplate: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('../services/consentService', () => ({
  consentService: {
    getTemplates: mocks.getTemplates,
    createTemplate: mocks.createTemplate,
    updateTemplate: mocks.updateTemplate,
  },
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ userProfile: { id: 'u1', role: 'dokter', clinic_id: 'c1' } }),
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => ({ success: mocks.toastSuccess, error: mocks.toastError }),
}));

describe('ConsentTemplatesSettings (B2-4)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getTemplates.mockResolvedValue({
      success: true,
      data: [
        { id: 'b1', clinic_id: null, title: 'Pencabutan Gigi', treatment_category: 'bedah', body_markdown: 'Isi bawaan', risks: ['Nyeri'], alternatives: ['PSA'], is_active: true },
        { id: 'k1', clinic_id: 'c1', title: 'Veneer Klinik', treatment_category: 'estetika', body_markdown: 'Isi klinik', risks: ['Ngilu'], alternatives: [], is_active: true },
      ],
    });
    mocks.createTemplate.mockResolvedValue({ success: true, data: { id: 'k2' } });
    mocks.updateTemplate.mockResolvedValue({ success: true, data: { id: 'k1', is_active: false } });
  });

  it('menampilkan catatan bawaan, label Bawaan Dentiva (read-only + Duplikat), serta aksi ubah/nonaktifkan untuk templat klinik', async () => {
    render(<ConsentTemplatesSettings />);

    await waitFor(() => expect(screen.getByText('Pencabutan Gigi')).toBeInTheDocument());
    expect(screen.getByText(/Templat bawaan adalah contoh umum/)).toBeInTheDocument();
    expect(screen.getByText('Bawaan Dentiva')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Duplikat ke klinik/i }));
    await waitFor(() => expect(mocks.createTemplate).toHaveBeenCalledWith(expect.objectContaining({
      clinic_id: 'c1',
      title: 'Pencabutan Gigi (Klinik)',
    })));

    fireEvent.click(screen.getByRole('button', { name: /Nonaktifkan/i }));
    await waitFor(() => expect(mocks.updateTemplate).toHaveBeenCalledWith('k1', { is_active: false }));
  });
});
