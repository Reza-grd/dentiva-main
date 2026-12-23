// Uji langsung 24 Des 2026 (F26): tombol "Impor Excel" hanya untuk Manajer, padahal halaman & RLS menolak Manajer,
// sehingga impor pasien tidak bisa dipakai siapa pun.
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({ role: 'resepsionis', getPatientStats: vi.fn(), getPatients: vi.fn() }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ userProfile: { role: mocks.role } }) }));
vi.mock('../components/common/ToastNotification', () => {
  const toast = { error: vi.fn(), success: vi.fn() };
  return { useToast: () => toast };
});
vi.mock('../services/patientService', () => ({
  patientService: new Proxy({}, {
    get: (_t, k) => (k === 'getPatientStats' ? mocks.getPatientStats : mocks.getPatients),
  }),
}));
vi.mock('../components/patient/PatientImportModal', () => ({
  default: ({ onImported }) => <button onClick={onImported}>selesai impor tiruan</button>,
}));

import PatientList from '../components/patient/PatientList';

const tampilkan = () => render(<MemoryRouter><PatientList /></MemoryRouter>);

beforeEach(() => {
  mocks.getPatientStats.mockReset().mockResolvedValue({ success: true, data: { total: 0, male: 0, female: 0, active: 0 } });
  mocks.getPatients.mockReset().mockResolvedValue({ success: true, data: [], count: 0, total: 0 });
});

describe('F26: impor pasien untuk peran yang berhak', () => {
  it('resepsionis bisa membuka impor; daftar & kartu ringkasan dimuat ulang sesudahnya', async () => {
    mocks.role = 'resepsionis';
    tampilkan();
    fireEvent.click(await screen.findByText('Impor Excel'));
    const [daftar, kartu] = [mocks.getPatients.mock.calls.length, mocks.getPatientStats.mock.calls.length];
    fireEvent.click(screen.getByText('selesai impor tiruan'));
    await waitFor(() => {
      expect(mocks.getPatients.mock.calls.length).toBeGreaterThan(daftar);
      expect(mocks.getPatientStats.mock.calls.length).toBeGreaterThan(kartu);
    });
  });

  it.each(['dokter', 'admin'])('%s tidak melihat tombol impor', async (role) => {
    mocks.role = role;
    tampilkan();
    await screen.findByText('Daftar Pasien Baru');
    expect(screen.queryByText('Impor Excel')).toBeNull();
  });
});
