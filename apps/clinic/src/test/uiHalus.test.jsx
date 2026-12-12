import React from 'react';
import { readFileSync } from 'node:fs';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sesi = vi.hoisted(() => ({ id: 'akun-1' }));
vi.mock('../services/supabase', () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: sesi.id ? { user: { id: sesi.id } } : null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}));

import { ThemeProvider } from '../contexts/ThemeContext';
import ThemeGallery from '../components/common/ThemeGallery';
import AngkaNaik from '../components/ui/AngkaNaik';
import { UI_HALUS_BAWAAN } from '../config/tampilan';
import { gerakGrafik } from '../utils/gerak';
import { pasangKeluarJendela } from '../utils/keluarJendela';
import Memuat from '../components/ui/Memuat';
import LoadingSpinner from '../components/common/LoadingSpinner';

const akar = document.documentElement;
const pasang = async () => { await act(async () => { render(<ThemeProvider><ThemeGallery /></ThemeProvider>); }); };

beforeEach(() => { localStorage.clear(); akar.className = ''; sesi.id = 'akun-1'; });
afterEach(() => { vi.useRealTimers(); akar.className = ''; });

describe('sakelar tampilan baru', () => {
  it('mengikuti bawaan, lalu tersimpan per akun dan bisa dikembalikan', async () => {
    await pasang();
    expect(akar.classList.contains('ui-halus')).toBe(UI_HALUS_BAWAAN);
    const sakelar = screen.getByRole('switch', { name: /Tampilan baru/ });

    fireEvent.click(sakelar);
    expect(akar.classList.contains('ui-halus')).toBe(!UI_HALUS_BAWAAN);
    fireEvent.click(sakelar);
    expect(akar.classList.contains('ui-halus')).toBe(UI_HALUS_BAWAAN);
    expect(localStorage.getItem('ui:akun-1')).toBe(UI_HALUS_BAWAAN ? 'halus' : 'lama');
  });

  it('tidak ikut pilihan akun lain di komputer yang sama', async () => {
    localStorage.setItem('ui:akun-lain', UI_HALUS_BAWAAN ? 'lama' : 'halus');
    await pasang();
    expect(akar.classList.contains('ui-halus')).toBe(UI_HALUS_BAWAAN);
  });

  it('nilai bawaan di theme-init.js sama dengan config/tampilan.js', () => {
    expect(readFileSync('public/theme-init.js', 'utf8')).toContain(`var UI_HALUS_BAWAAN = ${UI_HALUS_BAWAAN};`);
  });
});

describe('gerak', () => {
  it('tampilan lama: angka langsung utuh dan grafik memakai bawaan Recharts', () => {
    const { container } = render(<AngkaNaik nilai="Rp 3.100.000" />);
    expect(container.textContent).toBe('Rp 3.100.000');
    expect(gerakGrafik()).toEqual({});
  });

  it('tampilan halus: angka naik dari 0 dan selalu berakhir di nilai asli', () => {
    vi.useFakeTimers();
    akar.classList.add('ui-halus');
    const { container } = render(<AngkaNaik nilai="Rp 3.100.000" />);
    expect(container.textContent).toBe('Rp 0');
    act(() => { vi.advanceTimersByTime(700); });
    expect(container.textContent).toBe('Rp 3.100.000');
    expect(gerakGrafik().animationDuration).toBe(500);
  });

  it.each(['-', '-Rp 5.000', 'Rp -5.000', '12,5%', '0', null])('nilai %s tidak dianimasikan', (nilai) => {
    akar.classList.add('ui-halus');
    const { container } = render(<AngkaNaik nilai={nilai} />);
    expect(container.textContent).toBe(nilai ?? '');
  });
});

describe('tanda muat', () => {
  it('tampilan lama merender markup lama apa adanya', () => {
    const { container } = render(<><Memuat bentuk="tabel"><p>Memuat…</p></Memuat><LoadingSpinner /></>);
    expect(container.firstChild.outerHTML).toBe('<p>Memuat…</p>');
    expect(container.querySelector('.kerangka-muat')).toBeNull();
    expect(screen.getByText('Memuat...')).toBeInTheDocument();
  });

  it('tampilan halus memakai kerangka, kecuali lingkaran kecil di tombol dan layar pembuka', () => {
    akar.className = 'ui-halus';
    const { container } = render(<><Memuat bentuk="tabel"><p>lama</p></Memuat><LoadingSpinner bentuk="kartu" /><LoadingSpinner size="sm" /><LoadingSpinner fullScreen message="Membuka" /></>);
    expect(screen.queryByText('lama')).toBeNull();
    expect(container.querySelectorAll('.kerangka-muat')).toHaveLength(2);
    expect(screen.getAllByRole('status')).toHaveLength(2);
    expect(screen.getByText('Membuka')).toBeInTheDocument();
  });
});

describe('pudar keluar jendela', () => {
  const jendela = (kelas = 'fixed inset-0') => { const d = document.createElement('div'); d.className = kelas; d.setAttribute('role', 'dialog'); document.body.appendChild(d); return d; };
  const tunggu = (ms = 0) => new Promise((ok) => { setTimeout(ok, ms); });
  let lepas; let asli;
  beforeEach(() => { asli = Element.prototype.animate; Element.prototype.animate = vi.fn(() => ({})); lepas = pasangKeluarJendela(); });
  afterEach(() => { lepas(); if (asli) Element.prototype.animate = asli; else delete Element.prototype.animate; });

  it('menahan jendela sebentar tanpa bisa diklik atau dibaca, lalu membuangnya', async () => {
    akar.className = 'ui-halus';
    const d = jendela(); d.remove(); await tunggu();
    expect(d.isConnected).toBe(true);
    expect(d.getAttribute('aria-hidden')).toBe('true');
    expect(d.inert).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
    await tunggu(420);
    expect(d.isConnected).toBe(false);
  });

  it('tidak menyentuh tampilan lama dan elemen lain', async () => {
    const a = jendela(); a.remove(); await tunggu(); expect(a.isConnected).toBe(false);
    akar.className = 'ui-halus';
    const b = jendela('card'); b.remove(); await tunggu(); expect(b.isConnected).toBe(false);
  });
});
