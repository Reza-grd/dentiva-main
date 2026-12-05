import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import BeforeAfterComparator, { pickDefaultPair } from '../components/medical-record/BeforeAfterComparator';

const mocks = vi.hoisted(() => ({
  getConsentSummary: vi.fn(),
}));

vi.mock('../services/supabase', () => ({
  supabase: { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) },
}));

vi.mock('../services/consentService', () => ({
  consentService: { getConsentSummary: mocks.getConsentSummary },
}));

vi.mock('../contexts/ClinicSettingsContext', () => ({
  useClinicSettings: () => ({ settings: { clinic_name: 'Klinik Gigi Uji' } }),
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

const PHOTOS = [
  { id: 'p-before', file_url: 'https://signed.example/1.jpg', file_type: 'image/jpeg', clinical_phase: 'before', clinical_angle: 'frontal', taken_at: '2026-01-10T00:00:00Z' },
  { id: 'p-after', file_url: 'https://signed.example/2.jpg', file_type: 'image/jpeg', clinical_phase: 'after', clinical_angle: 'frontal', taken_at: '2026-11-20T00:00:00Z' },
];

describe('BeforeAfterComparator (B2-6)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('pickDefaultPair memilih pasangan before & after dengan sudut sama', () => {
    expect(pickDefaultPair(PHOTOS)).toEqual(['p-before', 'p-after']);
  });

  it('memblokir tombol ekspor kolase bila pasien belum memberi photo_publication_consent', async () => {
    mocks.getConsentSummary.mockResolvedValue({
      success: true,
      data: [{ id: 'c1', photo_publication_consent: false }],
    });

    render(<BeforeAfterComparator patientId="p-1" media={PHOTOS} onClose={vi.fn()} />);

    await waitFor(() => expect(screen.getByText(/Ekspor kolase dinonaktifkan/i)).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /Unduh Kolase PNG/i })).toBeDisabled();
  });

  it('mengaktifkan tombol ekspor kolase bila ada photo_publication_consent = true dan mendukung keyboard slider + mode berdampingan', async () => {
    mocks.getConsentSummary.mockResolvedValue({
      success: true,
      data: [{ id: 'c1', photo_publication_consent: true }],
    });

    render(<BeforeAfterComparator patientId="p-1" media={PHOTOS} onClose={vi.fn()} />);

    await waitFor(() => expect(screen.getByRole('button', { name: /Unduh Kolase PNG/i })).not.toBeDisabled());

    const slider = screen.getByRole('slider');
    expect(slider).toHaveAttribute('aria-valuenow', '50');
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(slider).toHaveAttribute('aria-valuenow', '55');
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(slider).toHaveAttribute('aria-valuenow', '50');

    fireEvent.click(screen.getByRole('button', { name: /Berdampingan/i }));
    expect(screen.getByText('1×')).toBeInTheDocument();
  });
});
