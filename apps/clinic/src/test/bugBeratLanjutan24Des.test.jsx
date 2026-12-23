import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, renderHook, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { menitPerSlot, slotSesi, cekJadwal, cariBentrok, urutkanAntrean } from '../utils/jadwalKunjungan';
import { terjemahkanGalat } from '../utils/galatDatabase';
import { cekStokObat, teksStokObat } from '../utils/stokObat';
import { ringkasPerubahan, namaModul } from '../utils/logAudit';

const { db, svc } = vi.hoisted(() => ({
  db: { baris: {}, panggilan: [], rpc: {} },
  svc: { jadwal: [], terisi: [] },
}));
vi.mock('../services/supabase', () => {
  const buat = (tabel) => {
    const q = { tabel, op: 'select', filter: [] };
    const hasil = () => {
      db.panggilan.push({ ...q });
      const data = q.op === 'select' ? (db.baris[tabel] || []) : [].concat(q.isi || []);
      return { data: q.satu ? { ...data[0] } : data, error: null, count: data.length };
    };
    const p = new Proxy({}, {
      get(_, k) {
        if (k === 'then') return (ok, gagal) => Promise.resolve(hasil()).then(ok, gagal);
        return (...a) => {
          if (['insert', 'update', 'delete'].includes(k)) { q.op = k; q.isi = a[0]; }
          else if (k === 'single' || k === 'maybeSingle') q.satu = true;
          else if (k === 'select' && q.op === 'select') q.kolom = a[0];
          else q.filter.push([k, ...a]);
          return p;
        };
      },
    });
    return p;
  };
  return {
    supabase: {
      from: (t) => buat(t),
      rpc: vi.fn(async (nama, arg) => { db.panggilan.push({ rpc: nama, arg }); return db.rpc[nama] ?? { data: [], error: null }; }),
      auth: { getUser: async () => ({ data: { user: { id: 'u' } } }) },
    },
  };
});
vi.mock('../services/doctorScheduleService', () => ({
  doctorScheduleService: {
    getAllActiveSchedules: async () => ({ success: true, data: svc.jadwal }),
    getJadwalTerisi: async () => ({ success: true, data: svc.terisi }),
  },
}));
vi.mock('../utils/patientImport', async (asli) => ({ ...(await asli()), parsePatientFile: vi.fn() }));
const nav = vi.fn();
vi.mock('react-router-dom', async (asli) => ({ ...(await asli()), useNavigate: () => nav }));

const D = 'dok-1';
const JUMAT = '2026-12-25';
const sesi = { dokter_id: D, hari: 5, jam_mulai: '09:00:00', jam_selesai: '21:00:00', kapasitas_pasien_per_hari: 30, is_active: true };

beforeEach(() => { db.baris = {}; db.panggilan = []; db.rpc = {}; svc.jadwal = [sesi]; svc.terisi = []; nav.mockReset(); });

describe('Pembagian jam sama di semua layar (F12, F15)', () => {
  it('kapasitas 30 pada 12 jam praktik → 15 menit, bukan 24; 10.00 & 10.30 selalu ada', () => {
    expect(menitPerSlot('09:00', '21:00', 30)).toBe(15);
    expect(menitPerSlot('09:00', '21:00', null)).toBe(30);
    expect(menitPerSlot('09:00', '12:00', 100)).toBe(5);
    const jam = slotSesi(sesi, JUMAT).map((s) => s.jam);
    expect(jam).toContain('10:00');
    expect(jam).toContain('10:30');
  });
  it('jam di tengah slot menandai slotnya terisi, dokter & tanggal lain tidak', () => {
    const t = [{ dokter_id: D, tanggal: JUMAT, jam: '10:20:00', sumber: 'kunjungan' }, { dokter_id: 'x', tanggal: JUMAT, jam: '11:00' }, { dokter_id: D, tanggal: '2026-12-26', jam: '12:00' }];
    expect(slotSesi(sesi, JUMAT, t).filter((s) => s.terisi).map((s) => s.jam)).toEqual(['10:15']);
  });
});

