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
    const res = await costingService.getProfitabilityReport('2026-11-01', '2026-11-30');

    expect(rpcMock).toHaveBeenCalledWith('report_profitability_summary', {
      p_start: '2026-11-01',
      p_end: '2026-11-30',
    });
    expect(fromMock).not.toHaveBeenCalled();
    expect(res.success).toBe(true);
    expect(res.data.ringkasan.total_pendapatan_idr).toBe(42500000);
    expect(res.data.ringkasan.total_modal_idr).toBe(12500000);
    expect(res.data.ringkasan.total_margin_idr).toBe(30000000);
    expect(res.data.per_tindakan).toHaveLength(4);
  });

  it('menampilkan kartu ringkasan dan tabel per tindakan terurut margin tertinggi dengan total konsisten', async () => {
    const { container } = render(
      <ProfitabilityReport initialStartDate="2026-11-01" initialEndDate="2026-11-30" />
    );

    expect(await screen.findByText('Implan Gigi')).toBeInTheDocument();

    // Kartu ringkasan menampilkan angka konsisten dengan fixture
    expect(screen.getAllByText(/42\.500\.000/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/12\.500\.000/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/30\.000\.000/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/70,59%/).length).toBeGreaterThanOrEqual(1);

    // Urutan baris tabel: margin tertinggi di atas
    const tbodyRows = [...container.querySelectorAll('tbody tr')];
    expect(tbodyRows).toHaveLength(4);
    expect(tbodyRows[0].textContent).toContain('Implan Gigi');
    expect(tbodyRows[1].textContent).toContain('Pemasangan Behel Metal');
    expect(tbodyRows[2].textContent).toContain('Tambal Komposit');
    expect(tbodyRows[3].textContent).toContain('Scaling Ultrasonik');

    // Verifikasi jumlah baris = total tfoot
    const sumPendapatan = KV0_PROFITABILITY_SUMMARY.per_tindakan.reduce((s, r) => s + r.total_harga_jual_idr, 0);
    const sumModal = KV0_PROFITABILITY_SUMMARY.per_tindakan.reduce((s, r) => s + r.total_modal_idr, 0);
    const sumMargin = KV0_PROFITABILITY_SUMMARY.per_tindakan.reduce((s, r) => s + r.total_margin_idr, 0);
    expect(sumPendapatan).toBe(KV0_PROFITABILITY_SUMMARY.ringkasan.total_pendapatan_idr);
    expect(sumModal).toBe(KV0_PROFITABILITY_SUMMARY.ringkasan.total_modal_idr);
    expect(sumMargin).toBe(KV0_PROFITABILITY_SUMMARY.ringkasan.total_margin_idr);

    const tfoot = container.querySelector('tfoot');
    expect(within(tfoot).getByText('Total')).toBeInTheDocument();
    expect(tfoot.textContent).toContain('30 / 32');
    expect(tfoot.textContent).toContain('42.500.000');
    expect(tfoot.textContent).toContain('12.500.000');
    expect(tfoot.textContent).toContain('30.000.000');
  });

  it('memuat ulang RPC saat filter tanggal diubah dan memvalidasi rentang terbalik', async () => {
    render(<ProfitabilityReport initialStartDate="2026-11-01" initialEndDate="2026-11-30" />);
    await screen.findByText('Implan Gigi');

    const startInput = screen.getByLabelText('Tanggal mulai');
    fireEvent.change(startInput, { target: { value: '2026-11-10' } });

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith('report_profitability_summary', {
        p_start: '2026-11-10',
        p_end: '2026-11-30',
      });
    });

    // Rentang terbalik ditolak secara lokal
    fireEvent.change(startInput, { target: { value: '2026-12-05' } });
    expect(
      await screen.findByText(/Tanggal mulai tidak boleh lebih besar dari tanggal akhir/i)
    ).toBeInTheDocument();
  });

  it('menampilkan keadaan kosong bila belum ada data pada periode tersebut', async () => {
    rpcMock.mockResolvedValueOnce({ data: KV0_PROFITABILITY_EMPTY, error: null });

    render(<ProfitabilityReport initialStartDate="2026-10-01" initialEndDate="2026-10-31" />);

    expect(
      await screen.findByText('Belum ada data profitabilitas pada periode ini')
    ).toBeInTheDocument();
  });
});
