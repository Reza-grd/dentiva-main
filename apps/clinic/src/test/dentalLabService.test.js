import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockRpc } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
}));

vi.mock('../services/supabase.js', () => ({
  supabase: {
    rpc: mockRpc,
    from: vi.fn(),
  },
}));

import {
  TRANSISI_STATUS,
  getAllowedTransitions,
  requiresStatusNote,
  isKritis,
  isTerlambat,
  isValidLabPhone,
  dentalLabService,
} from '../services/dentalLabService.js';

describe('B4-1 · dentalLabService (transisi, helper, RPC)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('TRANSISI_STATUS mematuhi kontrak K4 secara persis', () => {
    expect(TRANSISI_STATUS.draft).toEqual(['dikirim', 'batal']);
    expect(TRANSISI_STATUS.dikirim).toEqual(['dikerjakan', 'try_in', 'diterima', 'batal']);
    expect(TRANSISI_STATUS.dikerjakan).toEqual(['try_in', 'diterima', 'batal']);
    expect(TRANSISI_STATUS.try_in).toEqual(['revisi', 'diterima', 'terpasang']);
    expect(TRANSISI_STATUS.revisi).toEqual(['dikirim', 'dikerjakan', 'try_in', 'diterima', 'batal']);
    expect(TRANSISI_STATUS.diterima).toEqual(['try_in', 'revisi', 'terpasang']);
    expect(TRANSISI_STATUS.terpasang).toEqual([]);
    expect(TRANSISI_STATUS.batal).toEqual([]);
  });

  it('resepsionis tidak mendapatkan opsi terpasang; revisi & batal wajib catatan', () => {
    expect(getAllowedTransitions('diterima', 'dokter')).toContain('terpasang');
    expect(getAllowedTransitions('diterima', 'resepsionis')).not.toContain('terpasang');
    expect(requiresStatusNote('revisi')).toBe(true);
    expect(requiresStatusNote('batal')).toBe(true);
    expect(requiresStatusNote('dikirim')).toBe(false);
  });

  it('isKritis & isTerlambat mendeteksi order terlambat atau siap < 2 hari sebelum kontrol', () => {
    // Terlambat
    expect(
      isKritis({ status: 'dikirim', estimated_ready_date: '2026-11-20' }, '2026-12-10', '2026-11-29')
    ).toBe(true);
    expect(
      isTerlambat({ status: 'dikirim', estimated_ready_date: '2026-11-20' }, '2026-11-29')
    ).toBe(true);

    // Siap 1 hari sebelum kontrol → kritis
    expect(
      isKritis({ status: 'dikerjakan', estimated_ready_date: '2026-12-04' }, '2026-12-05', '2026-11-29')
    ).toBe(true);

    // Siap 3 hari sebelum kontrol & belum terlambat → tidak kritis
    expect(
      isKritis({ status: 'dikerjakan', estimated_ready_date: '2026-12-02' }, '2026-12-05', '2026-11-29')
    ).toBe(false);

    // Sudah diterima → tidak kritis
    expect(
      isKritis({ status: 'diterima', estimated_ready_date: '2026-11-20' }, '2026-11-21', '2026-11-29')
    ).toBe(false);
  });

  it('isValidLabPhone memvalidasi sesuai pola server', () => {
    expect(isValidLabPhone('+62 812-3456-7890')).toBe(true);
    expect(isValidLabPhone('08123456789')).toBe(true);
    expect(isValidLabPhone('')).toBe(true);
    expect(isValidLabPhone('123')).toBe(false);
    expect(isValidLabPhone('abc-123456')).toBe(false);
  });

  it('ubahStatusOrder memanggil RPC ubah_status_order_lab dengan parameter tepat', async () => {
    mockRpc.mockResolvedValue({ data: { id: 'o-1', status: 'revisi' }, error: null });
    const res = await dentalLabService.ubahStatusOrder({
      orderId: 'o-1',
      status: 'revisi',
      catatan: 'Warna terlalu gelap, minta A2',
    });
    expect(mockRpc).toHaveBeenCalledWith('ubah_status_order_lab', {
      p_order_id: 'o-1',
      p_status: 'revisi',
      p_catatan: 'Warna terlalu gelap, minta A2',
    });
    expect(res.success).toBe(true);
  });
});
