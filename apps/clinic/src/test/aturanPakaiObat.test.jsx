// Revisi pemilik 23 Des 2026: aturan pakai bawaan per obat langsung terisi di form resep, tetap bisa diubah.
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  aturanPakaiBawaan,
  normalisasiAturanPakaiBawaan,
  validasiAturanPakaiBawaan,
  ringkasanAturanPakai,
} from '../utils/aturanPakaiObat';

const mocks = vi.hoisted(() => ({
  getActiveObat: vi.fn(),
  upsertMasterBahan: vi.fn(),
  getMasterBahan: vi.fn(),
}));

vi.mock('../services/prescriptionService', () => ({
  prescriptionService: { getActiveObat: mocks.getActiveObat },
}));

vi.mock('../services/inventoryService', () => ({
  inventoryService: {
    getMasterBahan: mocks.getMasterBahan,
    upsertMasterBahan: mocks.upsertMasterBahan,
    deleteMasterBahan: vi.fn(),
    getMaterialBatches: vi.fn().mockResolvedValue({ success: true, data: [] }),
  },
}));

vi.mock('../services/supabase', () => ({
  supabase: { functions: { invoke: vi.fn().mockResolvedValue({ data: {}, error: null }) } },
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ userProfile: { role: 'dokter' } }),
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }),
}));

vi.mock('../components/costing/KfaPicker', () => ({ default: () => null }));

import PrescriptionEntry from '../components/medical-record/PrescriptionEntry';
import MasterBahan from '../components/costing/MasterBahan';

const AMOKS = {
  id: 'obat-1',
  nama_obat: 'Amoxicillin 500 mg',
  nama_bahan: 'Amoxicillin 500 mg',
  satuan: 'tablet',
  harga_satuan: 1500,
  dosis_default: '500',
  unit_dosis_default: 'mg',
  sediaan_default: 'kapsul',
  rute_default: 'oral',
  frekuensi_default: '3×1',
  aturan_tambahan_default: 'Sesudah makan, habiskan',
  qty_default: 15,
};

describe('utils aturanPakaiObat', () => {
  it('mengisi semua isian dari pengaturan obat', () => {
    expect(aturanPakaiBawaan(AMOKS)).toEqual({
      dosis: '500',
      unit_dosis: 'mg',
      sediaan: 'kapsul',
      rute: 'oral',
      frekuensi: '3×1',
      aturan_tambahan: 'Sesudah makan, habiskan',
      qty: '15',
    });
  });

  it('obat tanpa pengaturan memakai nilai standar form', () => {
    expect(aturanPakaiBawaan({ id: 'x', nama_obat: 'Lain' })).toEqual({
      dosis: '', unit_dosis: 'mg', sediaan: 'tablet', rute: 'oral', frekuensi: '', aturan_tambahan: '', qty: '',
    });
  });

  it('normalisasi: kosong → NULL, jumlah → bilangan bulat', () => {
    expect(normalisasiAturanPakaiBawaan({ dosis_default: ' 500 ', unit_dosis_default: '', qty_default: '10' })).toEqual({
      dosis_default: '500',
      unit_dosis_default: null,
      sediaan_default: null,
      rute_default: null,
      frekuensi_default: null,
      aturan_tambahan_default: null,
      qty_default: 10,
    });
  });

  it('validasi menyebut isian yang salah', () => {
    expect(validasiAturanPakaiBawaan({ qty_default: '0' })).toMatch(/^Jumlah bawaan/);
    expect(validasiAturanPakaiBawaan({ qty_default: '2.5' })).toMatch(/^Jumlah bawaan/);
    expect(validasiAturanPakaiBawaan({ qty_default: '' })).toBeNull();
    expect(validasiAturanPakaiBawaan({ aturan_tambahan_default: 'x'.repeat(201) })).toMatch(/^Aturan tambahan/);
  });

  it('ringkasan untuk daftar pilihan obat', () => {
    expect(ringkasanAturanPakai(AMOKS)).toBe('500 mg · 3×1 · Sesudah makan, habiskan');
    expect(ringkasanAturanPakai({})).toBe('');
  });
});

