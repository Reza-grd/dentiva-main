import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Sidebar, { getSidebarMenuItems } from '../components/common/Sidebar';
import PayrollPage from '../components/payroll/PayrollPage';
import UserManagementPage from '../components/admin/UserManagementPage';

const mockRole = vi.hoisted(() => ({ current: 'admin' }));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    userProfile: { id: 'u-1', role: mockRole.current, full_name: 'Penguji Menu' },
  }),
}));

vi.mock('../contexts/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));

vi.mock('../components/billing/PengingatLangganan', () => ({
  default: () => null,
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));

vi.mock('../components/payroll/PayrollRunPage', () => ({
  default: () => <div data-testid="payroll-run-tab">Hitung &amp; Slip Gaji Content</div>,
}));
vi.mock('../components/payroll/StaffCompensationSettings', () => ({
  default: () => <div data-testid="payroll-kompensasi-tab">Kompensasi Content</div>,
}));
vi.mock('../components/payroll/ClinicBonusRulesSettings', () => ({
  default: () => <div data-testid="payroll-bonus-tab">Bonus Content</div>,
}));
vi.mock('../components/financial/FinancialSimulatorPage', () => ({
  default: () => <div data-testid="payroll-simulator-tab">Simulator Gaji Content</div>,
}));

vi.mock('../components/admin/AuditLogPage', () => ({
  default: () => <div data-testid="audit-log-tab">Audit Log Content</div>,
}));

vi.mock('../services/userManagementService', () => ({
  userManagementService: {
    listUsers: vi.fn(async () => ({ success: true, data: [] })),
    createStaffUser: vi.fn(),
    updateUserRole: vi.fn(),
    toggleUserActiveStatus: vi.fn(),
    setStaffPassword: vi.fn(),
  },
}));

function groupStructure(role) {
  const items = getSidebarMenuItems(role);
  const groups = [];
  for (const item of items) {
    if (item.group) {
      groups.push({
        group: item.group.charAt(0) + item.group.slice(1).toLowerCase(),
        labels: [],
      });
    } else {
      groups[groups.length - 1].labels.push(item.label);
    }
  }
  return groups;
}

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="location">{`${loc.pathname}${loc.search}`}</div>;
}

describe('Sidebar menus & struktur L9', () => {
  beforeEach(() => {
    mockRole.current = 'admin';
  });

  it('Manajer Klinik (admin): tepat 12 item sesuai urutan grup §2, tanpa Recall Pasien & Simulator Gaji', () => {
    const groups = groupStructure('admin');
    expect(groups).toEqual([
      { group: 'Utama', labels: ['Dashboard', 'Asisten AI'] },
      { group: 'Klinik', labels: ['Jadwal Dokter', 'Layar Antrean', 'Master Treatment'] },
      { group: 'Keuangan', labels: ['Laporan', 'Pengeluaran', 'Penggajian & Fee', 'Biaya & Modal'] },
      { group: 'Mutu', labels: ['Audit Klinis 5 RM'] },
      { group: 'Sistem', labels: ['Pengguna & Akses', 'Pengaturan'] },
    ]);

    const allLabels = groups.flatMap((g) => g.labels);
    expect(allLabels).toHaveLength(12);
    expect(allLabels).not.toContain('Recall Pasien');
    expect(allLabels).not.toContain('Simulator Gaji');
    expect(allLabels).not.toContain('Audit Log');
  });

  it('Dokter: tepat 10 item sesuai urutan grup §2 dan memiliki Recall Pasien', () => {
    const groups = groupStructure('dokter');
    expect(groups).toEqual([
      { group: 'Utama', labels: ['Dashboard', 'Jadwal Hari Ini'] },
      { group: 'Pasien', labels: ['Data Pasien', 'Rekam Medis', 'Riwayat Kunjungan', 'Recall Pasien', 'Order Lab Gigi'] },
      { group: 'Akun', labels: ['Fee & Slip Gaji', 'Audit Klinis 5 RM', 'Profil Dokter'] },
    ]);

    const allLabels = groups.flatMap((g) => g.labels);
    expect(allLabels).toHaveLength(10);
    expect(allLabels).toContain('Recall Pasien');
  });

  it('Resepsionis: seluruh item sesuai urutan grup §2 dan memiliki Recall Pasien', () => {
    const groups = groupStructure('resepsionis');
    expect(groups).toEqual([
      { group: 'Utama', labels: ['Dashboard'] },
      { group: 'Pasien', labels: ['Daftar Pasien', 'Data Pasien', 'Riwayat Kunjungan', 'Recall Pasien'] },
      { group: 'Layanan', labels: ['Jadwal', 'Booking Online', 'Layar Antrean', 'Order Lab Gigi'] },
      { group: 'Kasir', labels: ['Pembayaran'] },
      { group: 'Akun', labels: ['Fee & Slip Gaji'] },
    ]);

    const allLabels = groups.flatMap((g) => g.labels);
    expect(allLabels).toHaveLength(11);
    expect(allLabels).toContain('Recall Pasien');
  });

  it('Sidebar merender label grup kapital di awal saja untuk admin', () => {
    mockRole.current = 'admin';
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByText('Utama')).toBeInTheDocument();
    expect(screen.getByText('Klinik')).toBeInTheDocument();
    expect(screen.getByText('Keuangan')).toBeInTheDocument();
    expect(screen.getByText('Mutu')).toBeInTheDocument();
    expect(screen.getByText('Sistem')).toBeInTheDocument();
    expect(screen.queryByText('Recall Pasien')).toBeNull();
    expect(screen.queryByText('Simulator Gaji')).toBeNull();
  });
});

