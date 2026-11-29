import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const { mockGetDue, mockGetPatient } = vi.hoisted(() => ({
  mockGetDue: vi.fn(),
  mockGetPatient: vi.fn(),
}));

vi.mock('../contexts/ClinicSettingsContext', () => ({
  useClinicSettings: () => ({
    settings: { clinic_name: 'Klinik Gigi Sejahtera' },
  }),
}));

vi.mock('../services/treatmentPlanCaseService', () => ({
  treatmentPlanCaseService: {
    getCicilanJatuhTempo: mockGetDue,
  },
}));

vi.mock('../services/patientService', () => ({
  patientService: {
    getPatientById: mockGetPatient,
  },
}));

import DueInstallmentsWidget, {
  buatTautanPengingatWa,
  normalisasiNomorWa,
} from '../components/treatment-plan/DueInstallmentsWidget';

describe('B3-5 · DueInstallmentsWidget (Resepsionis)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetDue.mockResolvedValue({
      success: true,
      data: [
        {
          installment_id: 'inst-late',
          case_id: 'case-1',
          patient_id: 'pat-1',
          case_title: 'Behel Metal',
          label: 'Termin 2',
          due_date: '2026-11-20',
          sisa_idr: 1500000,
          terlambat: true,
        },
        {
          installment_id: 'inst-soon',
          case_id: 'case-2',
          patient_id: 'pat-2',
          case_title: 'Veneer Komposit',
          label: 'Termin 1',
          due_date: '2026-12-03',
          sisa_idr: 2000000,
          terlambat: false,
        },
      ],
    });
    mockGetPatient.mockImplementation(async (id) => ({
      success: true,
      data: id === 'pat-1'
        ? { id: 'pat-1', nama_lengkap: 'Budi Santoso', no_wa: '08123456789' }
        : { id: 'pat-2', nama_lengkap: 'Siti Aminah', no_wa: '08129876543' },
    }));
  });

  it('menyorot cicilan terlambat dan menyediakan tautan wa.me manual tanpa diagnosis', async () => {
    render(<DueInstallmentsWidget />);

    expect(await screen.findByText('Budi Santoso')).toBeInTheDocument();
    expect(screen.getByText('Terlambat')).toBeInTheDocument();

    const links = screen.getAllByRole('link', { name: /Kirim pengingat/i });
    expect(links).toHaveLength(2);
    expect(links[0].getAttribute('href')).toMatch(/^https:\/\/wa\.me\/628123456789\?text=/);
    expect(decodeURIComponent(links[0].getAttribute('href'))).not.toMatch(/diagnos/i);
  });

  it('helper normalisasiNomorWa dan buatTautanPengingatWa memformat nomor dan teks dengan benar', () => {
    expect(normalisasiNomorWa('0812-3456-789')).toBe('628123456789');
    const url = buatTautanPengingatWa(
      { case_title: 'Implan', label: 'Termin 3', due_date: '2026-12-01', sisa_idr: 3000000, terlambat: true },
      'Dentiva Clinic',
      '0811223344',
      'Andi'
    );
    expect(url.startsWith('https://wa.me/62811223344?text=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('Implan');
    expect(decodeURIComponent(url)).toContain('Termin 3');
  });
});
