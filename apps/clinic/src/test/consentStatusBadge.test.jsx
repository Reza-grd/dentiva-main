import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import ConsentStatusBadge from '../components/medical-record/ConsentStatusBadge';

const mocks = vi.hoisted(() => ({
  getConsentSummary: vi.fn(),
}));

vi.mock('../services/consentService', () => ({
  consentService: { getConsentSummary: mocks.getConsentSummary },
}));

describe('ConsentStatusBadge (B2-7)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('menampilkan jumlah consent dan tanggal terakhir tanpa isi consent', async () => {
    mocks.getConsentSummary.mockResolvedValue({
      success: true,
      data: [
        { id: 'c2', title: 'Pencabutan Gigi', treatment_type: 'Pencabutan', versi: 2, signed_at: '2026-11-29T08:00:00Z', photo_publication_consent: true },
        { id: 'c1', title: 'Scaling', treatment_type: 'Scaling', versi: 1, signed_at: '2026-10-01T08:00:00Z', photo_publication_consent: false },
      ],
    });

    render(<ConsentStatusBadge patientId="p-1" />);

    await waitFor(() => {
      expect(screen.getByText(/Consent: 2 ditandatangani · terakhir/i)).toBeInTheDocument();
    });
  });

  it('menampilkan "Consent: belum ada" bila pasien belum memiliki consent', async () => {
    mocks.getConsentSummary.mockResolvedValue({ success: true, data: [] });

    render(<ConsentStatusBadge patientId="p-2" />);

    await waitFor(() => {
      expect(screen.getByText('Consent: belum ada')).toBeInTheDocument();
    });
  });
});
