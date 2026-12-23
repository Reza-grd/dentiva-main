/** Bug berat dari simulasi klinik ramai 24 Des 2026: F31 (alergi), F32/F33 (kunjungan), F34 (riwayat penyakit). */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cekAlergiObat, samakanEjaan } from '../utils/alergiObat';
import {
  cariKunjunganAktif, cariKunjunganKerja, pilihKunjunganDisimpan, sidikKunjungan, buangTindakanLama, nomorGigiValid,
} from '../utils/pemeriksaanHelper';

const db = vi.hoisted(() => ({ tabel: {}, upsert: vi.fn() }));
vi.mock('../services/supabase', () => ({
  supabase: {
    from: (nama) => {
      const c = {
        select: () => c, eq: () => c, is: () => c, order: () => c,
        maybeSingle: async () => ({ data: nama === 'visits' ? null : db.tabel[nama] ?? null, error: null }),
        single: async () => ({ data: db.tabel[nama] ?? {}, error: null }),
        upsert: (baris) => { db.upsert(nama, baris); return c; },
        then: (ok) => ok({ data: [], error: null }),
      };
      return c;
    },
    rpc: async () => ({ data: null, error: null }),
    auth: { getUser: async () => ({ data: { user: { id: 'd1' } } }) },
  },
}));
vi.mock('../services/encryptionService', () => ({
  encryptionService: { decryptBatch: async (a) => a, encryptBatch: async (a) => a, decrypt: async (a) => a, encrypt: async (a) => a },
}));
import { patientService } from '../services/patientService';

const PENYAKIT = ['hipertensi', 'jantung', 'asma', 'diabetes', 'alergi', 'stroke', 'ginjal', 'hepatitis', 'tuberkulosis', 'hiv', 'thalassemia',
  'hemofilia', 'osteoporosis', 'tiroid', 'epilepsi', 'kanker', 'asam_urat', 'reumatik', 'glaukoma', 'covid19'];

describe('F34 · riwayat penyakit tidak hilang saat dibuka lalu disimpan lagi', () => {
  beforeEach(() => { db.upsert.mockClear(); });
  it('ke-20 penyakit tetap tercatat setelah muat → simpan', async () => {
    db.tabel = {
      patients: { id: 'p1', nama_lengkap: 'UJI', no_wa: '', alamat: '' },
      medical_history: { patient_id: 'p1', ...Object.fromEntries(PENYAKIT.map((k) => [k, true])), alergi_detail: 'Udang', konsumsi_obat: 'Amlodipin', riwayat_lain: '' },
    };
    const r = await patientService.getPatientWithDetails('p1');
    expect(r.success).toBe(true);
    PENYAKIT.forEach((k) => expect(r.data.medicalHistory[k], k).toBe(true));
    await patientService.saveMedicalHistory('p1', r.data.medicalHistory);
    const [, baris] = db.upsert.mock.calls[0];
    PENYAKIT.forEach((k) => expect(baris[k], k).toBe(true));
  });
});

describe('F31 · alergi obat per golongan', () => {
  it('ejaan Inggris dan Indonesia disamakan', () => {
    expect(samakanEjaan('Amoxicillin')).toBe(samakanEjaan('Amoksisilin'));
    expect(samakanEjaan('Erythromycin')).toBe(samakanEjaan('Eritromisin'));
    expect(samakanEjaan('Metronidazole')).toBe(samakanEjaan('Metronidazol'));
    expect(samakanEjaan('Doxycycline')).toBe(samakanEjaan('Doksisiklin'));
  });
  it.each([
    ['Penisilin', 'Amoxicillin 500 mg'], ['alergi pinicillin', 'Amoksisilin 500 mg'], ['Amoxilin (gatal)', 'Ampicillin'],
    ['aspirin', 'Asam Mefenamat 500 mg'], ['Ibuprofen', 'Natrium Diklofenak 50 mg'], ['obat sulfa', 'Cotrimoxazole'],
    ['Lidocaine', 'Articaine 4%'], ['Chlorhexidine', 'Klorheksidin 0,2%'], ['clindamycin', 'Klindamisin 300 mg'],
    ['Paracetamol', 'Parasetamol 500 mg'], ['penisilin, ', 'Augmentin'], ['Loratadine', 'Loratadin 10 mg'],
  ])('%s → %s: peringatan tinggi', (alergi, obat) => {
    expect(cekAlergiObat(alergi, obat)?.tingkat).toBe('tinggi');
  });
  it.each([['Penisilin', 'Cefadroxil 500 mg'], ['antibiotik', 'Metronidazol 500 mg'], ['obat nyeri', 'Ibuprofen 400 mg']])(
    '%s → %s: peringatan waspada', (alergi, obat) => expect(cekAlergiObat(alergi, obat)?.tingkat).toBe('waspada'));
  it.each([
    ['Penisilin', 'Parasetamol 500 mg'], ['tidak ada', 'Amoxicillin 500 mg'], ['-', 'Amoxicillin'], ['', 'Amoxicillin'], [null, 'Amoxicillin'],
    ['udang, debu, ', 'Asam Mefenamat 500 mg'], ['sulfa', 'Ferro sulfat'], ['aspirin', 'Amoksisilin 500 mg'], ['alergi obat', 'Obat kumur'],
    ['makanan laut', 'Klorheksidin 0,2%'],
  ])('%s → %s: tanpa peringatan', (alergi, obat) => expect(cekAlergiObat(alergi, obat)).toBeNull());
});

