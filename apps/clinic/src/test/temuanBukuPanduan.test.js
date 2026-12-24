import { describe, it, expect } from 'vitest';
import { namaAksiRinci, saringanModul } from '../utils/logAudit';
import { sidikKunjungan, tandaVitalHariIni, tanpaKerangkaKosong } from '../utils/pemeriksaanHelper';

describe('Temuan buku panduan 24 Des 2026', () => {
  it('Cari modul di Audit Log cocok dengan nama Indonesia dan kode, tanpa meloloskan karakter filter', () => {
    expect(saringanModul('pembayaran')).toContain('module.ilike."PAYMENTS"');
    expect(saringanModul('payments')).toBe('module.ilike."%payments%"');
    expect(saringanModul('  ')).toBe('');
    expect(saringanModul('x"),id.eq.(1')).toBe('module.ilike."%xideq1%"');
  });
  it('aksi yang belum punya nama tetap terbaca', () => {
    expect(namaAksiRinci('UPDATE')).toBe('Diubah');
    expect(namaAksiRinci('LOCK_VISIT')).toBe('lock visit');
  });
  it('batas hari tanda vital memakai WIB', () => {
    expect(tandaVitalHariIni({ diukur_pada: '2026-12-23T17:30:00Z' }, '2026-12-24')).toBe(true);
    expect(tandaVitalHariIni({ diukur_pada: '2026-12-23T16:30:00Z' }, '2026-12-24')).toBe(false);
    expect(tandaVitalHariIni(undefined, '2026-12-24')).toBe(false);
  });
  it('baris kerangka templat yang belum dilengkapi tidak ikut tersimpan; kunjungan lama tidak disentuh', () => {
    const isi = { keluhan: 'Keluhan utama: ngilu\nSejak: …', pemeriksaan_fisik: 'Gigi: …\nPerkusi: ...', terapi: 'Scaling… lanjut minggu depan\nKontrol: …' };
    expect(tanpaKerangkaKosong({ ...isi, _isNew: true })).toMatchObject({ keluhan: 'Keluhan utama: ngilu', pemeriksaan_fisik: '', terapi: 'Scaling… lanjut minggu depan' });
    // Baris yang menyatu tetapi sudah berisi tulisan dokter tidak boleh terbuang.
    expect(tanpaKerangkaKosong({ terapi: 'Area: rahang bawahKontrol: …', _isNew: true }).terapi).toBe('Area: rahang bawahKontrol: …');
    const lama = { ...isi, id: 'x' }; lama._sidik = sidikKunjungan(lama);
    expect(tanpaKerangkaKosong(lama)).toBe(lama);
  });
});
