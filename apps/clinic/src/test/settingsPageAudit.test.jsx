import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { satusehatService, SATUSEHAT_OUTBOX_SAFE_COLUMNS } from '../services/satusehatService';

const mocks = vi.hoisted(() => ({
  selectSpy: vi.fn(),
  updateSettings: vi.fn(),
}));

vi.mock('../services/supabase', () => ({
  supabase: {
    from: (table) => {
      if (table === 'satusehat_outbox') {
        return {
          select: (cols) => {
            mocks.selectSpy(cols);
            return {
              eq: () => ({
                order: () => Promise.resolve({ data: [], error: null }),
              }),
            };
          },
        };
      }
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: () => Promise.resolve({ data: null, error: null }),
            order: () => ({ limit: () => Promise.resolve({ data: [], error: null }) }),
          }),
        }),
      };
    },
    auth: {
      signInWithPassword: vi.fn(),
      updateUser: vi.fn(),
    },
    functions: { invoke: vi.fn() },
  },
}));

const MOCK_USER = { id: 'admin-1', email: 'admin@klinik.id' };
const MOCK_PROFILE = { id: 'admin-1', role: 'admin', clinic_id: 'clinic-1' };
const MOCK_SETTINGS = {
  clinic_name: 'Klinik Uji',
  clinic_phone: '08123456789',
  clinic_address: 'Jl. Melati 1',
  clinic_email: 'info@klinik.id',
};

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: MOCK_USER,
    userProfile: MOCK_PROFILE,
  }),
}));

vi.mock('../contexts/ClinicSettingsContext', () => ({
  useClinicSettings: () => ({
    settings: MOCK_SETTINGS,
    updateSettings: mocks.updateSettings,
  }),
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

vi.mock('../components/common/ThemeGallery', () => ({ default: () => <div>ThemeGallery</div> }));
vi.mock('../components/settings/BillingSettings', () => ({ default: () => <div>BillingSettings</div> }));
vi.mock('../components/settings/TreatmentEducationTemplates', () => ({ default: () => <div>Edu</div> }));
vi.mock('../components/settings/SoapTemplates', () => ({ default: () => <div>Soap</div> }));
vi.mock('../components/settings/PaymentSettings', () => ({ default: () => <div>PaymentSettings</div> }));
vi.mock('../components/settings/BookingSettings', () => ({ default: () => <div>BookingSettings</div> }));
vi.mock('../components/settings/SopRecallSettings', () => ({ default: () => <div>SopRecall</div> }));
vi.mock('../components/settings/KodeKlinikWa', () => ({ default: () => <div>KodeKlinikWa</div> }));
vi.mock('../components/auth/Turnstile', () => ({ default: React.forwardRef(function MockTurnstile() { return null; }) }));

import SettingsPage from '../components/settings/SettingsPage';

describe('SettingsPage & satusehatService outbox (B1-4)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.updateSettings.mockResolvedValue({ success: true });
  });

  it('satusehatService.getOutboxLogs hanya memilih kolom eksplisit tanpa payload/PHI', async () => {
    await satusehatService.getOutboxLogs('clinic-1');

    expect(mocks.selectSpy).toHaveBeenCalledTimes(1);
    const cols = mocks.selectSpy.mock.calls[0][0];
    expect(cols).toBe(SATUSEHAT_OUTBOX_SAFE_COLUMNS);
    expect(cols).not.toContain('*');
    expect(cols).not.toContain('payload');
    expect(cols).not.toContain('related_patient_id');
    expect(cols).not.toContain('triggered_by');
  });

  it('menyembunyikan 7 pengaturan mati dan tidak menulis Dentiva_clinic_settings ke localStorage', async () => {
    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>
    );

    expect(screen.queryByText('Zona Waktu')).not.toBeInTheDocument();
    expect(screen.queryByText('Mata Uang')).not.toBeInTheDocument();
    expect(screen.queryByText('Bahasa')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Notifikasi$/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Simpan Perubahan/i }));
    expect(localStorage.getItem('Dentiva_clinic_settings')).toBeNull();
  });

  it('tab Keamanan menautkan ke /profil tanpa label Segera Hadir', () => {
    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /^Keamanan$/i }));
    expect(screen.queryByText(/Segera Hadir/i)).not.toBeInTheDocument();
    const link = screen.getByRole('link', { name: /Buka Keamanan Akun/i });
    expect(link).toHaveAttribute('href', '/profil');
    expect(screen.queryByRole('button', { name: /Simpan Perubahan/i })).not.toBeInTheDocument();
  });

  it('tab Data & Cadangan menampilkan keterangan jujur tanpa tombol nonaktif atau tombol Simpan', () => {
    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Data & Cadangan/i }));
    expect(
      screen.getByText('Cadangan otomatis harian dikelola Dentiva di server. Hubungi dukungan untuk pemulihan.')
    ).toBeInTheDocument();
    expect(screen.queryByText(/Reset Semua Data/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Simpan Perubahan/i })).not.toBeInTheDocument();
  });
});
