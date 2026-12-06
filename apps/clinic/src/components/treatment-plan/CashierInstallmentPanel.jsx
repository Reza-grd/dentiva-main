import React, { useState, useEffect, useCallback } from 'react';
import {
  Layers,
  CreditCard,
  AlertTriangle,
  RefreshCw,
  RotateCcw,
  CheckCircle2,
  Calendar,
  History,
  X,
} from 'lucide-react';
import {
  treatmentPlanCaseService,
  INSTALLMENT_STATUS_LABELS,
} from '../../services/treatmentPlanCaseService';
import { useToast } from '../common/ToastNotification';

const formatRupiah = (n) => `Rp ${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;

const formatTanggal = (iso) => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
};

/**
 * Panel "Cicilan pasien" di halaman Kasir (khusus resepsionis).
 * Membaca HANYA dari RPC `rencana_untuk_kasir` (tanpa gigi/catatan/diagnosis).
 */
export default function CashierInstallmentPanel({
  patientId,
  isPaymentLocked = false,
  selectedInstallment = null,
  onSelectInstallment,
  onClearInstallment,
  failedAllocation = null,
  onRetryAllocation,
  retryingAllocation = false,
  refreshKey = 0,
}) {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState([]);
  const [allocationsByInst, setAllocationsByInst] = useState({});
  const [draftAmountByInst, setDraftAmountByInst] = useState({});
  const [expandedHistoryId, setExpandedHistoryId] = useState(null);
  const [voidTarget, setVoidTarget] = useState(null);
  const [voidReason, setVoidReason] = useState('');
  const [voiding, setVoiding] = useState(false);

  const loadPlans = useCallback(async () => {
    if (!patientId) {
      setPlans([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const res = await treatmentPlanCaseService.getRencanaUntukKasir(patientId);
    if (res.success && Array.isArray(res.data)) {
      setPlans(res.data);

      const allInstIds = res.data.flatMap((p) => (p.installments || []).map((i) => i.id));
      const initialAmounts = {};
      res.data.forEach((p) => {
        (p.installments || []).forEach((inst) => {
          const sisa = Math.max(0, (Number(inst.amount_due_idr) || 0) - (Number(inst.amount_paid_idr) || 0));
          initialAmounts[inst.id] = sisa;
        });
      });
      setDraftAmountByInst(initialAmounts);

      if (allInstIds.length > 0) {
        const allocRes = await treatmentPlanCaseService.getInstallmentAllocations(allInstIds);
        if (allocRes.success && Array.isArray(allocRes.data)) {
          const grouped = {};
          allocRes.data.forEach((a) => {
            if (!grouped[a.installment_id]) grouped[a.installment_id] = [];
            grouped[a.installment_id].push(a);
          });
          setAllocationsByInst(grouped);
        }
      } else {
        setAllocationsByInst({});
      }
    } else {
      setPlans([]);
    }
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans, refreshKey]);

  const handleApplyToBill = (plan, inst) => {
    if (isPaymentLocked) return;
    const sisaTermin = Math.max(0, (Number(inst.amount_due_idr) || 0) - (Number(inst.amount_paid_idr) || 0));
    const nominal = Math.round(Number(draftAmountByInst[inst.id]) || 0);
    if (nominal <= 0) {
      toast.error('Nominal cicilan harus lebih dari Rp 0.');
      return;
    }
    if (nominal > sisaTermin) {
      toast.error(`Nominal melebihi sisa termin (${formatRupiah(sisaTermin)}).`);
      return;
    }
    const sisaPaketSaatIni = Math.max(0, (Number(plan.total_agreed_idr) || 0) - (Number(plan.total_paid_idr) || 0));
    const sisaPaketSetelah = Math.max(0, sisaPaketSaatIni - nominal);
    onSelectInstallment?.({
      caseId: plan.id,
      caseTitle: plan.title,
      installmentId: inst.id,
      label: inst.label,
      amountIdr: nominal,
      sisaPaketSetelah,
    });
  };

  const handleConfirmVoid = async (e) => {
    e.preventDefault();
    if (!voidTarget) return;
    const trimmed = voidReason.trim();
    if (trimmed.length < 5) {
      toast.error('Alasan pembatalan alokasi wajib minimal 5 karakter.');
      return;
    }
    setVoiding(true);
    const res = await treatmentPlanCaseService.batalkanAlokasi({
      alokasiId: voidTarget.id,
      alasan: trimmed,
    });
    setVoiding(false);
    if (res.success) {
      toast.success('Alokasi cicilan berhasil dibatalkan.');
      setVoidTarget(null);
      setVoidReason('');
      await loadPlans();
    } else {
      toast.error(res.error || 'Gagal membatalkan alokasi cicilan.');
    }
  };

  if (loading) {
    return (
      <div className="glass-panel p-4 text-xs text-gray-500 dark:text-gray-400">
        Memuat cicilan pasien...
      </div>
    );
  }

  if (plans.length === 0 && !failedAllocation) {
    return null;
  }

  return (
    <div className="glass-panel p-5 space-y-4 border border-teal-200/70 dark:border-teal-800/50">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers size={18} className="text-[var(--color-accent)]" />
          <div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              Cicilan Pasien
            </h3>
            <p className="text-[max(0.786rem,10.5px)] text-gray-500 dark:text-gray-400">
              Pilih termin untuk ditagihkan sebagai biaya tambahan pada kunjungan ini.
            </p>
          </div>
        </div>
        {selectedInstallment && !isPaymentLocked && (
          <button
            type="button"
            onClick={onClearInstallment}
            className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1"
          >
            <X size={13} /> Lepas cicilan dari tagihan
          </button>
        )}
      </div>

      {/* Info bila pembayaran kunjungan sudah lunas/terkunci (A1) */}
      {isPaymentLocked && (
        <div
          role="status"
          className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 font-medium"
        >
          Pembayaran kunjungan ini sudah lunas. Tagihkan termin pada kunjungan berikutnya.
        </div>
      )}

      {/* Banner Retry bila alokasi RPC gagal setelah pembayaran lunas */}
      {failedAllocation && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-700 text-xs space-y-2"
        >
          <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-semibold">
                Pembayaran sudah tercatat lunas, namun alokasi cicilan gagal:
              </p>
              <p className="mt-0.5 font-mono text-[max(0.786rem,10.5px)]">{failedAllocation.error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetryAllocation}
            disabled={retryingAllocation}
            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw size={13} className={retryingAllocation ? 'animate-spin' : ''} />
            {retryingAllocation ? 'Mengalokasikan...' : 'Alokasikan ulang'}
          </button>
        </div>
      )}

      {/* Daftar Paket Non-Klinis */}
      <div className="space-y-4">
        {plans.map((plan) => {
          const nextStage = (plan.stages || []).find(
            (s) => s.status === 'dijadwalkan' || s.status === 'rencana'
          );
          const sisaPaket = Math.max(0, (Number(plan.total_agreed_idr) || 0) - (Number(plan.total_paid_idr) || 0));

          return (
            <div
              key={plan.id}
              className="p-4 rounded-xl bg-gray-50/90 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-700/70 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
                    {plan.title}
                  </h4>
                  {nextStage && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1 mt-0.5">
                      <Calendar size={12} />
                      Tahap berikut: {nextStage.title}
                      {nextStage.target_date ? ` (${formatTanggal(nextStage.target_date)})` : ''}
                    </p>
                  )}
                </div>
                <div className="text-left sm:text-right text-xs">
                  <span className="text-gray-500 dark:text-gray-400">Terbayar: </span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {formatRupiah(plan.total_paid_idr)} / {formatRupiah(plan.total_agreed_idr)}
                  </span>
                  <span className="block text-[max(0.786rem,10.5px)] font-semibold text-amber-700 dark:text-amber-400">
                    Sisa paket: {formatRupiah(sisaPaket)}
                  </span>
                </div>
              </div>

              {/* Daftar Termin */}
              <div className="space-y-2">
                {(plan.installments || []).map((inst) => {
                  const sisaTermin = Math.max(
                    0,
                    (Number(inst.amount_due_idr) || 0) - (Number(inst.amount_paid_idr) || 0)
                  );
                  const canPay =
                    sisaTermin > 0 && inst.status !== 'lunas' && inst.status !== 'batal';
                  const isSelected = selectedInstallment?.installmentId === inst.id;
                  const history = allocationsByInst[inst.id] || [];

                  return (
                    <div
                      key={inst.id}
                      className={`p-3 rounded-xl border text-xs space-y-2 transition-colors ${
                        isSelected
                          ? 'bg-teal-50/80 dark:bg-teal-500/15 border-teal-400 dark:border-teal-600'
                          : 'bg-white dark:bg-gray-900/70 border-gray-200 dark:border-gray-700'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-gray-900 dark:text-white">
                              {inst.label}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[max(0.714rem,10.5px)] font-semibold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                              {INSTALLMENT_STATUS_LABELS[inst.status] || inst.status}
                            </span>
                          </div>
                          <p className="text-[max(0.786rem,10.5px)] text-gray-500 dark:text-gray-400 mt-0.5">
                            Jatuh tempo: {formatTanggal(inst.due_date)} • Tagihan: {formatRupiah(inst.amount_due_idr)} • Sisa: {formatRupiah(sisaTermin)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {canPay && (
                            <>
                              <input
                                type="number"
                                min="1000"
                                max={sisaTermin}
                                step="1000"
                                aria-label={`Nominal ${inst.label}`}
                                disabled={isPaymentLocked}
                                value={draftAmountByInst[inst.id] ?? sisaTermin}
                                onChange={(e) =>
                                  setDraftAmountByInst((prev) => ({
                                    ...prev,
                                    [inst.id]: Number(e.target.value) || 0,
                                  }))
                                }
                                className="glass-input w-28 px-2 py-1 rounded-lg text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                              />
                              <button
                                type="button"
                                disabled={isPaymentLocked}
                                onClick={() => handleApplyToBill(plan, inst)}
                                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1 transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                                  isSelected
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-[var(--color-accent)] hover:bg-[var(--color-accent-secondary)] text-white'
                                }`}
                              >
                                {isSelected ? (
                                  <>
                                    <CheckCircle2 size={13} /> Masuk Tagihan
                                  </>
                                ) : (
                                  <>
                                    <CreditCard size={13} /> Bayar Termin
                                  </>
                                )}
                              </button>
                            </>
                          )}
                          {history.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedHistoryId(expandedHistoryId === inst.id ? null : inst.id)
                              }
                              className="px-2 py-1.5 rounded-lg text-[max(0.786rem,10.5px)] font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 flex items-center gap-1"
                            >
                              <History size={12} /> Riwayat ({history.length})
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Riwayat Alokasi & Aksi Batalkan Alokasi */}
                      {expandedHistoryId === inst.id && history.length > 0 && (
                        <div className="pt-2 border-t border-gray-100 dark:border-gray-800 space-y-1.5">
                          {history.map((alok) => (
                            <div
                              key={alok.id}
                              className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-gray-50 dark:bg-gray-800/60 text-[max(0.786rem,10.5px)]"
                            >
                              <div>
                                <span className="font-semibold text-gray-900 dark:text-white">
                                  {formatRupiah(alok.amount_idr)}
                                </span>
                                <span className="text-gray-500 dark:text-gray-400 ml-2">
                                  {formatTanggal(alok.created_at)}
                                </span>
                                {alok.voided_at && (
                                  <span className="ml-2 text-rose-600 dark:text-rose-400 font-semibold">
                                    (Dibatalkan: {alok.void_reason})
                                  </span>
                                )}
                              </div>
                              {!alok.voided_at && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setVoidTarget(alok);
                                    setVoidReason('');
                                  }}
                                  className="px-2 py-1 rounded text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 font-semibold flex items-center gap-1"
                                >
                                  <RotateCcw size={11} /> Batalkan alokasi
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Alasan Batalkan Alokasi */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmVoid}
            className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4"
          >
            <h4 className="text-base font-semibold text-gray-900 dark:text-white">
              Batalkan Alokasi Cicilan
            </h4>
            <p className="text-xs text-gray-600 dark:text-gray-400">
              Nominal alokasi: <strong>{formatRupiah(voidTarget.amount_idr)}</strong>. Pembatalan dicatat pada log audit.
            </p>
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Alasan Pembatalan (wajib, minimal 5 karakter) *
              </label>
              <textarea
                rows={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Contoh: Salah pilih termin cicilan pasien"
                className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                required
                minLength={5}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                disabled={voiding}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={voiding || voidReason.trim().length < 5}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
              >
                {voiding ? 'Memproses...' : 'Konfirmasi Batalkan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
