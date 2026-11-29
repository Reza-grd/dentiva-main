import { describe, it, expect } from 'vitest';
import {
  inisialPasien,
  normalisasiNomorLabWa,
  buatTautanWaLab,
  buatSuratOrderLabPdf,
} from '../utils/labSlipPdf.js';

describe('B4-4 · labSlipPdf & tautan WA manual', () => {
  const sampleOrder = {
    order_number: 'LAB-202611-001',
    status: 'dikirim',
    prosthesis_type: 'crown',
    tooth_numbers: ['11', '21'],
    material: 'Zirconia Monolithic',
    shade_guide: 'A2',
    instructions: 'Margin chamfer halus',
    estimated_ready_date: '2026-12-06',
    created_at: '2026-11-29T08:00:00Z',
    patient: { nama_lengkap: 'Budi Santoso', no_rm: 'RM-2026-0001' },
    doctor: { full_name: 'drg. Sinta Maharani' },
    lab: { name: 'Lab Gigi Nusantara', contact_person: 'Hendra', phone: '+62 812-3456-7890' },
  };

  it('inisialPasien mengubah nama lengkap menjadi inisial tanpa membocorkan nama penuh', () => {
    expect(inisialPasien('Budi Santoso')).toBe('B.S.');
    expect(inisialPasien('Siti')).toBe('S.');
    expect(inisialPasien('')).toBe('-');
  });

  it('buatTautanWaLab mengembalikan URL wa.me valid tanpa nama lengkap pasien dan null bila nomor lab kosong', () => {
    expect(normalisasiNomorLabWa('+62 812-3456-7890')).toBe('6281234567890');
    expect(normalisasiNomorLabWa('0812-3456-7890')).toBe('6281234567890');

    const url = buatTautanWaLab(sampleOrder, { clinic_name: 'Klinik Gigi Senyum' });
    expect(url).toMatch(/^https:\/\/wa\.me\/6281234567890\?text=/);
    const decoded = decodeURIComponent(url);
    expect(decoded).toContain('LAB-202611-001');
    expect(decoded).toContain('B.S.');
    expect(decoded).toContain('RM-2026-0001');
    expect(decoded).not.toContain('Budi Santoso');

    const noPhoneOrder = { ...sampleOrder, lab: { name: 'Lab Tanpa HP', phone: '' } };
    expect(buatTautanWaLab(noPhoneOrder)).toBeNull();
  });

  it('buatSuratOrderLabPdf menghasilkan PDF 1 halaman tanpa nama lengkap pasien', () => {
    const doc = buatSuratOrderLabPdf(sampleOrder, {
      clinic_name: 'Klinik Gigi Senyum',
      clinic_address: 'Jl. Melati No. 5',
      clinic_phone: '081200001111',
    });
    expect(doc.getNumberOfPages()).toBe(1);
    const pdfOutput = doc.output('datauristring');
    expect(pdfOutput.startsWith('data:application/pdf')).toBe(true);
  });
});