describe('Pengalihan rute lama di App.jsx', () => {
  const appSource = readFileSync(resolve(process.cwd(), 'src/App.jsx'), 'utf8');

  it('mendeklarasikan Navigate pengalihan untuk /admin/recall, /admin/simulator, dan /admin/audit-log', () => {
    expect(appSource).toMatch(/path="\/admin\/recall"[\s\S]*?<Navigate to="\/admin\/pengaturan\?tab=sop-recall" replace \/>/);
    expect(appSource).toMatch(/path="\/admin\/simulator"[\s\S]*?<Navigate to="\/admin\/penggajian\?tab=simulator" replace \/>/);
    expect(appSource).toMatch(/path="\/admin\/audit-log"[\s\S]*?<Navigate to="\/admin\/pengguna\?tab=log" replace \/>/);
  });

  it.each([
    ['/admin/recall', '/admin/pengaturan?tab=sop-recall'],
    ['/admin/simulator', '/admin/penggajian?tab=simulator'],
    ['/admin/audit-log', '/admin/pengguna?tab=log'],
  ])('pengalihan %s mendarat di %s', (from, expected) => {
    render(
      <MemoryRouter initialEntries={[from]}>
        <Routes>
          <Route path="/admin/recall" element={<Navigate to="/admin/pengaturan?tab=sop-recall" replace />} />
          <Route path="/admin/simulator" element={<Navigate to="/admin/penggajian?tab=simulator" replace />} />
          <Route path="/admin/audit-log" element={<Navigate to="/admin/pengguna?tab=log" replace />} />
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByTestId('location').textContent).toBe(expected);
  });
});

describe('Sub-tab Penggajian & Fee (?tab=simulator) dan Pengguna & Akses (?tab=log)', () => {
  it('PayrollPage membuka tab Simulator secara langsung melalui ?tab=simulator', () => {
    render(
      <MemoryRouter initialEntries={['/admin/penggajian?tab=simulator']}>
        <PayrollPage />
      </MemoryRouter>
    );

    expect(screen.getByTestId('payroll-simulator-tab')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Simulator' })).toHaveAttribute('aria-selected', 'true');
  });

  it('UserManagementPage tanpa ?tab= membuka Kelola Pengguna, dan ?tab=log membuka Log Aktivitas', async () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/admin/pengguna']}>
        <UserManagementPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('tab', { name: 'Kelola Pengguna' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByTestId('audit-log-tab')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Log Aktivitas' }));
    expect(screen.getByTestId('audit-log-tab')).toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter initialEntries={['/admin/pengguna?tab=log']}>
        <UserManagementPage />
      </MemoryRouter>
    );
    expect(screen.getByRole('tab', { name: 'Log Aktivitas' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('audit-log-tab')).toBeInTheDocument();
  });
});
