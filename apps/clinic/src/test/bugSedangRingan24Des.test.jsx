import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { validasiTandaVital, tandaVitalTidakNormal, sisaGalatRekamMedis } from '../utils/pemeriksaanHelper';
import { terjemahkanGalat } from '../utils/galatDatabase';
import { adaMenuLebihTepat, getSidebarMenuItems } from '../components/common/Sidebar';

const m = vi.hoisted(() => ({
  patient: { getReferralLetters: vi.fn(), saveReferralLetter: vi.fn(), getAllPatients: vi.fn() },
  visit: { getTodayVisits: vi.fn(), updateVisit: vi.fn(), getVisitsByPatient: vi.fn() },
  shifts: vi.fn(),
  rpc: vi.fn(),
  dekripsi: vi.fn(async (x) => x.map((v) => v.replace('enc:', ''))),
  inv: { getMasterBahan: vi.fn(), upsertMasterBahan: vi.fn() },
}));
vi.mock('../services/patientService', () => ({ patientService: m.patient }));
vi.mock('../services/encryptionService.js', () => ({ encryptionService: { decryptBatch: m.dekripsi } }));
vi.mock('../services/supabase', () => {
  const p = new Proxy({}, { get: (_, k) => (k === 'then' ? (ok) => Promise.resolve({ data: [], error: null, count: 0 }).then(ok) : () => p) });
  return { supabase: { from: () => p, rpc: m.rpc, auth: { getUser: async () => ({ data: { user: null } }) }, functions: { invoke: vi.fn() } } };
});
const kosong = async () => ({ success: true, data: [] });
vi.mock('../services/inventoryService', () => ({ inventoryService: Object.assign(m.inv, { getStokMovements: kosong, getStokOpnameHistory: kosong }) }));
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ isDarkMode: false }) }));
vi.mock('../services/costingService', () => ({ costingService: new Proxy({}, { get: () => async () => ({ success: true, data: [] }) }) }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ userProfile: { id: 'u1', role: 'dokter', full_name: 'Dafa', clinic_id: 'k' }, user: { id: 'u1' } }) }));
vi.mock('../components/common/ToastNotification', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }) }));

beforeEach(() => {
  vi.clearAllMocks();
  m.dekripsi.mockImplementation(async (x) => x.map((v) => v.replace('enc:', '')));
});

describe('Tanda vital (F38, F44)', () => {
  it('menolak sistol yang tidak lebih besar dari diastol', () => {
    expect(validasiTandaVital({ sistol: '80', diastol: '120' })).toMatchObject({ valid: false });
    expect(validasiTandaVital({ sistol: '80', diastol: '120' }).errors.tekanan_darah).toMatch(/lebih besar/);
    expect(validasiTandaVital({ sistol: '120', diastol: '80' }).valid).toBe(true);
  });
  it('menandai nilai di luar normal, dan untuk anak hanya suhu', () => {
    const v = { sistol: '165', diastol: '95', suhu: '38,4', nadi: '110', pernapasan: '24' };
    expect(Object.keys(tandaVitalTidakNormal(v, 40)).sort()).toEqual(['nadi', 'pernapasan', 'suhu', 'tekanan_darah']);
    expect(Object.keys(tandaVitalTidakNormal(v, 6))).toEqual(['suhu']);
    expect(tandaVitalTidakNormal({ sistol: '120', diastol: '80', suhu: '36.6', nadi: '78', pernapasan: '18' }, 40)).toEqual({});
    expect(tandaVitalTidakNormal({}, 40)).toEqual({});
  });
  it('tanda merah hilang begitu isian dibetulkan, yang masih salah tetap ada', () => {
    const galat = { chief_complaint: 'wajib', tandaVital: { suhu: 'x' }, visits: { v1: { diagnosa: 'wajib', terapi: 'wajib' } } };
    const sisa = sisaGalatRekamMedis(galat, {
      clinicalData: { chief_complaint: '<p>Sakit</p>' }, tandaVitalForm: { suhu: '36.5' },
      visits: [{ id: 'v1', diagnosa: '<p>Karies</p>', terapi: '<p></p>' }],
    });
    expect(sisa).toEqual({ visits: { v1: { terapi: 'wajib' } } });
    expect(sisaGalatRekamMedis(sisa, { visits: [{ id: 'v1', terapi: '' }] })).toBe(sisa);
  });
});

