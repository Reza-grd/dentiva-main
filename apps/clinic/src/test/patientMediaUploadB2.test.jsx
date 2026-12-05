import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import PatientMediaUpload from '../components/medical-record/PatientMediaUpload';

const mocks = vi.hoisted(() => ({
  fetchPatientMedia: vi.fn(),
  uploadMedia: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('../services/supabase', () => ({
  supabase: { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) },
}));

vi.mock('../services/mediaService', () => ({
  mediaService: {
    fetchPatientMedia: mocks.fetchPatientMedia,
    uploadMedia: mocks.uploadMedia,
    deleteMedia: vi.fn(),
    updateMediaCaption: vi.fn(),
  },
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => ({ error: mocks.toastError, success: mocks.toastSuccess, info: vi.fn() }),
}));

describe('PatientMediaUpload metadata before-after & batas 10MB (B2-5)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchPatientMedia.mockResolvedValue({ success: true, data: [] });
    mocks.uploadMedia.mockResolvedValue({
      success: true,
      data: {
        id: 'm1',
        category: 'intraoral',
        filename: 'foto.jpg',
        file_url: 'https://signed.example/foto.jpg',
        file_type: 'image/jpeg',
        clinical_phase: 'before',
        clinical_angle: 'frontal',
        case_label: 'Behel Atas',
      },
    });
  });

  it('menerima file 7MB (<= 10MB) dan mengirim clinical_phase, clinical_angle, case_label, taken_at', async () => {
    const { container } = render(<PatientMediaUpload patientId="p-1" visitId="v-1" />);

    await waitFor(() => expect(screen.getByLabelText('Fase Klinis')).toBeInTheDocument());
    expect(screen.queryByText(/Maks 5MB/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Fase Klinis'), { target: { value: 'before' } });
    fireEvent.change(screen.getByLabelText('Sudut Foto'), { target: { value: 'frontal' } });
    fireEvent.change(screen.getByLabelText(/Label Kasus/i), { target: { value: 'Behel Atas' } });
    fireEvent.change(screen.getByLabelText('Tanggal Ambil'), { target: { value: '2026-11-29' } });

    const fileInputs = container.querySelectorAll('input[type="file"]');
    const intraoralInput = fileInputs[4]; // index 4 = intraoral (after 4 radiologi)
    const bigFile = new File([new Uint8Array(7 * 1024 * 1024)], 'foto.jpg', { type: 'image/jpeg' });
    fireEvent.change(intraoralInput, { target: { files: [bigFile] } });

    await waitFor(() => expect(mocks.uploadMedia).toHaveBeenCalledTimes(1));
    const metaArg = mocks.uploadMedia.mock.calls[0][6];
    expect(metaArg.clinical_phase).toBe('before');
    expect(metaArg.clinical_angle).toBe('frontal');
    expect(metaArg.case_label).toBe('Behel Atas');
    expect(metaArg.taken_at).toContain('2026-11-29');
  });
});
