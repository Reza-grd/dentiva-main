import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  KESADARAN_EWS_OPTIONS,
  DEFAULT_TANDA_VITAL,
  validasiTandaVital,
  apakahTandaVitalBerubah,
  formatRingkasanTandaVital,
  normalisasiDaftarDiagnosa,
  validasiDaftarDiagnosa,
  validasiWaktuTindakan,
  gabungTanggalJamWIB,
  ekstrakJamWIB,
} from '../utils/pemeriksaanHelper';

const supabaseMock = vi.hoisted(() => {
  const singleMock = vi.fn();
  const selectMock = vi.fn(() => ({ single: singleMock, eq: vi.fn(() => ({ order: vi.fn() })) }));
  const insertMock = vi.fn(() => ({ select: selectMock }));
  const eqUpdateMock = vi.fn(() => ({ select: selectMock }));
  const updateMock = vi.fn(() => ({ eq: eqUpdateMock }));
  const fromMock = vi.fn(() => ({
    insert: insertMock,
    update: updateMock,
    select: selectMock,
  }));
  const rpcMock = vi.fn();
  const getUserMock = vi.fn(() => Promise.resolve({ data: { user: { id: 'user-1' } } }));

  return {
    singleMock,
    selectMock,
    insertMock,
    updateMock,
    eqUpdateMock,
    fromMock,
    rpcMock,
    getUserMock,
    client: {
      from: fromMock,
      rpc: rpcMock,
      auth: { getUser: getUserMock },
    },
  };
});

vi.mock('../services/supabase.js', () => ({
  supabase: supabaseMock.client,
}));

vi.mock('../services/encryptionService.js', () => ({
  encryptionService: {
    encryptBatch: vi.fn(async (arr) => arr),
    decryptBatch: vi.fn(async (arr) => arr),
  },
}));

vi.mock('../services/satusehatService.js', () => ({
  satusehatService: {
    syncVisit: vi.fn(async () => ({ success: true })),
  },
}));

import { patientService } from '../services/patientService';
import { visitService } from '../services/visitService';

