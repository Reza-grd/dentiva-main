import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ReceptionistDashboard, {
  buildReceptionistLast7DaysSeries,
} from '../components/dashboard/ReceptionistDashboard';
import { formatLocalISO } from '../utils/dateUtils';

const mocks = vi.hoisted(() => ({
  getTodayVisits: vi.fn(),
  getAllVisitsWithPayments: vi.fn(),
  getPendingPayments: vi.fn(),
  getShifts: vi.fn(),
}));

vi.mock('../services/visitService', () => ({
  visitService: {
    getTodayVisits: mocks.getTodayVisits,
    getAllVisitsWithPayments: mocks.getAllVisitsWithPayments,
    updateVisit: vi.fn(),
  },
}));

vi.mock('../services/paymentService', () => ({
  paymentService: {
    getPendingPayments: mocks.getPendingPayments,
  },
}));

vi.mock('../services/cashierShiftService', () => ({
  cashierShiftService: {
    getShifts: mocks.getShifts,
  },
}));

vi.mock('../services/supabase', () => ({
  supabase: {
    channel: vi.fn(() => {
      const ch = {
        on: vi.fn(() => ch),
        subscribe: vi.fn(() => ch),
      };
      return ch;
    }),
    removeChannel: vi.fn(),
  },
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ userProfile: { id: 'resp-1', role: 'resepsionis', full_name: 'Nadia' } }),
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => ({ error: vi.fn(), success: vi.fn(), info: vi.fn() }),
}));

vi.mock('../components/dashboard/AiBriefCard', () => ({ default: () => null }));
vi.mock('../components/treatment-plan/DueInstallmentsWidget', () => ({ default: () => null }));
vi.mock('../components/lab/LabAlertsWidget', () => ({ default: () => null }));
vi.mock('../components/payment/CashierClosingModal', () => ({ default: () => null }));

describe('ReceptionistDashboard grafik 7 hari nyata', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getPendingPayments.mockResolvedValue({ success: true, data: [] });
    mocks.getShifts.mockResolvedValue({ success: true, data: [] });
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
  });

  it('buildReceptionistLast7DaysSeries menghitung kunjungan nyata 7 hari dan mengecualikan cancelled', () => {
    const base = new Date(2026, 11, 3); // 3 Des 2026
    const series = buildReceptionistLast7DaysSeries(
      [
        { tanggal_kunjungan: '2026-12-03', status: 'completed' },
        { tanggal_kunjungan: '2026-12-03', status: 'scheduled' },
        { tanggal_kunjungan: '2026-12-03', status: 'cancelled' },
        { tanggal_kunjungan: '2026-11-30', status: 'completed' },
        { tanggal_kunjungan: '2026-11-20', status: 'completed' }, // di luar 7 hari
      ],
      base
    );

    expect(series).toHaveLength(7);
    expect(series[0].tanggal).toBe('2026-11-27');
    expect(series[6].tanggal).toBe('2026-12-03');
    expect(series.find((d) => d.tanggal === '2026-12-03')?.kunjungan).toBe(2);
    expect(series.find((d) => d.tanggal === '2026-11-30')?.kunjungan).toBe(1);
    expect(series.find((d) => d.tanggal === '2026-11-29')?.kunjungan).toBe(0);
  });

  it('menyembunyikan grafik bila tidak ada kunjungan dalam 7 hari terakhir', async () => {
    mocks.getTodayVisits.mockResolvedValue({ success: true, data: [] });
    mocks.getAllVisitsWithPayments.mockResolvedValue({ success: true, data: [] });

    render(
      <MemoryRouter initialEntries={['/']}>
        <ReceptionistDashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Antrean Langsung')).toBeInTheDocument();
    });
    expect(screen.queryByText('Kunjungan 7 Hari Terakhir')).not.toBeInTheDocument();
    expect(screen.queryByText('Kunjungan Minggu Ini')).not.toBeInTheDocument();
  });

  it('menampilkan grafik 7 hari nyata ketika ada data kunjungan', async () => {
    const today = formatLocalISO(new Date());
    mocks.getTodayVisits.mockResolvedValue({
      success: true,
      data: [{ id: 'v1', tanggal_kunjungan: today, status: 'scheduled', patient: { nama_lengkap: 'Ani', no_rm: 'RM-1' } }],
    });
    mocks.getAllVisitsWithPayments.mockResolvedValue({
      success: true,
      data: [
        { id: 'v1', tanggal_kunjungan: today, status: 'scheduled' },
        { id: 'v2', tanggal_kunjungan: today, status: 'completed' },
        { id: 'v3', tanggal_kunjungan: today, status: 'cancelled' },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <ReceptionistDashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Kunjungan 7 Hari Terakhir')).toBeInTheDocument();
      expect(screen.getByText('2 kunjungan')).toBeInTheDocument();
    });
  });

  it('tidak memakai kelas hardcoded indigo-* atau purple-* di ReceptionistDashboard.jsx', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/dashboard/ReceptionistDashboard.jsx'),
      'utf8'
    );
    expect(source).not.toMatch(/\b(bg|text|border)-(indigo|purple)-\d+/);
  });
});
