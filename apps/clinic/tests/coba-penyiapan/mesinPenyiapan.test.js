// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { klinikKosong } from './dataKlinik.mjs';
import { jawabRpc, stafBaru } from './mesinPenyiapan.mjs';
import { isiBagian, lengkapiJawaban } from '../../src/utils/penyiapanKlinik';

/* Kontrak docs/penyiapan-klinik.md, diuji pada tiruannya. Daftar yang sama dipakai saat fungsi server dibuat. */
let db; let manajer; let no = 0;
const kirim = (b, isi, kunci = `k${no += 1}`) => jawabRpc(db, `penyiapan_klinik_${b}`, { p_isi: isi, p_kunci: kunci }, manajer);
const J = (isi) => lengkapiJawaban({ alamat: 'Jl. Contoh 1', ukuran: 'kecil', pasien: 10, biaya: { listrik: { pakai: true, nominal: 1000000 }, air: { pakai: true, nominal: null } }, ...isi });
beforeEach(() => { db = klinikKosong(); manajer = db.users[0]; });

describe('Mesin penyiapan (kontrak)', () => {
  it('status: hanya manajer yang boleh, dan klinik yang berisi tidak dianggap kosong', () => {
    expect(jawabRpc(db, 'penyiapan_klinik_status', {}, manajer)).toMatchObject({ boleh: true, kosong: true, status: 'belum' });
    expect(jawabRpc(db, 'penyiapan_klinik_status', {}, { role: 'dokter' })).toEqual({ boleh: false });
    expect(() => jawabRpc(db, 'penyiapan_klinik_stok', { p_isi: {} }, { role: 'resepsionis' })).toThrow(/manajer/);
    db.treatments.push({ id: 't', kode_treatment: 'A', nama_treatment: 'Tindakan klinik' });
    expect(jawabRpc(db, 'penyiapan_klinik_status', {}, manajer).kosong).toBe(false);
  });
  it('kunci yang sama tidak menulis dua kali', () => {
    const isi = isiBagian('layanan', J());
    const a = kirim('layanan', isi, 'sama'); const n = db.treatments.length;
    expect(kirim('layanan', isi, 'sama')).toEqual(a); expect(db.treatments).toHaveLength(n);
    kirim('layanan', isi, 'lain'); expect(db.treatments).toHaveLength(n);
  });
  it('tidak menimpa isian klinik, tetapi memperbarui isiannya sendiri', () => {
    db.clinic_settings.find((s) => s.key === 'clinic_address').value = 'Alamat asli';
    const isi = isiBagian('layanan', J()); kirim('layanan', isi);
    const [ubahan, bawaan] = db.treatments; ubahan.harga_dasar = 1; // diubah manajer di Master Treatment
    kirim('layanan', { ...isi, tindakan: isi.tindakan.map((t) => ({ ...t, harga_dasar: 77000 })) });
    expect(ubahan.harga_dasar).toBe(1); expect(bawaan.harga_dasar).toBe(77000);
    expect(kirim('profil', isiBagian('profil', J())).dibiarkan.alamat).toBe(1);
    expect(db.clinic_settings.find((s) => s.key === 'clinic_address').value).toBe('Alamat asli');
  });
  it('gagal di tengah membatalkan seluruh bagian', () => {
    const isi = isiBagian('layanan', J()); isi.tindakan[3].harga_dasar = null;
    expect(() => kirim('layanan', isi)).toThrow(/belum ada harganya/); expect(db.treatments).toHaveLength(0);
  });
  it('biaya kosong tidak dibuat sebagai Rp 0, dan pembagi bulanan ikut perkiraan pasien', () => {
    const r = kirim('keuangan', isiBagian('keuangan', J()));
    expect(db.overhead_costs.map((o) => o.nama_biaya)).toEqual(['Listrik']); expect(r.belum_diisi.biaya).toBe(1);
    expect(db.overhead_monthly_target[0]).toMatchObject({ total_overhead_bulanan: 1000000, total_bobot_estimasi: 520 });
  });
  it('stok awal tercatat sebagai opname, bukan pembelian; yang belum dihitung tidak dicatat', () => {
    const isi = isiBagian('stok', J()); isi.bahan[0].stok_awal = 12;
    const r = kirim('stok', isi);
    expect(db.stok_opname).toHaveLength(1); expect(db.stok_opname[0]).toMatchObject({ stok_sistem: 0, stok_fisik: 12 });
    expect(db.master_bahan.filter((m) => !m.stok_belum_dihitung)).toHaveLength(1);
    expect(db.material_purchases).toHaveLength(0); expect(r.belum_diisi.stok).toBe(isi.bahan.length - 1);
  });
  it('takaran menempel ke tindakan yang resepnya kosong saja', () => {
    kirim('layanan', isiBagian('layanan', J())); const t = db.treatments.find((x) => x.kode_treatment === 'RST-001');
    db.treatment_materials.push({ id: 'punya-klinik', treatment_id: t.id, material_id: 'x', qty_rata2: 9 });
    kirim('stok', isiBagian('stok', J()));
    expect(db.treatment_materials.filter((m) => m.treatment_id === t.id)).toHaveLength(1);
    expect(db.treatment_materials.length).toBeGreaterThan(10);
  });
  it('jadwal dan gaji bawaan menempel saat dokter ditambahkan', () => {
    kirim('profil', isiBagian('profil', J()));
    kirim('keuangan', isiBagian('keuangan', J({ gaji: { dokter: { skema: 'persen', persen: 40, potong: true, gaji: null } } })));
    const d = { id: 'd1', role: 'dokter', full_name: 'drg. Uji' }; db.users.push(d); stafBaru(db, d);
    expect(db.doctor_schedules).toHaveLength(6);
    expect(db.staff_compensation_profiles[0]).toMatchObject({ user_id: 'd1', compensation_scheme: 'fee_saja', default_fee_value: 40 });
  });
  it('gaji yang belum lengkap tidak menjadi profil gaji Rp 0', () => {
    kirim('keuangan', isiBagian('keuangan', J({ gaji: { dokter: { skema: 'tetap', gaji: null } } })));
    const d = { id: 'd1', role: 'dokter', full_name: 'drg. Uji' }; stafBaru(db, d); expect(db.staff_compensation_profiles).toHaveLength(0);
  });
  it('tarif tersimpan: kontrol ulang dan templat yang perlu ditinjau ikut terpasang, sekali saja', () => {
    kirim('layanan', isiBagian('layanan', J())); const n = db.soap_templates.length;
    expect(db.recall_sop.length).toBeGreaterThan(3); expect(n).toBeGreaterThan(3);
    expect([...db.soap_templates, ...db.treatment_education_templates].every((t) => t.bawaan_perlu_ditinjau)).toBe(true);
    db.soap_templates.pop(); kirim('layanan', isiBagian('layanan', J())); expect(db.soap_templates).toHaveLength(n - 1);
    jawabRpc(db, 'templat_tandai_ditinjau', { p_jenis: 'soap', p_id: db.soap_templates[0].id }, { role: 'dokter' });
    expect(db.soap_templates[0].bawaan_perlu_ditinjau).toBe(false);
  });
  it('kemajuan tidak memundurkan bagian yang sudah tersimpan', () => {
    kirim('profil', isiBagian('profil', J()));
    jawabRpc(db, 'penyiapan_klinik_kemajuan', { p_status: 'berjalan', p_layar: 'layanan.harga', p_bagian: { profil: 'dilewati', layanan: 'dilewati' }, p_draf: { alamat: 'x' } }, manajer);
    expect(jawabRpc(db, 'penyiapan_klinik_status', {}, manajer)).toMatchObject({ status: 'berjalan', layar: 'layanan.harga', bagian: { profil: 'selesai', layanan: 'dilewati' }, draf: { alamat: 'x' } });
    kirim('layanan', isiBagian('layanan', J())); jawabRpc(db, 'penyiapan_klinik_selesai', {}, manajer);
    jawabRpc(db, 'penyiapan_klinik_kemajuan', { p_status: 'berjalan', p_layar: 'ringkasan', p_bagian: {} }, manajer);
    expect(db.penyiapan.status).toBe('selesai'); expect(db.recall_sop.length).toBeGreaterThan(3);
  });
});
