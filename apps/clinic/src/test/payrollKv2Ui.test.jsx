import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ToastProvider } from '../components/common/ToastNotification';
import {
  KV2_USERS,
  KV2_PROFILES,
  KV2_FEE_TIERS_DOKTER,
  KV2_BONUS_RULES,
  KV2_KOREKSI_LINTAS_PERIODE,
  KV2_PAYROLL_RUN,
  KV2_PAYROLL_ITEMS,
  KV2_FEE_DETAILS_DOKTER,
  KV2_ESTIMASI_DOKTER,
} from './fixtures/kv2PayrollFixtures';

vi.mock('../services/supabase.js', () => ({
  supabase: { from: vi.fn(), rpc: vi.fn() },
}));

vi.mock('../contexts/ClinicSettingsContext', () => ({
  useClinicSettings: () => ({
    settings: { clinic_name: 'Klinik Gigi Dentiva KV2' },
  }),
}));

vi.mock('../services/userManagementService', () => ({
  userManagementService: { listUsers: vi.fn() },
}));

vi.mock('../services/treatmentService', () => ({
  treatmentService: { getAllTreatments: vi.fn() },
}));

vi.mock('../utils/payrollSlipPdf', () => ({
  unduhSlipGajiPdf: vi.fn(),
  unduhSlipGajiSemuaPdf: vi.fn(),
}));

import { userManagementService } from '../services/userManagementService';
import { treatmentService } from '../services/treatmentService';
import {
  payrollService,
  validasiFeeTier,
  validasiBonusRule,
} from '../services/payrollService';
import StaffCompensationSettings from '../components/payroll/StaffCompensationSettings';
import ClinicBonusRulesSettings from '../components/payroll/ClinicBonusRulesSettings';
import PayrollRunPage from '../components/payroll/PayrollRunPage';
import PayrollStaffWidget from '../components/payroll/PayrollStaffWidget';

function renderWithToast(ui) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

