import React from 'react';
import { useNavigate } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { Button } from '@dentiva/ui';

/** Alamat yang tidak ada (F1): dulu diam-diam dialihkan ke Dashboard. */
export default function TidakDitemukan({ beranda = '/' }) {
  const navigate = useNavigate();
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center gap-3 p-6">
      <SearchX size={44} className="text-text-muted" />
      <h1 className="text-xl font-semibold text-text-primary">Halaman tidak ditemukan</h1>
      <p className="text-sm text-text-muted max-w-sm">Alamat yang dibuka tidak ada atau sudah dipindahkan.</p>
      <Button onClick={() => navigate(beranda, { replace: true })}>Kembali ke Dashboard</Button>
    </div>
  );
}
