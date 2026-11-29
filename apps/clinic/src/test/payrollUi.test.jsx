import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ToastProvider } from '../components/common/ToastNotification';

// Mock dependensi eksternal
vi.mock('../services/supabase.js', () => ({
  supabase: { from: vi.fn(), rpc: vi.fn() },
}));

vi.mock('../contexts/ClinicSettingsContext', () => ({
  useClinicSettings: () => ({
    settings: { nama_klinik: 'Klinik Dentiva Uji', alamat: 'Jakarta' },
  }),
}));

vi.mock('../services/userManagementService', () => ({
  userManagementService: {
    listUsers: vi.fn(),
  },
}));

vi.mock('../services/treatmentService', () => ({
  treatmentService: {
    getAllTreatments: vi.fn(),
  },
}));

vi.mock('../utils/payrollSlipPdf', () => ({
  unduhSlipGajiPdf: vi.fn(),
  unduhSlipGajiSemuaPdf: vi.fn(),
}));

import { userManagementService } from '../services/userManagementService';
import { treatmentService } from '../services/treatmentService';
import { payrollService, getCompensationSchemeLabel } from '../services/payrollService';
import {
  PAYROLL_RUN_K5,
  PAYROLL_ITEMS_K5,
  ESTIMASI_FEE_DOKTER_K5,
} from './fixtures/payrollK5';
import StaffCompensationSettings from '../components/payroll/StaffCompensationSettings';
import PayrollRunPage from '../components/payroll/PayrollRunPage';
import AssistantStaffSelect from '../components/payroll/AssistantStaffSelect';
import PayrollStaffWidget from '../components/payroll/PayrollStaffWidget';

function renderWithToast(ui) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