describe('KV2 · UI Penggajian Cash-Basis, Tier Progresif, Bonus, PJ Medis & Peringatan T3', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    userManagementService.listUsers.mockResolvedValue({ success: true, data: KV2_USERS });
    treatmentService.getAllTreatments.mockResolvedValue({ success: true, data: [] });
  });

  it('validasiFeeTier menolak braket tumpang tindih & validasiBonusRule menolak persen > 100%', () => {
    const overlapErr = validasiFeeTier(
      { tier_order: 3, min_basis_idr: 10000000, max_basis_idr: 50000000, fee_percent: 30 },
      KV2_FEE_TIERS_DOKTER
    );
    expect(overlapErr).toMatch(/bertumpuk/i);

    const pctErr = validasiBonusRule({
      rule_type: 'revenue_target_pct',
      target_idr: 80000000,
      bonus_value: 120,
      split_method: 'equal',
    });
    expect(pctErr).toMatch(/100%/i);
  });

  it('StaffCompensationSettings menampilkan badge PJ Medis, memilih PJ Medis baru, dan mengelola modal Tier Progresif', async () => {
    vi.spyOn(payrollService, 'listProfiles').mockResolvedValue({
      success: true,
      data: KV2_PROFILES,
    });
    const setPjSpy = vi
      .spyOn(payrollService, 'setPenanggungJawabMedis')
      .mockResolvedValue({
        success: true,
        data: { medical_director_id: KV2_USERS[1].id, full_name: 'drg. Bima' },
      });
    vi.spyOn(payrollService, 'listFeeTiers').mockResolvedValue({
      success: true,
      data: KV2_FEE_TIERS_DOKTER,
    });

    renderWithToast(<StaffCompensationSettings />);

    expect(await screen.findByText('PJ Medis')).toBeInTheDocument();

    // Ubah Dokter PJ Medis ke drg. Bima
    const pjSelect = screen.getByLabelText(/Pilih Dokter Penanggung Jawab Medis/i);
    fireEvent.change(pjSelect, { target: { value: KV2_USERS[1].id } });
    fireEvent.click(screen.getByRole('button', { name: /Tetapkan PJ Medis/i }));

    await waitFor(() => {
      expect(setPjSpy).toHaveBeenCalledWith(KV2_USERS[1].id);
    });

    // Buka modal Tier Progresif untuk drg. Rina
    const tierBtns = screen.getAllByRole('button', { name: /Tier Progresif/i });
    fireEvent.click(tierBtns[0]);

    expect(await screen.findByText(/Tier Fee Progresif — drg\. Rina/i)).toBeInTheDocument();
    expect(screen.getByText('Tier 1')).toBeInTheDocument();
    expect(screen.getByText('Tier 2')).toBeInTheDocument();
    expect(screen.getAllByText('25%').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('35%')).toBeInTheDocument();

    // Uji validasi anti-overlap di form modal Tier
    fireEvent.change(screen.getByLabelText(/Batas Bawah/i), { target: { value: '20000000' } });
    fireEvent.change(screen.getByLabelText(/Batas Atas/i), { target: { value: '60000000' } });
    fireEvent.click(screen.getByRole('button', { name: /Tambah Braket Tier/i }));

    expect(await screen.findByText(/bertumpuk/i)).toBeInTheDocument();
  });

  it('ClinicBonusRulesSettings menampilkan aturan bonus dan menyimpan aturan baru', async () => {
    vi.spyOn(payrollService, 'listBonusRules').mockResolvedValue({
      success: true,
      data: KV2_BONUS_RULES,
    });
    vi.spyOn(payrollService, 'listProfiles').mockResolvedValue({
      success: true,
      data: KV2_PROFILES,
    });
    const createSpy = vi.spyOn(payrollService, 'createBonusRule').mockResolvedValue({
      success: true,
      data: { id: 'br-new', rule_type: 'team_target_flat', target_idr: 90000000, bonus_value: 500000 },
    });

    renderWithToast(<ClinicBonusRulesSettings />);

    expect(await screen.findByText('Bonus Target Omzet (%)')).toBeInTheDocument();
    expect(screen.getByText('Bagi Hasil Kelebihan Target / Laba (%)')).toBeInTheDocument();
    expect(screen.getByText('Bonus Recall Pasien Datang (Rp/Pasien)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tambah Aturan Bonus/i }));
    fireEvent.change(screen.getByLabelText(/Jenis Bonus/i), {
      target: { value: 'team_target_flat' },
    });
    fireEvent.change(screen.getByLabelText(/Target Nominal/i), { target: { value: '90000000' } });
    fireEvent.change(screen.getByLabelText(/Nilai Bonus/i), { target: { value: '500000' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan Aturan/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          rule_type: 'team_target_flat',
          target_idr: '90000000',
          bonus_value: '500000',
        })
      );
    });
  });

  it('PayrollRunPage menampilkan banner peringatan T3 koreksi lintas periode dan kolom Bonus Otomatis terpisah dari Bonus Manual', async () => {
    vi.spyOn(payrollService, 'getPayrollRunByPeriod').mockResolvedValue({
      success: true,
      data: { run: KV2_PAYROLL_RUN, items: KV2_PAYROLL_ITEMS },
    });
    vi.spyOn(payrollService, 'hitungPayrollPeriode').mockResolvedValue({
      success: true,
      data: {
        payroll_run_id: KV2_PAYROLL_RUN.id,
        jumlah_staf: 2,
        ada_overhead_gaji: false,
        koreksi_lintas_periode: KV2_KOREKSI_LINTAS_PERIODE,
      },
    });
    vi.spyOn(payrollService, 'getPayrollFeeDetails').mockResolvedValue({
      success: true,
      data: KV2_FEE_DETAILS_DOKTER,
    });

    renderWithToast(<PayrollRunPage />);

    // Banner T3 persis sesuai spesifikasi
    const warning = await screen.findByTestId('payroll-t3-warning');
    expect(warning.textContent).toContain(
      'Ada koreksi pembayaran dari periode sebelumnya. Sesuaikan lewat potongan manual bila perlu.'
    );
    expect(warning.textContent).toContain('500.000');
    expect(warning.textContent).toContain('250.000');
    expect(warning.textContent).toContain('drg. Rina');
    expect(warning.textContent).toContain('Sari');

    // Kolom terpisah Bonus Otomatis & Bonus Manual
    expect(screen.getByRole('columnheader', { name: 'Bonus Otomatis' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Bonus Manual' })).toBeInTheDocument();
    expect(screen.getAllByText(/2\.200\.000/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/530\.000/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/25\.910\.000/).length).toBeGreaterThanOrEqual(1);
  });

  it('PayrollStaffWidget menampilkan estimasi bonus dan rincian bonus otomatis/manual pada slip', async () => {
    vi.spyOn(payrollService, 'estimasiFeeSaya').mockResolvedValue({
      success: true,
      data: KV2_ESTIMASI_DOKTER,
    });
    vi.spyOn(payrollService, 'listMyPayrollSlips').mockResolvedValue({
      success: true,
      data: [KV2_PAYROLL_ITEMS[0]],
    });

    renderWithToast(<PayrollStaffWidget />);

    expect(await screen.findByText(/\+ Est\. Bonus Rp\s?2\.200\.000/)).toBeInTheDocument();
    expect(screen.getByText(/Oto: Rp\s?2\.200\.000/)).toBeInTheDocument();
    expect(screen.getByText(/Manual: Rp\s?0/)).toBeInTheDocument();
  });
});
