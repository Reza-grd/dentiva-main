import { describe, it, expect, vi, beforeEach } from 'vitest';

const textCalls = [];
const imageCalls = [];
const saveCalls = [];

vi.mock('jspdf', () => ({
  default: class MockJsPDF {
    setFontSize() {}
    setFont() {}
    setDrawColor() {}
    line() {}
    addPage() {}
    getNumberOfPages() { return 1; }
    setPage() {}
    splitTextToSize(str) { return [String(str)]; }
    text(val) {
      textCalls.push(Array.isArray(val) ? val.join(' ') : String(val));
    }
    addImage(...args) {
      imageCalls.push(args);
    }
    save(filename) {
      saveCalls.push(filename);
    }
  },
}));

import { generateConsentPdf } from '../utils/consentPdfGenerator';

describe('consentPdfGenerator v2 & v1 (B2-3)', () => {
  beforeEach(() => {
    textCalls.length = 0;
    imageCalls.length = 0;
    saveCalls.length = 0;
  });

  it('mencetak PDF v2 lengkap dengan identitas klinik, risiko/alternatif, 3 tanda tangan, WIB, dan hash SHA-256', () => {
    const hash = 'a'.repeat(64);
    generateConsentPdf(
      {
        versi: 2,
        title: 'Persetujuan Pencabutan Gigi',
        treatment_type: 'Pencabutan Gigi',
        patient_name: 'Budi Santoso',
        doctor_name: 'drg. Sari',
        signer_role: 'wali',
        signer_name: 'Ibu Budi',
        signer_relation: 'Ibu Kandung',
        photo_publication_consent: true,
        signed_at: '2026-11-29T03:00:00Z',
        content_sha256: hash,
        signature_data: 'data:image/png;base64,AAA=',
        doctor_signature_data: 'data:image/png;base64,BBB=',
        witness_name: 'Ns. Rina',
        witness_signature_data: 'data:image/png;base64,CCC=',
        consent_content: {
          isi: 'Penjelasan lengkap pencabutan gigi.',
          risiko: ['Nyeri', 'Perdarahan'],
          alternatif: ['Perawatan saluran akar'],
          pernyataan: ['Saya menyetujui tindakan ini.'],
          gigi: '36',
        },
      },
      { clinic_name: 'Klinik Gigi Sejahtera', clinic_address: 'Jl. Merdeka 10' }
    );

    const joined = textCalls.join('\n');
    expect(joined).toContain('Klinik Gigi Sejahtera');
    expect(joined).toContain('Jl. Merdeka 10');
    expect(joined).toContain('Ibu Budi');
    expect(joined).toContain('Diizinkan');
    expect(joined).toContain('WIB');
    expect(joined).toContain(`SHA-256: ${hash}`);
    expect(joined).toContain('Verifikasi di Dentiva: Rekam Medis');
    expect(imageCalls).toHaveLength(3);
    expect(saveCalls[0]).toMatch(/^Informed_Consent_Budi_Santoso_/);
  });

  it('tetap mendukung cetak consent v1 lama', () => {
    generateConsentPdf(
      {
        versi: 1,
        title: 'Persetujuan Tindakan Medis',
        treatment_type: 'Scaling',
        patient_name: 'Ani',
        doctor_name: 'drg. Sari',
        created_at: '2026-10-01T00:00:00Z',
        signature_data: 'data:image/png;base64,AAA=',
      },
      { name: 'Klinik Lama', address: 'Jl. Lama' }
    );

    const joined = textCalls.join('\n');
    expect(joined).toContain('Klinik Lama');
    expect(joined).toContain('Scaling');
    expect(imageCalls).toHaveLength(1);
  });
});
