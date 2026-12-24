/** Stok "belum dihitung", target biaya yang diteruskan, dan templat bawaan di layar yang sudah ada. */
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const db = vi.hoisted(() => ({ tabel: {}, rpc: [], panggilan: [] }));
vi.mock('../services/supabase', () => {
  const kueri = (tabel) => {
    let hasil = [...(db.tabel[tabel] || [])]; let satu = false;
    const q = {
      select: () => q, eq: (k, v) => { hasil = hasil.filter((b) => b[k] === v); return q; }, lte: (k, v) => { hasil = hasil.filter((b) => b[k] <= v); return q; },
      order: (k, o) => { hasil.sort((a, b) => String(a[k]).localeCompare(String(b[k])) * (o?.ascending === false ? -1 : 1)); return q; }, limit: (n) => { hasil = hasil.slice(0, n); return q; },
      maybeSingle: () => { satu = true; return q; }, then: (ok) => Promise.resolve({ data: satu ? hasil[0] || null : hasil, error: null }).then(ok),
    };
    return q;
  };
  const supabase = { from: kueri, rpc: (nama, a) => { db.rpc.push([nama, a]); return Promise.resolve({ data: true, error: null }); }, auth: { getUser: () => Promise.resolve({ data: {} }) }, functions: { invoke: vi.fn() } };
  return { supabase, default: supabase };
});
vi.mock('../services/supabase.js', async () => import('../services/supabase'));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ userProfile: { id: 'u' } }) }));
vi.mock('../components/common/ToastNotification', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

import MasterBahan from '../components/costing/MasterBahan';
import OverheadCosts from '../components/costing/OverheadCosts';
import SoapTemplates from '../components/settings/SoapTemplates';
import { costingService } from '../services/costingService';
import { inventoryService } from '../services/inventoryService';
import { cekStokObat, teksStokObat } from '../utils/stokObat';
import { hitungRingkasan, susunEksporLengkap } from '../utils/eksporLengkap';
import { takaranKlinik, lengkapiJawaban } from '../utils/penyiapanKlinik';

const B = (id, isi) => ({ id, kode_bahan: id, nama_bahan: `Bahan ${id}`, kategori: 'Consumable', satuan_dasar: 'buah', stok_minimum: 5, harga_rata2: 100, is_active: true, ...isi });
beforeEach(() => {
  db.rpc = [];
  db.tabel = { master_bahan: [B('A', { stok_saat_ini: -3, stok_belum_dihitung: true }), B('C', { stok_saat_ini: 0, stok_belum_dihitung: false }), B('D', { stok_saat_ini: 0 })] };
});

describe('Stok belum dihitung', () => {
  it('Gudang menulis "Belum dihitung", bukan angka atau Low Stock; server lama tetap seperti dulu', async () => {
    render(<MasterBahan />);
    expect(await screen.findByText('Belum dihitung')).toBeInTheDocument();
    expect(screen.queryByText(/-3/)).toBeNull();
    expect(screen.getAllByText('Low Stock')).toHaveLength(2);
    expect((await inventoryService.getLowStockAlerts()).data.map((x) => x.id)).toEqual(['C', 'D']);
  });
  it('resep obat tidak memperingatkan stok habis untuk obat yang belum dihitung', () => {
    const obat = { id: 'o', nama_obat: 'Obat', satuan: 'tablet', stok_saat_ini: 0 };
    expect(cekStokObat({ ...obat, stok_belum_dihitung: true }, 10)).toBeNull();
    expect(teksStokObat({ ...obat, stok_belum_dihitung: true })).toBe('');
    expect(cekStokObat(obat, 10)).toMatch(/habis/);
  });
  it('ekspor: jumlah dikosongkan, tidak dihitung menipis atau mengurangi nilai persediaan', () => {
    const d = { bahan: db.tabel.master_bahan, periode: { mulai: '2026-12-01', akhir: '2026-12-31', label: 'Desember 2026' } };
    expect(hitungRingkasan(d)).toMatchObject({ nilaiPersediaan: 0, bahanMenipis: 2 });
    const baris = susunEksporLengkap(d).find((s) => s.nama === 'Stok Bahan').baris;
    expect([baris[1][4], baris[1][7], baris[1][8]]).toEqual(['', '', 'Belum dihitung']);
  });
});

describe('Target biaya bulanan', () => {
  const T = { id: 't', periode: '2026-10-01', total_overhead_bulanan: 1000000, total_bobot_estimasi: 100, overhead_per_unit_bobot: 10000 };
  it('bulan yang belum diatur memakai target terakhir, tanpa menggeser periode yang diminta', async () => {
    db.tabel.overhead_monthly_target = [T];
    expect((await costingService.getMonthlyOverheadTarget('2026-10-01')).data).toEqual(T);
    expect((await costingService.getMonthlyOverheadTarget('2026-12-01')).data).toMatchObject({ id: null, periode: '2026-12-01', diteruskan_dari: '2026-10-01', overhead_per_unit_bobot: 10000 });
    expect((await costingService.getMonthlyOverheadTarget('2026-09-01')).data).toBeNull();
  });
  it('halaman Biaya Operasional menyebut asal target dan tidak menyarankan gaji', async () => {
    db.tabel.overhead_monthly_target = [{ ...T, periode: '2020-01-01' }]; db.tabel.overhead_costs = [];
    render(<OverheadCosts />);
    expect(await screen.findByText(/Diteruskan dari Januari 2020/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Tambah Biaya Overhead'));
    expect(screen.queryByPlaceholderText(/Gaji/)).toBeNull();
    expect(screen.getByText(/Gaji dan fee staf tidak perlu dicatat di sini/)).toBeInTheDocument();
  });
});

describe('Templat bawaan', () => {
  it('ditandai dan bisa dinyatakan sudah ditinjau', async () => {
    db.tabel.soap_templates = [{ id: 's1', treatment_type: 'Pencabutan Gigi', bawaan_perlu_ditinjau: true }, { id: 's2', treatment_type: 'Punya klinik' }];
    render(<SoapTemplates />);
    expect(await screen.findAllByText('Bawaan Dentiva, periksa dulu')).toHaveLength(1);
    fireEvent.click(screen.getByText('Tandai sudah ditinjau'));
    await waitFor(() => expect(db.rpc).toEqual([['templat_tandai_ditinjau', { p_jenis: 'soap', p_id: 's1' }]]));
  });
});

it('takaran bawaan tidak dipasang pada tindakan klinik yang hanya kodenya sama', () => {
  const kode = (ada) => takaranKlinik(lengkapiJawaban({ layanan: [] }), { tindakan: ada }).map((t) => t.kode);
  expect(kode([{ kode: 'RST-001', nama: 'Tindakan lain' }])).not.toContain('RST-001');
});
