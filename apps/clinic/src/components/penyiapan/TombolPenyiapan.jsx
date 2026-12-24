import React from 'react';
import { ArrowRight, Wand2 } from 'lucide-react';
import { bukaPenyiapan, usePenyiapan } from './penyiapanState';

const LABEL = { berjalan: 'Lanjutkan bersama Eira', selesai: 'Buka lagi penyiapan' };

/** Pintu masuk penyiapan klinik dari dashboard dan Pengaturan. Hanya dipasang di halaman manajer. */
export default function TombolPenyiapan({ className = '' }) {
  const { status } = usePenyiapan();
  if (status === 'tidak-ada') return null; // server belum punya fungsinya
  return (
    <button
      type="button" onClick={bukaPenyiapan}
      className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-accent-primary transition-colors hover:border-accent-primary ${className}`}
    >
      <Wand2 size={16} aria-hidden="true" /> {LABEL[status] || 'Siapkan bersama Eira'} <ArrowRight size={15} aria-hidden="true" />
    </button>
  );
}
