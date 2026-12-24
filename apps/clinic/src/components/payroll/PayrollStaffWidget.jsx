import React, { useCallback, useEffect, useState } from 'react';
import { terjemahkanGalat } from '../../utils/galatDatabase';
import Memuat from '../ui/Memuat';
import {
  Wallet,
  FileText,
  Download,
  Eye,
  X,
  Info,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { Card, CardContent, Button, Badge } from '@dentiva/ui';
import { useToast } from '../common/ToastNotification';
import { useClinicSettings } from '../../contexts/ClinicSettingsContext';
import {
  payrollService,
  getCompensationSchemeLabel,
  MODAL_DEDUCTION_MODE_LABELS,
  PAYROLL_STATUS_LABELS,
  formatRupiahPayroll,
  formatPeriodeBulan,
  formatTarifFee,
  getFeeBasisLabel,
} from '../../services/payrollService';
import { unduhSlipGajiPdf } from '../../utils/payrollSlipPdf';

function formatTanggalPendek(d) {
  if (!d) return '-';
  const dt = new Date(`${String(d).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Widget Transparansi Staf (Dokter & Resepsionis):
 * 1. Kartu "Estimasi Fee Bulan Ini" (dari RPC `estimasi_fee_saya`, berlabel "Perkiraan, belum final").
 * 2. Daftar "Slip Gaji Saya" (periode yang sudah disetujui/dibayar, rincian tanpa data pasien, unduh PDF).
 */
export default function PayrollStaffWidget() {
  const toast = useToast();
  const { settings: clinicSettings } = useClinicSettings() || {};

  const [estimate, setEstimate] = useState(null);
  const [slips, setSlips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal rincian slip milik sendiri
  const [selectedSlip, setSelectedSlip] = useState(null);
  const [details, setDetails] = useState([]);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    const [estRes, slipRes] = await Promise.all([
      payrollService.estimasiFeeSaya(),
      payrollService.listMyPayrollSlips(),
    ]);
    setLoading(false);
    if (!estRes.success && !slipRes.success) {
      setError(estRes.error || slipRes.error || 'Gagal memuat informasi fee & slip gaji.');
      return;
    }
    if (estRes.success) setEstimate(estRes.data);
    if (slipRes.success) setSlips(slipRes.data || []);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenDetails = async (slip) => {
    setSelectedSlip(slip);
    setDetails([]);
    setLoadingDetails(true);
    const res = await payrollService.getPayrollFeeDetails(slip.id);
    setLoadingDetails(false);
    if (res.success) {
      setDetails(res.data || []);
    } else {
      toast.error(res.error || 'Gagal memuat rincian slip.');
    }
  };

  const handleUnduhPdf = async (slip) => {
    const res = await payrollService.getPayrollFeeDetails(slip.id);
    const det = res.success ? res.data : [];
    unduhSlipGajiPdf({
      item: slip,
      details: det,
      run: slip.payroll_run || {},
      clinic: clinicSettings || {},
    });
    toast.success(`Slip gaji ${formatPeriodeBulan(slip.payroll_run?.period_month)} diunduh.`);
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 flex items-center justify-center gap-2 text-sm text-gray-500 dark:text-gray-400"><Memuat bentuk="baris"><Loader2 size={16} className="animate-spin" />
          Memuat estimasi fee &amp; slip gaji...</Memuat></CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="p-6 text-center text-sm text-red-600 dark:text-red-400 flex flex-col items-center gap-2">
          <AlertCircle size={20} />
          <span>{terjemahkanGalat(error)}</span>
          <Button size="sm" variant="outline" onClick={loadData}>
            Coba Lagi
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Kartu 1: Estimasi Fee Bulan Ini */}
      <Card>
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <Wallet size={18} className="text-[var(--color-accent)]" />
                  Estimasi Fee Bulan Ini
                </h3>
                <Badge variant="warning" className="text-[11px]">
                  Perkiraan, belum final
                </Badge>
                <Badge variant="outline" className="text-[11px]">
                  {getFeeBasisLabel(estimate)}
                </Badge>
              </div>
              {estimate?.period_month && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Periode {formatPeriodeBulan(estimate.period_month)} • Skema:{' '}
                  {getCompensationSchemeLabel(estimate.compensation_scheme)}
                </p>
              )}
            </div>
          </div>

          {!estimate ? (
            <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-900/50 text-sm text-gray-600 dark:text-gray-400 flex items-center gap-2">
              <Info size={16} className="shrink-0 text-gray-400" />
              Profil kompensasi Anda belum diatur oleh admin klinik.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50">
                  <div className="text-[11px] text-blue-700 dark:text-blue-300">
                    Estimasi Fee (Perkiraan)
                  </div>
                  <div className="text-lg font-bold text-blue-800 dark:text-blue-200 mt-0.5">
                    {formatRupiahPayroll(estimate.estimated_fee_idr)}
                  </div>
                  {Number(estimate.estimated_bonus_idr) > 0 && (
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                      + Est. Bonus {formatRupiahPayroll(estimate.estimated_bonus_idr)}
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700">
                  <div className="text-[11px] text-gray-500 dark:text-gray-400">
                    Gaji &amp; Tunjangan
                  </div>
                  <div className="text-base font-bold text-gray-900 dark:text-white mt-0.5">
                    {formatRupiahPayroll(estimate.base_salary_idr)}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700">
                  <div className="text-[11px] text-gray-500 dark:text-gray-400">
                    Pasien / Tindakan Dibayar
                  </div>
                  <div className="text-base font-bold text-gray-900 dark:text-white mt-0.5">
                    {estimate.patient_count ?? 0} / {estimate.treatment_count ?? 0}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700">
                  <div className="text-[11px] text-gray-500 dark:text-gray-400">Omzet Net</div>
                  <div className="text-base font-bold text-gray-900 dark:text-white mt-0.5">
                    {formatRupiahPayroll(estimate.gross_revenue_idr)}
                  </div>
                </div>
              </div>

              {Number(estimate.min_revenue_threshold_idr) > 0 && (
                <div
                  className={`text-xs px-3 py-2 rounded-lg border ${
                    estimate.threshold_reached
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {estimate.threshold_reached
                    ? `Ambang omzet minimum (${formatRupiahPayroll(estimate.min_revenue_threshold_idr)}) sudah tercapai.`
                    : `Ambang omzet minimum (${formatRupiahPayroll(estimate.min_revenue_threshold_idr)}) belum tercapai; estimasi fee saat ini Rp 0.`}
                </div>
              )}

              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Angka di atas bersifat <strong>perkiraan, belum final</strong> dari uang yang diterima
                bulan berjalan. Angka resmi ditetapkan setelah admin menyetujui periode penggajian.
              </p>
            </>
          )}
        </CardContent>
      </Card>

      {/* Kartu 2: Slip Gaji Saya */}
      <Card>
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <FileText size={18} className="text-[var(--color-accent)]" />
              Slip Gaji Saya
            </h3>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              Hanya periode yang sudah disetujui
            </span>
          </div>

          {slips.length === 0 ? (
            <div className="py-6 text-center text-sm text-gray-500 dark:text-gray-400 border border-dashed border-gray-200 dark:border-gray-700 rounded-lg">
              Belum ada slip gaji yang diterbitkan.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-50 dark:bg-gray-800/70 text-xs uppercase text-gray-500 dark:text-gray-400">
                  <tr>
                    <th className="px-3 py-2.5">Periode</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Gaji &amp; Tunjangan</th>
                    <th className="px-3 py-2.5 text-right">Fee</th>
                    <th className="px-3 py-2.5 text-right">Bonus Oto / Manual</th>
                    <th className="px-3 py-2.5 text-right">Total Dibayarkan</th>
                    <th className="px-3 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {slips.map((slip) => {
                    const gaji =
                      Number(slip.base_salary_idr || 0) + Number(slip.fixed_allowance_idr || 0);
                    const status = slip.payroll_run?.status || 'disetujui';
                    return (
                      <tr key={slip.id}>
                        <td className="px-3 py-2.5 font-medium text-gray-900 dark:text-white">
                          {formatPeriodeBulan(slip.payroll_run?.period_month)}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge variant={status === 'dibayar' ? 'success' : 'info'}>
                            {PAYROLL_STATUS_LABELS[status] || status}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          {formatRupiahPayroll(gaji)}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap text-blue-600 dark:text-blue-400">
                          {formatRupiahPayroll(slip.total_fee_idr)}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap text-xs">
                          <div className="text-teal-700 dark:text-teal-400 font-medium">
                            Oto: {formatRupiahPayroll(slip.auto_bonus_idr || 0)}
                          </div>
                          <div className="text-emerald-600 dark:text-emerald-400">
                            Manual: {formatRupiahPayroll(slip.manual_bonus_idr || 0)}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap font-bold text-gray-900 dark:text-white">
                          {formatRupiahPayroll(slip.net_payout_idr)}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleOpenDetails(slip)}
                            >
                              <Eye size={14} className="mr-1" />
                              Rincian
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleUnduhPdf(slip)}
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
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal Rincian Slip Staf (Tanpa Data Pasien) */}
      {selectedSlip && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Rincian Slip Gaji Saya"
        >
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-4xl max-h-[88vh] overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
              <div>
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                  Rincian Slip — {formatPeriodeBulan(selectedSlip.payroll_run?.period_month)}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Total Dibayarkan: {formatRupiahPayroll(selectedSlip.net_payout_idr)} • Tanpa data
                  pasien
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => handleUnduhPdf(selectedSlip)}>
                  <Download size={14} className="mr-1" />
                  Unduh PDF
                </Button>
                <button
                  type="button"
                  onClick={() => setSelectedSlip(null)}
                  aria-label="Tutup"
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-auto space-y-4">
              {selectedSlip.notes && (
                <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900/60 text-xs text-gray-700 dark:text-gray-300">
                  <strong>Catatan Admin:</strong> {selectedSlip.notes}
                </div>
              )}

              {loadingDetails ? (
                <div className="py-6 flex items-center justify-center gap-2 text-sm text-gray-500">
                  <Loader2 size={16} className="animate-spin" /> Memuat rincian...
                </div>
              ) : details.length === 0 ? (
                <div className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                  Tidak ada rincian tindakan pada periode ini.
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
                            {d.treatment_name}
                          </td>
                          <td className="px-3 py-2 text-center">{d.quantity}</td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            {formatRupiahPayroll(d.harga_jual_net_idr)}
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
    </div>
  );
}
