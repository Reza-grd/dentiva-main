import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../services/supabase', () => ({ supabase: {} }));

import { buildReceiptClinicInfo } from '../components/payment/PaymentForm';

describe('PaymentForm info klinik kwitansi (B1-5)', () => {
  it('mengambil nama, alamat, dan telepon dari settings tanpa alamat/cabang statis', () => {
    const info = buildReceiptClinicInfo({
      clinic_name: 'Klinik Gigi Sejahtera',
      clinic_address: 'Jl. Merdeka No. 10, Bandung',
      clinic_phone: '081234567890',
    });

    expect(info).toEqual({
      nama: 'Klinik Gigi Sejahtera',
      alamat: 'Jl. Merdeka No. 10, Bandung',
      phone: '081234567890',
    });
    expect(info).not.toHaveProperty('cabang');
  });

  it('mengembalikan alamat kosong jika clinic_address tidak diisi', () => {
    const info = buildReceiptClinicInfo({ clinic_name: 'Klinik A', clinic_address: '   ' });
    expect(info.alamat).toBe('');
    expect(info.phone).toBe('-');
  });

  it('tidak lagi mengandung string hardcoded Morawa, Cabang PUSAT, atau Dentiva CLINIC', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/payment/PaymentForm.jsx'), 'utf8');
    expect(source).not.toContain('Tg. Morawa');
    expect(source).not.toContain('Cabang PUSAT');
    expect(source).not.toContain('Dentiva CLINIC');
  });
});
