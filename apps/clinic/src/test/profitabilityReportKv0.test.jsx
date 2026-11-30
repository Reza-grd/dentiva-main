import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import {
  KV0_PROFITABILITY_SUMMARY,
  KV0_PROFITABILITY_EMPTY,
} from './fixtures/kv0Kv1Fixtures';

const rpcMock = vi.hoisted(() => vi.fn());
const fromMock = vi.hoisted(() => vi.fn());

vi.mock('../services/supabase.js', () => ({
  supabase: {
    rpc: rpcMock,
    from: fromMock,
  },
}));

vi.mock('../contexts/ThemeContext', () => ({
  useTheme: () => ({ isDarkMode: false }),
}));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

import { costingService } from '../services/costingService';
import ProfitabilityReport from '../components/costing/ProfitabilityReport';

describe('KV0 · Laporan Profitabilitas Agregat', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rpcMock.mockResolvedValue({ data: KV0_PROFITABILITY_SUMMARY, error: null });
  });

  it('costingService.getProfitabilityReport memanggil RPC report_profitability_summary tanpa membaca tabel mentah', async () => {
    const res = await costingService.getProfitabilityReport('2026-12-01', '2026-12-31');

    expect(rpcMock).toHaveBeenCalledWith('report_profitability_summary', {
      p_start: '2026-12-01',
      p_end: '2026-12-31',
    });
    expect(fromMock).not.toHaveBeenCalled();
    expect(res.success).toBe(true);
    expect(res.data.ringkasan.total_pendapatan_idr).toBe(5400000);
    expect(res.data.ringkasan.total_bahan_idr).toBe(880000);
    expect(res.data.ringkasan.total_overhead_idr).toBe(435000);
    expect(res.data.ringkasan.total_modal_idr).toBe(1315000);
    expect(res.data.ringkasan.total_margin_idr).toBe(4085000);
    expect(res.data.ringkasan.margin_persen).toBe(75.65);
    expect(res.data.per_tindakan).toHaveLength(4);
  });

  it('menampilkan kartu ringkasan dan tabel per tindakan terurut margin tertinggi dengan total konsisten', async () => {
    const { container } = render(
      <ProfitabilityReport initialStartDate="2026-12-01" initialEndDate="2026-12-31" />
    );

    expect(await screen.findByText('Crown Zirconia')).toBeInTheDocument();

    // Kartu ringkasan menampilkan angka konsisten dengan fixture Agen D
    expect(screen.getAllByText(/5\.400\.000/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/1\.315\.000/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/4\.085\.000/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/75,65%/).length).toBeGreaterThanOrEqual(1);

    // Urutan baris tabel: margin tertinggi di atas
    const tbodyRows = [...container.querySelectorAll('tbody tr')];
    expect(tbodyRows).toHaveLength(4);
    expect(tbodyRows[0].textContent).toContain('Crown Zirconia');
    expect(tbodyRows[1].textContent).toContain('Tambal Komposit');
    expect(tbodyRows[2].textContent).toContain('Scaling Ultrasonik');
    expect(tbodyRows[3].textContent).toContain('Cabut Gigi Dewasa');

    // Verifikasi jumlah baris = total tfoot
    const sumPendapatan = KV0_PROFITABILITY_SUMMARY.per_tindakan.reduce((s, r) => s + r.total_harga_jual_idr, 0);
    const sumModal = KV0_PROFITABILITY_SUMMARY.per_tindakan.reduce((s, r) => s + r.total_modal_idr, 0);
    const sumMargin = KV0_PROFITABILITY_SUMMARY.per_tindakan.reduce((s, r) => s + r.total_margin_idr, 0);
    expect(sumPendapatan).toBe(KV0_PROFITABILITY_SUMMARY.ringkasan.total_pendapatan_idr);
    expect(sumModal).toBe(KV0_PROFITABILITY_SUMMARY.ringkasan.total_modal_idr);
    expect(sumMargin).toBe(KV0_PROFITABILITY_SUMMARY.ringkasan.total_margin_idr);

    const tfoot = container.querySelector('tfoot');
    expect(within(tfoot).getByText('Total')).toBeInTheDocument();
    expect(tfoot.textContent).toContain('6 / 7');
    expect(tfoot.textContent).toContain('5.400.000');
    expect(tfoot.textContent).toContain('880.000');
    expect(tfoot.textContent).toContain('435.000');
    expect(tfoot.textContent).toContain('1.315.000');
    expect(tfoot.textContent).toContain('4.085.000');
  });

  it('memuat ulang RPC saat filter tanggal diubah dan memvalidasi rentang terbalik', async () => {
    render(<ProfitabilityReport initialStartDate="2026-12-01" initialEndDate="2026-12-31" />);
    await screen.findByText('Crown Zirconia');

    const startInput = screen.getByLabelText('Tanggal mulai');
    fireEvent.change(startInput, { target: { value: '2026-12-10' } });

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith('report_profitability_summary', {
        p_start: '2026-12-10',
        p_end: '2026-12-31',
      });
    });

    // Rentang terbalik ditolak secara lokal
    fireEvent.change(startInput, { target: { value: '2027-01-05' } });
    expect(
      await screen.findByText(/Tanggal mulai tidak boleh lebih besar dari tanggal akhir/i)
    ).toBeInTheDocument();
  });

  it('menampilkan keadaan kosong bila belum ada data pada periode tersebut', async () => {
    rpcMock.mockResolvedValueOnce({ data: KV0_PROFITABILITY_EMPTY, error: null });

    render(<ProfitabilityReport initialStartDate="2026-11-01" initialEndDate="2026-11-30" />);

    expect(
      await screen.findByText('Belum ada data profitabilitas pada periode ini')
    ).toBeInTheDocument();
  });
});