describe('F32/F33 · hanya kunjungan yang dikerjakan yang disimpan dan selesai', () => {
  const HARI = '2026-12-24';
  const muat = (v) => { const x = { keluhan: 'a', diagnosa: 'b', terapi: 'c', daftar_diagnosa: [], prescriptions: [], ...v }; return { ...x, _sidik: sidikKunjungan(x) }; };
  const depan = muat({ id: 'depan', tanggal_kunjungan: '2026-12-28', status: 'scheduled' });
  const hariIni = muat({ id: 'kini', tanggal_kunjungan: HARI, status: 'scheduled' });
  const lampau = muat({ id: 'lampau', tanggal_kunjungan: '2026-12-10', status: 'completed' });
  const takDatang = muat({ id: 'takdatang', tanggal_kunjungan: '2026-12-15', status: 'scheduled' });
  const semua = [depan, hariIni, takDatang, lampau];

  it('jadwal mendatang, kunjungan lampau, dan pasien yang tidak datang tidak ikut disimpan', () => {
    const r = pilihKunjunganDisimpan(semua, HARI);
    expect(r).toEqual([{ kunjungan: hariIni, selesaikan: true }]);
    expect(cariKunjunganKerja(semua, { hariIni: HARI }).id).toBe('kini');
  });
  it('kunjungan lama yang diubah ikut disimpan; jadwal mendatang yang diubah tidak pernah menjadi selesai', () => {
    const r = pilihKunjunganDisimpan([{ ...depan, keluhan: 'kontrol' }, { ...lampau, terapi: 'c2' }, { ...takDatang, diagnosa: 'x' }], HARI);
    expect(r.map((x) => [x.kunjungan.id, x.selesaikan])).toEqual([['depan', false], ['lampau', true], ['takdatang', true]]);
  });
  it('kunjungan batal hari ini bukan kunjungan aktif; tanpa kunjungan hari ini dipakai yang terbaru yang sudah lewat', () => {
    const batal = muat({ id: 'batal', tanggal_kunjungan: HARI, status: 'cancelled' });
    expect(cariKunjunganAktif([batal], HARI)).toBeNull();
    expect(pilihKunjunganDisimpan([batal], HARI)).toEqual([]);
    expect(cariKunjunganKerja([depan, batal, lampau, takDatang], { hariIni: HARI }).id).toBe('takdatang');
    expect(cariKunjunganKerja([depan], { hariIni: HARI })).toBeNull();
  });
  it('draf baru dipilih lebih dulu, kecuali saat hanya kunjungan tersimpan yang diminta', () => {
    const baru = { id: 1, _isNew: true, tanggal_kunjungan: HARI };
    expect(cariKunjunganKerja([...semua, baru], { hariIni: HARI })).toBe(baru);
    expect(cariKunjunganKerja([...semua, baru], { hariIni: HARI, hanyaTersimpan: true }).id).toBe('kini');
  });
  it('tindakan kunjungan lama dibuang dan totalnya dihitung ulang', () => {
    const r = buangTindakanLama({ treatment_list: [{ id: 'a', cost: 350000, _lama: true }, { id: 'b', cost: 200000 }], total_treatment_cost: 550000 });
    expect(r).toEqual({ treatment_list: [{ id: 'b', cost: 200000 }], total_treatment_cost: 200000 });
    const tetap = { treatment_list: [{ id: 'b', cost: 1 }] };
    expect(buangTindakanLama(tetap)).toBe(tetap);
  });
  it('nomor gigi FDI', () => {
    ['', null, '11', 48, '75'].forEach((n) => expect(nomorGigiValid(n)).toBe(true));
    ['19', '49', '56', '1', '99', '05'].forEach((n) => expect(nomorGigiValid(n)).toBe(false));
  });
});
