import React, { useCallback, useEffect, useState } from 'react';
import { terjemahkanGalat } from '../../utils/galatDatabase';
import Memuat from '../ui/Memuat';
import {
  Calculator,
  CheckCircle2,
  Download,
  FileText,
  Lock,
  Pencil,
  Receipt,
  AlertTriangle,
  Info,
  X,
  Loader2,
  Eye,
} from 'lucide-react';
import { Card, CardContent, Button, Badge } from '@dentiva/ui';
import { useToast } from '../common/ToastNotification';
import { useClinicSettings } from '../../contexts/ClinicSettingsContext';
import { getTodayLocal } from '../../utils/dateUtils';
import {
  payrollService,
  STAFF_CATEGORY_LABELS,
  getCompensationSchemeLabel,
  MODAL_DEDUCTION_MODE_LABELS,
  PAYROLL_STATUS_LABELS,
  DETAIL_KIND_LABELS,
  formatRupiahPayroll,
  formatPeriodeBulan,
  formatTarifFee,
  getFeeBasisLabel,
} from '../../services/payrollService';
import { unduhSlipGajiPdf, unduhSlipGajiSemuaPdf } from '../../utils/payrollSlipPdf';

const inputCls =
  'w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]';
const labelCls = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';

function statusBadgeVariant(status) {
  if (status === 'dibayar') return 'success';
  if (status === 'disetujui') return 'info';
  return 'warning';
}

