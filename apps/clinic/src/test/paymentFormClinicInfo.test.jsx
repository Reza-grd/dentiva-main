import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../services/supabase', () => ({ supabase: {} }));

import { buildReceiptClinicInfo } from '../components/payment/PaymentForm';
import { buildReferralClinicInfo } from '../components/medical-record/ReferralLetterModal';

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

describe('ReferralLetterModal info klinik surat rujukan', () => {
  it('mengambil nama, alamat, telepon, dan kota dari settings tanpa data statis palsu', () => {
    const info = buildReferralClinicInfo({
      clinic_name: 'Klinik Gigi Nusantara',
      clinic_address: 'Jl. Sudirman No. 45, Jakarta',
      clinic_phone: '021-5551234',
      clinic_city: 'Jakarta',
    });

    expect(info).toEqual({
      nama: 'Klinik Gigi Nusantara',
      alamat: 'Jl. Sudirman No. 45, Jakarta',
      phone: '021-5551234',
      kota: 'Jakarta',
    });
  });

  it('mengembalikan string kosong untuk alamat, telepon, dan kota bila tidak diisi', () => {
    const info = buildReferralClinicInfo({ clinic_name: '   ' });
    expect(info).toEqual({
      nama: 'Dentiva Dental Clinic',
      alamat: '',
      phone: '',
      kota: '',
    });
  });

  it('tidak lagi mengandung hardcode Tg. Morawa, alamat palsu, atau nomor telepon statis', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/medical-record/ReferralLetterModal.jsx'),
      'utf8'
    );
    expect(source).not.toContain('Tg. Morawa');
    expect(source).not.toContain('Jl. Raya Tg. Morawa');
    expect(source).not.toContain('(061) 1234567');
    expect(source).not.toContain('www.Dentiva.com');
  });
});