describe('Pemeriksaan sebelum menjadwalkan (F11)', () => {
  const dasar = { dokterId: D, tanggal: JUMAT, jadwal: [sesi], hariIni: '2026-12-24' };
  it('tanggal lewat ditolak, kecuali mencatat kunjungan yang sudah selesai', () => {
    expect(cekJadwal({ ...dasar, tanggal: '2026-12-01', jam: '10:00' }).galat).toMatch(/sudah lewat/);
    expect(cekJadwal({ ...dasar, tanggal: '2026-12-01', jam: '10:00', bolehLampau: true }).galat).toBeNull();
  });
  it('jam persis sama ditolak; berdekatan, di luar jam praktik, dan bukan hari praktik diberi peringatan', () => {
    const terisi = [{ dokter_id: D, tanggal: JUMAT, jam: '09:00:00', sumber: 'kunjungan', ref_id: 'v1' }];
    expect(cekJadwal({ ...dasar, terisi, jam: '09:00' }).galat).toMatch(/sudah punya pasien pada pukul 09:00/);
    expect(cekJadwal({ ...dasar, terisi, jam: '09:10' }).peringatan[0]).toMatch(/Berdekatan/);
    expect(cekJadwal({ ...dasar, terisi, jam: '09:30' })).toEqual({ galat: null, peringatan: [] });
    expect(cekJadwal({ ...dasar, jam: '23:00' }).peringatan[0]).toMatch(/di luar jam praktik dokter \(09:00–21:00\)/);
    expect(cekJadwal({ ...dasar, tanggal: '2026-12-26', jam: '10:00' }).peringatan[0]).toMatch(/tidak praktik pada hari Sabtu/);
  });
  it('booking online pada jam yang sama memberi peringatan, booking miliknya sendiri tidak', () => {
    const terisi = [{ dokter_id: D, tanggal: JUMAT, jam: '17:00:00', sumber: 'booking', ref_id: 'b1' }];
    expect(cekJadwal({ ...dasar, terisi, jam: '17:00' }).peringatan[0]).toMatch(/booking online/);
    expect(cekJadwal({ ...dasar, terisi, jam: '17:00', abaikan: ['b1'] }).peringatan).toEqual([]);
    expect(cariBentrok({ ...dasar, terisi, jam: '17:00', abaikan: ['b1'] })).toEqual([]);
  });
  it('petugas ditanya dan jawabannya diikuti', async () => {
    const { default: usePeriksaJadwal } = await import('../components/schedule/usePeriksaJadwal');
    const toast = { error: vi.fn() };
    const Uji = () => {
      const { periksaJadwal, dialogJadwal } = usePeriksaJadwal(toast);
      const [h, setH] = React.useState('');
      return <><button onClick={async () => setH(String(await periksaJadwal({ dokterId: D, tanggal: '2099-12-25', jam: '23:00' })))}>cek</button><i data-testid="h">{h}</i>{dialogJadwal}</>;
    };
    svc.jadwal = [{ ...sesi, hari: 5 }]; // 25-12-2099 = Jumat
    render(<Uji />);
    fireEvent.click(screen.getByText('cek'));
    fireEvent.click(await screen.findByText('Ubah Jadwal'));
    await waitFor(() => expect(screen.getByTestId('h').textContent).toBe('false'));
    fireEvent.click(screen.getByText('cek'));
    fireEvent.click(await screen.findByText('Tetap Jadwalkan'));
    await waitFor(() => expect(screen.getByTestId('h').textContent).toBe('true'));
  });
});

describe('Nomor antrean (F13)', () => {
  it('urut jam, tanpa jam di akhir, yang batal tanpa nomor', () => {
    const a = urutkanAntrean([
      { id: 'c', jam_kunjungan: null, created_at: '1' }, { id: 'x', jam_kunjungan: '08:00:00', status: 'cancelled', created_at: '1' },
      { id: 'b', jam_kunjungan: '10:00:00', created_at: '1' }, { id: 'a', jam_kunjungan: '09:00:00', created_at: '9' },
    ]);
    expect(a.map((v) => [v.id, v.nomorAntrean])).toEqual([['a', 1], ['b', 2], ['c', 3], ['x', null]]);
  });
});

describe('Pesan galat berbahasa Indonesia (F2, F3, F17, F27)', () => {
  it.each([
    ['duplicate key value violates unique constraint "visits_unique_slot_idx"', 'Dokter sudah punya pasien pada jam itu. Pilih jam lain.'],
    ['Gagal menyimpan: duplicate key value violates unique constraint "treatments_kode_treatment_key"', 'Gagal menyimpan: Kode tindakan sudah dipakai. Gunakan kode lain.'],
    ['new row violates row-level security policy for table "patients"', 'Akun Anda tidak berhak melakukan ini. Minta Manajer memeriksa hak akses akun Anda.'],
    ['Gagal: TypeError: Failed to fetch', 'Gagal: Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.'],
    ['Pilih dokter dulu', 'Pilih dokter dulu'],
  ])('%s', (masuk, keluar) => expect(terjemahkanGalat(masuk)).toBe(keluar));
  it('galat hapus data yang masih dipakai', () => {
    expect(terjemahkanGalat('update or delete on table "master_bahan" violates foreign key constraint "x_fkey" on table "y"')).toMatch(/masih dipakai/);
  });
});