describe('Komponen UI Penggajian B5', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('StaffCompensationSettings menampilkan gabungan pengguna + profil tanpa akun & memvalidasi persen <= 100', async () => {
    userManagementService.listUsers.mockResolvedValue({
      success: true,
      data: [{ id: 'u-dok', full_name: 'drg. Wulan', role: 'dokter' }],
    });
    treatmentService.getAllTreatments.mockResolvedValue({
      success: true,
      data: [{ id: 't-1', nama_treatment: 'Implan Gigi', kategori: 'Bedah' }],
    });
    vi.spyOn(payrollService, 'listProfiles').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'p-per',
          user_id: null,
          full_name: 'Perawat Dina',
          staff_category: 'perawat',
          compensation_scheme: 'fee_saja',
          base_salary_idr: 0,
          fixed_allowance_idr: 0,
          modal_deduction_mode: 'bahan_dan_lab',
          default_fee_type: 'nominal_per_tindakan',
          default_fee_value: 15000,
          min_revenue_threshold_idr: 0,
          is_active: true,
        },
      ],
    });

    renderWithToast(<StaffCompensationSettings />);

    await waitFor(() => {
      expect(screen.getByText('drg. Wulan')).toBeInTheDocument();
      expect(screen.getByText('Perawat Dina')).toBeInTheDocument();
    });

    // Label basis uang masuk tampil
    expect(screen.getAllByText(/Basis: uang masuk/i).length).toBeGreaterThan(0);

    // Buka form tambah perawat tanpa akun & uji validasi persen > 100
    fireEvent.click(screen.getByRole('button', { name: /Tambah Perawat \/ Asisten Tanpa Akun/i }));
    fireEvent.change(screen.getByLabelText(/Nama Lengkap Staf/i), { target: { value: 'Perawat Sari' } });
    fireEvent.change(screen.getByLabelText(/Tipe Fee Default/i), { target: { value: 'persen_net' } });
    fireEvent.change(screen.getByLabelText(/Nilai Fee Default/i), { target: { value: '150' } });
    const form = screen.getByRole('dialog', { name: /Form Profil Kompensasi/i }).querySelector('form');
    fireEvent.submit(form);

    await waitFor(() => {
      expect(screen.getByText(/tidak boleh lebih dari 100%/i)).toBeInTheDocument();
    });
  });

  it('PayrollRunPage menjalankan hitung, rincian tanpa data pasien, dan peringatan ada_overhead_gaji', async () => {
    const runDraft = {
      id: 'run-1',
      period_month: '2026-12-01',
      status: 'draft',
      total_base_salary_idr: 12500000,
      total_fee_idr: 5380952,
      total_bonus_idr: 0,
      total_deduction_idr: 0,
      grand_total_idr: 17880952,
    };
    const itemDokter = {
      id: 'item-dok',
      staff_name_snapshot: 'drg. Wulan',
      staff_category_snapshot: 'dokter',
      compensation_scheme_snapshot: 'fee_plus_gaji',
      base_salary_idr: 5000000,
      fixed_allowance_idr: 500000,
      patient_count: 2,
      treatment_count: 3,
      total_fee_idr: 5340952,
      threshold_reached: true,
      manual_bonus_idr: 0,
      manual_deduction_idr: 0,
      net_payout_idr: 10840952,
      notes: null,
    };

    const getRunSpy = vi
      .spyOn(payrollService, 'getPayrollRunByPeriod')
      .mockResolvedValueOnce({ success: true, data: { run: null, items: [] } })
      .mockResolvedValue({ success: true, data: { run: runDraft, items: [itemDokter] } });

    vi.spyOn(payrollService, 'hitungPayrollPeriode').mockResolvedValue({
      success: true,
      data: {
        payroll_run_id: 'run-1',
        status: 'draft',
        jumlah_staf: 1,
        grand_total_idr: 17880952,
        ada_overhead_gaji: true,
      },
    });

    vi.spyOn(payrollService, 'getPayrollFeeDetails').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'det-1',
          visit_date: '2026-12-05',
          treatment_name: 'Scaling',
          quantity: 1,
          harga_jual_net_idr: 450000,
          biaya_bahan_idr: 50000,
          biaya_lab_idr: 47619.05,
          biaya_overhead_idr: 100000,
          basis_fee_idr: 352380.95,
          modal_mode_applied: 'bahan_dan_lab',
          fee_type_applied: 'persen_net',
          fee_rate_applied: 40,
          fee_amount_idr: 140952,
        },
      ],
    });

    renderWithToast(<PayrollRunPage />);

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Hitung Gaji & Fee/i }).length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getAllByRole('button', { name: /Hitung Gaji & Fee/i })[0]);

    await waitFor(() => {
      expect(screen.getByText('drg. Wulan')).toBeInTheDocument();
      expect(screen.getByText(/Perhatian potensi hitung ganda biaya gaji/i)).toBeInTheDocument();
    });

    // Buka rincian
    fireEvent.click(screen.getByRole('button', { name: /Rincian/i }));
    await waitFor(() => {
      expect(screen.getByText('Scaling')).toBeInTheDocument();
      expect(screen.getByText(/Tanpa data pasien/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));

    // Buka dialog Catat ke Pengeluaran — peringatan overhead gaji harus muncul di dialog
    fireEvent.click(screen.getByRole('button', { name: /Catat ke Pengeluaran/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/laporan profitabilitas bisa terhitung dua kali/i)
      ).toBeInTheDocument();
    });

    expect(getRunSpy).toHaveBeenCalled();
  });

  it('AssistantStaffSelect memuat daftar asisten pendamping dan memanggil onChange', async () => {
    vi.spyOn(payrollService, 'daftarAsistenPendamping').mockResolvedValue({
      success: true,
      data: [{ id: 'p-per', full_name: 'Perawat Dina', staff_category: 'perawat' }],
    });

    const onChange = vi.fn();
    render(<AssistantStaffSelect value="" onChange={onChange} />);

    await waitFor(() => {
      expect(screen.getByText(/Perawat Dina/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Perawat \/ Asisten Pendamping/i), {
      target: { value: 'p-per' },
    });
    expect(onChange).toHaveBeenCalledWith('p-per');
  });

  it('PayrollStaffWidget menampilkan Estimasi Fee (Perkiraan, belum final) dan Slip Gaji Saya', async () => {
    vi.spyOn(payrollService, 'estimasiFeeSaya').mockResolvedValue({
      success: true,
      data: {
        period_month: '2026-12-01',
        compensation_scheme: 'fee_plus_gaji',
        patient_count: 2,
        treatment_count: 3,
        gross_revenue_idr: 11450000,
        estimated_fee_idr: 5340952,
        min_revenue_threshold_idr: 0,
        threshold_reached: true,
        base_salary_idr: 5500000,
      },
    });
    vi.spyOn(payrollService, 'listMyPayrollSlips').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'slip-1',
          staff_name_snapshot: 'drg. Wulan',
          base_salary_idr: 5000000,
          fixed_allowance_idr: 500000,
          total_fee_idr: 5340952,
          net_payout_idr: 10840952,
          payroll_run: {
            id: 'run-1',
            period_month: '2026-11-01',
            status: 'disetujui',
          },
        },
      ],
    });

    renderWithToast(<PayrollStaffWidget />);

    await waitFor(() => {
      expect(screen.getByText(/Estimasi Fee Bulan Ini/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Perkiraan, belum final/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/Basis: uang masuk/i)).toBeInTheDocument();
      expect(screen.getByText(/Slip Gaji Saya/i)).toBeInTheDocument();
      expect(screen.getByText(/November 2026/i)).toBeInTheDocument();
    });
  });

  it('fixture payrollK5 konsisten secara aritmetika dan label skema tak dikenal tampil Tidak dikenal (A3)', async () => {
    expect(getCompensationSchemeLabel('fee_plus_gaji')).toBe('Gaji + Fee');
    expect(getCompensationSchemeLabel('gaji_saja')).toBe('Gaji Saja');
    expect(getCompensationSchemeLabel('fee_saja')).toBe('Fee Saja');
    expect(getCompensationSchemeLabel('gaji_dan_fee')).toBe('Tidak dikenal');
    expect(getCompensationSchemeLabel(null)).toBe('Tidak dikenal');

    // Verifikasi konsistensi aritmetika fixture K5 (4 staf, total 17.880.952)
    expect(PAYROLL_ITEMS_K5).toHaveLength(4);
    const sumSalary = PAYROLL_ITEMS_K5.reduce((s, i) => s + i.base_salary_idr + i.fixed_allowance_idr, 0);
    const sumFee = PAYROLL_ITEMS_K5.reduce((s, i) => s + i.total_fee_idr, 0);
    const sumNet = PAYROLL_ITEMS_K5.reduce((s, i) => s + i.net_payout_idr, 0);
    expect(sumSalary).toBe(PAYROLL_RUN_K5.total_base_salary_idr);
    expect(sumFee).toBe(PAYROLL_RUN_K5.total_fee_idr);
    expect(sumNet).toBe(PAYROLL_RUN_K5.grand_total_idr);
    expect(sumNet).toBe(17880952);
    expect(ESTIMASI_FEE_DOKTER_K5.estimated_fee_idr).toBe(5340952);

    vi.spyOn(payrollService, 'getPayrollRunByPeriod').mockResolvedValue({
      success: true,
      data: { run: PAYROLL_RUN_K5, items: PAYROLL_ITEMS_K5 },
    });

    renderWithToast(<PayrollRunPage />);
    expect(await screen.findByText('drg. Wulan')).toBeInTheDocument();
    expect(screen.getByText('Perawat Dina')).toBeInTheDocument();
    expect(screen.getByText('Tari')).toBeInTheDocument();
    expect(screen.getByText('Manajer Budi')).toBeInTheDocument();
    expect(screen.getAllByText(/12\.500\.000/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/17\.880\.952/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Gaji \+ Fee/).length).toBeGreaterThan(0);
    expect(screen.queryByText('gaji_dan_fee')).not.toBeInTheDocument();
  });
});