function formatTanggalPendek(d) {
  if (!d) return '-';
  const dt = new Date(`${String(d).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function PayrollRunPage() {
  const toast = useToast();
  const { settings: clinicSettings } = useClinicSettings() || {};

  const [month, setMonth] = useState(() => getTodayLocal().slice(0, 7));
  const [run, setRun] = useState(null);
  const [items, setItems] = useState([]);
  const [adaOverheadGaji, setAdaOverheadGaji] = useState(false);
  const [koreksiLintasPeriode, setKoreksiLintasPeriode] = useState([]);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [loadError, setLoadError] = useState('');

  // Modal rincian fee staf
  const [detailItem, setDetailItem] = useState(null);
  const [details, setDetails] = useState([]);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Modal edit bonus / potongan manual
  const [editItem, setEditItem] = useState(null);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Dialog konfirmasi Setujui / Catat Pengeluaran
  const [confirmAction, setConfirmAction] = useState(null); // 'approve' | 'pay' | null
  const [finalizing, setFinalizing] = useState(false);

  // Unduh semua PDF
  const [downloadingAll, setDownloadingAll] = useState(false);

  const loadPeriod = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const res = await payrollService.getPayrollRunByPeriod(month);
    setLoading(false);
    if (!res.success) {
      setLoadError(res.error || 'Gagal memuat data penggajian periode ini.');
      setRun(null);
      setItems([]);
      return;
    }
    setRun(res.data.run);
    setItems(res.data.items || []);
    if (Array.isArray(res.data.run?.koreksi_lintas_periode)) {
      setKoreksiLintasPeriode(res.data.run.koreksi_lintas_periode);
    }
  }, [month]);

  useEffect(() => {
    setKoreksiLintasPeriode([]);
    loadPeriod();
  }, [loadPeriod]);

  const handleHitung = async () => {
    setCalculating(true);
    const res = await payrollService.hitungPayrollPeriode(month);
    setCalculating(false);
    if (!res.success) {
      toast.error(res.error || 'Gagal menghitung penggajian periode ini.');
      return;
    }
    setAdaOverheadGaji(Boolean(res.data?.ada_overhead_gaji));
    setKoreksiLintasPeriode(
      Array.isArray(res.data?.koreksi_lintas_periode) ? res.data.koreksi_lintas_periode : []
    );
    toast.success(
      `Penggajian ${formatPeriodeBulan(month)} berhasil dihitung (${res.data?.jumlah_staf ?? 0} staf).`
    );
    await loadPeriod();
  };

  const openDetails = async (item) => {
    setDetailItem(item);
    setDetails([]);
    setLoadingDetails(true);
    const res = await payrollService.getPayrollFeeDetails(item.id);
    setLoadingDetails(false);
    if (res.success) {
      setDetails(res.data || []);
    } else {
      toast.error(res.error || 'Gagal memuat rincian fee.');
    }
  };

  const openEditManual = (item) => {
    setEditError('');
    setEditItem({
      id: item.id,
      staff_name_snapshot: item.staff_name_snapshot,
      manual_bonus_idr: Number(item.manual_bonus_idr || 0),
      manual_deduction_idr: Number(item.manual_deduction_idr || 0),
      notes: item.notes || '',
    });
  };

  const handleSaveManual = async (e) => {
    e.preventDefault();
    setSavingEdit(true);
    setEditError('');
    const res = await payrollService.updatePayrollItemManual(editItem.id, {
      manual_bonus_idr: Number(editItem.manual_bonus_idr || 0),
      manual_deduction_idr: Number(editItem.manual_deduction_idr || 0),
      notes: editItem.notes,
    });
    setSavingEdit(false);
    if (!res.success) {
      setEditError(res.error || 'Gagal menyimpan penyesuaian manual.');
      return;
    }
    toast.success('Bonus, potongan, dan catatan slip diperbarui.');
    setEditItem(null);
    await loadPeriod();
  };

  const handleConfirmFinalisasi = async () => {
    if (!run || !confirmAction) return;
    const catatExpense = confirmAction === 'pay';
    setFinalizing(true);
    const res = await payrollService.finalisasiPayroll(run.id, catatExpense);
    setFinalizing(false);
    if (!res.success) {
      toast.error(res.error || 'Gagal memfinalisasi periode penggajian.');
      return;
    }
    toast.success(
      catatExpense
        ? 'Penggajian ditandai dibayar dan dicatat ke Pengeluaran (kategori Gaji).'
        : 'Periode penggajian disetujui & dikunci. Slip kini terlihat oleh staf.'
    );
    setConfirmAction(null);
    await loadPeriod();
  };

  const handleUnduhSlipStaf = async (item) => {
    const res = await payrollService.getPayrollFeeDetails(item.id);
    const det = res.success ? res.data : [];
    unduhSlipGajiPdf({
      item,
      details: det,
      run: run || { period_month: `${month}-01`, status: 'draft' },
      clinic: clinicSettings || {},
    });
    toast.success(`Slip gaji ${item.staff_name_snapshot} diunduh.`);
  };

  const handleUnduhSemuaSlip = async () => {
    if (!items.length) return;
    setDownloadingAll(true);
    try {
      const entries = await Promise.all(
        items.map(async (it) => {
          const res = await payrollService.getPayrollFeeDetails(it.id);
          return [it.id, res.success ? res.data : []];
        })
      );
      const detailsByItem = Object.fromEntries(entries);
      unduhSlipGajiSemuaPdf({
        items,
        detailsByItem,
        run: run || { period_month: `${month}-01`, status: 'draft' },
        clinic: clinicSettings || {},
      });
      toast.success(`Slip gaji semua staf (${items.length}) berhasil diunduh.`);
    } finally {
      setDownloadingAll(false);
    }
  };

  const isDraft = !run || run.status === 'draft';
  const isPaid = run?.status === 'dibayar';

  return (
    <div className="space-y-6">
      {/* Header & Kontrol Periode */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Calculator size={22} className="text-[var(--color-accent)]" />
              Hitung Penggajian & Fee Staf
            </h2>
            <Badge variant="outline" className="text-xs">
              {getFeeBasisLabel(run)}
            </Badge>
            {run && (
              <Badge variant={statusBadgeVariant(run.status)}>
                {PAYROLL_STATUS_LABELS[run.status] || run.status}
              </Badge>
            )}
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Hitung gaji pokok, tunjangan, dan fee resmi dari server berdasarkan uang yang diterima
            pada periode terpilih.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="payroll-period-month" className="sr-only">
            Pilih Bulan Penggajian
          </label>
          <input
            id="payroll-period-month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
          />

          <Button
            variant="primary"
            onClick={handleHitung}
            disabled={calculating || !isDraft}
            title={!isDraft ? 'Periode sudah dikunci dan tidak dapat dihitung ulang' : ''}
          >
            {calculating ? (
              <>
                <Loader2 size={16} className="mr-2 animate-spin" />
                Menghitung...
              </>
            ) : (
              <>
                <Calculator size={16} className="mr-2" />
                {run ? 'Hitung Ulang' : 'Hitung Gaji & Fee'}
              </>
            )}
          </Button>

          {run && items.length > 0 && (
            <Button
              variant="outline"
              onClick={handleUnduhSemuaSlip}
              disabled={downloadingAll}
            >
              <Download size={16} className="mr-2" />
              {downloadingAll ? 'Menyiapkan PDF...' : 'Unduh Semua Slip PDF'}
            </Button>
          )}
        </div>
      </div>

      {/* Peringatan T3: koreksi pembayaran lintas periode (non-clawback otomatis, tanpa PHI) */}
      {koreksiLintasPeriode.length > 0 && (
        <div
          role="alert"
          data-testid="payroll-t3-warning"
          className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm text-amber-900 dark:text-amber-200 space-y-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle size={18} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-semibold">
                Ada koreksi pembayaran dari periode sebelumnya. Sesuaikan lewat potongan manual bila perlu.
              </p>
              <p className="text-xs mt-0.5 opacity-90">
                Sistem tidak memotong fee periode sebelumnya secara otomatis. Tinjau daftar koreksi berikut (tanpa data pasien):
              </p>
            </div>
          </div>
          <div className="overflow-x-auto rounded-lg border border-amber-200 dark:border-amber-800/70 bg-white/80 dark:bg-gray-900/50">
            <table className="w-full text-xs text-left">
              <thead className="bg-amber-100/60 dark:bg-amber-900/30 text-amber-900 dark:text-amber-200 uppercase">
                <tr>
                  <th className="px-3 py-2">Tanggal Koreksi</th>
                  <th className="px-3 py-2 text-right">Selisih (Delta)</th>
                  <th className="px-3 py-2">Staf Terkait</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-200/70 dark:divide-amber-800/50 tabular-nums">
                {koreksiLintasPeriode.map((k, idx) => (
                  <tr key={k.payment_id || idx}>
                    <td className="px-3 py-2 whitespace-nowrap font-medium">
                      {formatTanggalPendek(k.tanggal)}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap font-semibold text-red-700 dark:text-red-400">
                      {formatRupiahPayroll(k.delta_idr)}
                    </td>
                    <td className="px-3 py-2">
                      {Array.isArray(k.staf_terkait) && k.staf_terkait.length > 0
                        ? k.staf_terkait.join(', ')
                        : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Peringatan anti hitung ganda overhead gaji */}
      {adaOverheadGaji && !isPaid && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-3"
        >
          <AlertTriangle size={18} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">Perhatian potensi hitung ganda biaya gaji</p>
            <p className="text-xs mt-0.5">
              Biaya gaji terdeteksi pada pengaturan overhead bulanan klinik. Bila Anda mencatat
              penggajian ini ke Pengeluaran, laporan profitabilitas bisa menghitung biaya gaji dua
              kali.
            </p>
          </div>
        </div>
      )}

      {/* Catatan batasan K5 */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-800/40 p-3.5 text-xs text-gray-600 dark:text-gray-300 flex items-start gap-2.5">
        <Info size={16} className="shrink-0 mt-0.5 text-[var(--color-accent)]" />
        <p>
          Fee dihitung otomatis dari <strong>uang yang diterima</strong> pada bulan{' '}
          <strong>{formatPeriodeBulan(month)}</strong> (zona WIB). Tagihan yang dibayar sebagian dihitung
          sebesar uang yang masuk, dan cicilan paket perawatan ikut menjadi dasar fee dokter paketnya.
          Gunakan kolom <strong>Bonus Manual</strong> saat draf untuk penyesuaian.
        </p>
      </div>

      {/* Konten Utama */}
      {loading ? (
        <Card>
          <CardContent className="p-8 flex items-center justify-center text-gray-500 dark:text-gray-400 gap-2"><Memuat bentuk="baris"><Loader2 size={18} className="animate-spin" />
            Memuat periode penggajian...</Memuat></CardContent>
        </Card>
      ) : loadError ? (
        <Card>
          <CardContent className="p-6 text-center text-red-600 dark:text-red-400">
            <p className="text-sm">{terjemahkanGalat(loadError)}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={loadPeriod}>
              Muat Ulang
            </Button>
          </CardContent>
        </Card>
      ) : !run ? (
        <Card>
          <CardContent className="keadaan-kosong p-10 text-center space-y-3">
            <FileText size={36} className="mx-auto text-gray-400" />
            <h3 className="text-base font-semibold text-gray-900 dark:text-white">
              Belum ada perhitungan untuk {formatPeriodeBulan(month)}
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto">
              Klik tombol &ldquo;Hitung Gaji &amp; Fee&rdquo; untuk menghitung gaji pokok,
              tunjangan, dan fee seluruh staf aktif dari uang yang diterima bulan ini.
            </p>
            <Button variant="primary" onClick={handleHitung} disabled={calculating}>
              <Calculator size={16} className="mr-2" />
              Hitung Gaji & Fee
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Kartu Ringkasan Periode */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-gray-500 dark:text-gray-400">Gaji & Tunjangan</div>
                <div className="text-lg font-bold text-gray-900 dark:text-white mt-1">
                  {formatRupiahPayroll(run.total_base_salary_idr)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-gray-500 dark:text-gray-400">Total Fee</div>
                <div className="text-lg font-bold text-blue-600 dark:text-blue-400 mt-1">
                  {formatRupiahPayroll(run.total_fee_idr)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-gray-500 dark:text-gray-400">Total Bonus (Oto + Manual)</div>
                <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                  {formatRupiahPayroll(run.total_bonus_idr)}
                </div>
                <div className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 tabular-nums">
                  Oto{' '}
                  {formatRupiahPayroll(
                    items.reduce((s, it) => s + Number(it.auto_bonus_idr || 0), 0)
                  )}{' '}
                  • Manual{' '}
                  {formatRupiahPayroll(
                    items.reduce((s, it) => s + Number(it.manual_bonus_idr || 0), 0)
                  )}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-gray-500 dark:text-gray-400">Potongan Manual</div>
                <div className="text-lg font-bold text-rose-600 dark:text-rose-400 mt-1">
                  {formatRupiahPayroll(run.total_deduction_idr)}
                </div>
              </CardContent>
            </Card>
            <Card className="col-span-2 lg:col-span-1 border-[var(--color-accent)]/40">
              <CardContent className="p-4">
                <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Total Dibayarkan
                </div>
                <div className="text-lg font-extrabold text-gray-900 dark:text-white mt-1">
                  {formatRupiahPayroll(run.grand_total_idr)}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Bar Aksi Finalisasi */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
            <div className="text-xs text-gray-600 dark:text-gray-300 space-y-0.5">
              <div>
                Periode: <strong>{formatPeriodeBulan(run.period_month)}</strong> •{' '}
                <strong>{items.length} staf</strong>
              </div>
              {run.approved_at && (
                <div>Disetujui: {new Date(run.approved_at).toLocaleString('id-ID')}</div>
              )}
              {run.paid_at && (
                <div className="text-emerald-600 dark:text-emerald-400 font-medium">
                  Dibayar & dicatat ke Pengeluaran (Gaji):{' '}
                  {new Date(run.paid_at).toLocaleString('id-ID')}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isDraft && (
                <Button variant="outline" onClick={() => setConfirmAction('approve')}>
                  <Lock size={15} className="mr-2" />
                  Setujui & Kunci
                </Button>
              )}

              <Button
                variant="primary"
                onClick={() => setConfirmAction('pay')}
                disabled={isPaid}
                title={isPaid ? 'Penggajian periode ini sudah dicatat ke Pengeluaran' : ''}
              >
                <Receipt size={15} className="mr-2" />
                {isPaid ? 'Sudah Dicatat ke Pengeluaran' : 'Catat ke Pengeluaran'}
              </Button>
            </div>
          </div>

          {/* Tabel Ringkasan Per Staf */}
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-50 dark:bg-gray-800/70 text-xs uppercase text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
                  <tr>
                    <th className="px-4 py-3">Staf</th>
                    <th className="px-4 py-3 text-right">Gaji + Tunjangan</th>
                    <th className="px-4 py-3 text-right">Fee</th>
                    <th className="px-4 py-3 text-right">Bonus Otomatis</th>
                    <th className="px-4 py-3 text-right">Bonus Manual</th>
                    <th className="px-4 py-3 text-right">Potongan</th>
                    <th className="px-4 py-3 text-right">Dibayarkan</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {items.map((item) => {
                    const gajiTunjangan =
                      Number(item.base_salary_idr || 0) + Number(item.fixed_allowance_idr || 0);
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40 transition-colors"
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => openDetails(item)}
                            className="text-left group"
                          >
                            <div className="font-semibold text-gray-900 dark:text-white group-hover:text-[var(--color-accent)] transition-colors">
                              {item.staff_name_snapshot}
                            </div>
                            <div className="text-xs text-gray-500 dark:text-gray-400">
                              {STAFF_CATEGORY_LABELS[item.staff_category_snapshot] ||
                                item.staff_category_snapshot}{' '}
                              •{' '}
                              {getCompensationSchemeLabel(item.compensation_scheme_snapshot)}
                            </div>
                            {item.notes && (
                              <div className="text-[11px] italic text-gray-500 dark:text-gray-400 mt-0.5">
                                Catatan: {item.notes}
                              </div>
                            )}
                          </button>
                        </td>

                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {formatRupiahPayroll(gajiTunjangan)}
                        </td>

                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="font-medium text-blue-600 dark:text-blue-400">
                            {formatRupiahPayroll(item.total_fee_idr)}
                          </div>
                          {item.threshold_reached === false && (
                            <div className="text-[11px] text-amber-600 dark:text-amber-400">
                              Ambang omzet belum tercapai
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right whitespace-nowrap text-teal-700 dark:text-teal-400 font-medium">
                          {formatRupiahPayroll(item.auto_bonus_idr || 0)}
                        </td>

                        <td className="px-4 py-3 text-right whitespace-nowrap text-emerald-600 dark:text-emerald-400">
                          {formatRupiahPayroll(item.manual_bonus_idr || 0)}
                        </td>

                        <td className="px-4 py-3 text-right whitespace-nowrap text-rose-600 dark:text-rose-400">
                          {formatRupiahPayroll(item.manual_deduction_idr)}
                        </td>

                        <td className="px-4 py-3 text-right whitespace-nowrap font-bold text-gray-900 dark:text-white">
                          {formatRupiahPayroll(item.net_payout_idr)}
                        </td>

                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openDetails(item)}
                              title="Lihat rincian per tindakan"
                            >
                              <Eye size={14} className="mr-1" />
                              Rincian
                            </Button>
                            {isDraft && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => openEditManual(item)}
                                title="Edit bonus, potongan, atau catatan"
                              >
                                <Pencil size={14} className="mr-1" />
                                Bonus/Potongan
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleUnduhSlipStaf(item)}
                              title="Unduh Slip Gaji PDF"
                            >
                              <Download size={14} className="mr-1" />
                              PDF
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}

      {/* Modal Rincian Per Tindakan (TANPA DATA PASIEN) */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Rincian Fee Staf"
        >
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  Rincian Fee — {detailItem.staff_name_snapshot}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {formatPeriodeBulan(run?.period_month)} • {detailItem.patient_count} pasien •{' '}
                  {detailItem.treatment_count} tindakan • Tanpa data pasien
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleUnduhSlipStaf(detailItem)}
                >
                  <Download size={14} className="mr-1" />
                  Unduh Slip PDF
                </Button>
                <button
                  type="button"
                  onClick={() => setDetailItem(null)}
                  aria-label="Tutup"
                  className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-auto space-y-4">
              {loadingDetails ? (
                <Memuat bentuk="baris"><div className="py-8 flex items-center justify-center gap-2 text-gray-500">
                  <Loader2 size={18} className="animate-spin" /> Memuat rincian fee...
                </div></Memuat>
              ) : details.length === 0 ? (
                <div className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                  Tidak ada rincian tindakan untuk staf ini pada periode terpilih.
                </div>
              ) : (
                <div className="overflow-x-auto border border-gray-200 dark:border-gray-700 rounded-lg">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-gray-50 dark:bg-gray-900/70 uppercase text-gray-500 dark:text-gray-400">
                      <tr>
                        <th className="px-3 py-2">Tanggal</th>
                        <th className="px-3 py-2">Tindakan</th>
                        <th className="px-3 py-2 text-center">Qty</th>
                        <th className="px-3 py-2 text-right">Harga Net</th>
                        <th className="px-3 py-2 text-right">Bahan</th>
                        <th className="px-3 py-2 text-right">Lab</th>
                        <th className="px-3 py-2 text-right">Overhead</th>
                        <th className="px-3 py-2 text-right">Basis</th>
                        <th className="px-3 py-2">Mode</th>
                        <th className="px-3 py-2">Tarif</th>
                        <th className="px-3 py-2 text-right">Fee</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {details.map((d) => (
                        <tr key={d.id}>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {formatTanggalPendek(d.visit_date)}
                          </td>
                          <td className="px-3 py-2 font-medium text-gray-900 dark:text-white">
                            <div>{d.treatment_name}</div>
                            {d.detail_kind && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-[10px] font-medium text-gray-600 dark:text-gray-300">
                                {DETAIL_KIND_LABELS[d.detail_kind] || d.detail_kind}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center">{d.quantity}</td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            {formatRupiahPayroll(d.harga_jual_net_idr)}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            {formatRupiahPayroll(d.biaya_bahan_idr)}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            {formatRupiahPayroll(d.biaya_lab_idr)}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            {formatRupiahPayroll(d.biaya_overhead_idr)}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            {formatRupiahPayroll(d.basis_fee_idr)}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap text-gray-600 dark:text-gray-400">
                            {d.modal_mode_applied
                              ? MODAL_DEDUCTION_MODE_LABELS[d.modal_mode_applied] ||
                                d.modal_mode_applied
                              : '-'}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {formatTarifFee(d.fee_type_applied, d.fee_rate_applied)}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap font-semibold text-blue-600 dark:text-blue-400">
                            {formatRupiahPayroll(d.fee_amount_idr)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Edit Bonus / Potongan / Catatan Manual (saat Draft) */}
      {editItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Bonus dan Potongan Manual"
        >
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                Penyesuaian Slip — {editItem.staff_name_snapshot}
              </h3>
              <button
                type="button"
                onClick={() => setEditItem(null)}
                aria-label="Tutup"
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveManual} className="p-6 space-y-4">
              {editError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                  {terjemahkanGalat(editError)}
                </div>
              )}

              <div>
                <label className={labelCls} htmlFor="pi-bonus">
                  Bonus Manual (Rp)
                </label>
                <input
                  id="pi-bonus"
                  type="number"
                  min="0"
                  step="1000"
                  value={editItem.manual_bonus_idr}
                  onChange={(e) =>
                    setEditItem((s) => ({ ...s, manual_bonus_idr: e.target.value }))
                  }
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls} htmlFor="pi-deduction">
                  Potongan Manual (Rp)
                </label>
                <input
                  id="pi-deduction"
                  type="number"
                  min="0"
                  step="1000"
                  value={editItem.manual_deduction_idr}
                  onChange={(e) =>
                    setEditItem((s) => ({ ...s, manual_deduction_idr: e.target.value }))
                  }
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls} htmlFor="pi-notes">
                  Catatan Slip (opsional)
                </label>
                <textarea
                  id="pi-notes"
                  rows={3}
                  maxLength={1000}
                  value={editItem.notes}
                  onChange={(e) => setEditItem((s) => ({ ...s, notes: e.target.value }))}
                  className={inputCls}
                  placeholder="mis. Bonus kehadiran penuh"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditItem(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="primary" disabled={savingEdit}>
                  {savingEdit ? 'Menyimpan...' : 'Simpan Penyesuaian'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dialog Konfirmasi Setujui & Kunci / Catat ke Pengeluaran */}
      {confirmAction && run && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Finalisasi Penggajian"
        >
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
              {confirmAction === 'pay' ? (
                <>
                  <Receipt size={20} className="text-[var(--color-accent)]" />
                  Catat ke Pengeluaran (Gaji)?
                </>
              ) : (
                <>
                  <CheckCircle2 size={20} className="text-[var(--color-accent)]" />
                  Setujui & Kunci Penggajian?
                </>
              )}
            </h3>

            <p className="text-sm text-gray-600 dark:text-gray-300">
              {confirmAction === 'pay'
                ? `Periode ${formatPeriodeBulan(run.period_month)} dengan total ${formatRupiahPayroll(run.grand_total_idr)} akan ditandai Dibayar dan dicatat satu kali ke Pengeluaran dengan kategori 'Gaji'.`
                : `Angka penggajian periode ${formatPeriodeBulan(run.period_month)} sebesar ${formatRupiahPayroll(run.grand_total_idr)} akan dikunci dan slip gaji akan tampil di halaman masing-masing staf.`}
            </p>

            {confirmAction === 'pay' && adaOverheadGaji && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
                <span>
                  Gaji mungkin sudah dihitung di biaya overhead bulanan sehingga laporan
                  profitabilitas bisa terhitung dua kali. Pastikan tidak terjadi pencatatan ganda.
                </span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmAction(null)}
                disabled={finalizing}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={handleConfirmFinalisasi}
                disabled={finalizing}
              >
                {finalizing
                  ? 'Memproses...'
                  : confirmAction === 'pay'
                    ? 'Ya, Catat ke Pengeluaran'
                    : 'Ya, Setujui & Kunci'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
