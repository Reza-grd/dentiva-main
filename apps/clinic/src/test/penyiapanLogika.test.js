import { describe, it, expect } from 'vitest';
import { TREATMENT_TEMPLATES } from '../data/treatmentTemplates';
import * as icd9 from '../data/icd9cmDental';
import { LAYANAN, TINDAKAN_BAWAAN, TINDAKAN_LAYANAN, TINDAKAN_PER_KODE } from '../data/penyiapan/layanan';
import { BAHAN_BAWAAN, BAHAN_PER_KODE, KELOMPOK_BAHAN } from '../data/penyiapan/bahan';
import { TAKARAN_BAWAAN } from '../data/penyiapan/takaran';
import { POS_BIAYA } from '../data/penyiapan/biaya';
import { pratinjauFee } from '../services/payrollService';
import {
  JAWABAN_AWAL, LAYAR, aturanGaji, bacaAngka, bacaDesimal, bagianBerikut, bahanDipilih, bahanTampil, barisBiaya, biayaPerBulan, contohFeeDokter, contohGajiStaf, galatBahanKetik,
  galatJam, isiBagian, layarAwalBagian, layarBagian, layarLanjutan, lengkapiJawaban, miripGaji, perkiraanBobot, perluDiperiksa, ringkasBiaya, ringkasJam, takaranKlinik, tindakanDipilih, tindakanTampil,
} from '../utils/penyiapanKlinik';

const J = (isi = {}) => ({ ...lengkapiJawaban({}), ...isi });
const semuaKodeBahan = (j) => bahanTampil(j).flatMap((k) => k.bahan.map((x) => x.kode));

describe('Data bawaan penyiapan', () => {
  it('memakai tindakan lama apa adanya dan tidak punya kode dobel', () => {
    for (const t of TREATMENT_TEMPLATES) expect(TINDAKAN_PER_KODE[t.kode_treatment]).toEqual(t);
    expect(new Set(TINDAKAN_BAWAAN.map((t) => t.kode_treatment)).size).toBe(TINDAKAN_BAWAAN.length);
    expect(new Set(TINDAKAN_BAWAAN.map((t) => t.nama_treatment.toLowerCase())).size).toBe(TINDAKAN_BAWAAN.length);
  });
  it('kode ICD-9-CM hanya dari daftar yang ada, atau kosong', () => {
    const teks = JSON.stringify(icd9);
    for (const t of TINDAKAN_BAWAAN) if (t.kode_icd9cm) expect(teks, t.nama_treatment).toContain(`"${t.kode_icd9cm}"`);
  });
  it('setiap layanan menunjuk tindakan yang benar-benar ada', () => {
    for (const l of LAYANAN) {
      const d = TINDAKAN_LAYANAN[l.id];
      expect(d.sering.length, l.nama).toBeGreaterThan(0);
      for (const k of [...d.sering, ...d.lain, ...d.alat]) expect(TINDAKAN_PER_KODE[k], `${l.nama}: ${k}`).toBeTruthy();
    }
  });
  it('bahan: kode unik, kelompok dan layanan sah, tanpa kode KFA karangan', () => {
    expect(new Set(BAHAN_BAWAAN.map((b) => b.kode)).size).toBe(BAHAN_BAWAAN.length);
    const kelompok = KELOMPOK_BAHAN.map((k) => k.id); const layanan = ['semua', ...LAYANAN.map((l) => l.id)];
    for (const b of BAHAN_BAWAAN) {
      expect(kelompok).toContain(b.kelompok);
      expect(b.layanan.every((l) => layanan.includes(l)), b.nama).toBe(true);
      expect(b.minimal, b.nama).toBeGreaterThan(0);
      expect(JSON.stringify(b)).not.toMatch(/kfa/i);
    }
  });
  it('takaran: tindakan dan bahannya ada, tidak dobel, jumlahnya positif', () => {
    for (const [kode, resep] of Object.entries(TAKARAN_BAWAAN)) {
      expect(TINDAKAN_PER_KODE[kode], kode).toBeTruthy();
      expect(new Set(resep.map(([b]) => b)).size, kode).toBe(resep.length);
      for (const [b, n] of resep) { expect(BAHAN_PER_KODE[b], `${kode}: ${b}`).toBeTruthy(); expect(n).toBeGreaterThan(0); }
    }
  });
  it('pos biaya bulanan tidak memuat gaji', () => { for (const p of POS_BIAYA) expect(miripGaji(p.nama)).toBe(false); });
});

