import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { getTodayLocal } from '../../utils/dateUtils';
import Memuat from '../ui/Memuat';
import { FlaskConical, Receipt, CheckCircle2, RefreshCw } from 'lucide-react';
import {
  dentalLabService,
  PROSTHESIS_TYPES,
  LAB_STATUS_LABELS,
} from '../../services/dentalLabService';
import { useToast } from '../common/ToastNotification';

const formatRupiah = (n) => `Rp ${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;

function getMonthRange(ym) {
  const [y, m] = ym.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    dari: `${ym}-01`,
    sampai: `${ym}-${String(lastDay).padStart(2, '0')}`,
  };
}

/**
 * Tabel "Biaya Lab" khusus Admin di Dasbor Keuangan (B4-7).
 * Membaca dari RPC `daftar_order_lab_admin` (tanpa data pasien) + aksi `catat_biaya_lab_ke_pengeluaran`.
 */
export default function AdminLabCostsTable() {
  const toast = useToast();
  const [month, setMonth] = useState(() => getTodayLocal().slice(0, 7));
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);
  const [recordingId, setRecordingId] = useState(null);

  const loadRows = useCallback(async () => {
    setLoading(true);
    const { dari, sampai } = getMonthRange(month);
    const res = await dentalLabService.getDaftarOrderAdmin({ dari, sampai });
    if (res.success && Array.isArray(res.data)) {
      setRows(res.data);
    } else {
      setRows([]);
    }
    setLoading(false);
  }, [month]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  const totals = useMemo(() => {
    // Order yang dibatalkan tetap tampil di tabel, tetapi tidak dijumlahkan (F54).
    const aktif = rows.filter((r) => r.status !== 'batal');
    const totalBiaya = aktif.reduce((sum, r) => sum + (Number(r.lab_cost_idr) || 0), 0);
    const tercatat = aktif.filter((r) => Boolean(r.expense_id)).length;
    return { totalBiaya, tercatat, jumlah: aktif.length, batal: rows.length - aktif.length };
  }, [rows]);

  const handleRecordExpense = async (row) => {
    if (row.expense_id || row.status === 'batal' || (Number(row.lab_cost_idr) || 0) <= 0) return;
    setRecordingId(row.id);
    const res = await dentalLabService.catatBiayaKePengeluaran({ orderId: row.id });
    setRecordingId(null);
    if (res.success) {
      toast.success(`Biaya lab ${row.order_number} dicatat ke pengeluaran (kategori Lab Gigi).`);
      await loadRows();
    } else {
      toast.error(res.error || 'Gagal mencatat biaya lab ke pengeluaran');
    }
  };

  const labelProtesa = (val) => PROSTHESIS_TYPES.find((p) => p.value === val)?.label || val || '-';

  return (
    <section
      aria-label="Biaya Lab"
      className="rounded-xl border border-border bg-card p-5 md:p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FlaskConical size={18} className="text-[var(--color-accent)]" />
          <div>
            <h2 className="text-base font-semibold text-text-primary">Biaya Lab Gigi</h2>
            <p className="text-xs text-text-muted">
              Rekap order laboratorium eksternal (tanpa data pasien) &amp; pencatatan ke pengeluaran
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="month"
            aria-label="Filter bulan biaya lab"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="glass-input px-3 py-1.5 rounded-lg text-xs"
          />
          <button
            type="button"
            onClick={loadRows}
            aria-label="Muat ulang biaya lab"
            className="p-2 rounded-lg border border-border text-text-muted hover:text-text-primary"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Ringkasan Bulanan */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3 rounded-xl bg-gray-50/80 dark:bg-gray-800/40 border border-border">
          <span className="text-text-muted block">Total Biaya Lab ({month})</span>
          <span className="text-base font-semibold text-text-primary tabular-nums mt-0.5 block">
            {formatRupiah(totals.totalBiaya)}
          </span>
        </div>
        <div className="p-3 rounded-xl bg-gray-50/80 dark:bg-gray-800/40 border border-border">
          <span className="text-text-muted block">Jumlah Order</span>
          <span className="text-base font-semibold text-text-primary tabular-nums mt-0.5 block">
            {totals.jumlah} order{totals.batal ? ` (+${totals.batal} batal)` : ''}
          </span>
        </div>
        <div className="p-3 rounded-xl bg-gray-50/80 dark:bg-gray-800/40 border border-border">
          <span className="text-text-muted block">Tercatat ke Pengeluaran</span>
          <span className="text-base font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5 block">
            {totals.tercatat} / {totals.jumlah} order
          </span>
        </div>
      </div>

      {loading ? (
        <Memuat bentuk="baris"><p className="text-xs text-text-muted py-4 text-center">Memuat data biaya lab...</p></Memuat>
      ) : rows.length === 0 ? (
        <div className="text-center py-6 border border-dashed border-border rounded-xl text-xs text-text-muted">
          Tidak ada order lab pada bulan {month}.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border text-text-muted">
                <th className="py-2 pr-3 font-semibold">No. Order</th>
                <th className="py-2 px-3 font-semibold">Lab</th>
                <th className="py-2 px-3 font-semibold">Protesa</th>
                <th className="py-2 px-3 font-semibold">Status</th>
                <th className="py-2 px-3 font-semibold text-right">Biaya Lab</th>
                <th className="py-2 pl-3 font-semibold text-right">Pengeluaran</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => {
                const cost = Number(row.lab_cost_idr) || 0;
                const alreadyRecorded = Boolean(row.expense_id);
                const disabled = alreadyRecorded || cost <= 0 || recordingId === row.id;

                return (
                  <tr key={row.id} className="hover:bg-gray-50/60 dark:hover:bg-gray-800/30">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-text-primary whitespace-nowrap">
                      {row.order_number}
                    </td>
                    <td className="py-2.5 px-3 text-text-primary">{row.lab_name || '-'}</td>
                    <td className="py-2.5 px-3 text-text-muted">{labelProtesa(row.prosthesis_type)}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                        {LAB_STATUS_LABELS[row.status] || row.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-text-primary whitespace-nowrap">
                      {formatRupiah(cost)}
                    </td>
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                      {alreadyRecorded ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px]">
                          <CheckCircle2 size={12} /> Tercatat
                        </span>
                      ) : row.status === 'batal' ? (
                        <span className="text-text-muted">Tidak dihitung</span>
                      ) : (
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => handleRecordExpense(row)}
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--color-accent)] hover:bg-[var(--color-accent-secondary)] text-white font-semibold text-[11px] inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Receipt size={12} />
                          {recordingId === row.id ? 'Mencatat...' : 'Catat sebagai Pengeluaran'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
