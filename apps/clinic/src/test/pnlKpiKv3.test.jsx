import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  KV3_PNL_APPROVED,
  KV3_KPI_DEFAULT,
  KV3_PNL_ESTIMASI_DRAFT,
} from './fixtures/kv3PnlKpiFixtures';

const mockState = vi.hoisted(() => ({
  rpc: vi.fn(),
  pnlData: null,
  kpiData: null,
}));

vi.mock('../services/supabase.js', () => ({
  supabase: {
    rpc: (...args) => mockState.rpc(...args),
  },
}));

vi.mock('../components/financial/FinancialDashboard', () => ({
  default: () => <div data-testid="mock-financial-dashboard">Keuangan Mock</div>,
}));

vi.mock('../components/financial/AccountsReceivableTab', () => ({
  default: () => <div data-testid="mock-ar-tab">Piutang Mock</div>,
}));

vi.mock('../components/reports/ReportsPage', () => ({
  default: () => <div data-testid="mock-reports-page">Tahunan Mock</div>,
}));

import { pnlKpiService } from '../services/pnlKpiService';
import LabaRugiKpiTab from '../components/financial/LabaRugiKpiTab';
import LaporanPage from '../components/reports/LaporanPage';

describe('KV3 · Laporan Laba Rugi SSOT & 7 KPI Klinik', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.pnlData = KV3_PNL_APPROVED;
    mockState.kpiData = KV3_KPI_DEFAULT;
    mockState.rpc.mockImplementation(async (fn, params) => {
      if (fn === 'report_pnl') return { data: mockState.pnlData, error: null };
      if (fn === 'report_kpi') return { data: mockState.kpiData, error: null };
      if (fn === 'simpan_ambang_kpi') {
        return {
          data: {
            collection_ratio_min_pct: params.p_collection_ratio_min_pct,
            bahan_ratio_max_pct: params.p_bahan_ratio_max_pct,
            lab_ratio_max_pct: params.p_lab_ratio_max_pct,
            sdm_ratio_max_pct: params.p_sdm_ratio_max_pct,
            overhead_ratio_max_pct: params.p_overhead_ratio_max_pct,
            case_acceptance_min_pct: params.p_case_acceptance_min_pct,
            aging_lancar_min_pct: params.p_aging_lancar_min_pct,
          },
          error: null,
        };
      }
      return { data: null, error: null };
    });
  });

  it('fixture KV3 memiliki aritmetika 100% cocok: pendapatan - HPP - SDM - operasional = laba bersih', () => {
    const p = KV3_PNL_APPROVED;
    expect(p.hpp.bahan_idr + p.hpp.lab_gigi_idr).toBe(p.hpp.total_hpp_idr);
    expect(p.pendapatan.uang_masuk_idr - p.hpp.total_hpp_idr).toBe(p.laba_kotor_idr);
    expect(
      p.sdm.jasa_medis_dokter_idr + p.sdm.gaji_tim_idr + p.sdm.bonus_penyesuaian_idr,
    ).toBe(p.sdm.total_sdm_idr);
    const sumOpex = p.operasional.per_kategori.reduce((s, x) => s + x.jumlah_idr, 0);
    expect(sumOpex).toBe(p.operasional.total_operasional_idr);
    expect(
      p.pendapatan.uang_masuk_idr
        - p.hpp.total_hpp_idr
        - p.sdm.total_sdm_idr
        - p.operasional.total_operasional_idr,
    ).toBe(p.laba_bersih_owner_idr);
    expect(p.laba_bersih_owner_idr).toBe(32500000);
  });

  it('pnlKpiService memanggil RPC report_pnl, report_kpi, dan simpan_ambang_kpi dengan parameter tepat', async () => {
    const res = await pnlKpiService.getPnlAndKpi('2026-12-01', '2026-12-31');
    expect(res.success).toBe(true);
    expect(mockState.rpc).toHaveBeenCalledWith('report_pnl', {
      p_start: '2026-12-01',
      p_end: '2026-12-31',
    });
    expect(mockState.rpc).toHaveBeenCalledWith('report_kpi', {
      p_start: '2026-12-01',
      p_end: '2026-12-31',
    });

    const saveRes = await pnlKpiService.simpanAmbangKpi({
      collection_ratio_min_pct: 90,
      bahan_ratio_max_pct: 8,
      lab_ratio_max_pct: 10,
      sdm_ratio_max_pct: 45,
      overhead_ratio_max_pct: 70,
      case_acceptance_min_pct: 80,
      aging_lancar_min_pct: 75,
    });
    expect(saveRes.success).toBe(true);
    expect(mockState.rpc).toHaveBeenCalledWith('simpan_ambang_kpi', {
      p_collection_ratio_min_pct: 90,
      p_bahan_ratio_max_pct: 8,
      p_lab_ratio_max_pct: 10,
      p_sdm_ratio_max_pct: 45,
      p_overhead_ratio_max_pct: 70,
      p_case_acceptance_min_pct: 80,
      p_aging_lancar_min_pct: 75,
    });
  });

  it('LabaRugiKpiTab menampilkan basis bahasa awam tanpa istilah teknis, memo anti hitung ganda, dan 7 kartu KPI', async () => {
    const { container } = render(
      <LabaRugiKpiTab initialStartDate="2026-12-01" initialEndDate="2026-12-31" />,
    );

    await waitFor(() => {
      expect(screen.getByText('Rincian Laba Rugi Berjenjang')).toBeInTheDocument();
    });

    // Basis bahasa awam tampil jelas
    expect(screen.getByText('Uang masuk = kas')).toBeInTheDocument();
    expect(screen.getByText('HPP bahan dari catatan pemakaian per tindakan')).toBeInTheDocument();
    expect(screen.getByText('Gaji dari daftar penggajian disetujui')).toBeInTheDocument();

    // Memo anti hitung ganda tampil jelas
    expect(screen.getByText('Memo: Pembelian stok bahan')).toBeInTheDocument();
    expect(screen.getByText('Memo: Pengeluaran Gaji')).toBeInTheDocument();
    expect(screen.getByText('Memo: Order lab belum dicatat')).toBeInTheDocument();

    // Bebas istilah teknis di seluruh teks tampilan
    const allText = container.textContent || '';
    expect(allText).not.toMatch(/(payment_receipts|treatment_cost_snapshot|payroll_runs|\bOPEX\b|\bCOGS\b|cash-basis|accrual|\bSQL\b)/i);

    // 7 kartu KPI tampil dengan status lampu tepat
    const kpiCodes = [
      'collection_ratio',
      'rasio_bahan',
      'rasio_lab',
      'rasio_sdm',
      'rasio_overhead',
      'case_acceptance',
      'komposisi_aging_lancar',
    ];
    for (const kode of kpiCodes) {
      expect(screen.getByTestId(`kpi-card-${kode}`)).toBeInTheDocument();
    }
    expect(screen.getByTestId('kpi-card-collection_ratio')).toHaveTextContent('Perlu Perhatian');
    expect(screen.getByTestId('kpi-card-rasio_bahan')).toHaveTextContent('Sehat');
    expect(screen.getByTestId('kpi-card-rasio_overhead')).toHaveTextContent('Perlu Perhatian');
  });

  it('menampilkan badge kuning Perkiraan (belum disetujui) dan basis pengeluaran bahan pada skenario draft', async () => {
    mockState.pnlData = KV3_PNL_ESTIMASI_DRAFT;
    render(<LabaRugiKpiTab initialStartDate="2026-12-01" initialEndDate="2026-12-15" />);

    await waitFor(() => {
      expect(screen.getAllByText('Perkiraan (belum disetujui)').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText('HPP bahan dari pengeluaran pembelian bahan')).toBeInTheDocument();
  });

  it('modal Atur Target Indikator menyimpan ambang KPI ke RPC simpan_ambang_kpi', async () => {
    render(<LabaRugiKpiTab initialStartDate="2026-12-01" initialEndDate="2026-12-31" />);
    await waitFor(() => {
      expect(screen.getByText('Atur Target Indikator')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Atur Target Indikator'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    const inputColl = screen.getByLabelText('Rasio Uang Masuk (minimal %)');
    fireEvent.change(inputColl, { target: { value: '90' } });
    fireEvent.click(screen.getByText('Simpan Target'));

    await waitFor(() => {
      expect(mockState.rpc).toHaveBeenCalledWith(
        'simpan_ambang_kpi',
        expect.objectContaining({ p_collection_ratio_min_pct: 90 }),
      );
    });
    expect(screen.getByText('Target indikator kesehatan klinik berhasil diperbarui.')).toBeInTheDocument();
  });

  it('LaporanPage mempertahankan 4 tab termasuk Piutang (AR) dan Laba Rugi & KPI', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/laporan?tab=laba-rugi-kpi']}>
        <LaporanPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('tab', { name: 'Keuangan' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Piutang (AR)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Laba Rugi & KPI' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Tahunan & Kunjungan' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Rincian Laba Rugi Berjenjang')).toBeInTheDocument();
    });
  });
});
