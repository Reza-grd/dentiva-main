import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  KV1_OPEN_SHIFT,
  KV1_PAYMENT_RECEIPTS_TODAY,
  KV1_CLOSED_SHIFT_HISTORY,
  KV1_AR_AGING_ADMIN,
  KV1_AR_AGING_RESEPSIONIS,
} from './fixtures/kv0Kv1Fixtures';

const mockState = vi.hoisted(() => ({
  rpc: vi.fn(),
  shiftsData: [],
  receiptsData: [],
  role: 'resepsionis',
}));

vi.mock('../services/supabase.js', () => ({
  supabase: {
    rpc: (...args) => mockState.rpc(...args),
    from: (table) => {
      if (table === 'cashier_shifts') {
        return {
          select: () => ({
            order: () => ({
              order: () => ({
                limit: async () => ({ data: mockState.shiftsData, error: null }),
              }),
            }),
          }),
        };
      }
      if (table === 'payment_receipts') {
        return {
          select: () => ({
            gte: () => ({
              lte: async () => ({ data: mockState.receiptsData, error: null }),
            }),
          }),
        };
      }
      throw new Error(`Tabel tidak terduga di tes KV1: ${table}`);
    },
  },
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    userProfile: { role: mockState.role, full_name: 'Tari' },
  }),
}));

vi.mock('../contexts/ClinicSettingsContext', () => ({
  useClinicSettings: () => ({
    settings: { clinic_name: 'Klinik Gigi Dentiva' },
  }),
}));

import { cashierShiftService } from '../services/cashierShiftService';
import CashierClosingModal from '../components/payment/CashierClosingModal';
import AccountsReceivableTab, {
  buatTautanPengingatPiutangWa,
} from '../components/financial/AccountsReceivableTab';