describe('Pesan & menu', () => {
  it('F27: aturan fee ganda dijelaskan', () => {
    expect(terjemahkanGalat('duplicate key value violates unique constraint "stfr_kategori_unik"')).toMatch(/Kategori ini sudah punya aturan fee/);
  });
  it('T7: hanya menu yang dibuka yang tersorot', () => {
    const menu = getSidebarMenuItems('resepsionis');
    expect(adaMenuLebihTepat(menu, '/pasien', '/pasien/daftar')).toBe(true);
    expect(adaMenuLebihTepat(menu, '/pasien', '/pasien/123')).toBe(false);
    expect(adaMenuLebihTepat(menu, '/pasien/daftar', '/pasien/daftar')).toBe(false);
  });
  it('F1: alamat yang tidak ada menampilkan halaman dengan tombol kembali', async () => {
    const { default: TidakDitemukan } = await import('../components/common/TidakDitemukan');
    render(<MemoryRouter initialEntries={['/ngawur']}><Routes><Route path="/dokter" element={<p>Beranda</p>} /><Route path="*" element={<TidakDitemukan beranda="/dokter" />} /></Routes></MemoryRouter>);
    expect(screen.getByText('Halaman tidak ditemukan')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Kembali ke Dashboard' }));
    expect(screen.getByText('Beranda')).toBeInTheDocument();
  });
});

describe('Audit klinis (F36)', () => {
  it('membuka nama pasien yang terenkripsi', async () => {
    const { clinicalAuditService } = await import('../services/clinicalAuditService');
    m.rpc.mockResolvedValue({ data: { period_month: '2026-12', items: [{ visit_id: 'v', nama_pasien: 'enc:UJI Citra' }] }, error: null });
    const fn = clinicalAuditService.pilihAuditAcak;
    const res = await fn.call(clinicalAuditService, '2026-12-01');
    expect(res.data.items[0].nama_pasien).toBe('UJI Citra');
  });
});

describe('Surat rujukan (F40)', () => {
  const buka = async () => {
    const { default: Modal } = await import('../components/medical-record/ReferralLetterModal');
    render(<Modal isOpen onClose={vi.fn()} patient={{ id: 'p1', nama_lengkap: 'UJI Citra', no_rm: 'RM-1' }} userProfile={{ full_name: 'Dafa' }}
      isianAwal={{ anamnesis: 'Nyeri gigi', physical_exam: 'Perkusi +', diagnosis: 'K04.0', therapy: 'PSA' }} />);
  };
  it('terisi dari rekam medis dan surat lama bisa dibuka lagi tanpa disimpan ulang', async () => {
    m.patient.getReferralLetters.mockResolvedValue({ success: true, data: [
      { id: 'r1', referral_number: 'RJK-202612-001', to_hospital: 'RS Contoh', date: '2026-12-20', anamnesis: 'Lama', diagnosis: 'K08', doctor_name: 'drg. Dafa' }] });
    const cetak = vi.spyOn(window, 'print').mockImplementation(() => {});
    await buka();
    expect(screen.getByDisplayValue('Nyeri gigi')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Buka' }));
    expect(screen.getByDisplayValue('RJK-202612-001')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Lama')).toHaveAttribute('readonly');
    fireEvent.click(screen.getByRole('button', { name: /Cetak Ulang/ }));
    await waitFor(() => expect(cetak).toHaveBeenCalled(), { timeout: 2000 });
    expect(m.patient.saveReferralLetter).not.toHaveBeenCalled();
    cetak.mockRestore();
  });
});

describe('Daftar rekam medis (F43)', () => {
  it('menghitung seluruh pasien di server, bukan hanya halaman yang tampil', async () => {
    m.patient.getAllPatients.mockImplementation(async ({ limit, terdaftarSejak }) => ({ success: true, data: limit === 1 ? [] : [{ id: 'p', no_rm: 'RM-9', nama_lengkap: 'UJI', created_at: new Date().toISOString() }], count: terdaftarSejak ? 74 : 812 }));
    const { default: List } = await import('../components/medical-record/MedicalRecordList');
    render(<MemoryRouter><List /></MemoryRouter>);
    expect((await screen.findAllByText('74')).length).toBe(2);
    fireEvent.change(screen.getByDisplayValue('Semua Waktu'), { target: { value: 'today' } });
    await waitFor(() => expect(m.patient.getAllPatients.mock.calls.some(([o]) => o.limit > 1 && o.terdaftarSejak)).toBe(true));
  });
});

describe('Bahan (F3, F4)', () => {
  it('galat tampil di dalam jendela isian dengan bahasa yang jelas', async () => {
    m.inv.getMasterBahan.mockResolvedValue({ success: true, data: [] });
    m.inv.upsertMasterBahan.mockResolvedValue({ success: false, error: 'duplicate key value violates unique constraint "master_bahan_clinic_kode_bahan_key"' });
    const onBerubah = vi.fn();
    const { default: MasterBahan } = await import('../components/costing/MasterBahan');
    render(<MasterBahan onBerubah={onBerubah} />);
    fireEvent.click(await screen.findByRole('button', { name: /Tambah/ }));
    const isian = screen.getAllByRole('textbox');
    isian.forEach((el) => fireEvent.change(el, { target: { value: 'tablet' } }));
    fireEvent.click(screen.getByRole('button', { name: /^Simpan/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Kode bahan sudah dipakai/);
    expect(onBerubah).not.toHaveBeenCalled();
    m.inv.upsertMasterBahan.mockResolvedValue({ success: true, data: { id: 'b' } });
    fireEvent.click(screen.getByRole('button', { name: /^Simpan/ }));
    await waitFor(() => expect(onBerubah).toHaveBeenCalled());
  });
  it('semua bagian Biaya & Modal terbuka tanpa galat', async () => {
    m.inv.getMasterBahan.mockResolvedValue({ success: true, data: [] });
    const { SEKSI } = await import('../components/costing/CostingDashboard');
    for (const { id, Isi } of SEKSI.flatMap((x) => x.sub)) {
      const { container, unmount } = render(<MemoryRouter><Isi onBerubah={() => {}} /></MemoryRouter>);
      await waitFor(() => expect(container.textContent.length, id).toBeGreaterThan(20));
      unmount();
    }
  });
});

describe('Cek layar 24 Des (Resepsionis)', () => {
  it('jendela konfirmasi tertutup dengan Esc tanpa menjalankan tindakannya', async () => {
    const { default: ConfirmDialog } = await import('../components/common/ConfirmDialog');
    const onClose = vi.fn(); const onConfirm = vi.fn();
    const { rerender } = render(<ConfirmDialog isOpen onClose={onClose} onConfirm={onConfirm} title="Batalkan kunjungan?" />);
    expect(screen.getByRole('alertdialog', { name: 'Batalkan kunjungan?' })).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    rerender(<ConfirmDialog isOpen={false} onClose={onClose} onConfirm={onConfirm} title="Batalkan kunjungan?" />);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