describe('Isian kosong tidak pernah menjadi 0', () => {
  it('membaca angka', () => {
    expect(bacaAngka('')).toBeNull(); expect(bacaAngka('Rp ')).toBeNull(); expect(bacaAngka(null)).toBeNull();
    expect(bacaAngka('0')).toBe(0); expect(bacaAngka('1.250.000')).toBe(1250000);
    expect(bacaDesimal('')).toBeNull(); expect(bacaDesimal('2,5')).toBe(2.5); expect(bacaDesimal('2.5')).toBe(2.5); expect(bacaDesimal('1.250')).toBe(1250);
  });
  it('biaya, gaji, stok, dan harga beli dikirim null', () => {
    const j = J({ ukuran: 'kecil', biaya: { listrik: { pakai: true, nominal: null }, sewa: { pakai: true, nominal: 24000000, periode: 'tahun' } }, gaji: { ...JAWABAN_AWAL.gaji, dokter: { skema: 'persen', persen: null, potong: true, gaji: null }, perawat: { ada: 'ada', gaji: null, tambahan: null, nominal: null } } });
    const k = isiBagian('keuangan', j);
    expect(k.biaya.find((b) => b.nama_biaya === 'Listrik').jumlah_bulanan).toBeNull();
    expect(k.biaya.find((b) => b.nama_biaya === 'Sewa tempat').jumlah_bulanan).toBe(2000000);
    expect(k.gaji.dokter).toMatchObject({ default_fee_value: null, base_salary_idr: null, lengkap: false });
    expect(k.gaji.perawat).toMatchObject({ base_salary_idr: null, lengkap: false });
    expect(k.bobot_estimasi).toBeNull();
    const s = isiBagian('stok', j);
    expect(s.bahan.length).toBeGreaterThan(5);
    expect(s.bahan.every((b) => b.stok_awal === null && b.harga_beli === null)).toBe(true);
    expect(isiBagian('profil', j)).toMatchObject({ alamat: null, pasien_per_hari: null });
  });
  it('total biaya tidak menghitung yang kosong', () => {
    const r = ringkasBiaya(J({ biaya: { listrik: { pakai: true, nominal: 1500000 }, air: { pakai: true, nominal: null } } }));
    expect(r.total).toBe(1500000); expect(r.kosong.map((x) => x.nama)).toEqual(['Air']);
  });
});

