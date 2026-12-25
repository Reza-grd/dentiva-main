import React, { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Link, Outlet, useLocation } from 'react-router-dom';

const authState = vi.hoisted(() => ({
  loading: false,
  user: { id: 'user-1', email: 'admin@klinik.id' },
  userProfile: { id: 'user-1', role: 'admin', full_name: 'Admin Klinik' },
  accountStatus: { has_access: true },
  mfaDiperlukan: false,
  signOut: vi.fn(),
}));

const layoutStats = vi.hoisted(() => ({
  mounts: 0,
  unmounts: 0,
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => authState,
  isPendingSignup: () => false,
}));

vi.mock('../components/layout/MainLayout', () => ({
  default: function MockMainLayout({ children }) {
    useEffect(() => {
      layoutStats.mounts += 1;
      return () => {
        layoutStats.unmounts += 1;
      };
    }, []);
    return (
      <div data-testid="main-layout">
        <nav>
          <Link to="/admin">Ke Dashboard</Link>
          <Link to="/admin/laporan">Ke Laporan</Link>
          <Link to="/admin/pengaturan">Ke Pengaturan</Link>
        </nav>
        {children ?? <Outlet />}
      </div>
    );
  },
}));

vi.mock('../components/auth/LoginPage', () => ({
  default: () => <div data-testid="login-page">Halaman Login</div>,
}));
vi.mock('../components/auth/SetPasswordPage', () => ({
  default: () => <div>SetPasswordPage</div>,
}));
vi.mock('../components/auth/ClinicUnavailable', () => ({
  default: () => <div>ClinicUnavailable</div>,
}));
vi.mock('../components/auth/CompleteRegistration', () => ({
  default: () => <div>CompleteRegistration</div>,
}));
vi.mock('../components/auth/RegisterClinicPage', () => ({
  default: () => <div>RegisterClinicPage</div>,
}));

vi.mock('../components/dashboard/AdminDashboard', () => ({
  default: () => <div data-testid="page-admin">Admin Dashboard</div>,
}));
vi.mock('../components/dashboard/DoctorDashboard', () => ({
  default: () => <div data-testid="page-dokter">Doctor Dashboard</div>,
}));
vi.mock('../components/reports/LaporanPage', () => ({
  default: function MockLaporanPage() {
    const loc = useLocation();
    return <div data-testid="page-laporan">Laporan{loc.search}</div>;
  },
}));
vi.mock('../components/settings/SettingsPage', () => ({
  default: () => <div data-testid="page-pengaturan">Pengaturan Klinik</div>,
}));

import App from '../App';

describe('Nested MainLayout route (tanpa full-shell teardown)', () => {
  beforeEach(() => {
    layoutStats.mounts = 0;
    layoutStats.unmounts = 0;
    authState.loading = false;
    authState.user = { id: 'user-1', email: 'admin@klinik.id' };
    authState.userProfile = { id: 'user-1', role: 'admin', full_name: 'Admin Klinik' };
    authState.accountStatus = { has_access: true };
    authState.mfaDiperlukan = false;
  });

  it('hanya me-mount MainLayout 1 kali saat berpindah antar rute terproteksi', async () => {
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByTestId('page-admin')).toBeInTheDocument();
    await waitFor(() => expect(layoutStats.mounts).toBe(1));
    expect(layoutStats.unmounts).toBe(0);

    fireEvent.click(screen.getByRole('link', { name: 'Ke Laporan' }));
    expect(await screen.findByTestId('page-laporan')).toBeInTheDocument();
    expect(layoutStats.mounts).toBe(1);
    expect(layoutStats.unmounts).toBe(0);

    fireEvent.click(screen.getByRole('link', { name: 'Ke Pengaturan' }));
    expect(await screen.findByTestId('page-pengaturan')).toBeInTheDocument();
    expect(layoutStats.mounts).toBe(1);
    expect(layoutStats.unmounts).toBe(0);
  });

  it('tetap menegakkan allowedRoles (AccessDenied) tanpa membongkar MainLayout', async () => {
    authState.userProfile = { id: 'user-2', role: 'dokter', full_name: 'drg. Alya' };

    render(
      <MemoryRouter initialEntries={['/dokter']}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByTestId('page-dokter')).toBeInTheDocument();
    await waitFor(() => expect(layoutStats.mounts).toBe(1));

    fireEvent.click(screen.getByRole('link', { name: 'Ke Laporan' }));
    expect(await screen.findByText('Akses Ditolak')).toBeInTheDocument();
    expect(layoutStats.mounts).toBe(1);
    expect(layoutStats.unmounts).toBe(0);
  });

  it('mengalihkan pengguna yang belum login ke /login tanpa me-mount MainLayout', async () => {
    authState.user = null;
    authState.userProfile = null;

    render(
      <MemoryRouter initialEntries={['/admin/laporan']}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByTestId('login-page')).toBeInTheDocument();
    expect(layoutStats.mounts).toBe(0);
  });

  it('mempertahankan redirect deep-link ?tab=keuangan dari /keuangan', async () => {
    render(
      <MemoryRouter initialEntries={['/keuangan']}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByTestId('page-laporan')).toHaveTextContent('Laporan?tab=keuangan');
    expect(layoutStats.mounts).toBe(1);
  });
});