describe('LANJUTAN-13 · K-1, K-3 (Kesadaran EWS), K-4 (Diagnosis Terstruktur), K-6 (Tindakan)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    supabaseMock.rpcMock.mockResolvedValue({ data: null, error: null });
    supabaseMock.singleMock.mockResolvedValue({ data: { id: 'row-1' }, error: null });
  });

  // ── K-1 · Normalisasi kolom K-1 di patientService ────────────────────────
  describe('K-1 · patientService createPatient / updatePatient', () => {
    it('mengubah string kosong kolom K-1 menjadi null dan meneruskan nilai terisi ke Supabase', async () => {
      await patientService.createPatient({
        nama_lengkap: 'Siti Aminah',
        no_wa: '08123456789',
        alamat: 'Jl. Mawar',
        nama_ibu_kandung: '  ',
        rt: '',
        rw: '002',
        kode_pos: '',
        negara: 'ID',
        kode_provinsi: '32',
        kode_kabupaten: '',
        kode_kecamatan: '',
        kode_desa: '',
      });

      expect(supabaseMock.fromMock).toHaveBeenCalledWith('patients');
      const [insertedRows] = supabaseMock.insertMock.mock.calls[0];
      expect(insertedRows[0]).toMatchObject({
        nama_ibu_kandung: null,
        rt: null,
        rw: '002',
        kode_pos: null,
        negara: 'ID',
        kode_provinsi: '32',
        kode_kabupaten: null,
        kode_kecamatan: null,
        kode_desa: null,
      });
    });

    it('menormalisasi kolom K-1 kosong menjadi null pada updatePatient', async () => {
      await patientService.updatePatient('pat-1', {
        rt: '',
        kode_pos: '40115',
      });

      const [updatedPayload] = supabaseMock.updateMock.mock.calls[0];
      expect(updatedPayload.rt).toBeNull();
      expect(updatedPayload.kode_pos).toBe('40115');
    });
  });

  // ── K-3 · Tingkat Kesadaran EWS 0–5 ──────────────────────────────────────
  describe('K-3 · Tingkat Kesadaran EWS 0–5', () => {
    it('mengekspor 6 opsi KESADARAN_EWS_OPTIONS (0–5) dan DEFAULT_TANDA_VITAL.kesadaran kosong', () => {
      expect(KESADARAN_EWS_OPTIONS).toHaveLength(6);
      expect(KESADARAN_EWS_OPTIONS.map((o) => o.value)).toEqual([0, 1, 2, 3, 4, 5]);
      expect(KESADARAN_EWS_OPTIONS[0].label).toContain('Sadar baik');
      expect(KESADARAN_EWS_OPTIONS[5].label).toContain('Acute Confusional States');
      expect(DEFAULT_TANDA_VITAL.kesadaran).toBe('');
    });

    it('validasiTandaVital menerima kesadaran: 0 sendiri sebagai hasValue: true', () => {
      const res = validasiTandaVital({ kesadaran: 0 });
      expect(res.valid).toBe(true);
      expect(res.hasValue).toBe(true);
      expect(res.errors).toEqual({});
      expect(res.payload).toMatchObject({
        sistol: null,
        diastol: null,
        nadi: null,
        pernapasan: null,
        suhu: null,
        kesadaran: 0,
      });
    });

    it('validasiTandaVital menolak kesadaran: 6 (di luar rentang 0–5)', () => {
      const res = validasiTandaVital({ kesadaran: 6 });
      expect(res.valid).toBe(false);
      expect(res.hasValue).toBe(true);
      expect(res.payload).toBeNull();
      expect(res.errors.kesadaran).toMatch(/0–5/);
    });

    it('apakahTandaVitalBerubah mendeteksi perubahan nilai kesadaran', () => {
      const base = { sistol: 120, diastol: 80, nadi: 78, pernapasan: 18, suhu: 36.6, kesadaran: 0 };
      expect(apakahTandaVitalBerubah(base, { ...base })).toBe(false);
      expect(apakahTandaVitalBerubah({ ...base, kesadaran: 1 }, base)).toBe(true);
    });

    it('formatRingkasanTandaVital menampilkan label kesadaran bila diisi', () => {
      const teks = formatRingkasanTandaVital({
        sistol: 120,
        diastol: 80,
        nadi: 78,
        pernapasan: 18,
        suhu: 36.6,
        kesadaran: 0,
        diukur_pada: '2026-12-06T10:15:00',
      });
      expect(teks).toBe('120/80 mmHg · 78 x/mnt · 18 x/mnt · 36,6 °C · Sadar baik (0) — 6 Des 2026 10.15');
    });

    it('insertTandaVital meneruskan kesadaran: 0 tanpa clinic_id atau diukur_oleh', async () => {
      await patientService.insertTandaVital('pat-1', {
        visit_id: 'visit-1',
        sistol: null,
        diastol: null,
        nadi: null,
        pernapasan: null,
        suhu: null,
        kesadaran: 0,
      });

      const [rows] = supabaseMock.insertMock.mock.calls[0];
      expect(rows[0].kesadaran).toBe(0);
      expect(rows[0]).not.toHaveProperty('clinic_id');
      expect(rows[0]).not.toHaveProperty('diukur_oleh');
    });
  });

  // ── K-4 · Diagnosis Awal / Primer / Sekunder ─────────────────────────────
  describe('K-4 · Diagnosis Awal / Primer / Sekunder', () => {
    it('validasiDaftarDiagnosa menolak lebih dari 1 diagnosis primer', () => {
      const res = validasiDaftarDiagnosa([
        { jenis: 'primer', kode_icd10: 'K02.1', keterangan: 'Karies dentin' },
        { jenis: 'primer', kode_icd10: 'K04.0', keterangan: 'Pulpitis' },
      ]);
      expect(res.valid).toBe(false);
      expect(res.payload).toBeNull();
      expect(res.errors.join(' ')).toMatch(/Primer maksimal 1/i);
    });

    it('validasiDaftarDiagnosa menerima 1 awal + 1 primer + 2 sekunder dengan kode ICD-10 valid', () => {
      const res = validasiDaftarDiagnosa([
        { jenis: 'awal', kode_icd10: 'K02.0', keterangan: 'Suspek karies email' },
        { jenis: 'primer', kode_icd10: 'K02.1', keterangan: 'Karies dentin gigi 36' },
        { jenis: 'sekunder', kode_icd10: 'K05.1', keterangan: 'Gingivitis kronis' },
        { jenis: 'sekunder', kode_icd10: 'K03.6', keterangan: 'Kalkulus supragingiva' },
      ]);
      expect(res.valid).toBe(true);
      expect(res.errors).toEqual([]);
      expect(res.payload).toHaveLength(4);
      expect(res.payload[1]).toEqual({
        jenis: 'primer',
        kode_icd10: 'K02.1',
        keterangan: 'Karies dentin gigi 36',
      });
    });

    it('normalisasiDaftarDiagnosa menampilkan kunjungan lama kode_icd10: K02.1 sebagai primer', () => {
      const list = normalisasiDaftarDiagnosa([], 'K02.1', 'Karies dentin');
      expect(list).toEqual([
        {
          jenis: 'primer',
          kode_icd10: 'K02.1',
          keterangan: 'Karies dentin',
        },
      ]);
    });

    it('simpanDiagnosaKunjungan memanggil RPC simpan_diagnosa_kunjungan dengan payload kontrak', async () => {
      const daftar = [
        { jenis: 'awal', kode_icd10: 'k02.0', keterangan: 'Awal' },
        { jenis: 'primer', kode_icd10: 'K02.1', keterangan: 'Primer' },
      ];
      const res = await visitService.simpanDiagnosaKunjungan('visit-99', daftar);

      expect(res.success).toBe(true);
      expect(supabaseMock.rpcMock).toHaveBeenCalledWith('simpan_diagnosa_kunjungan', {
        p_visit_id: 'visit-99',
        p_daftar: [
          { jenis: 'awal', kode_icd10: 'K02.0', keterangan: 'Awal' },
          { jenis: 'primer', kode_icd10: 'K02.1', keterangan: 'Primer' },
        ],
      });
    });
  });

  // ── K-6 · Tindakan: Petugas, Mulai–Selesai, Alat Medis ───────────────────
  describe('K-6 · Tindakan: Petugas, Waktu Mulai–Selesai, Alat Medis', () => {
    it('validasiWaktuTindakan menolak selesai < mulai dan menerima selesai >= mulai', () => {
      const invalid = validasiWaktuTindakan('10:30', '10:00');
      expect(invalid.valid).toBe(false);
      expect(invalid.error).toBeTruthy();

      expect(validasiWaktuTindakan('10:00', '10:00').valid).toBe(true);
      expect(validasiWaktuTindakan('10:00', '10:45').valid).toBe(true);
      expect(validasiWaktuTindakan('', '').valid).toBe(true);
    });

    it('gabungTanggalJamWIB menghasilkan ISO timestamptz WIB +07:00 dan ekstrakJamWIB mengembalikan HH:mm', () => {
      const iso = gabungTanggalJamWIB('2026-12-06', '09:30');
      expect(iso).toBe('2026-12-06T09:30:00+07:00');
      expect(ekstrakJamWIB(iso)).toBe('09:30');
    });

    it('replaceVisitTreatments meneruskan petugas_id, mulai_pada, selesai_pada, alat_medis ke RPC', async () => {
      const res = await visitService.replaceVisitTreatments('visit-77', [
        {
          treatment_id: 'tr-1',
          tooth_number: '36',
          quantity: 1,
          harga_satuan: 350000,
          subtotal: 350000,
          notes: 'Komposit kelas II',
          petugas_id: 'staff-1',
          mulai_pada: '2026-12-06T09:00:00+07:00',
          selesai_pada: '2026-12-06T09:40:00+07:00',
          alat_medis: 'High-speed handpiece, light cure',
        },
      ]);

      expect(res.success).toBe(true);
      expect(supabaseMock.rpcMock).toHaveBeenCalledWith('replace_visit_treatments', {
        p_visit_id: 'visit-77',
        p_treatments: [
          {
            treatment_id: 'tr-1',
            tooth_number: '36',
            quantity: 1,
            harga_satuan: 350000,
            subtotal: 350000,
            notes: 'Komposit kelas II',
            petugas_id: 'staff-1',
            mulai_pada: '2026-12-06T09:00:00+07:00',
            selesai_pada: '2026-12-06T09:40:00+07:00',
            alat_medis: 'High-speed handpiece, light cure',
          },
        ],
      });
    });
  });
});
