import { describe, it, expect, vi, beforeEach } from 'vitest';

// Temuan uji langsung produksi 23 Des 2026 (Klinik Review):
// T8: pendaftaran pasien gagal jika "Status Pernikahan" dikosongkan (chk_status_pernikahan).
// T9: General Consent selalu ditolak server "Butir persetujuan tidak valid", karena klien
//     mengirim 7 butir secara datar, padahal RPC mewajibkan objek `butir`.

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
}));

vi.mock('../services/supabase.js', () => {
  const chain = (fn) => {
    const q = {
      select: vi.fn(() => q),
      eq: vi.fn(() => q),
      single: vi.fn(() => Promise.resolve({ data: fn.lastPayload ?? null, error: null })),
    };
    return q;
  };
  return {
    supabase: {
      rpc: mocks.rpc,
      auth: { getUser: vi.fn(() => Promise.resolve({ data: { user: { id: 'u-1' } } })) },
      from: vi.fn(() => ({
        insert: (rows) => {
          mocks.insert(rows);
          mocks.insert.lastPayload = rows[0];
          return chain(mocks.insert);
        },
        update: (row) => {
          mocks.update(row);
          mocks.update.lastPayload = row;
          return chain(mocks.update);
        },
      })),
    },
  };
});

vi.mock('../services/encryptionService.js', () => ({
  encryptionService: {
    encryptBatch: vi.fn((arr) => Promise.resolve(arr)),
    decryptBatch: vi.fn((arr) => Promise.resolve(arr)),
  },
}));

import { simpanGeneralConsent, getGeneralConsentAktif } from '../services/generalConsentService.js';
import { patientService } from '../services/patientService.js';

const BUTIR = {
  ketentuan_pembayaran: true,
  hak_kewajiban: true,
  tata_tertib: true,
  kebutuhan_penerjemah: false,
  kebutuhan_rohaniawan: false,
  pelepasan_info_penjamin: true,
  pelepasan_info_fasyankes_rujukan: true,
};

describe('T9: General Consent mengikuti kontrak RPC simpan_general_consent', () => {
  beforeEach(() => mocks.rpc.mockReset());

  it('mengirim 7 butir di dalam objek `butir`, tidak datar', async () => {
    mocks.rpc.mockResolvedValue({ data: { id: 'gc-1', butir: BUTIR }, error: null });
    await simpanGeneralConsent({
      patient_id: 'p-1',
      ...BUTIR,
      keluarga_boleh_diberi_info: [],
      penanggung_jawab_nama: 'UJI Pasien',
      penanggung_jawab_hubungan: 'diri_sendiri',
      ttd_penanggung_jawab: 'data:image/png;base64,AAAA',
      petugas_nama: 'Petugas',
      ttd_petugas: 'data:image/png;base64,BBBB',
    });
    const [fn, args] = mocks.rpc.mock.calls[0];
    expect(fn).toBe('simpan_general_consent');
    expect(args.p.butir).toEqual(BUTIR);
    for (const key of Object.keys(BUTIR)) expect(args.p).not.toHaveProperty(key);
    expect(args.p.patient_id).toBe('p-1');
    expect(args.p.penanggung_jawab_nama).toBe('UJI Pasien');
  });

  it('meratakan record server agar komponen & PDF bisa membaca record[key]', async () => {
    mocks.rpc.mockResolvedValue({ data: { id: 'gc-1', butir: BUTIR }, error: null });
    const simpan = await simpanGeneralConsent({ patient_id: 'p-1', ...BUTIR });
    expect(simpan.data.kebutuhan_penerjemah).toBe(false);
    expect(simpan.data.ketentuan_pembayaran).toBe(true);

    mocks.rpc.mockResolvedValue({ data: { id: 'gc-1', butir: BUTIR }, error: null });
    const aktif = await getGeneralConsentAktif('p-1');
    expect(aktif.data.tata_tertib).toBe(true);
    expect(aktif.data.butir).toEqual(BUTIR);
  });

  it('tetap null bila pasien belum punya consent', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    const aktif = await getGeneralConsentAktif('p-1');
    expect(aktif).toEqual({ success: true, data: null });
  });
});

describe('T8: pilihan opsional kosong dikirim sebagai NULL', () => {
  beforeEach(() => {
    mocks.insert.mockReset();
    mocks.update.mockReset();
  });

  const kosong = {
    status_pernikahan: '',
    agama: '',
    pendidikan_terakhir: '',
    golongan_darah: '',
    pekerjaan: '',
  };

  it('createPatient tidak mengirim string kosong ke kolom ber-CHECK', async () => {
    const res = await patientService.createPatient({ nama_lengkap: 'UJI', jenis_kelamin: 'Perempuan', ...kosong });
    expect(res.success).toBe(true);
    const row = mocks.insert.mock.calls[0][0][0];
    for (const key of Object.keys(kosong)) expect(row[key]).toBeNull();
  });

  it('nilai terisi tetap dikirim apa adanya', async () => {
    await patientService.createPatient({ nama_lengkap: 'UJI', status_pernikahan: 'Belum Menikah', agama: 'Islam' });
    const row = mocks.insert.mock.calls[0][0][0];
    expect(row.status_pernikahan).toBe('Belum Menikah');
    expect(row.agama).toBe('Islam');
  });

  it('updatePatient mengosongkan pilihan menjadi NULL', async () => {
    await patientService.updatePatient('p-1', { status_pernikahan: '' });
    expect(mocks.update.mock.calls[0][0].status_pernikahan).toBeNull();
  });
});
