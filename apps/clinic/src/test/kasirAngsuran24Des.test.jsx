/** F46 (tindakan ganda dari dokter) & F47 (angsuran kedua) di Form Pembayaran. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

const m = vi.hoisted(() => ({ visit: vi.fn(), bayar: vi.fn(), simpan: vi.fn() }));
vi.mock('../services/visitService', () => ({ visitService: { getVisitById: m.visit } }));
vi.mock('../services/treatmentService', () => ({ treatmentService: { getAllTreatments: async () => ({ success: true, data: [] }) } }));
vi.mock('../services/paymentService', () => ({ paymentService: { getPaymentByVisitId: m.bayar, saveVisitPayment: m.simpan } }));
vi.mock('../services/supabase', () => {
  const c = { select: () => c, eq: () => c, order: async () => ({ data: [], error: null }), then: (ok) => ok({ data: [], error: null }) };
  return { supabase: { from: () => c, functions: { invoke: async () => ({ data: { results: [] } }) } } };
});
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ userProfile: { id: 'k', role: 'resepsionis', full_name: 'Kasir' } }) }));
vi.mock('../contexts/PermissionsContext', () => ({ usePermission: () => ({ hasFeature: () => false }) }));
vi.mock('../contexts/ClinicSettingsContext', () => ({ useClinicSettings: () => ({ settings: {} }) }));
vi.mock('../components/common/ToastNotification', () => {
  const t = { warning: vi.fn(), success: vi.fn(), error: vi.fn(), info: vi.fn() };
  return { useToast: () => t };
});
vi.mock('../components/treatment-plan/CashierInstallmentPanel', () => ({ default: () => null }));
vi.mock('../services/treatmentPlanCaseService', () => ({ treatmentPlanCaseService: {} }));
vi.mock('../services/cashierShiftService', () => ({ cashierShiftService: {} }));
import PaymentForm, { cariDuplikatBaruKasir, uangSudahDibayar } from '../components/payment/PaymentForm';

const baris = (id, harga = 200000) => ({ id, treatment: { id: 't-gt', nama_treatment: 'Gigi Tiruan' }, tooth_number: null, quantity: 1, harga_satuan: harga, subtotal: harga });
const buka = async (treatments, payment) => {
  m.visit.mockResolvedValue({ success: true, data: { id: 'v1', patient_id: 'p1', status: 'completed', tanggal_kunjungan: '2026-12-24', patient: { no_rm: 'RM-1', nama_lengkap: 'UJI' }, dokter: {}, treatments } });
  m.bayar.mockResolvedValue({ success: true, data: payment });
  render(<MemoryRouter initialEntries={['/b/v1']}><Routes><Route path="/b/:visitId" element={<PaymentForm />} /></Routes></MemoryRouter>);
  await screen.findByText('Form Pembayaran');
};
const simpan = () => fireEvent.click(screen.getByRole('button', { name: /Simpan Pembayaran/i }));
const status = (v) => fireEvent.change(screen.getByDisplayValue(/Bayar Sebagian|Lunas/), { target: { value: v } });
const terima = (v) => fireEvent.change(screen.getByLabelText(/Uang Diterima/), { target: { value: v } });
const SEBAGIAN = { id: 'pay1', status_pembayaran: 'partial', jumlah_bayar: 1000000, total_bayar: 3000000, metode_pembayaran: 'cash', biaya_tambahan: 0, diskon: 0 };

describe('Kasir: angsuran & tindakan ganda', () => {
  beforeEach(() => { vi.clearAllMocks(); m.simpan.mockResolvedValue({ success: true, data: { id: 'pay1' } }); });

  it('F46: dua tindakan sama yang dicatat dokter bisa ditagih; ganda buatan kasir tetap ditolak', async () => {
    await buka([baris('a'), baris('b')], null);
    simpan();
    await waitFor(() => expect(m.simpan).toHaveBeenCalledTimes(1));
    expect(m.simpan.mock.calls[0][3].jumlah_bayar).toBe(400000);
    expect(cariDuplikatBaruKasir([{ id: 'a', treatment_id: 't' }, { id: 'b', treatment_id: 't' }])).toBeNull();
    expect(cariDuplikatBaruKasir([{ id: 'a', treatment_id: 't' }, { treatment_id: 't' }])).not.toBeNull();
    expect(cariDuplikatBaruKasir([{ treatment_id: 't', tooth_number: 11 }, { treatment_id: 't', tooth_number: 12 }])).toBeNull();
  });

  it('F47: angsuran kedua ditambahkan ke yang sudah dibayar', async () => {
    await buka([baris('a', 3000000)], SEBAGIAN);
    expect(screen.getByText('Sudah dibayar:').parentElement.textContent).toMatch(/1\.000\.000/);
    expect(screen.getByText('Sisa tagihan:').parentElement.textContent).toMatch(/2\.000\.000/);
    expect(screen.getByLabelText(/Uang Diterima Sekarang/).value).toBe('');
    terima('500000');
    simpan();
    await waitFor(() => expect(m.simpan).toHaveBeenCalledTimes(1));
    expect(m.simpan.mock.calls[0][3]).toMatchObject({ jumlah_bayar: 1500000, status_pembayaran: 'partial' });
  });

  it('F47: pelunasan tanpa mengisi angka = sisa tagihan; kembalian dihitung dari sisa', async () => {
    await buka([baris('a', 3000000)], SEBAGIAN);
    status('paid');
    terima('2100000');
    expect(screen.getByText(/Kembalian/).textContent).toMatch(/100\.000/);
    terima('');
    simpan();
    await waitFor(() => expect(m.simpan).toHaveBeenCalledTimes(1));
    expect(m.simpan.mock.calls[0][3]).toMatchObject({ jumlah_bayar: 3000000, status_pembayaran: 'paid' });
  });

  it('F47: lunas tapi uang kurang, atau sebagian tapi sudah cukup → ditolak dengan arahan', async () => {
    await buka([baris('a', 3000000)], SEBAGIAN);
    terima('2000000');
    simpan();
    expect(await screen.findByText(/Ubah status menjadi Lunas/)).toBeInTheDocument();
    status('paid'); terima('500000');
    simpan();
    expect(await screen.findByText(/Belum cukup untuk melunasi/)).toBeInTheDocument();
    status('pending'); simpan();
    expect(await screen.findByText(/Pilih Bayar Sebagian atau Lunas/)).toBeInTheDocument();
    expect(m.simpan).not.toHaveBeenCalled();
    expect(uangSudahDibayar({ status_pembayaran: 'paid', jumlah_bayar: 5 })).toBe(0);
  });
});