describe('Keuangan', () => {
  it('sewa tahunan dibagi 12', () => {
    expect(biayaPerBulan(60000000, 'tahun')).toBe(5000000); expect(biayaPerBulan(5000000, 'bulan')).toBe(5000000); expect(biayaPerBulan(null, 'tahun')).toBeNull();
    const [b] = barisBiaya(J({ biaya: { sewa: { pakai: true, nominal: 60000000, periode: 'tahun' } } }));
    expect(b.perBulan).toBe(5000000);
    expect(isiBagian('keuangan', J({ biaya: { sewa: { pakai: true, nominal: 60000000, periode: 'tahun' } } })).biaya[0].catatan).toBe('Rp 60.000.000 per tahun, dibagi 12');
  });
  it('nama yang sebenarnya gaji dikenali', () => {
    for (const n of ['Gaji satpam', 'gaji karyawan', 'Honor dokter', 'THR', 'Upah harian']) expect(miripGaji(n), n).toBe(true);
    for (const n of ['Iuran keamanan', 'Sewa tempat', 'Langganan software']) expect(miripGaji(n), n).toBe(false);
  });
  it('contoh fee dokter sama dengan rumus Penggajian', () => {
    expect(contohFeeDokter({ skema: 'persen', persen: 40, potong: true })).toMatchObject({ harga: 500000, potongan: 50000, fee: 180000 });
    expect(contohFeeDokter({ skema: 'persen', persen: 40, potong: false })).toMatchObject({ potongan: 0, fee: 200000 });
    const profil = { ...aturanGaji('dokter', { skema: 'keduanya', persen: 35, potong: true, gaji: 4000000 }) };
    const sistem = pratinjauFee([{ visit_id: 'x', subtotal: 500000, quantity: 1, biaya_bahan_idr: 50000, biaya_lab_idr: 0 }], profil);
    expect(contohFeeDokter({ skema: 'keduanya', persen: 35, potong: true, gaji: 4000000 }).fee).toBe(sistem.total_fee_idr);
    expect(contohFeeDokter({ skema: 'persen', persen: null })).toBeNull(); expect(contohFeeDokter({ skema: 'tetap', gaji: 5000000 })).toBeNull();
  });
  it('contoh gaji perawat dengan tambahan per pasien', () => {
    expect(contohGajiStaf({ ada: 'ada', gaji: 3000000, tambahan: 'pasien', nominal: 5000 }, 100)).toMatchObject({ gaji: 3000000, tambahan: 500000, total: 3500000 });
    expect(contohGajiStaf({ ada: 'ada', gaji: null, tambahan: 'pasien', nominal: 5000 })).toBeNull();
    expect(aturanGaji('perawat', { ada: 'tidak', gaji: 1 })).toBeNull();
  });
  it('perkiraan pasien menentukan pembagi biaya', () => { expect(perkiraanBobot(15, 6)).toBe(780); expect(perkiraanBobot(null, 6)).toBeNull(); });
});

describe('Layanan menyaring tindakan dan bahan', () => {
  it('bahan behel hanya muncul bila layanan behel dipilih', () => {
    const umum = semuaKodeBahan(J({ layanan: ['umum'] })); const behel = semuaKodeBahan(J({ layanan: ['umum', 'behel'] }));
    const khusus = BAHAN_BAWAAN.filter((b) => b.kelompok === 'behel').map((b) => b.kode);
    expect(khusus.length).toBeGreaterThan(0);
    expect(umum.some((k) => khusus.includes(k))).toBe(false); expect(khusus.every((k) => behel.includes(k))).toBe(true);
  });
  it('tindakan mengikuti layanan dan tidak tampil dua kali', () => {
    const kode = (l) => tindakanTampil(J({ layanan: l })).flatMap((g) => [...g.sering, ...g.lain]).map((t) => t.kode);
    expect(kode(['umum'])).not.toContain('ORT-001'); expect(kode(['behel'])).toContain('ORT-001');
    const semua = kode(LAYANAN.map((l) => l.id)); expect(new Set(semua).size).toBe(semua.length);
  });
  it('harga bertanda contoh sampai diperiksa manajer', () => {
    const j = J(); const [t] = tindakanDipilih(j); expect(t.hargaContoh).toBe(true);
    const k = { ...j, tindakan: { [t.kode]: { harga: 99000, diperiksa: true } } };
    expect(tindakanDipilih(k).find((x) => x.kode === t.kode)).toMatchObject({ harga: 99000, hargaContoh: false });
  });
  it('takaran hanya memuat tindakan dan bahan yang dipilih', () => {
    const j = J({ layanan: ['umum'] }); const bahan = new Set(bahanDipilih(j).flatMap((k) => k.bahan.map((x) => x.kode)));
    const t = takaranKlinik(j); expect(t.length).toBeGreaterThan(5);
    for (const x of t) for (const b of x.isi) expect(bahan.has(b.kode), `${x.nama}: ${b.nama}`).toBe(true);
  });
  it('yang sudah ada di klinik tidak dikirim lagi', () => {
    const ada = { tindakan: [{ kode: 'X-1', nama: TINDAKAN_BAWAAN[0].nama_treatment }], bahan: [{ kode: BAHAN_BAWAAN[0].kode, nama: 'apa saja' }] };
    expect(isiBagian('layanan', J(), ada).tindakan.some((t) => t.nama_treatment === TINDAKAN_BAWAAN[0].nama_treatment)).toBe(false);
    expect(isiBagian('stok', J(), ada).bahan.some((b) => b.kode_bahan === BAHAN_BAWAAN[0].kode)).toBe(false);
  });
});

