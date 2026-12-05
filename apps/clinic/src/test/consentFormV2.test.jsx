import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ConsentFormModal from '../components/medical-record/ConsentFormModal';
import ConsentListItems from '../components/medical-record/ConsentListItems';

const mocks = vi.hoisted(() => ({
  getTemplates: vi.fn(),
  saveConsentV2: vi.fn(),
  verifyConsent: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('../services/supabase', () => ({
  supabase: { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) },
}));

vi.mock('../services/consentService', () => ({
  consentService: {
    getTemplates: mocks.getTemplates,
    saveConsentV2: mocks.saveConsentV2,
    verifyConsent: mocks.verifyConsent,
  },
}));

vi.mock('../utils/consentPdfGenerator', () => ({
  generateConsentPdf: vi.fn(),
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => ({
    success: mocks.toastSuccess,
    error: mocks.toastError,
    info: vi.fn(),
  }),
}));

const mockCtx = {
  save: vi.fn(), restore: vi.fn(), setTransform: vi.fn(), fillRect: vi.fn(),
  beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), drawImage: vi.fn(),
  fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'round', lineJoin: 'round',
};

describe('ConsentFormModal v2 & ConsentListItems (B2-2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => mockCtx);
    HTMLCanvasElement.prototype.toDataURL = vi.fn(() => 'data:image/png;base64,iVBORw0KGgo=');
    HTMLCanvasElement.prototype.getBoundingClientRect = vi.fn(() => ({
      left: 0, top: 0, width: 320, height: 140, right: 320, bottom: 140,
    }));
    mocks.getTemplates.mockResolvedValue({
      success: true,
      data: [
        {
          id: 'tpl-1',
          clinic_id: null,
          title: 'Pencabutan Gigi',
          treatment_category: 'bedah',
          body_markdown: 'Penjelasan pencabutan.',
          risks: ['Nyeri', 'Perdarahan'],
          alternatives: ['Perawatan saluran akar'],
        },
      ],
    });
    mocks.saveConsentV2.mockResolvedValue({
      success: true,
      data: {
        id: 'cons-1',
        content_sha256: 'abc123def456',
        signed_at: '2026-11-29T10:00:00Z',
        doctor_name: 'drg. Sari',
      },
    });
  });

  it('memuat templat, mengirim payload ke simpan_consent_v2, dan menampilkan hash SHA-256 dari server', async () => {
    const onSaveSuccess = vi.fn();
    render(
      <ConsentFormModal
        patient={{ id: 'p-1', nama_lengkap: 'Budi Santoso' }}
        visit={{ id: 'v-1' }}
        userProfile={{ full_name: 'drg. Sari' }}
        onClose={vi.fn()}
        onSaveSuccess={onSaveSuccess}
      />
    );

    await waitFor(() => expect(screen.getByText(/Pencabutan Gigi/)).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/Templat Persetujuan/i), { target: { value: 'tpl-1' } });
    expect(screen.getByLabelText(/Jenis Tindakan/i)).toHaveValue('Pencabutan Gigi');

    // Centang persetujuan wajib (izin foto dibiarkan false by default)
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);

    // Tanda tangan pasien & dokter
    const sigPatient = screen.getByLabelText('Tanda Tangan Pasien');
    fireEvent.pointerDown(sigPatient, { clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(sigPatient, { clientX: 50, clientY: 50, pointerId: 1 });

    const sigDoctor = screen.getByLabelText('Tanda Tangan Dokter');
    fireEvent.pointerDown(sigDoctor, { clientX: 10, clientY: 10, pointerId: 2 });
    fireEvent.pointerUp(sigDoctor, { clientX: 50, clientY: 50, pointerId: 2 });

    fireEvent.click(screen.getByRole('button', { name: /Simpan & Kunci Consent/i }));

    await waitFor(() => expect(mocks.saveConsentV2).toHaveBeenCalledTimes(1));
    const sent = mocks.saveConsentV2.mock.calls[0][0];
    expect(sent.patient_id).toBe('p-1');
    expect(sent.template_id).toBe('tpl-1');
    expect(sent.signer_role).toBe('pasien');
    expect(sent.photo_publication_consent).toBe(false);
    expect(sent.signature_data).toMatch(/^data:image\/png;base64,/);
    expect(sent.doctor_signature_data).toMatch(/^data:image\/png;base64,/);

    await waitFor(() => expect(screen.getByText(/abc123def456/)).toBeInTheDocument());
    expect(onSaveSuccess).toHaveBeenCalled();
  });

  it('ConsentListItems menampilkan tombol Periksa keaslian untuk v2 dan menampilkan status Utuh', async () => {
    mocks.verifyConsent.mockResolvedValue({
      success: true,
      data: { versi: 2, utuh: true, content_sha256: 'hash999', signed_at: '2026-11-29T10:00:00Z' },
    });

    render(
      <ConsentListItems
        consents={[
          { id: 'c-2', treatment_type: 'Pencabutan Gigi', versi: 2 },
          { id: 'c-1', treatment_type: 'Scaling', versi: 1 },
        ]}
        clinicSettings={{ clinic_name: 'Klinik Uji' }}
      />
    );

    const verifyBtns = screen.getAllByRole('button', { name: /Periksa keaslian/i });
    expect(verifyBtns).toHaveLength(1); // hanya v2

    fireEvent.click(verifyBtns[0]);
    await waitFor(() => expect(screen.getByText('Utuh')).toBeInTheDocument());
  });
});
