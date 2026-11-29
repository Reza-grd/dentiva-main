import React, { useState, useEffect, useCallback } from 'react';
import { Layers, AlertCircle, CheckCircle2, Wallet } from 'lucide-react';
import { treatmentPlanCaseService } from '../../services/treatmentPlanCaseService';

const formatRupiah = (n) => `Rp ${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;

/**
 * Kartu Admin di Dasbor Keuangan: "Piutang rencana perawatan".
 * Menampilkan angka agregat saja dari RPC `ringkasan_piutang_rencana()` (tanpa data pasien/klinis).
 */
export default function TreatmentPlanReceivablesCard() {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    const res = await treatmentPlanCaseService.getRingkasanPiutangRencana();
    if (res.success && res.data && typeof res.data === 'object') {
      setSummary(res.data);
    } else {
      setSummary(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  if (loading) {
    return (
      <section className="rounded-xl border border-border bg-card p-5 md:p-6 animate-pulse">
        <div className="h-4 w-48 bg-gray-200 dark:bg-gray-800 rounded mb-4" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 bg-gray-100 dark:bg-gray-800/60 rounded-xl" />
          ))}
        </div>
      </section>
    );
  }

  // Peran selain admin mendapat null dari RPC — jangan tampilkan kartu
  if (!summary) return null;

  const paketAktif = Number(summary.paket_aktif) || 0;
  const paketSelesai = Number(summary.paket_selesai) || 0;
  const nilaiAktif = Number(summary.nilai_paket_aktif_idr) || 0;
  const terbayar = Number(summary.terbayar_idr) || 0;
  const piutangJatuhTempo = Number(summary.piutang_jatuh_tempo_idr) || 0;
  const sisaPiutangTotal = Math.max(0, nilaiAktif - terbayar);
  const persenTertagih = nilaiAktif > 0 ? Math.min(100, Math.round((terbayar / nilaiAktif) * 100)) : 0;

  return (
    <section
      aria-label="Piutang rencana perawatan"
      className="rounded-xl border border-border bg-card p-5 md:p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers size={18} className="text-[var(--color-accent)]" />
          <div>
            <h2 className="text-base font-semibold text-text-primary">
              Piutang Rencana Perawatan
            </h2>
            <p className="text-xs text-text-muted">
              Ringkasan agregat paket bertahap &amp; cicilan aktif klinik (tanpa data klinis pasien)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
            {paketAktif} Paket Aktif
          </span>
          <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
            <CheckCircle2 size={12} /> {paketSelesai} Selesai
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-gray-50/80 dark:bg-gray-800/40 border border-border">
          <p className="text-xs text-text-muted">Nilai Paket Aktif</p>
          <p className="text-lg font-semibold text-text-primary tabular-nums mt-1">
            {formatRupiah(nilaiAktif)}
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-gray-50/80 dark:bg-gray-800/40 border border-border">
          <p className="text-xs text-text-muted flex items-center gap-1">
            <Wallet size={12} /> Sudah Terbayar ({persenTertagih}%)
          </p>
          <p className="text-lg font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
            {formatRupiah(terbayar)}
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-gray-50/80 dark:bg-gray-800/40 border border-border">
          <p className="text-xs text-text-muted">Sisa Piutang Berjalan</p>
          <p className="text-lg font-semibold text-text-primary tabular-nums mt-1">
            {formatRupiah(sisaPiutangTotal)}
          </p>
        </div>

        <div
          className={`p-3.5 rounded-xl border ${
            piutangJatuhTempo > 0
              ? 'bg-rose-50/80 dark:bg-rose-500/10 border-rose-200 dark:border-rose-800'
              : 'bg-gray-50/80 dark:bg-gray-800/40 border-border'
          }`}
        >
          <p className="text-xs text-text-muted flex items-center gap-1">
            {piutangJatuhTempo > 0 && <AlertCircle size={12} className="text-rose-600 dark:text-rose-400" />}
            Piutang Jatuh Tempo
          </p>
          <p
            className={`text-lg font-semibold tabular-nums mt-1 ${
              piutangJatuhTempo > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-text-primary'
            }`}
          >
            {formatRupiah(piutangJatuhTempo)}
          </p>
        </div>
      </div>

      {/* Bar Kolektibilitas */}
      <div>
        <div className="flex justify-between text-xs text-text-muted mb-1">
          <span>Progres kolektibilitas paket aktif</span>
          <span className="tabular-nums font-semibold">{persenTertagih}%</span>
        </div>
        <div className="h-2 rounded-full bg-border overflow-hidden">
          <div
            className="h-full rounded-full bg-teal-500 transition-all duration-300"
            style={{ width: `${persenTertagih}%` }}
          />
        </div>
      </div>
    </section>
  );
}