describe('Bahan yang diketik sendiri', () => {
  it('ikut dikirim dan ditolak bila kosong atau dobel', () => {
    const j = J({ bahanLain: [{ kode: 'LAIN-001', nama: 'Benang khusus', satuan: 'pcs', stok: 4, minimal: null, harga: null }] });
    expect(isiBagian('stok', j).bahan.at(-1)).toMatchObject({ kode_bahan: 'LAIN-001', nama_bahan: 'Benang khusus', stok_awal: 4, stok_minimum: null });
    expect(galatBahanKetik(' ', j)).toMatch(/Tulis nama/); expect(galatBahanKetik('benang KHUSUS', j)).toMatch(/sudah Anda tambahkan/);
    expect(galatBahanKetik('Kasa', j, { bahan: [{ nama: 'kasa' }] })).toMatch(/sudah ada di gudang/); expect(galatBahanKetik('Bahan baru', j)).toBeNull();
  });
});

describe('Urutan layar', () => {
  it('praktik sendiri ditanya siapa yang membantu, lalu hanya gaji mereka', () => {
    expect(layarBagian('keuangan', J({ ukuran: 'sendiri', tim: [] }))).toEqual(['keuangan.biaya', 'keuangan.tim']);
    expect(layarBagian('keuangan', J({ ukuran: 'sendiri', tim: ['perawat'] }))).toEqual(['keuangan.biaya', 'keuangan.tim', 'keuangan.perawat']);
    expect(layarBagian('keuangan', J({ ukuran: 'kecil' }))).toEqual(['keuangan.biaya', 'keuangan.dokter', 'keuangan.perawat', 'keuangan.resepsionis']);
  });
  it('setiap layar isian punya halaman belakang', () => {
    for (const b of ['profil', 'layanan', 'keuangan', 'stok']) for (const l of [...layarBagian(b, J()), `${b}.hasil`]) expect(LAYAR[l]?.latar, l).toMatch(/^\/admin\//);
  });
  it('melanjutkan dari tempat terakhir dan memperbaiki tempat yang sudah tidak berlaku', () => {
    expect(layarLanjutan('stok.jumlah', J(), { profil: 'selesai' })).toBe('stok.jumlah');
    expect(layarLanjutan('keuangan.dokter', J({ ukuran: 'sendiri', tim: [] }), { profil: 'selesai', layanan: 'selesai' })).toBe('keuangan.biaya');
    expect(layarLanjutan('tidak.ada', J(), {})).toBe('kenalan.peran');
    expect(layarLanjutan(null, J(), { profil: 'selesai', layanan: 'dilewati', keuangan: 'selesai', stok: 'selesai' })).toBe('ringkasan');
  });
  it('bagian yang dilewati tidak ditanya lagi secara berurutan, tetapi masuk daftar perlu diperiksa', () => {
    const st = { profil: 'selesai', layanan: 'dilewati' };
    expect(bagianBerikut(st, 'layanan')).toBe('keuangan'); expect(layarAwalBagian('keuangan')).toBe('keuangan.biaya');
    const id = perluDiperiksa(J(), { ...st, keuangan: 'selesai', stok: 'selesai' }).map((p) => p.id);
    expect(id).toEqual(expect.arrayContaining(['lewat-layanan', 'alamat', 'pasien', 'biaya-kosong', 'stok-kosong', 'harga-beli', 'takaran']));
  });
  it('jam tutup harus sesudah jam buka', () => {
    const jam = JAWABAN_AWAL.jam;
    expect(galatJam(jam)).toBeNull(); expect(ringkasJam(jam)).toBe('Senin–Sabtu, 09.00–17.00');
    expect(galatJam({ ...jam, beda: { 6: { mulai: '14:00', selesai: '09:00' } } })).toMatch(/Sabtu/); expect(galatJam({ ...jam, hari: [] })).toMatch(/satu hari/);
  });
});
