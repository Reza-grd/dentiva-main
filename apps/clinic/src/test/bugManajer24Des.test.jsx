import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

/** Temuan cek layar Manajer 24 Des 2026: tautan ?tab=, alamat tidak dikenal, pesan galat di dalam jendela. */
const m = vi.hoisted(() => ({
  profil: { id: 'u1', role: 'admin', clinic_id: 'k', full_name: 'Manajer' },
  settings: { clinic_name: 'Klinik Uji' },
}));
vi.mock('../services/supabase', () => {
  const p = new Proxy({}, { get: (_, k) => (k === 'then' ? (ok) => Promise.resolve({ data: [], error: null, count: 0 }).then(ok) : () => p) });
  return { supabase: { from: () => p, rpc: async () => ({ data: null, error: null }), auth: {}, functions: { invoke: vi.fn() } } };
});
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' }, userProfile: m.profil }) }));
vi.mock('../contexts/ClinicSettingsContext', () => ({
  useClinicSettings: () => ({ settings: m.settings, updateSettings: vi.fn() }),
  useClinicSettingsOptional: () => ({ settings: m.settings }),
}));
vi.mock('../components/common/ToastNotification', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }) }));
vi.mock('../components/settings/SopRecallSettings', () => ({ default: () => <div>Isi SOP Recall</div> }));
vi.mock('../services/userManagementService', () => ({ userManagementService: { listUsers: async () => ({ success: true, data: [] }) } }));
vi.mock('../services/treatmentService', () => ({ treatmentService: { getAllTreatments: async () => ({ success: true, data: [{ id: 't1', nama_treatment: 'Scaling' }] }) } }));

import { deskripsiLogAudit } from '../utils/deskripsiLogAudit';
import { namaAksi, namaModul, ringkasPerubahan } from '../utils/logAudit';
import { payrollService } from '../services/payrollService';
import SettingsPage from '../components/settings/SettingsPage';
import AdminDashboard from '../components/dashboard/AdminDashboard';
import StaffCompensationSettings from '../components/payroll/StaffCompensationSettings';

beforeEach(() => { vi.restoreAllMocks(); });

describe('Cek layar Manajer', () => {
  it('Log Audit tidak menampilkan kode mentah atau id pengguna', () => {
    expect(deskripsiLogAudit({ module: 'FINANCE', action: 'CASHIER_SHIFT_CORRECTED', previous_value: { variance_idr: -5000 }, new_value: { variance_idr: 0 } }))
      .toBe('Hitungan kas shift dikoreksi: selisih -Rp 5.000 → Rp 0');
    expect([namaModul('FINANCE'), namaAksi('CASHIER_SHIFT_CORRECTED'), namaModul('REPORTS'), namaAksi('EXPORT')]).toEqual(['Keuangan', 'Kejadian', 'Laporan', 'Diekspor']);
    expect(ringkasPerubahan({ previous_value: null, new_value: { perlu: false, wajib: false, diubah_oleh: '73651f24', treatment_id: 't' } })).toBe('perlu tidak; wajib tidak');
  });

  it('tautan ?tab=sop-recall membuka SOP Recall, dan pilihan tab sesudahnya tidak terlempar', async () => {
    const ui = () => <MemoryRouter initialEntries={['/admin/pengaturan?tab=sop-recall']}><SettingsPage /></MemoryRouter>;
    const { rerender } = render(ui());
    expect(await screen.findByText('Isi SOP Recall')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Profil Klinik' }));
    expect(screen.queryByText('Isi SOP Recall')).toBeNull();
    m.profil = { ...m.profil }; // profil dimuat ulang (mis. token diperbarui)
    rerender(ui());
    expect(screen.queryByText('Isi SOP Recall')).toBeNull();
  });

  it('alamat yang tidak ada di dalam /admin berkata "Halaman tidak ditemukan", bukan kosong', async () => {
    render(<MemoryRouter initialEntries={['/admin/tidak-ada']}><Routes><Route path="/admin/*" element={<AdminDashboard />} /></Routes></MemoryRouter>);
    expect(await screen.findByText('Halaman tidak ditemukan')).toBeInTheDocument();
  });

  it('F27: override tindakan ganda dijelaskan di dalam jendelanya', async () => {
    vi.spyOn(payrollService, 'listProfiles').mockResolvedValue({ success: true, data: [{ id: 'p1', display_name: 'drg. Uji', staff_category: 'dokter', compensation_scheme: 'fee_plus_gaji', default_fee_type: 'persen_net', default_fee_value: 40, is_active: true }] });
    vi.spyOn(payrollService, 'listFeeRules').mockResolvedValue({ success: true, data: [] });
    vi.spyOn(payrollService, 'createFeeRule').mockResolvedValue({ success: false, error: 'duplicate key value violates unique constraint "staff_treatment_fee_rules_clinic_id_staff_profile_id_treatm_key"' });
    render(<MemoryRouter><StaffCompensationSettings /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Override/ }));
    fireEvent.change(await screen.findByLabelText(/Pilih Tindakan/), { target: { value: 't1' } });
    fireEvent.change(screen.getByLabelText(/Persentase/), { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: /Tambah Override/ }));
    expect(await screen.findByText(/Tindakan ini sudah punya aturan fee/)).toBeInTheDocument();
    expect(screen.queryByText(/duplicate key/)).toBeNull();
  });
});