describe('KV1 · Tutup Kasir Harian & Piutang (AR Aging)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.role = 'resepsionis';
    mockState.shiftsData = [KV1_OPEN_SHIFT, ...KV1_CLOSED_SHIFT_HISTORY];
    mockState.receiptsData = KV1_PAYMENT_RECEIPTS_TODAY;
    mockState.rpc.mockImplementation(async (fn, ...rest) => {
      const args = [fn, ...rest];
      if (fn === 'buka_kasir') return { data: KV1_OPEN_SHIFT, error: null };
      if (fn === 'tutup_kasir') return { data: { ...KV1_OPEN_SHIFT, status: 'ditutup' }, error: null };
      if (fn === 'koreksi_shift_kasir') return { data: { id: 'shift-kv1-20261220-pagi', status: 'ditutup' }, error: null };
      if (fn === 'klaim_termin_tagihan') {
        const arg = args[1] || {};
        return {
          data: {
            status: Number(arg.p_amount_idr) > 0 ? 'aktif' : 'dihapus',
            payment_id: arg.p_payment_id,
            installment_id: arg.p_installment_id,
            amount_idr: Number(arg.p_amount_idr) || 0,
          },
          error: null,
        };
      }
      if (fn === 'report_ar_aging') {
        return {
          data: mockState.role === 'admin' ? KV1_AR_AGING_ADMIN : KV1_AR_AGING_RESEPSIONIS,
          error: null,
        };
      }
      return { data: null, error: null };
    });
  });

  it('cashierShiftService menghitung pratinjau shift sore murni (F3) dengan saldo cocok', async () => {
    const res = await cashierShiftService.getLiveShiftSummary(
      '2026-12-20',
      300000,
      '2026-12-20T07:15:00Z'
    );
    expect(res.success).toBe(true);
    // Tunai shift sore: 450.000 + 200.000 - 200.000 = 450.000; kas awal 300.000 -> diharapkan 750.000
    expect(res.data.cash_receipts_idr).toBe(450000);
    expect(res.data.expected_cash_idr).toBe(750000);
    expect(res.data.expected_non_tunai_per_metode).toEqual({
      transfer: 0,
      qris: 250000,
      debit: 1500000,
      credit: 600000,
      insurance: 1000000,
    });
    expect(res.data.total_non_tunai_idr).toBe(3350000);
    expect(res.data.total_penerimaan_idr).toBe(3800000);
  });

  it('CashierClosingModal mode Buka Shift memanggil buka_kasir saat belum ada shift aktif', async () => {
    mockState.shiftsData = [...KV1_CLOSED_SHIFT_HISTORY];
    const onShiftChanged = vi.fn();

    render(
      <CashierClosingModal
        isOpen
        onClose={() => {}}
        onShiftChanged={onShiftChanged}
        userRole="resepsionis"
      />
    );

    const inputAwal = await screen.findByLabelText(/Kas Awal/i);
    fireEvent.change(inputAwal, { target: { value: '300000' } });
    fireEvent.click(screen.getByRole('button', { name: /Buka Shift Kasir/i }));

    await waitFor(() => {
      expect(mockState.rpc).toHaveBeenCalledWith(
        'buka_kasir',
        expect.objectContaining({ p_opening_cash_idr: 300000 })
      );
    });
    expect(onShiftChanged).toHaveBeenCalled();
  });

  it('CashierClosingModal mode Tutup Shift menampilkan rincian non-tunai shift sore, menghitung selisih langsung, dan mewajibkan catatan bila selisih != 0', async () => {
    render(<CashierClosingModal isOpen onClose={() => {}} userRole="resepsionis" />);

    expect(await screen.findByText('Tutup Kasir Harian')).toBeInTheDocument();
    // Verifikasi saldo kas awal 300.000, penerimaan tunai 450.000, kas diharapkan 750.000, dan non-tunai shift sore
    expect(screen.getByText(/^Rp\s?300\.000$/)).toBeInTheDocument();
    expect(screen.getByText(/450\.000/)).toBeInTheDocument();
    expect(screen.getByText(/^Rp\s?750\.000$/)).toBeInTheDocument();
    expect(screen.getByText(/^Rp\s?250\.000$/)).toBeInTheDocument();
    expect(screen.getByText(/^Rp\s?1\.500\.000$/)).toBeInTheDocument();
    expect(screen.getByText(/^Rp\s?600\.000$/)).toBeInTheDocument();
    expect(screen.getByText(/^Rp\s?1\.000\.000$/)).toBeInTheDocument();
    expect(screen.getByText(/^Rp\s?3\.800\.000$/)).toBeInTheDocument();

    // Masukkan kas aktual 735.000 -> selisih -15.000 (sesuai panduan Agen D)
    const actualInput = screen.getByLabelText(/Kas Fisik Aktual/i);
    fireEvent.change(actualInput, { target: { value: '735000' } });

    const varianceBox = await screen.findByTestId('cashier-variance-box');
    expect(varianceBox.textContent).toContain('Selisih Kurang');
    expect(varianceBox.textContent).toContain('15.000');

    // Submit tanpa catatan -> ditolak, tidak memanggil tutup_kasir
    fireEvent.submit(actualInput.closest('form'));
    expect(
      await screen.findByText(/Catatan wajib diisi apabila terdapat selisih kas/i)
    ).toBeInTheDocument();
    expect(mockState.rpc).not.toHaveBeenCalledWith('tutup_kasir', expect.anything());

    // Isi catatan lalu submit -> memanggil tutup_kasir
    const notesInput = screen.getByLabelText(/Catatan Tutup Kasir/i);
    fireEvent.change(notesInput, { target: { value: 'Selisih kembalian Rp15.000' } });
    fireEvent.submit(actualInput.closest('form'));

    await waitFor(() => {
      expect(mockState.rpc).toHaveBeenCalledWith('tutup_kasir', {
        p_actual_cash_idr: 735000,
        p_catatan: 'Selisih kembalian Rp15.000',
        p_shift_id: 'shift-kv1-20261220-sore',
      });
    });
  });

  it('AccountsReceivableTab (admin) menampilkan 4 bucket, total piutang 8.000.000 konsisten, collection ratio 88,0%, dan bebas PHI', async () => {
    mockState.role = 'admin';
    render(<AccountsReceivableTab role="admin" initialAsOf="2026-12-20" />);

    expect(await screen.findByText('Umur Piutang (AR Aging)')).toBeInTheDocument();
    expect(screen.getAllByText(/8\.000\.000/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/88,0%/)).toBeInTheDocument();

    // Verifikasi jumlah 4 bucket = total piutang 8.000.000 (2,7 jt + 2,5 jt + 1,2 jt + 1,6 jt)
    expect(screen.getByTestId('ar-bucket-0-30').textContent).toContain('2.700.000');
    expect(screen.getByTestId('ar-bucket-31-60').textContent).toContain('2.500.000');
    expect(screen.getByTestId('ar-bucket-61-90').textContent).toContain('1.200.000');
    expect(screen.getByTestId('ar-bucket->90').textContent).toContain('1.600.000');

    // Admin tidak boleh melihat nama pasien atau tombol WA
    expect(screen.queryByText('Rina Marlina')).toBeNull();
    expect(screen.queryByText('Kirim pengingat WA')).toBeNull();
    expect(screen.getByText(/hanya menyajikan angka agregat/i)).toBeInTheDocument();
  });

  it('AccountsReceivableTab (resepsionis) menampilkan 6 item menunggak dan tautan wa.me tanpa diagnosis', async () => {
    mockState.role = 'resepsionis';
    render(<AccountsReceivableTab role="resepsionis" initialAsOf="2026-12-20" />);

    expect(await screen.findByText('Rina Marlina')).toBeInTheDocument();
    expect(screen.getByText('Budi Santoso')).toBeInTheDocument();
    expect(screen.getByText('Siti Rahayu')).toBeInTheDocument();

    const waLinks = screen.getAllByRole('link', { name: /Kirim pengingat WA/i });
    expect(waLinks).toHaveLength(6);
    expect(waLinks[0].getAttribute('href')).toMatch(/^https:\/\/wa\.me\/6281234567890\?text=/);

    const decoded = decodeURIComponent(waLinks[0].getAttribute('href'));
    expect(decoded).toContain('Klinik Gigi Dentiva');
    expect(decoded).toContain('1.600.000');
    expect(decoded.toLowerCase()).not.toContain('diagnosis');
    expect(decoded.toLowerCase()).not.toContain('pulpitis');

    // Helper direct test
    const url = buatTautanPengingatPiutangWa(KV1_AR_AGING_RESEPSIONIS.daftar_piutang[1], 'Klinik Uji');
    expect(url).toMatch(/^https:\/\/wa\.me\/6281298765432\?text=/);
  });

  it('cashierShiftService.klaimTerminTagihan (F2) meneruskan klaim aktif dan penghapusan klaim (amount=0)', async () => {
    const aktif = await cashierShiftService.klaimTerminTagihan({
      paymentId: 'pay-f2-1',
      installmentId: 'inst-f2-1',
      amountIdr: 1500000,
    });
    expect(aktif.success).toBe(true);
    expect(aktif.data.status).toBe('aktif');
    expect(mockState.rpc).toHaveBeenCalledWith('klaim_termin_tagihan', {
      p_payment_id: 'pay-f2-1',
      p_installment_id: 'inst-f2-1',
      p_amount_idr: 1500000,
    });

    const hapus = await cashierShiftService.klaimTerminTagihan({
      paymentId: 'pay-f2-1',
      installmentId: 'inst-f2-1',
      amountIdr: 0,
    });
    expect(hapus.success).toBe(true);
    expect(hapus.data.status).toBe('dihapus');
    expect(mockState.rpc).toHaveBeenCalledWith('klaim_termin_tagihan', {
      p_payment_id: 'pay-f2-1',
      p_installment_id: 'inst-f2-1',
      p_amount_idr: 0,
    });
  });
});
