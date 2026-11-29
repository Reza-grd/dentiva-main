import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DoctorDashboard, { buildLast7DaysSeries } from '../components/dashboard/DoctorDashboard';
import { formatLocalISO } from '../utils/dateUtils';

const mocks = vi.hoisted(() => ({
  getTodayVisits: vi.fn(),
  getAllVisitsWithPayments: vi.fn(),
}));

vi.mock('../services/visitService', () => ({
  visitService: {
    getTodayVisits: mocks.getTodayVisits,
    getAllVisitsWithPayments: mocks.getAllVisitsWithPayments,
    updateVisitStatus: vi.fn(),
  },
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ userProfile: { id: 'doc-1', role: 'dokter', full_name: 'drg. Sari' } }),
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => ({ error: vi.fn(), success: vi.fn(), info: vi.fn() }),
}));

describe('DoctorDashboard sparkline 7 hari (B1-3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
  });

  it('buildLast7DaysSeries menghitung jumlah kunjungan nyata per hari dan mengecualikan yang dibatalkan', () => {
    const base = new Date(2026, 10, 29); // 29 Nov 2026
    const series = buildLast7DaysSeries(
      [
        { tanggal_kunjungan: '2026-11-29', status: 'completed' },
        { tanggal_kunjungan: '2026-11-29', status: 'scheduled' },
        { tanggal_kunjungan: '2026-11-29', status: 'cancelled' },
        { tanggal_kunjungan: '2026-11-26', status: 'completed' },
        { tanggal_kunjungan: '2026-11-20', status: 'completed' }, // di luar 7 hari
      ],
      base
    );

    expect(series).toHaveLength(7);
    expect(series[0].tanggal).toBe('2026-11-23');
    expect(series[6].tanggal).toBe('2026-11-29');
    expect(series.find((d) => d.tanggal === '2026-11-29')?.pasien).toBe(2);
    expect(series.find((d) => d.tanggal === '2026-11-26')?.pasien).toBe(1);
    expect(series.find((d) => d.tanggal === '2026-11-25')?.pasien).toBe(0);
  });

  it('menampilkan keadaan kosong bila tidak ada kunjungan dalam 7 hari terakhir', async () => {
    mocks.getTodayVisits.mockResolvedValue({ success: true, data: [] });
    mocks.getAllVisitsWithPayments.mockResolvedValue({ success: true, data: [] });

    render(
      <MemoryRouter initialEntries={['/']}>
        <DoctorDashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Pasien 7 Hari Terakhir')).toBeInTheDocument();
      expect(screen.getByText('Belum ada kunjungan dalam 7 hari terakhir')).toBeInTheDocument();
    });
    expect(screen.queryByText('Pasien Bulan Ini')).not.toBeInTheDocument();
  });

  it('menampilkan total kunjungan 7 hari nyata dari visitService', async () => {
    const today = formatLocalISO(new Date());
    mocks.getTodayVisits.mockResolvedValue({ success: true, data: [{ id: 'v1', tanggal_kunjungan: today, status: 'scheduled', patient: { nama_lengkap: 'Ani' } }] });
    mocks.getAllVisitsWithPayments.mockResolvedValue({
      success: true,
      data: [
        { id: 'v1', tanggal_kunjungan: today, status: 'scheduled' },
        { id: 'v2', tanggal_kunjungan: today, status: 'completed' },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <DoctorDashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Pasien 7 Hari Terakhir')).toBeInTheDocument();
      expect(screen.getByText('2')).toBeInTheDocument();
    });
    expect(screen.queryByText('Belum ada kunjungan dalam 7 hari terakhir')).not.toBeInTheDocument();
  });
});
