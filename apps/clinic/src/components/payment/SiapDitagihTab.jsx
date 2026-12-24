import React, { useCallback, useEffect, useState } from 'react';
import { terjemahkanGalat } from '../../utils/galatDatabase';
import { useNavigate } from 'react-router-dom';
import Memuat from '../ui/Memuat';
import { visitService } from '../../services/visitService';
import { formatDateID } from '../../utils/dateUtils';

const PER_HALAMAN = 20;

/** Kunjungan selesai yang belum punya tagihan, supaya tidak ada yang lupa ditagih (F48, M17). */
export default function SiapDitagihTab({ onJumlah }) {
  const navigate = useNavigate();
  const [baris, setBaris] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');

  const muat = useCallback(async () => {
    setMemuat(true);
    const r = await visitService.getAllVisitsWithPayments({ status: 'completed', statusBayar: 'none', page, limit: PER_HALAMAN });
    setGalat(r.success ? '' : r.error);
    setBaris(r.success ? r.data || [] : []);
    if (r.success) { setTotal(r.count || 0); onJumlah?.(r.count || 0); }
    setMemuat(false);
  }, [page, onJumlah]);
  useEffect(() => { muat(); }, [muat]);

  const halaman = Math.max(1, Math.ceil(total / PER_HALAMAN));
  const rp = (n) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(n || 0);

  if (memuat) return <Memuat bentuk="kartu"><p className="text-sm text-text-muted">Memuat…</p></Memuat>;
  if (galat) return <p role="alert" className="text-sm text-red-600">Daftar gagal dimuat: {terjemahkanGalat(galat)}</p>;
  if (!baris.length) return <div className="glass-panel p-8 text-center text-sm text-text-muted">Semua kunjungan yang selesai sudah punya tagihan.</div>;
  return (
    <div className="glass-panel overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-text-muted border-b border-border">
            <tr>{['Tanggal', 'Pasien', 'Dokter', 'Tindakan', 'Perkiraan', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-border">
            {baris.map((v) => (
              <tr key={v.id}>
                <td className="px-4 py-3 whitespace-nowrap">{formatDateID(v.tanggal_kunjungan)}</td>
                <td className="px-4 py-3"><span className="font-medium text-text-primary">{v.patient?.nama_lengkap || '-'}</span><span className="block text-xs text-text-muted">{v.patient?.no_rm}</span></td>
                <td className="px-4 py-3">{v.dokter?.full_name || '-'}</td>
                <td className="px-4 py-3">{(v.visit_treatments || []).map((t) => t.treatment?.nama_treatment).filter(Boolean).join(', ') || <span className="text-amber-700 dark:text-amber-400">Dokter belum mencatat tindakan</span>}</td>
                <td className="px-4 py-3 whitespace-nowrap">{v.visit_treatments?.length ? rp(v.visit_treatments.reduce((s, t) => s + Number(t.subtotal || 0), 0)) : '-'}</td>
                <td className="px-4 py-3 text-right">
                  <button type="button" onClick={() => navigate(`/pembayaran/${v.id}`)} className="px-3 py-1.5 rounded-lg border border-accent-primary/25 bg-accent-primary/10 text-accent-primary hover:bg-accent-primary/15 text-xs font-semibold whitespace-nowrap">Buat Tagihan</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {halaman > 1 && (
        <div className="px-4 py-3 border-t border-border flex items-center justify-between text-sm text-text-muted">
          <span>Halaman {page} dari {halaman} · {total} kunjungan</span>
          <span className="flex gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="px-3 py-1.5 rounded-lg border border-border disabled:opacity-40">Sebelumnya</button>
            <button type="button" disabled={page >= halaman} onClick={() => setPage(page + 1)} className="px-3 py-1.5 rounded-lg border border-border disabled:opacity-40">Berikutnya</button>
          </span>
        </div>
      )}
    </div>
  );
}
