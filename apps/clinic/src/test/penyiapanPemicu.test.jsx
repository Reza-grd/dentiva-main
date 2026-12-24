import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ auth: {}, rpc: vi.fn(), from: vi.fn(), langganan: {} }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => m.auth }));
vi.mock('../contexts/PermissionsContext', () => ({ usePermission: () => m.langganan }));
vi.mock('../services/supabase', () => ({ supabase: { rpc: m.rpc, from: m.from } }));

import PemicuPenyiapan from '../components/penyiapan/PemicuPenyiapan';
import PilihPaketModal from '../components/billing/PilihPaketModal';
import { bacaPenyiapan, bukaPenyiapan, setelGiliran, setelStatusPenyiapan } from '../components/penyiapan/penyiapanState';

const pengguna = (isi = {}) => ({ id: 'u1', created_at: new Date().toISOString(), last_sign_in_at: '2026-12-24T01:00:00Z', user_metadata: {}, ...isi });
const status = (isi = {}) => ({ boleh: true, kosong: true, status: 'belum', layar: null, bagian: {}, draf: {}, ada: {}, ...isi });
let server;
const pasang = (ekstra = null, jalur = '/admin') => render(<MemoryRouter initialEntries={[jalur]}><PemicuPenyiapan />{ekstra}</MemoryRouter>);
const dialog = () => screen.findByRole('dialog', {}, { timeout: 15000 });
const klik = (nama) => fireEvent.click(screen.getByRole('button', { name: nama }));

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  window.history.replaceState(null, '', '/admin');
  setelGiliran('memeriksa'); setelStatusPenyiapan(null);
  m.auth = { user: pengguna(), userProfile: { role: 'admin', full_name: 'Rina Contoh' } };
  m.langganan = {};
  server = status();
  m.rpc.mockReset().mockImplementation(async (nama) => ({ data: nama === 'penyiapan_klinik_status' ? server : { ok: true, ditambah: {}, dibiarkan: {} }, error: null }));
});
afterEach(cleanup);

