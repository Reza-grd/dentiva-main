import React from 'react';
import { uiHalus } from '../../utils/gerak';

const Batang = ({ className = '' }) => <div className={`skeleton rounded-md ${className}`} />;

const LEBAR = ['w-1/3', 'w-2/5', 'w-1/4', 'w-1/2', 'w-1/3', 'w-2/5'];

const Tabel = ({ baris = 6 }) => (
  <div className="w-full">
    <div className="flex gap-6 border-b border-border px-4 py-3">
      <Batang className="h-3 w-1/5" /><Batang className="h-3 w-1/6" /><Batang className="ml-auto h-3 w-16" />
    </div>
    {Array.from({ length: baris }, (_, i) => (
      <div key={i} className="flex items-center gap-4 border-b border-border px-4 py-4 last:border-b-0">
        <div className="min-w-0 flex-1 space-y-2"><Batang className={`h-3.5 ${LEBAR[i % LEBAR.length]}`} /><Batang className="h-3 w-1/5" /></div>
        <Batang className="hidden h-3.5 w-24 sm:block" />
        <Batang className="h-6 w-16 rounded-full" />
      </div>
    ))}
  </div>
);

const Isi = () => (
  <div className="w-full space-y-5">
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="space-y-3 rounded-2xl border border-border bg-card p-4"><Batang className="h-3 w-1/2" /><Batang className="h-6 w-3/4" /></div>
      ))}
    </div>
    <div className="overflow-hidden rounded-2xl border border-border bg-card"><Tabel baris={5} /></div>
  </div>
);

const BENTUK = {
  tabel: () => <Tabel />,
  baris: () => (
    <div className="w-full space-y-3 py-2">
      <Batang className="h-3.5 w-2/5" /><Batang className="h-3.5 w-3/5" /><Batang className="h-3.5 w-1/3" />
    </div>
  ),
  kartu: () => (
    <div className="w-full space-y-3">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-4 rounded-xl border border-border bg-card p-4">
          <Batang className="h-10 w-10 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2"><Batang className={`h-3.5 ${LEBAR[i]}`} /><Batang className="h-3 w-1/5" /></div>
          <Batang className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </div>
  ),
  grafik: () => (
    <div className="flex h-52 w-full items-end gap-3 px-2">
      {['h-1/3', 'h-1/2', 'h-2/5', 'h-3/4', 'h-3/5', 'h-4/5', 'h-1/2'].map((t, i) => <Batang key={i} className={`flex-1 ${t}`} />)}
    </div>
  ),
  isi: () => <Isi />,
  halaman: () => (
    <div className="w-full space-y-5">
      <div className="space-y-2"><Batang className="h-6 w-48" /><Batang className="h-3.5 w-72 max-w-full" /></div>
      <Isi />
    </div>
  ),
};

/** Kerangka muat berbentuk isi: 'tabel' | 'baris' | 'kartu' | 'grafik' | 'isi' (kartu angka + tabel) | 'halaman' (judul + isi). */
export const Kerangka = ({ bentuk = 'tabel' }) => {
  const Bentuk = BENTUK[bentuk] || BENTUK.tabel;
  return (
    <div role="status" className="kerangka-muat w-full">
      <span className="sr-only">Memuat…</span>
      <div aria-hidden="true"><Bentuk /></div>
    </div>
  );
};

/**
 * Pembungkus tanda muat. Tampilan lama: `children` dirender apa adanya.
 * Tampilan halus: diganti kerangka.
 */
export default function Memuat({ bentuk, children }) {
  return uiHalus() ? <Kerangka bentuk={bentuk} /> : children;
}