describe('Stok obat (F35)', () => {
  const obat = { id: 'o1', nama_obat: 'Amoxicillin 500', stok_saat_ini: 40, satuan: 'tablet' };
  it('jumlah di atas stok (termasuk yang sudah ada di resep) diberi peringatan', () => {
    expect(teksStokObat(obat)).toBe('Stok 40 tablet');
    expect(cekStokObat(obat, 999)).toMatch(/melebihi stok Amoxicillin 500 \(sisa 40 tablet\)/);
    expect(cekStokObat(obat, 30)).toBeNull();
    expect(cekStokObat(obat, 30, [{ obat_id: 'o1', qty: 15 }])).toMatch(/Jumlah 45/);
    expect(cekStokObat({ ...obat, stok_saat_ini: 0 }, 1)).toMatch(/habis/);
    expect(cekStokObat({ id: null, nama_obat: 'Luar' }, 99)).toBeNull();
  });
  it('resep disimpan ulang tanpa menghapus baris yang tetap ada', async () => {
    const { prescriptionService } = await import('../services/prescriptionService');
    db.baris.visit_obat = [{ id: 'r1' }, { id: 'r2' }];
    const h = await prescriptionService.replaceVisitObat('v1', [{ id: 'r1', nama_obat: 'A', qty: 3, status: 'pending' }, { nama_obat: 'B', qty: 1 }]);
    expect(h.success).toBe(true);
    const tulis = db.panggilan.filter((p) => p.tabel === 'visit_obat' && p.op !== 'select');
    expect(tulis.map((p) => p.op)).toEqual(['delete', 'update', 'insert']);
    expect(tulis[0].filter).toContainEqual(['in', 'id', ['r2']]);
    expect(tulis[1].isi).not.toHaveProperty('status'); // tidak membatalkan "diberikan"
    expect(tulis[2].isi).toHaveLength(1);
  });
});

describe('Riwayat kunjungan & Siap Ditagih (F48)', () => {
  it('status dan status bayar disaring di server', async () => {
    const { visitService } = await import('../services/visitService');
    await visitService.getAllVisitsWithPayments({ status: 'completed', statusBayar: 'none' });
    let p = db.panggilan.filter((x) => x.tabel === 'visits').at(-1);
    expect(p.filter).toContainEqual(['eq', 'status', 'completed']);
    expect(p.filter).toContainEqual(['is', 'payments', null]);
    await visitService.getAllVisitsWithPayments({ statusBayar: 'paid' });
    p = db.panggilan.filter((x) => x.tabel === 'visits').at(-1);
    expect(p.kolom).toContain('payments!inner');
    expect(p.filter).toContainEqual(['eq', 'payments.status_pembayaran', 'paid']);
  });
  it('daftar Siap Ditagih membuka formulir tagihan', async () => {
    db.baris.visits = [{ id: 'v9', tanggal_kunjungan: '2026-12-24', status: 'completed', patient: { nama_lengkap: 'Citra', no_rm: 'RM-11' }, dokter: { full_name: 'drg. A' }, visit_treatments: [{ subtotal: 200000, treatment: { nama_treatment: 'Tambal' } }] }];
    const { default: SiapDitagihTab } = await import('../components/payment/SiapDitagihTab');
    render(<MemoryRouter><SiapDitagihTab /></MemoryRouter>);
    expect(await screen.findByText('Tambal')).toBeTruthy();
    fireEvent.click(screen.getByText('Buat Tagihan'));
    expect(nav).toHaveBeenCalledWith('/pembayaran/v9');
  });
});

describe('Impor pasien (F28, F30)', () => {
  it('pasien yang sudah terdaftar dilewati', async () => {
    const { parsePatientFile } = await import('../utils/patientImport');
    parsePatientFile.mockResolvedValue({ unknownHeaders: [], missingRequired: [], rows: [
      { line: 2, errors: [], data: { nama_lengkap: 'Budi Lama', tanggal_lahir: '1990-01-01' } },
      { line: 3, errors: [], data: { nama_lengkap: 'Sari Baru', tanggal_lahir: '1991-01-01' } },
    ] });
    db.rpc.cek_pasien_terdaftar = { data: [{ indeks: 0, no_rm: 'RM-000001', nama: 'Budi Lama', alasan: 'nama' }], error: null };
    const { default: Modal } = await import('../components/patient/PatientImportModal');
    const { container } = render(<MemoryRouter><Modal isOpen onClose={() => {}} onImported={() => {}} /></MemoryRouter>);
    const berkas = (container.querySelector('input[type=file]') || document.querySelector('input[type=file]'));
    fireEvent.change(berkas, { target: { files: [new File(['x'], 'pasien.xlsx')] } });
    expect(await screen.findByText('1 sudah terdaftar (dilewati)')).toBeTruthy();
    expect(screen.getByText(/sudah terdaftar sebagai RM-000001/)).toBeTruthy();
  });
});

describe('Log audit (F8)', () => {
  it('menampilkan nilai lama → baru', () => {
    expect(namaModul('TREATMENTS')).toBe('Harga & data tindakan');
    expect(ringkasPerubahan({ previous_value: { harga: 350000 }, new_value: { id: 'x', nama_treatment: 'Scaling', harga: 400000 } })).toBe('Scaling: harga 350.000 → 400.000');
  });
});
