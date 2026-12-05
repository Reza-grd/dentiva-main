import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Edit3, Layers, CheckCircle2, Clock, AlertCircle, Eye } from 'lucide-react';
import {
  treatmentPlanCaseService,
  CASE_CATEGORIES,
  CASE_STATUS_LABELS,
  PAYMENT_SCHEMES,
  hitungSisa,
} from '../../services/treatmentPlanCaseService';
import TreatmentPlanCaseBuilder from './TreatmentPlanCaseBuilder';
import TreatmentPlanTimeline from './TreatmentPlanTimeline';
import LoadingSpinner from '../common/LoadingSpinner';

const formatRupiah = (n) => `Rp ${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;

const STATUS_BADGE_STYLE = {
  draft: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 border-gray-200 dark:border-gray-700',
  disetujui: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 border-blue-200 dark:border-blue-800',
  berjalan: 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300 border-teal-200 dark:border-teal-800',
  selesai: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  batal: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 border-rose-200 dark:border-rose-800',
};

/**
 * Tab "Rencana Perawatan" pada Detail Pasien (khusus dokter).
 * Menampilkan daftar paket bertahap, penyusun paket, dan linimasa progres (opsional renderTimeline).
 */
export default function TreatmentPlanTab({ patientId, renderTimeline = null }) {
  const effectiveRenderTimeline = renderTimeline || ((paket) => <TreatmentPlanTimeline paket={paket} />);
  const [loading, setLoading] = useState(true);
  const [cases, setCases] = useState([]);
  const [error, setError] = useState('');
  const [mode, setMode] = useState('list'); // 'list' | 'create' | 'edit' | 'timeline'
  const [selectedCase, setSelectedCase] = useState(null);

  const loadCases = useCallback(async () => {
    setLoading(true);
    setError('');
    const res = await treatmentPlanCaseService.getCasesByPatient(patientId);
    if (res.success) {
      setCases(res.data || []);
    } else {
      setError(res.error || 'Gagal memuat rencana perawatan');
    }
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    loadCases();
  }, [loadCases]);

  const handleSaved = async () => {
    setMode('list');
    setSelectedCase(null);
    await loadCases();
  };

  if (loading) {
    return (
      <div className="glass-panel p-8 flex justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  if (mode === 'create' || mode === 'edit') {
    return (
      <div className="glass-panel p-6">
        <TreatmentPlanCaseBuilder
          patientId={patientId}
          existingCase={mode === 'edit' ? selectedCase : null}
          onSaved={handleSaved}
          onCancel={() => {
            setMode('list');
            setSelectedCase(null);
          }}
        />
      </div>
    );
  }

  if (mode === 'timeline' && selectedCase && effectiveRenderTimeline) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setMode('list');
              setSelectedCase(null);
            }}
            className="text-sm font-semibold text-[var(--color-accent)] hover:underline"
          >
            ← Kembali ke Daftar Paket
          </button>
          <button
            type="button"
            onClick={() => setMode('edit')}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 flex items-center gap-1.5"
          >
            <Edit3 size={14} /> Edit Paket
          </button>
        </div>
        {effectiveRenderTimeline(selectedCase, loadCases)}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="glass-panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
            <Layers size={20} className="text-[var(--color-accent)]" />
            Rencana Perawatan Bertahap &amp; Cicilan
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Susun paket perawatan multi-kunjungan (behel, implan, PSA, estetika) dan jadwal termin cicilannya.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSelectedCase(null);
            setMode('create');
          }}
          className="px-4 py-2 rounded-xl text-sm font-semibold bg-[var(--color-accent)] hover:bg-[var(--color-accent-secondary)] text-white flex items-center gap-2 self-start sm:self-auto shadow-sm"
        >
          <Plus size={16} /> Buat Paket Baru
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {cases.length === 0 ? (
        <div className="glass-panel p-10 text-center space-y-3">
          <Layers className="mx-auto text-gray-300 dark:text-gray-600" size={44} />
          <h3 className="text-base font-semibold text-gray-800 dark:text-gray-200">
            Belum ada paket rencana perawatan
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 max-w-md mx-auto">
            Tambahkan paket perawatan bertahap untuk melacak tahapan klinis, foto progres, serta pembayaran cicilan pasien.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {cases.map((paket) => {
            const sisa = hitungSisa(paket);
            const doneStages = (paket.stages || []).filter((s) => s.status === 'selesai').length;
            const totalStages = (paket.stages || []).length;
            const catLabel = CASE_CATEGORIES.find((c) => c.value === paket.category)?.label || paket.category;
            const schemeLabel = PAYMENT_SCHEMES.find((p) => p.value === paket.payment_scheme)?.label || paket.payment_scheme;

            return (
              <div
                key={paket.id}
                className="glass-panel p-5 space-y-4 hover:border-[var(--color-accent)]/40 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                        {paket.title}
                      </h3>
                      <span
                        className={`text-[max(0.786rem,10.5px)] font-semibold px-2.5 py-0.5 rounded-full border ${
                          STATUS_BADGE_STYLE[paket.status] || STATUS_BADGE_STYLE.draft
                        }`}
                      >
                        {CASE_STATUS_LABELS[paket.status] || paket.status}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {catLabel} • {schemeLabel}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {effectiveRenderTimeline && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCase(paket);
                          setMode('timeline');
                        }}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-teal-50 hover:bg-teal-100 dark:bg-teal-500/15 dark:hover:bg-teal-500/25 text-teal-700 dark:text-teal-300 flex items-center gap-1.5"
                      >
                        <Eye size={14} /> Linimasa
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCase(paket);
                        setMode('edit');
                      }}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 flex items-center gap-1.5"
                    >
                      <Edit3 size={14} /> Kelola
                    </button>
                  </div>
                </div>

                {/* Ringkasan Progres Tahap & Bayar */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-gray-50/80 dark:bg-gray-800/40 border border-gray-100 dark:border-gray-800">
                    <span className="text-gray-500 dark:text-gray-400 block">Progres Tahap</span>
                    <span className="font-semibold text-gray-900 dark:text-white flex items-center gap-1.5 mt-1">
                      <CheckCircle2 size={14} className="text-emerald-500" />
                      {doneStages} / {totalStages} tahap selesai
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-gray-50/80 dark:bg-gray-800/40 border border-gray-100 dark:border-gray-800">
                    <span className="text-gray-500 dark:text-gray-400 block">Terbayar / Nilai Paket</span>
                    <span className="font-semibold text-gray-900 dark:text-white block mt-1">
                      {formatRupiah(sisa.totalPaid)} / {formatRupiah(sisa.totalAgreed)}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-gray-50/80 dark:bg-gray-800/40 border border-gray-100 dark:border-gray-800">
                    <span className="text-gray-500 dark:text-gray-400 block">Sisa Pembayaran</span>
                    <span className="font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5 mt-1">
                      <Clock size={14} />
                      {formatRupiah(sisa.sisaPaket)} ({sisa.persenBayar}%)
                    </span>
                  </div>
                </div>

                {/* Progress Bar Pembayaran */}
                <div className="w-full h-2 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden">
                  <div
                    className="h-full bg-teal-500 transition-all duration-300"
                    style={{ width: `${sisa.persenBayar}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
