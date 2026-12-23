import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Wallet,
  Lock,
  Unlock,
  AlertTriangle,
  CheckCircle2,
  History,
  Edit3,
  RefreshCw,
} from 'lucide-react';
import {
  cashierShiftService,
  LABEL_METODE_PEMBAYARAN,
  URUTAN_METODE_NON_TUNAI,
  PETA_NON_TUNAI_KOSONG,
  hitungTotalNonTunai,
} from '../../services/cashierShiftService';
import { formatDateID, formatLocalISO, formatRupiah, getTodayLocal } from '../../utils/dateUtils';
import { useAuth } from '../../contexts/AuthContext';

const getYesterdayLocal = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return formatLocalISO(d);
};

const parseAngkaNonNegatif = (raw) => {
  if (raw === '' || raw === null || raw === undefined) return NaN;
  const cleaned = String(raw).replace(/[^\d.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
};

/**
 * Modal Buka / Tutup Shift Kasir Harian (KV1).
 * Dapat dipakai di halaman Kasir (PaymentList) maupun Dasbor Resepsionis.
 */
export default function CashierClosingModal({
  isOpen,
  onClose,
  onShiftChanged,
  userRole: propRole,
  hanyaRiwayat = false, // Manajer: hanya riwayat & koreksi, tanpa buka/tutup kasir (F52)
}) {
  const auth = useAuth?.() || {};
  const userRole = propRole || auth.userProfile?.role || 'resepsionis';
  const isAdmin = userRole === 'admin';

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [shifts, setShifts] = useState([]);
  const [openShift, setOpenShift] = useState(null);
  const [liveSummary, setLiveSummary] = useState(null);

  // Form buka shift
  const todayStr = getTodayLocal();
  const yesterdayStr = getYesterdayLocal();
  const [shiftDateOption, setShiftDateOption] = useState(todayStr);
  const [openingCashInput, setOpeningCashInput] = useState('500000');
  const [openNotes, setOpenNotes] = useState('');

  // Form tutup shift
  const [actualCashInput, setActualCashInput] = useState('');
  const [closeNotes, setCloseNotes] = useState('');

  // Form koreksi admin (untuk shift yang sudah ditutup)
  const [correctingShift, setCorrectingShift] = useState(null);
  const [correctionCashInput, setCorrectionCashInput] = useState('');
  const [correctionNotes, setCorrectionNotes] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    const res = await cashierShiftService.getShifts({ limit: hanyaRiwayat ? 31 : 7 });
    if (!res.success) {
      setErrorMsg(res.error || 'Gagal memuat data shift kasir.');
      setShifts([]);
      setOpenShift(null);
      setLiveSummary(null);
      setLoading(false);
      return;
    }

    const daftar = res.data || [];
    setShifts(daftar);
    const aktif = daftar.find((s) => s.status === 'buka') || null;
    setOpenShift(aktif);

    if (aktif) {
      // Selaraskan pratinjau jendela shift dengan rumus F3 di server:
      // mulai dari window_end/closed_at shift tertutup sebelumnya di tanggal sama, atau awal hari WIB (null).
      const prevClosed = daftar
        .filter((s) => s.status === 'ditutup' && s.shift_date === aktif.shift_date && s.id !== aktif.id)
        .sort((a, b) => String(b.window_end || b.closed_at || '').localeCompare(String(a.window_end || a.closed_at || '')))[0];
      const prevWindowEnd = prevClosed ? (prevClosed.window_end || prevClosed.closed_at || null) : null;
      const liveRes = await cashierShiftService.getLiveShiftSummary(
        aktif.shift_date,
        aktif.opening_cash_idr,
        prevWindowEnd
      );
      if (liveRes.success && liveRes.data) {
        setLiveSummary(liveRes.data);
      } else {
        const nonTunai = aktif.expected_non_tunai_per_metode || { ...PETA_NON_TUNAI_KOSONG };
        const cashReceipts = Math.max((aktif.expected_cash_idr || 0) - (aktif.opening_cash_idr || 0), 0);
        const totalNonTunai = hitungTotalNonTunai(nonTunai);
        setLiveSummary({
          shift_date: aktif.shift_date,
          cash_receipts_idr: cashReceipts,
          expected_cash_idr: aktif.opening_cash_idr + cashReceipts,
          expected_non_tunai_per_metode: nonTunai,
          total_non_tunai_idr: totalNonTunai,
          total_penerimaan_idr: cashReceipts + totalNonTunai,
        });
      }
    } else {
      setLiveSummary(null);
    }

    setLoading(false);
  }, [hanyaRiwayat]);

  useEffect(() => {
    if (isOpen) {
      setSuccessMsg('');
      setErrorMsg('');
      setActualCashInput('');
      setCloseNotes('');
      setCorrectingShift(null);
      loadData();
    }
  }, [isOpen, loadData]);

  if (!isOpen) return null;

  const openingCash = Number(openShift?.opening_cash_idr) || 0;
  const cashReceipts = Number(liveSummary?.cash_receipts_idr) || 0;
  const expectedCash = openingCash + cashReceipts;
  const nonTunaiMap = liveSummary?.expected_non_tunai_per_metode || openShift?.expected_non_tunai_per_metode || PETA_NON_TUNAI_KOSONG;
  const totalNonTunai = hitungTotalNonTunai(nonTunaiMap);
  const totalUangMasuk = cashReceipts + totalNonTunai;

  const actualCashNum = parseAngkaNonNegatif(actualCashInput);
  const actualValid = Number.isFinite(actualCashNum) && actualCashNum >= 0;
  const variance = actualValid ? actualCashNum - expectedCash : null;
  const butuhCatatan = actualValid && variance !== 0;

  const handleOpenShift = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const modalAwal = parseAngkaNonNegatif(openingCashInput);
    if (!Number.isFinite(modalAwal) || modalAwal < 0) {
      setErrorMsg('Nominal kas awal harus berupa angka 0 atau lebih.');
      return;
    }

    setSubmitting(true);
    const res = await cashierShiftService.bukaKasir({
      openingCashIdr: modalAwal,
      shiftDate: shiftDateOption,
      catatan: openNotes,
    });
    setSubmitting(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Gagal membuka shift kasir.');
      return;
    }

    setSuccessMsg(`Shift kasir tanggal ${formatDateID(shiftDateOption)} berhasil dibuka.`);
    setOpenNotes('');
    await loadData();
    onShiftChanged?.();
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!actualValid) {
      setErrorMsg('Masukkan nominal kas fisik aktual yang valid (angka ≥ 0).');
      return;
    }

    if (butuhCatatan && !closeNotes.trim()) {
      setErrorMsg('Catatan wajib diisi apabila terdapat selisih kas.');
      return;
    }

    setSubmitting(true);
    const res = await cashierShiftService.tutupKasir({
      actualCashIdr: actualCashNum,
      catatan: closeNotes,
      shiftId: openShift?.id || null,
    });
    setSubmitting(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Gagal menutup shift kasir.');
      return;
    }

    setSuccessMsg('Shift kasir berhasil ditutup dan dikunci.');
    setActualCashInput('');
    setCloseNotes('');
    await loadData();
    onShiftChanged?.();
  };

  const handleSubmitCorrection = async (e) => {
    e.preventDefault();
    if (!correctingShift) return;
    setErrorMsg('');
    setSuccessMsg('');

    const nilaiBaru = parseAngkaNonNegatif(correctionCashInput);
    if (!Number.isFinite(nilaiBaru) || nilaiBaru < 0) {
      setErrorMsg('Nominal kas aktual koreksi tidak valid.');
      return;
    }
    if (correctionNotes.trim().length < 5) {
      setErrorMsg('Catatan koreksi wajib diisi (minimal 5 karakter).');
      return;
    }

    setSubmitting(true);
    const res = await cashierShiftService.koreksiShiftKasir({
      shiftId: correctingShift.id,
      actualCashIdr: nilaiBaru,
      catatan: correctionNotes,
    });
    setSubmitting(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Gagal menyimpan koreksi shift.');
      return;
    }

    setSuccessMsg(`Koreksi shift ${formatDateID(correctingShift.shift_date)} berhasil dicatat.`);
    setCorrectingShift(null);
    setCorrectionCashInput('');
    setCorrectionNotes('');
    await loadData();
    onShiftChanged?.();
  };

  const closedHistory = shifts.filter((s) => s.status === 'ditutup').slice(0, hanyaRiwayat ? 31 : 5);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cashier-closing-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-border bg-card text-text-primary shadow-xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header Modal */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border bg-background/50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-accent-primary/10 text-accent-primary flex items-center justify-center shrink-0">
              <Wallet size={18} />
            </div>
            <div>
              <h2 id="cashier-closing-title" className="text-base font-semibold text-text-primary">
                {hanyaRiwayat ? 'Riwayat Shift Kasir' : openShift ? 'Tutup Kasir Harian' : 'Buka Shift Kasir'}
              </h2>
              <p className="text-xs text-text-muted">
                {hanyaRiwayat
                  ? 'Periksa selisih kas dan koreksi shift yang sudah ditutup'
                  : openShift
                  ? `Shift aktif tanggal ${formatDateID(openShift.shift_date)}`
                  : 'Catat modal kas awal sebelum menerima pembayaran tunai'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={loadData}
              aria-label="Muat ulang data kasir"
              className="p-2 rounded-lg text-text-muted hover:text-text-primary hover:bg-background transition-colors"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal kasir"
              className="p-2 rounded-lg text-text-muted hover:text-text-primary hover:bg-background transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Isi Modal */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300 flex items-start gap-2"
            >
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300 flex items-start gap-2"
            >
              <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-sm text-text-muted">
              Memuat status shift kasir…
            </div>
          ) : hanyaRiwayat ? (
            closedHistory.length === 0 ? <p className="py-6 text-center text-sm text-text-muted">Belum ada shift kasir yang ditutup.</p> : null
          ) : !openShift ? (
            /* ── FORM BUKA SHIFT ─────────────────────────────────────────── */
            <form onSubmit={handleOpenShift} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-text-muted mb-1.5">
                  Tanggal Shift
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShiftDateOption(todayStr)}
                    className={`px-3 py-2.5 rounded-xl border text-sm font-medium transition-colors text-left ${
                      shiftDateOption === todayStr
                        ? 'border-accent-primary bg-accent-primary/10 text-accent-primary'
                        : 'border-border bg-background text-text-primary hover:border-text-muted/40'
                    }`}
                  >
                    <div>Hari ini</div>
                    <div className="text-xs font-normal opacity-80">{formatDateID(todayStr)}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShiftDateOption(yesterdayStr)}
                    className={`px-3 py-2.5 rounded-xl border text-sm font-medium transition-colors text-left ${
                      shiftDateOption === yesterdayStr
                        ? 'border-accent-primary bg-accent-primary/10 text-accent-primary'
                        : 'border-border bg-background text-text-primary hover:border-text-muted/40'
                    }`}
                  >
                    <div>Kemarin</div>
                    <div className="text-xs font-normal opacity-80">{formatDateID(yesterdayStr)}</div>
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="opening-cash-input"
                  className="block text-xs font-medium text-text-muted mb-1.5"
                >
                  Kas Awal (Rp)
                </label>
                <input
                  id="opening-cash-input"
                  type="number"
                  min="0"
                  step="1000"
                  required
                  value={openingCashInput}
                  onChange={(e) => setOpeningCashInput(e.target.value)}
                  placeholder="Contoh: 500000"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-text-primary tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="open-shift-notes"
                  className="block text-xs font-medium text-text-muted mb-1.5"
                >
                  Catatan Pembukaan (opsional)
                </label>
                <textarea
                  id="open-shift-notes"
                  rows={2}
                  value={openNotes}
                  onChange={(e) => setOpenNotes(e.target.value)}
                  placeholder="Misalnya: kas pecahan kecil dari brankas"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-text-primary"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-border text-sm font-medium text-text-muted hover:text-text-primary"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-accent-primary text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  <Unlock size={15} />
                  {submitting ? 'Membuka…' : 'Buka Shift Kasir'}
                </button>
              </div>
            </form>
          ) : (
            /* ── FORM TUTUP SHIFT ────────────────────────────────────────── */
            <form onSubmit={handleCloseShift} className="space-y-5">
              {/* Ringkasan Kas Tunai */}
              <div className="rounded-xl border border-border bg-background/60 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <span>Rekonsiliasi Kas Tunai</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 px-2.5 py-0.5 normal-case">
                    Shift Aktif
                  </span>
                </div>
                <dl className="space-y-1.5 text-sm tabular-nums">
                  <div className="flex justify-between">
                    <dt className="text-text-muted">Kas Awal</dt>
                    <dd className="font-medium text-text-primary">{formatRupiah(openingCash)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-text-muted">Penerimaan Tunai (Jendela Shift)</dt>
                    <dd className="font-medium text-text-primary">+ {formatRupiah(cashReceipts)}</dd>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-border text-base font-semibold">
                    <dt className="text-text-primary">Kas Diharapkan di Laci</dt>
                    <dd className="text-accent-primary">{formatRupiah(expectedCash)}</dd>
                  </div>
                </dl>
              </div>

              {/* Rincian Non-Tunai per Metode */}
              <div className="rounded-xl border border-border bg-background/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <span>Rincian Non-Tunai per Metode</span>
                  <span className="normal-case font-medium text-text-primary tabular-nums">
                    Total: {formatRupiah(totalNonTunai)}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 tabular-nums">
                  {URUTAN_METODE_NON_TUNAI.map((metode) => (
                    <div
                      key={metode}
                      className="rounded-lg border border-border bg-card px-3 py-2"
                    >
                      <div className="text-xs text-text-muted">
                        {LABEL_METODE_PEMBAYARAN[metode] || metode}
                      </div>
                      <div className="text-sm font-semibold text-text-primary mt-0.5">
                        {formatRupiah(nonTunaiMap[metode] || 0)}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between pt-2 border-t border-border text-xs text-text-muted tabular-nums">
                  <span>Total seluruh uang masuk hari shift (Tunai + Non-Tunai)</span>
                  <span className="font-semibold text-text-primary">{formatRupiah(totalUangMasuk)}</span>
                </div>
              </div>

              {/* Input Kas Fisik Aktual & Selisih */}
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="actual-cash-input"
                    className="block text-xs font-medium text-text-muted mb-1.5"
                  >
                    Kas Fisik Aktual (Hasil Hitung Laci, Rp)
                  </label>
                  <input
                    id="actual-cash-input"
                    type="number"
                    min="0"
                    step="500"
                    required
                    value={actualCashInput}
                    onChange={(e) => setActualCashInput(e.target.value)}
                    placeholder={`Contoh: ${expectedCash}`}
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-semibold text-text-primary tabular-nums"
                  />
                </div>

                {/* Indikator Selisih Langsung */}
                {actualValid && (
                  <div
                    data-testid="cashier-variance-box"
                    className={`rounded-xl border px-4 py-3 flex items-center justify-between text-sm tabular-nums ${
                      variance === 0
                        ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                        : variance > 0
                          ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                          : 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300'
                    }`}
                  >
                    <span className="font-medium">
                      {variance === 0
                        ? 'Saldo kas cocok'
                        : variance > 0
                          ? 'Selisih Lebih (Kas Aktual > Diharapkan)'
                          : 'Selisih Kurang (Kas Aktual < Diharapkan)'}
                    </span>
                    <span className="font-bold">
                      {variance > 0 ? `+${formatRupiah(variance)}` : formatRupiah(variance)}
                    </span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="close-shift-notes"
                    className="block text-xs font-medium text-text-muted mb-1.5"
                  >
                    Catatan Tutup Kasir{' '}
                    {butuhCatatan ? (
                      <span className="text-red-600 dark:text-red-400 font-semibold">
                        (Wajib diisi karena terdapat selisih kas)
                      </span>
                    ) : (
                      <span>(opsional)</span>
                    )}
                  </label>
                  <textarea
                    id="close-shift-notes"
                    rows={2}
                    required={butuhCatatan}
                    value={closeNotes}
                    onChange={(e) => setCloseNotes(e.target.value)}
                    placeholder={
                      butuhCatatan
                        ? 'Jelaskan penyebab selisih kas (mis. uang kembalian atau pembelian darurat)'
                        : 'Catatan tambahan penutupan shift (opsional)'
                    }
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-text-primary"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-border text-sm font-medium text-text-muted hover:text-text-primary"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting || !actualValid}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-accent-primary text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  <Lock size={15} />
                  {submitting ? 'Menutup…' : 'Tutup & Kunci Shift'}
                </button>
              </div>
            </form>
          )}

          {/* Form Koreksi Khusus Admin */}
          {isAdmin && correctingShift && (
            <form
              onSubmit={handleSubmitCorrection}
              className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                  Koreksi Shift {formatDateID(correctingShift.shift_date)} (Admin)
                </h3>
                <button
                  type="button"
                  onClick={() => setCorrectingShift(null)}
                  className="text-xs text-text-muted hover:text-text-primary"
                >
                  Batal
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="correction-cash-input" className="block text-xs text-text-muted mb-1">
                    Kas Aktual Koreksi (Rp)
                  </label>
                  <input
                    id="correction-cash-input"
                    type="number"
                    min="0"
                    required
                    value={correctionCashInput}
                    onChange={(e) => setCorrectionCashInput(e.target.value)}
                    className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="correction-notes-input" className="block text-xs text-text-muted mb-1">
                    Alasan Koreksi (min. 5 karakter)
                  </label>
                  <input
                    id="correction-notes-input"
                    type="text"
                    required
                    minLength={5}
                    value={correctionNotes}
                    onChange={(e) => setCorrectionNotes(e.target.value)}
                    placeholder="Contoh: salah hitung pecahan 50rb"
                    className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 disabled:opacity-50"
                >
                  Simpan Koreksi (Tercatat di Audit Log)
                </button>
              </div>
            </form>
          )}

          {/* Riwayat Shift Terakhir */}
          {closedHistory.length > 0 && (
            <div className="pt-3 border-t border-border space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-text-muted uppercase tracking-wide">
                <History size={14} />
                <span>Riwayat Shift Ditutup</span>
              </div>
              <div className="divide-y divide-border rounded-xl border border-border bg-background/40 overflow-hidden">
                {closedHistory.map((item) => (
                  <div
                    key={item.id}
                    className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <div>
                      <div className="font-semibold text-text-primary">
                        {formatDateID(item.shift_date)}
                      </div>
                      <div className="text-text-muted">
                        Diharapkan {formatRupiah(item.expected_cash_idr)} · Aktual{' '}
                        {formatRupiah(item.actual_cash_idr)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          item.variance_idr === 0
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                            : 'bg-red-500/15 text-red-700 dark:text-red-400'
                        }`}
                      >
                        Selisih: {formatRupiah(item.variance_idr)}
                      </span>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setCorrectingShift(item);
                            setCorrectionCashInput(String(item.actual_cash_idr ?? ''));
                            setCorrectionNotes('');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border bg-card text-text-primary hover:bg-background"
                        >
                          <Edit3 size={12} />
                          Koreksi
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
