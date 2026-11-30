import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ToastProvider } from '../components/common/ToastNotification';
import {
  KV4_SIMULATOR_DEFAULT_ASSUMPTIONS,
  KV4_SIMULATOR_SCHEMES,
  KV4_AUDIT_PJ_RESULT,
  KV4_AUDIT_ADMIN_SUMMARY,
} from './fixtures/kv4SimulatorAuditFixtures';

const rpcMock = vi.hoisted(() => vi.fn());

vi.mock('../services/supabase.js', () => ({
  supabase: { rpc: rpcMock, from: vi.fn() },
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    userProfile: { role: 'admin', is_medical_director: false },
  }),
}));

import FinancialSimulatorPage, {
  hitungSkenarioSkema,
  bandingkanDuaSkema,
} from '../components/financial/FinancialSimulatorPage';
import ClinicalAudit5RmPage from '../components/audit/ClinicalAudit5RmPage';
import { formatPesanGagalHapusKunjungan } from '../components/medical-record/MedicalRecordForm';

function renderWithToast(ui) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

describe('KV4 · Simulator Keuangan, Audit Acak 5 RM & Pesan Ramah F4', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rpcMock.mockImplementation(async (fn) => {
      if (fn === 'pilih_audit_acak') return { data: KV4_AUDIT_PJ_RESULT, error: null };
      if (fn === 'simpan_hasil_audit_klinis') {
        return { data: { id: 'audit-kv4-3', skor: 100, status: 'selesai' }, error: null };
      }
      if (fn === 'ringkasan_audit_klinis_admin') {
        return { data: KV4_AUDIT_ADMIN_SUMMARY, error: null };
      }
      return { data: null, error: null };
    });
  });

  it('perhitungan murni Simulator Keuangan konsisten 100% pada skenario Sedang (Skema A vs Skema B)', () => {
    const a = hitungSkenarioSkema(
      60000000,
      KV4_SIMULATOR_DEFAULT_ASSUMPTIONS,
      KV4_SIMULATOR_SCHEMES.skemaA
    );
    // Bahan 4,8 jt + Lab 6 jt = 10,8 jt; basis = 49,2 jt; fee 40% = 19,68 jt; laba = 60 - 10,8 - 18 - 19,68 = 11,52 jt
    expect(a.biayaBahan).toBe(4800000);
    expect(a.biayaLab).toBe(6000000);
    expect(a.basisFee).toBe(49200000);
    expect(a.pendapatanDokter).toBe(19680000);
    expect(a.labaOwner).toBe(11520000);

    const b = hitungSkenarioSkema(
      60000000,
      KV4_SIMULATOR_DEFAULT_ASSUMPTIONS,
      KV4_SIMULATOR_SCHEMES.skemaB
    );
    // Tier 1: 25% × 45 jt = 11,25 jt; Tier 2: 35% × 4,2 jt = 1,47 jt -> fee = 12,72 jt; + gaji 5 jt = 17,72 jt; laba = 13,48 jt
    expect(b.feeDokter).toBe(12720000);
    expect(b.pendapatanDokter).toBe(17720000);
    expect(b.labaOwner).toBe(13480000);

    const rows = bandingkanDuaSkema(
      KV4_SIMULATOR_DEFAULT_ASSUMPTIONS,
      KV4_SIMULATOR_SCHEMES.skemaA,
      KV4_SIMULATOR_SCHEMES.skemaB
    );
    expect(rows).toHaveLength(3);
    expect(rows[1].selisihLabaOwner).toBe(1960000);
  });

  it('FinancialSimulatorPage menampilkan label Simulasi dan memperbarui proyeksi secara real-time', () => {
    render(<FinancialSimulatorPage />);

    expect(screen.getByText(/Simulator Keuangan & Skema Gaji/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Simulasi/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId('sim-row-sedang').textContent).toContain('19.680.000');
    expect(screen.getByTestId('sim-row-sedang').textContent).toContain('11.520.000');
    expect(screen.getByTestId('sim-row-sedang').textContent).toContain('13.480.000');

    // Ubah omzet sedang -> proyeksi langsung berubah
    const omzetInput = screen.getByLabelText(/Omzet Skenario Sedang/i);
    fireEvent.change(omzetInput, { target: { value: '100000000' } });
    expect(screen.getByTestId('sim-row-sedang').textContent).toContain('100.000.000');
  });

  it('ClinicalAudit5RmPage mode Admin hanya memanggil ringkasan_audit_klinis_admin dan 0 PHI', async () => {
    renderWithToast(<ClinicalAudit5RmPage role="admin" isMedicalDirector={false} />);

    expect(await screen.findByText(/Ringkasan Audit Klinis/i)).toBeInTheDocument();
    expect(rpcMock).toHaveBeenCalledWith('ringkasan_audit_klinis_admin', { p_months: 6 });
    expect(rpcMock).not.toHaveBeenCalledWith('pilih_audit_acak', expect.anything());

    expect(screen.getAllByText(/87,5/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/2 \/ 5/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/50%/).length).toBeGreaterThanOrEqual(2);

    // Admin tidak boleh melihat nama pasien, No. RM, nama dokter, atau catatan klinis
    expect(screen.queryByText('Nadia Putri')).toBeNull();
    expect(screen.queryByText('RM-2026-101')).toBeNull();
    expect(screen.queryByText('drg. Bima Pratama')).toBeNull();
    expect(screen.queryByText(/Form consent ekstraksi/i)).toBeNull();
  });

  it('ClinicalAudit5RmPage mode Dokter PJ Medis memilih 5 RM dan menyimpan checklist 4 indikator', async () => {
    renderWithToast(<ClinicalAudit5RmPage role="dokter" isMedicalDirector />);

    expect(await screen.findByText(/#1 Nadia Putri/i)).toBeInTheDocument();
    expect(rpcMock).toHaveBeenCalledWith('pilih_audit_acak', expect.anything());
    expect(screen.getByText(/2 \/ 5/)).toBeInTheDocument();
    expect(screen.getByText(/87,5 \/ 100/)).toBeInTheDocument();

    // Klik Tandai Selesai pada item #1 (yang 4 indikatornya sudah true) -> memanggil simpan_hasil_audit_klinis
    fireEvent.click(screen.getByRole('button', { name: /Tandai Selesai/i }));
    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith(
        'simpan_hasil_audit_klinis',
        expect.objectContaining({
          p_audit_id: 'audit-kv4-1',
          p_selesai: true,
        })
      );
    });
  });

  it('ClinicalAudit5RmPage mode Dokter non-PJ menampilkan pesan informasi sopan tanpa memanggil RPC', () => {
    renderWithToast(<ClinicalAudit5RmPage role="dokter" isMedicalDirector={false} />);

    expect(
      screen.getByText(/Audit Acak 5 Rekam Medis Khusus Dokter PJ Medis/i)
    ).toBeInTheDocument();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('formatPesanGagalHapusKunjungan (F4) mengubah error DB mentah menjadi pesan Bahasa Indonesia ramah', () => {
    const ramah1 = formatPesanGagalHapusKunjungan(
      'Tagihan sudah menerima pembayaran dan tidak dapat dihapus'
    );
    expect(ramah1).toContain('Batalkan tagihan melalui Kasir terlebih dahulu');
    expect(ramah1).not.toContain('Gagal hapus kunjungan:');

    const ramah2 = formatPesanGagalHapusKunjungan(
      'Pembayaran lunas tidak boleh dihapus (gunakan koreksi)'
    );
    expect(ramah2).toContain('Batalkan tagihan melalui Kasir terlebih dahulu');

    const umum = formatPesanGagalHapusKunjungan('Koneksi terputus');
    expect(umum).toBe('Gagal hapus kunjungan: Koneksi terputus');
  });
});