describe('Siapa yang melihat penyiapan klinik', () => {
  it('manajer akun baru dengan klinik kosong melihatnya', async () => {
    pasang();
    expect(await dialog()).toHaveTextContent('Saya Eira');
    expect(bacaPenyiapan().giliran).toBe('terbuka');
  }, 30000);
  it.each(['dokter', 'resepsionis'])('%s tidak pernah melihatnya, juga lewat permintaan', async (role) => {
    m.auth.userProfile.role = role;
    pasang();
    act(() => bukaPenyiapan());
    expect(bacaPenyiapan().giliran).toBe('bebas');
    expect(m.rpc).not.toHaveBeenCalled();
  });
  it('klinik lama dan klinik yang sudah berisi tidak diganggu', async () => {
    m.auth.user = pengguna({ created_at: '2025-01-01T00:00:00Z' });
    pasang(); expect(m.rpc).not.toHaveBeenCalled(); cleanup();
    setelGiliran('memeriksa'); m.auth.user = pengguna({ id: 'u2' }); server = status({ kosong: false });
    pasang();
    await waitFor(() => expect(bacaPenyiapan().giliran).toBe('bebas'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('server belum punya fungsinya: tidak tampil dan tur tidak tertahan', async () => {
    m.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'x' } });
    pasang();
    await waitFor(() => expect(bacaPenyiapan()).toMatchObject({ giliran: 'bebas', status: 'tidak-ada' }));
  });
});

describe('Urutan penyiapan, tur, pilihan paket', () => {
  it('"Nanti saja" menutup penyiapan dan memberi giliran ke tur', async () => {
    pasang(); await dialog();
    klik('Lanjut'); klik('Lanjut'); klik(/Nanti saja/);
    await waitFor(() => expect(bacaPenyiapan()).toMatchObject({ giliran: 'bebas', status: 'dilewati' }));
    expect(m.rpc).toHaveBeenCalledWith('penyiapan_klinik_kemajuan', expect.objectContaining({ p_status: 'dilewati' }));
  }, 30000);
  it('ditutup di tengah: isian disimpan, tur tetap menunggu', async () => {
    server = status({ status: 'berjalan', layar: 'profil.alamat' });
    pasang(); await dialog();
    klik('Lanjutkan');
    fireEvent.change(screen.getByLabelText('Alamat lengkap'), { target: { value: 'Jl. Uji 1' } });
    klik('Tutup penyiapan'); klik('Tutup dan simpan');
    await waitFor(() => expect(bacaPenyiapan().giliran).toBe('ditunda'));
    const terakhir = m.rpc.mock.calls.filter(([n]) => n === 'penyiapan_klinik_kemajuan').at(-1)[1];
    expect(terakhir).toMatchObject({ p_status: 'berjalan', p_layar: 'profil.alamat', p_draf: { alamat: 'Jl. Uji 1' } });
  }, 30000);
  it('popup pilihan paket tidak muncul selama penyiapan atau pada sesi yang sama sesudahnya', async () => {
    m.auth.user = pengguna({ user_metadata: { tur_dentiva: { v: 2 } } });
    m.langganan = { subscription: { status: 'trialing', trial_ends_at: new Date(Date.now() + 2 * 864e5).toISOString(), current_period_end: new Date(Date.now() + 2 * 864e5).toISOString() } };
    pasang(<PilihPaketModal />); await dialog();
    klik('Lanjut'); klik('Lanjut'); klik(/Nanti saja/);
    await waitFor(() => expect(bacaPenyiapan().giliran).toBe('bebas'));
    expect(m.from).not.toHaveBeenCalled();
  }, 30000);
});

describe('Melanjutkan dan melewati', () => {
  it('kembali ke tempat terakhir dengan isian yang tersimpan', async () => {
    server = status({ status: 'berjalan', layar: 'profil.pasien', draf: { pasien: 12 } });
    pasang(); await dialog(); klik('Lanjutkan');
    expect(screen.getByLabelText('perkiraan pasien per hari')).toHaveValue('12');
  }, 30000);
  it('melewati bagian tidak menyimpan data klinik dan lanjut ke bagian berikutnya', async () => {
    server = status({ status: 'berjalan', layar: 'layanan.pilih', bagian: { profil: 'selesai' } });
    pasang(); await dialog(); klik('Lanjutkan'); klik('Lewati bagian ini');
    expect(screen.getByRole('heading', { name: 'Apa saja biaya setiap bulan?' })).toBeInTheDocument();
    expect(m.rpc).not.toHaveBeenCalledWith('penyiapan_klinik_layanan', expect.anything());
    expect(m.rpc).toHaveBeenLastCalledWith('penyiapan_klinik_kemajuan', expect.objectContaining({ p_bagian: { profil: 'selesai', layanan: 'dilewati' } }));
  }, 30000);
  it('gagal menyimpan: isian tetap ada dan bisa dicoba lagi dengan kunci yang sama', async () => {
    server = status({ status: 'berjalan', layar: 'layanan.harga', bagian: { profil: 'selesai' } });
    const biasa = m.rpc.getMockImplementation(); let gagal = true;
    m.rpc.mockImplementation(async (n, a) => (n === 'penyiapan_klinik_layanan' && gagal ? { data: null, error: { message: 'Failed to fetch' } } : biasa(n, a)));
    pasang(); await dialog(); klik('Lanjutkan'); klik(/Simpan bagian ini/);
    expect(await screen.findByRole('alert')).toHaveTextContent('Koneksi internet terputus');
    gagal = false; klik(/Coba lagi/);
    expect(await screen.findByRole('heading', { name: 'Layanan dan harga tersimpan' })).toBeInTheDocument();
    const kunci = m.rpc.mock.calls.filter(([n]) => n === 'penyiapan_klinik_layanan').map(([, a]) => a.p_kunci);
    expect(kunci).toHaveLength(2); expect(kunci[0]).toBe(kunci[1]);
  }, 30000);
});