describe('PrescriptionEntry: pilih obat → aturan pakai langsung terisi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getActiveObat.mockResolvedValue({ success: true, data: [AMOKS] });
  });

  it('semua isian terisi, bisa diubah dokter, lalu ikut tersimpan saat Tambah', async () => {
    const onChange = vi.fn();
    render(<PrescriptionEntry prescriptions={[]} onChange={onChange} role="dokter" />);
    await waitFor(() => expect(mocks.getActiveObat).toHaveBeenCalled());

    fireEvent.change(document.querySelector('#rx-obat-search'), { target: { value: 'amox' } });
    const pilihan = await screen.findByText('Amoxicillin 500 mg');
    expect(screen.getByText(/500 mg · 3×1 · Sesudah makan, habiskan/)).toBeInTheDocument();
    fireEvent.mouseDown(pilihan);

    expect(document.querySelector('#rx-dosis')).toHaveValue('500');
    expect(document.querySelector('#rx-unit-dosis')).toHaveValue('mg');
    expect(document.querySelector('#rx-sediaan')).toHaveValue('kapsul');
    expect(document.querySelector('#rx-rute')).toHaveValue('oral');
    expect(document.querySelector('#rx-frekuensi')).toHaveValue('3×1');
    expect(document.querySelector('#rx-aturan-tambahan')).toHaveValue('Sesudah makan, habiskan');
    expect(document.querySelector('#rx-qty')).toHaveValue(15);

    // Dokter tetap bisa mengubah isian bawaan.
    fireEvent.change(document.querySelector('#rx-frekuensi'), { target: { value: '2×1' } });
    fireEvent.click(screen.getByRole('button', { name: /Tambah/i }));

    const [[daftar]] = onChange.mock.calls;
    expect(daftar[0]).toMatchObject({
      obat_id: 'obat-1',
      dosis: '500',
      unit_dosis: 'mg',
      sediaan: 'kapsul',
      rute: 'oral',
      frekuensi: '2×1',
      aturan_tambahan: 'Sesudah makan, habiskan',
      qty: 15,
    });
  });
});

describe('MasterBahan: isian aturan pakai bawaan untuk obat', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getMasterBahan.mockResolvedValue({ success: true, data: [{ ...AMOKS, kode_bahan: 'OBT-1', kategori: 'Obat', satuan_dasar: 'tablet', faktor_konversi: 1, stok_minimum: 5, is_active: true }] });
    mocks.upsertMasterBahan.mockResolvedValue({ success: true, data: { id: 'obat-1' } });
  });

  it('menampilkan nilai tersimpan dan mengirim perubahan (kosong → NULL)', async () => {
    render(<MasterBahan />);
    const baris = await screen.findByText('Amoxicillin 500 mg');
    const tr = baris.closest('tr');
    fireEvent.click(tr.querySelector('svg.lucide-pencil').closest('button'));

    expect(await screen.findByText('Aturan Pakai Bawaan (Resep)')).toBeInTheDocument();
    expect(screen.getByLabelText('Aturan Minum')).toHaveValue('3×1');
    expect(screen.getByLabelText('Jumlah')).toHaveValue(15);

    fireEvent.change(screen.getByLabelText('Aturan Tambahan'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Jumlah'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));

    await waitFor(() => expect(mocks.upsertMasterBahan).toHaveBeenCalled());
    const payload = mocks.upsertMasterBahan.mock.calls[0][0];
    expect(payload).toMatchObject({ frekuensi_default: '3×1', qty_default: 10, aturan_tambahan_default: null, sediaan_default: 'kapsul' });
  });

  it('jumlah tidak valid ditolak dengan pesan yang menyebut kolomnya', async () => {
    render(<MasterBahan />);
    const baris = await screen.findByText('Amoxicillin 500 mg');
    const tr = baris.closest('tr');
    fireEvent.click(tr.querySelector('svg.lucide-pencil').closest('button'));
    fireEvent.change(await screen.findByLabelText('Jumlah'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(await screen.findByText(/Jumlah bawaan harus bilangan bulat/)).toBeInTheDocument();
    expect(mocks.upsertMasterBahan).not.toHaveBeenCalled();
  });
});
